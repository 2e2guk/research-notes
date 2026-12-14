/* Extend Sveltia's own image fields so uploads, asset lookup, history and
   Markdown mode all use the same per-image layout. No change to image bytes. */
(() => {
  "use strict";
  const DEFAULT = "100-center";
  const layoutPattern = /^([1-9]\d?|100)-(left|center|right)$/;
  const figure = '<figure class="notes-figure-(?<notesAlign>left|center|right)" style="width: (?<notesWidth>[1-9]\\d?|100)%">';
  function layout(value) {
    const [, width, align] = layoutPattern.exec(value) || layoutPattern.exec(DEFAULT);
    return { width, align };
  }
  function wrap(props, render) {
    const { width, align } = layout(props.notesLayout);
    if (!props.src || (width === "100" && align === "center")) return render(props);
    // Native captioned figures keep URLs, links, titles and alt escaping intact.
    return render({ ...props, caption: props.caption || " " })
      .replace("<figure>", '<figure class="notes-figure-' + align + '" style="width: ' + width + '%">')
      .replace("<figcaption> </figcaption>", "<figcaption></figcaption>");
  }

  window.extendNotesImage = (def) => {
    if (def.id !== "linked-image") return def;
    return {
      ...def,
      fields: [...def.fields, { name: "notesLayout", label: "크기·배치", widget: "string", required: false }],
      pattern: new RegExp(def.pattern.source.replace("<figure>", "(?:<figure>|" + figure + ")"), def.pattern.flags),
      fromBlock(match) {
        const props = def.fromBlock(match);
        const { notesWidth, notesAlign } = match.groups;
        if (notesWidth) props.notesLayout = notesWidth + "-" + notesAlign;
        return props;
      },
      toBlock: (props) => wrap(props, def.toBlock),
      toPreview: (props) => wrap(props, def.toPreview),
      fromBlockHTML(el) {
        const props = def.fromBlockHTML(el);
        if (props && el.localName === "figure") {
          const value = el.style.width.replace(/%$/, "") + "-" + el.className.replace(/^notes-figure-/, "");
          if (layoutPattern.test(value)) props.notesLayout = value;
        }
        return props;
      },
      toBlockHTML(props) {
        if (!props.src || !layoutPattern.test(props.notesLayout) || props.notesLayout === DEFAULT) {
          return def.toBlockHTML(props);
        }
        const { width, align } = layout(props.notesLayout);
        const node = def.toBlockHTML({ ...props, caption: props.caption || " " });
        node.className = "notes-figure-" + align;
        node.style.width = width + "%";
        if (!props.caption) node.querySelector("figcaption").textContent = "";
        return node;
      },
    };
  };

  const cardSelector = '[data-component-name="linked-image"]';
  const fieldSelector = '[data-key-path$=":notesLayout"]';
  const selector = cardSelector + " " + fieldSelector;
  const controls = new WeakMap();
  const layoutInput = card => card?.querySelector(fieldSelector + ' input[type="text"]');

  // Sveltia owns each preview block (including invisible comment anchors).
  // Mark the columns without moving the nodes or touching the editable text.
  function previewRows(preview) {
    const columns = new Map();
    const spacers = new Set();
    for (const left of preview.querySelectorAll(":scope > figure.notes-figure-left")) {
      let right = left.nextSibling;
      const empty = [];
      while (right && (right.nodeType === Node.COMMENT_NODE ||
        (right.nodeType === Node.TEXT_NODE && !right.textContent.trim()) ||
        right.matches?.("p:empty"))) {
        if (right.nodeType === Node.ELEMENT_NODE) empty.push(right);
        right = right.nextSibling;
      }
      if (!right?.matches?.("figure.notes-figure-right")) continue;
      const widths = [left, right].map(f => Number(/^([1-9]\d?)%$/.exec(f.style.width)?.[1]));
      if (widths[0] + widths[1] !== 100) continue;
      columns.set(left, widths[0]);
      columns.set(right, widths[1]);
      empty.forEach(p => spacers.add(p));
    }
    for (const p of preview.querySelectorAll(":scope > p[data-notes-spacer]")) {
      if (!spacers.has(p)) delete p.dataset.notesSpacer;
    }
    for (const p of spacers) p.dataset.notesSpacer = "";
    for (const fig of preview.querySelectorAll(":scope > figure[data-notes-column]")) {
      if (!columns.has(fig)) {
        delete fig.dataset.notesColumn;
        fig.style.removeProperty("--notes-share");
      }
    }
    for (const [fig, width] of columns) {
      if (fig.dataset.notesColumn === String(width)) continue;
      fig.dataset.notesColumn = width;
      fig.style.setProperty("--notes-share", width / 100);
    }
  }

  // An image may be the last child of a text paragraph. Only cross an
  // empty boundary to the next card, never intervening text or a component.
  function adjacentImage(card, previous = false) {
    const direction = previous ? "previousSibling" : "nextSibling";
    const sibling = (node) => {
      let next = node[direction];
      while (next && (next.nodeType === Node.COMMENT_NODE ||
        (next.nodeType === Node.TEXT_NODE && !next.textContent.trim()) ||
        next.matches?.("br, span[data-lexical-text]:empty, p:empty, p:has(> br:only-child)"))) {
        next = next[direction];
      }
      return next;
    };
    let next = sibling(card);
    if (!next && card.parentElement?.matches("p")) next = sibling(card.parentElement);
    if (next?.matches?.("p")) next = previous ? next.lastElementChild : next.firstElementChild;
    return next?.matches?.(cardSelector) ? next : null;
  }

  function partner(card, input) {
    const { width, align } = layout(input.value);
    if (align === "center") return null;
    const other = layoutInput(adjacentImage(card, align === "right"));
    const opposite = align === "left" ? "right" : "left";
    return other?.value === (100 - width) + "-" + opposite ? other : null;
  }

  function matchedWidth(card, next) {
    // A collapsed or offscreen card may have no thumbnail yet. Use the
    // original preview images when they map one-to-one to the image cards.
    const cards = [...card.closest("[data-lexical-editor]").querySelectorAll(cardSelector)];
    const photos = document.querySelectorAll("[data-rich-text-preview] img");
    const ratios = [card, next].map(c => {
      const photo = photos.length === cards.length && photos[cards.indexOf(c)];
      const img = photo?.naturalWidth ? photo : c.querySelector("img");
      return img?.naturalWidth / img?.naturalHeight;
    });
    const [a, b] = ratios;
    if (!a || !b) return null;
    return Math.min(99, Math.max(1, Math.round(100 * a / (a + b))));
  }

  function writeLayout(input, width, align) {
    const value = width + "-" + align;
    if (input.disabled || input.readOnly || !layoutPattern.test(value)) return;
    input.value = value === DEFAULT ? "" : value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    controls.get(input)?.();
  }

  function attach(field, input) {
    const card = field.closest(cardSelector);
    const panel = document.createElement("div");
    panel.className = "notes-layout";
    panel.contentEditable = "false";
    panel.innerHTML = `
      <div class="notes-size">
        <input type="range" min="1" max="100" aria-label="그림 너비 조절">
        <label><input type="number" min="1" max="100" step="1" aria-label="그림 너비 퍼센트">%</label>
      </div>
      <div class="notes-align" role="group" aria-label="그림 정렬">
        <button type="button" data-align="left">왼쪽</button>
        <button type="button" data-align="center">가운데</button>
        <button type="button" data-align="right">오른쪽</button>
      </div>
      <button class="notes-reset" type="button" title="본문 너비 100%, 가운데 정렬">초기화</button>
      <div class="notes-pair" hidden>
        <span>다음 그림과 나란히</span>
        <button type="button" data-pair="equal">반반</button>
        <button type="button" data-pair="height" title="원본 비율에 맞춰 두 그림의 높이를 비슷하게 맞춥니다">높이 맞춤</button>
        <button type="button" data-pair="split" title="두 그림의 너비를 유지하고 한 장씩 가운데 정렬합니다">분리</button>
        <span role="status"></span>
      </div>`;
    const slider = panel.querySelector('[type="range"]');
    const number = panel.querySelector('[type="number"]');
    const buttons = panel.querySelectorAll("[data-align]");
    const reset = panel.querySelector(".notes-reset");
    const pair = panel.querySelector(".notes-pair");
    const status = pair.querySelector('[role="status"]');
    const sync = () => {
      const { width, align } = layout(input.value);
      if (slider.value !== width) slider.value = width;
      if (document.activeElement !== number && number.value !== width) number.value = width;
      for (const button of buttons) {
        const active = String(button.dataset.align === align);
        if (button.getAttribute("aria-pressed") !== active) button.setAttribute("aria-pressed", active);
      }
      const joined = !!partner(card, input);
      pair.hidden = !adjacentImage(card) || (joined && align === "right");
      pair.querySelector('[data-pair="split"]').hidden = !joined;
      pair.querySelector('[data-pair="equal"]').setAttribute("aria-pressed", joined && width === "50");
      pair.querySelector('[data-pair="height"]').setAttribute("aria-pressed",
        joined && align === "left" && width !== "50" && matchedWidth(card, adjacentImage(card)) === Number(width));
      for (const el of panel.querySelectorAll("button,input")) el.disabled = input.disabled || input.readOnly;
    };
    function set(width, align) {
      // Update the native Sveltia field, never the Lexical contenteditable.
      writeLayout(input, width, align);
    }
    pair.onclick = async (event) => {
      const mode = event.target.dataset.pair;
      const next = adjacentImage(card);
      if (!mode || !next) return;
      status.textContent = "";
      // A collapsed card has no mounted fields. Open it through its own control.
      if (!next.querySelector(fieldSelector)) {
        next.querySelector('button[aria-expanded="false"]')?.click();
        await new Promise(requestAnimationFrame);
      }
      if (!input.isConnected || adjacentImage(card) !== next) return;
      const other = layoutInput(next);
      if (!other || other.disabled || other.readOnly) {
        status.textContent = "다음 이미지 카드를 펼쳐 주세요.";
        return;
      }
      let width = 50;
      if (mode === "height") {
        width = matchedWidth(card, next);
        if (!width) {
          status.textContent = "두 그림을 불러온 뒤 다시 눌러 주세요.";
          return;
        }
      }
      if (mode === "split") {
        set(layout(input.value).width, "center");
        writeLayout(other, layout(other.value).width, "center");
      } else {
        set(width, "left");
        writeLayout(other, 100 - width, "right");
      }
    };
    function resize(width) {
      const other = partner(card, input);
      const { align } = layout(input.value);
      set(width, align);
      if (other && width < 100) writeLayout(other, 100 - width, layout(other.value).align);
    }
    slider.oninput = () => resize(slider.valueAsNumber);
    number.oninput = () => {
      if (number.value && number.validity.valid) resize(number.valueAsNumber);
    };
    number.onblur = () => { number.value = layout(input.value).width; };
    for (const button of buttons) button.onclick = () => set(slider.value, button.dataset.align);
    reset.onclick = () => set(100, "center");
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target === number) {
        event.preventDefault();
        number.blur();
      }
      if (event.key !== "Escape") event.stopPropagation();
    });
    field.append(panel);
    field.classList.add("notes-layout-field");
    input.tabIndex = -1;
    controls.set(input, sync);
    sync();
  }
  let frame = 0;
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      document.querySelectorAll("[data-rich-text-preview]").forEach(previewRows);
      for (const field of document.querySelectorAll(selector)) {
        const input = field.querySelector('input[type="text"]');
        if (!input) continue;
        if (controls.has(input)) controls.get(input)();
        else attach(field, input);
      }
    });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, characterData: true, subtree: true });
  document.addEventListener("keyup", schedule);
  schedule();
})();
