/* Extend Sveltia's own image fields so uploads, asset lookup, history and
   Markdown mode all use the same per-image layout. No change to image bytes. */
(() => {
  "use strict";
  const DEFAULT = "100-center";
  const widthPattern = /[1-9]\d?(?:\.\d{1,2})?|100/.source;
  const positions = "left|middle|right|center";
  // The row caption belongs to its first card. Keep the native per-image
  // captions intact so changing display mode is reversible after saving.
  const captionPattern = /(?:individual|group):(?:[\w.!~*'()-]|%[\da-fA-F]{2})*/.source;
  const layoutPattern = new RegExp("^(" + widthPattern + ")-(" + positions + ")(?:\\|(" + captionPattern + "))?$");
  const figure = '<figure class="notes-figure-(?<notesAlign>' + positions + ')" style="width: (?<notesWidth>' +
    widthPattern + ')%"(?: data-notes-caption="(?<notesCaption>' + captionPattern + ')")?>';
  function layout(value) {
    const [, width, align, caption = ""] = layoutPattern.exec(value) || layoutPattern.exec(DEFAULT);
    return { width, align, caption };
  }
  function readCaption(value) {
    if (value) {
      const [mode, encoded] = value.split(":");
      try {
        if (encoded != null && (mode === "group" || mode === "individual")) {
          return { mode, text: decodeURIComponent(encoded) };
        }
      } catch { /* Hand-edited invalid encoding falls back to individual captions. */ }
    }
    return { mode: "individual", text: "" };
  }
  function withCaption(size, caption) {
    return caption ? size + "|" + caption : size;
  }
  function wrap(props, render) {
    const { width, align, caption } = layout(props.notesLayout);
    if (!props.src || (width === "100" && align === "center" && !caption)) return render(props);
    const attr = caption ? ' data-notes-caption="' + caption + '"' : "";
    // Native captioned figures keep URLs, links, titles and alt escaping intact.
    return render({ ...props, caption: props.caption || " " })
      .replace("<figure>", '<figure class="notes-figure-' + align + '" style="width: ' + width + '%"' + attr + '>')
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
        const { notesWidth, notesAlign, notesCaption } = match.groups;
        if (notesWidth) props.notesLayout = withCaption(notesWidth + "-" + notesAlign, notesCaption);
        return props;
      },
      toBlock: (props) => wrap(props, def.toBlock),
      toPreview: (props) => wrap(props, def.toPreview),
      fromBlockHTML(el) {
        const props = def.fromBlockHTML(el);
        if (props && el.localName === "figure") {
          const value = withCaption(el.style.width.replace(/%$/, "") + "-" +
            el.className.replace(/^notes-figure-/, ""), el.dataset.notesCaption);
          if (layoutPattern.test(value)) props.notesLayout = value;
        }
        return props;
      },
      toBlockHTML(props) {
        if (!props.src || !layoutPattern.test(props.notesLayout) || props.notesLayout === DEFAULT) {
          return def.toBlockHTML(props);
        }
        const { width, align, caption } = layout(props.notesLayout);
        const node = def.toBlockHTML({ ...props, caption: props.caption || " " });
        node.className = "notes-figure-" + align;
        node.style.width = width + "%";
        if (caption) node.dataset.notesCaption = caption;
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

  // A row starts on the left, ends on the right and totals exactly 100%.
  // "middle" is reserved for explicit groups, so ordinary centered images
  // cannot accidentally turn into columns. Match the Jekyll renderer.
  function rowFrom(first, next, read) {
    const row = [];
    let total = 0;
    for (let item = first; item && total < 10000; item = next(item)) {
      const { width, align } = read(item);
      if (!row.length ? align !== "left" : !["middle", "right"].includes(align)) break;
      row.push(item);
      total += Math.round(Number(width) * 100);
      if (align === "right") return total === 10000 ? row : [];
    }
    return [];
  }

  // Sveltia owns each preview block (including invisible comment anchors).
  // Mark the columns without moving the nodes or touching the editable text.
  function previewRows(preview) {
    const columns = new Map();
    const spacers = new Set();
    const obsolete = new Set(preview.querySelectorAll(":scope > [data-notes-row-caption]"));
    for (const left of preview.querySelectorAll(":scope > figure.notes-figure-left")) {
      const empty = [];
      const row = rowFrom(left, (fig) => {
        let node = fig.nextSibling;
        while (node && (node.nodeType === Node.COMMENT_NODE ||
          (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) ||
          node.matches?.("p:empty:not([id], [class]), [data-notes-row-caption]"))) {
          if (node.localName === "p") empty.push(node);
          node = node.nextSibling;
        }
        return node?.matches?.("figure") ? node : null;
      }, fig => layout(fig.style.width.replace(/%$/, "-") + fig.className.replace(/^notes-figure-/, "")));
      if (!row.length) continue;
      const { mode, text } = readCaption(left.dataset.notesCaption);
      const shared = mode === "group";
      for (const fig of row) {
        columns.set(fig, row.length - 1);
        if (shared) fig.dataset.notesShared = text.trim() ? "caption" : "empty";
        else delete fig.dataset.notesShared;
      }
      // Only this extra label belongs to us. Leave Svelte's own figures,
      // caption text and comment anchors in place across preview updates.
      if (shared && text.trim()) {
        const last = row.at(-1);
        let label = last.nextSibling;
        if (!obsolete.delete(label)) {
          label = document.createElement("div");
          label.className = "notes-group-caption";
          label.dataset.notesRowCaption = "";
          last.after(label);
        }
        if (label.textContent !== text) label.textContent = text;
      }
      empty.forEach(p => spacers.add(p));
    }
    for (const label of obsolete) label.remove();
    for (const p of preview.querySelectorAll(":scope > p[data-notes-spacer]")) {
      if (!spacers.has(p)) delete p.dataset.notesSpacer;
    }
    for (const p of spacers) p.dataset.notesSpacer = "";
    for (const fig of preview.querySelectorAll(":scope > figure[data-notes-column]")) {
      if (!columns.has(fig)) {
        delete fig.dataset.notesColumn;
        delete fig.dataset.notesShared;
        fig.style.removeProperty("--notes-share");
        fig.style.removeProperty("--notes-gaps");
      }
    }
    for (const [fig, gaps] of columns) {
      const width = parseFloat(fig.style.width);
      if (fig.dataset.notesColumn === String(width) && fig.style.getPropertyValue("--notes-gaps") === String(gaps)) continue;
      fig.dataset.notesColumn = width;
      fig.style.setProperty("--notes-share", width / 100);
      fig.style.setProperty("--notes-gaps", gaps);
    }
  }

  // An image may be the last child of a text paragraph. Only cross an
  // empty boundary to the next card, never intervening text or a component.
  function adjacentImage(card, previous = false) {
    const direction = previous ? "previousSibling" : "nextSibling";
    const skipEmpty = (next) => {
      while (next && (next.nodeType === Node.COMMENT_NODE ||
        (next.nodeType === Node.TEXT_NODE && !next.textContent.trim()) ||
        next.matches?.("br, span[data-lexical-text]:empty, p:empty, p:has(> br:only-child)"))) {
        next = next[direction];
      }
      return next;
    };
    let next = skipEmpty(card[direction]);
    if (!next && card.parentElement?.matches("p")) next = skipEmpty(card.parentElement[direction]);
    // Lexical inserts a managed <br> after the last image in a paragraph.
    if (next?.matches?.("p")) next = skipEmpty(previous ? next.lastChild : next.firstChild);
    return next?.matches?.(cardSelector) ? next : null;
  }

  // Collapsing the card unmounts Sveltia's input but does not split its row.
  const lastLayout = new WeakMap();
  function cardLayout(card) {
    const input = layoutInput(card);
    if (input) lastLayout.set(card, input.value);
    return layout(lastLayout.get(card));
  }
  function currentRow(card) {
    let first = card;
    if (cardLayout(card).align === "center") return [];
    if (cardLayout(first).align === "right") first = adjacentImage(first, true);
    while (first && cardLayout(first).align === "middle") first = adjacentImage(first, true);
    const row = rowFrom(first, adjacentImage, cardLayout);
    return row.includes(card) ? row : [];
  }

  // Stop at another complete row. The 1% lower bound allows at most 100
  // columns. Do not silently take a figure from a neighboring group.
  function availableCards(card) {
    const cards = [card];
    while (cards.length < 100) {
      const next = adjacentImage(cards.at(-1));
      if (!next || rowFrom(next, adjacentImage, cardLayout).length) break;
      cards.push(next);
    }
    return cards;
  }

  // Apportion hundredths of a percent. Cumulative rounding ensures even
  // thirds add up exactly, including after manual resizing of one column.
  function distribute(weights, total = 10000) {
    let sum = weights.reduce((a, b) => a + b, 0);
    const widths = new Array(weights.length);
    for (const i of weights.map((_, i) => i).sort((a, b) => weights[a] - weights[b])) {
      if (weights[i] * total >= sum * 100) break;
      widths[i] = 1;
      sum -= weights[i];
      total -= 100;
    }
    let cumulative = 0, allocated = 0;
    return weights.map((weight, i) => {
      if (widths[i]) return widths[i];
      cumulative += weight;
      const end = Math.round(total * cumulative / sum);
      const share = end - allocated;
      allocated = end;
      return share / 100;
    });
  }

  function matchedWidths(row) {
    // A collapsed or offscreen card may have no thumbnail yet. Use the
    // original preview images when they map one-to-one to the image cards.
    const cards = [...row[0].closest("[data-lexical-editor]").querySelectorAll(cardSelector)];
    const photos = document.querySelectorAll("[data-rich-text-preview] img");
    const ratios = row.map(c => {
      const photo = photos.length === cards.length && photos[cards.indexOf(c)];
      const img = photo?.naturalWidth ? photo : c.querySelector("img");
      return img?.naturalWidth / img?.naturalHeight;
    });
    if (!ratios.every(a => Number.isFinite(a) && a > 0)) return null;
    if (row.length > 2) return distribute(ratios);
    const left = Math.min(99, Math.max(1, Math.round(100 * ratios[0] / (ratios[0] + ratios[1]))));
    return [left, 100 - left];
  }

  function writeLayout(card, input, value) {
    if (input.value === value) return;
    input.value = value;
    lastLayout.set(card, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    schedule();
  }

  // Validate the entire change before updating Sveltia's native fields.
  async function applyLayouts(cards, values) {
    const closed = cards.filter(c => !layoutInput(c));
    if (closed.length) {
      for (const c of closed) c.querySelector('button[aria-expanded="false"]')?.click();
      await new Promise(requestAnimationFrame);
      if (!cards[0].isConnected) return false;
      const available = availableCards(cards[0]);
      if (cards.some((c, i) => c !== available[i])) return false;
    }
    const inputs = cards.map(layoutInput);
    if (inputs.some((input, i) => !input || input.disabled || input.readOnly || !layoutPattern.test(values[i]))) return false;
    inputs.forEach((input, i) => {
      let { caption } = layout(input.value);
      // Splitting a row restores individual captions. Keep the shared text
      // available if the author later groups the same first image again.
      if (caption && !values[i].endsWith("-left")) {
        caption = caption.replace(/^group:/, "individual:");
        if (caption === "individual:") caption = "";
      }
      const value = withCaption(values[i], caption);
      writeLayout(cards[i], input, value === DEFAULT ? "" : value);
    });
    return true;
  }

  const centered = card => cardLayout(card).width + "-center";
  const column = (width, i, widths) => width + (i === 0 ? "-left" : i === widths.length - 1 ? "-right" : "-middle");

  function attach(field, input) {
    const card = field.closest(cardSelector);
    const panel = document.createElement("div");
    panel.className = "notes-layout";
    panel.contentEditable = "false";
    panel.innerHTML = `
      <div class="notes-size">
        <input type="range" min="1" max="100" aria-label="그림 너비 조절">
        <label><input type="number" min="1" max="100" step="0.01" aria-label="그림 너비 퍼센트">%</label>
      </div>
      <div class="notes-align" role="group" aria-label="그림 정렬">
        <button type="button" data-align="left">왼쪽</button>
        <button type="button" data-align="center">가운데</button>
        <button type="button" data-align="right">오른쪽</button>
      </div>
      <button class="notes-reset" type="button" title="본문 너비 100%, 가운데 정렬">초기화</button>
      <div class="notes-pair" hidden>
        <span>다음 그림과 나란히</span>
        <select data-row-count aria-label="한 줄에 놓을 그림 수" hidden></select>
        <button type="button" data-pair="equal">반반</button>
        <button type="button" data-pair="height" title="원본 비율에 맞춰 그림의 높이를 비슷하게 맞춥니다">높이 맞춤</button>
        <button type="button" data-pair="split" title="한 줄에 놓인 그림을 각 너비 그대로 한 장씩 가운데 정렬합니다">분리</button>
        <span role="status"></span>
      </div>
      <div class="notes-captions" role="group" aria-label="캡션 표시 방식" hidden>
        <button type="button" data-caption-mode="individual">개별 캡션</button>
        <button type="button" data-caption-mode="group">묶음 캡션</button>
        <textarea data-group-caption aria-label="묶음 캡션" rows="2" placeholder="그림 전체에 표시할 캡션을 입력하세요." hidden></textarea>
      </div>`;
    const slider = panel.querySelector('[type="range"]');
    const number = panel.querySelector('[type="number"]');
    const buttons = panel.querySelectorAll("[data-align]");
    const reset = panel.querySelector(".notes-reset");
    const pair = panel.querySelector(".notes-pair");
    const status = pair.querySelector('[role="status"]');
    const count = pair.querySelector("select");
    const equal = pair.querySelector('[data-pair="equal"]');
    const height = pair.querySelector('[data-pair="height"]');
    const split = pair.querySelector('[data-pair="split"]');
    const captions = panel.querySelector(".notes-captions");
    const captionField = captions.querySelector("textarea");
    const modes = captions.querySelectorAll("[data-caption-mode]");
    let activeCount = 0;
    const sync = () => {
      const { width, align } = layout(input.value);
      const row = currentRow(card);
      const { mode, text } = readCaption(row.length ? cardLayout(row[0]).caption : "");
      card.toggleAttribute("data-notes-shared", mode === "group");
      captions.hidden = row[0] !== card;
      if (!captions.hidden) {
        for (const button of modes) button.setAttribute("aria-pressed", button.dataset.captionMode === mode);
        captionField.hidden = mode !== "group";
        if (document.activeElement !== captionField && captionField.value !== text) captionField.value = text;
      }
      slider.max = number.max = String(row.length ? 101 - row.length : 100);
      if (slider.valueAsNumber !== Math.round(Number(width))) slider.value = width;
      if (document.activeElement !== number && number.value !== width) number.value = width;
      for (const button of buttons) {
        const active = String(button.dataset.align === (align === "middle" ? "center" : align));
        if (button.getAttribute("aria-pressed") !== active) button.setAttribute("aria-pressed", active);
      }
      for (const el of panel.querySelectorAll("button,input,select,textarea")) el.disabled = input.disabled || input.readOnly;
      const available = row.length && row[0] !== card ? [] : availableCards(card);
      pair.hidden = available.length < 2;
      if (pair.hidden) return;
      const limit = available.length;
      if (count.options.length !== limit - 1) {
        count.replaceChildren(...available.slice(1).map((_, i) => new Option((i + 2) + "장", String(i + 2))));
        activeCount = -1;
      }
      if (activeCount !== row.length) {
        activeCount = row.length;
        count.value = String(activeCount || 2);
      }
      count.hidden = limit === 2;
      const label = limit === 2 ? "다음 그림과 나란히" : "한 줄에 나란히";
      if (pair.firstElementChild.textContent !== label) pair.firstElementChild.textContent = label;
      const equalLabel = count.value === "2" ? "반반" : "같은 너비";
      if (equal.textContent !== equalLabel) equal.textContent = equalLabel;
      split.hidden = !row.length;
      const matches = widths => row.length === Number(count.value) &&
        row.every((item, i) => Number(cardLayout(item).width) === widths?.[i]);
      const even = matches(distribute(row.map(() => 1)));
      equal.setAttribute("aria-pressed", even);
      height.setAttribute("aria-pressed", !even && row.length > 0 && matches(matchedWidths(row)));
    };
    count.onchange = () => {
      status.textContent = "";
      sync();
    };
    function setCaption(mode) {
      if (input.disabled || input.readOnly || currentRow(card)[0] !== card) return;
      const { width, align } = layout(input.value);
      const text = captionField.value;
      const caption = mode === "individual" && !text ? "" : mode + ":" + encodeURIComponent(text);
      writeLayout(card, input, withCaption(width + "-" + align, caption));
    }
    for (const button of modes) button.onclick = () => {
      setCaption(button.dataset.captionMode);
      sync();
      if (!captionField.hidden) captionField.focus({ preventScroll: true });
    };
    captionField.oninput = event => {
      event.stopPropagation();
      if (!event.isComposing) setCaption("group");
    };
    captionField.addEventListener("compositionend", () => setCaption("group"));
    pair.onclick = async (event) => {
      const mode = event.target.dataset.pair;
      if (!mode) return;
      status.textContent = "";
      const old = currentRow(card);
      const size = mode === "split" ? 0 : Number(count.value);
      const needed = Math.max(size, old.length);
      const cards = availableCards(card).slice(0, needed);
      if (cards.length !== needed || needed < 2) return;
      const selected = cards.slice(0, size);
      const widths = mode === "height" ? matchedWidths(selected) : distribute(selected.map(() => 1));
      if (!widths) {
        status.textContent = "카드를 펼치고 그림이 모두 보이면 다시 눌러 주세요.";
        return;
      }
      if (!await applyLayouts(cards, [...widths.map(column), ...cards.slice(size).map(centered)])) {
        status.textContent = "이미지 카드를 모두 펼쳐 주세요.";
      }
    };
    function resize(width) {
      const row = currentRow(card);
      if (!row.length) {
        applyLayouts([card], [width + "-" + cardLayout(card).align]);
        return;
      }
      const weights = row.filter(c => c !== card).map(c => Number(cardLayout(c).width));
      const widths = distribute(weights, 10000 - Math.round(width * 100));
      widths.splice(row.indexOf(card), 0, width);
      applyLayouts(row, widths.map(column));
    }
    function separate(value) {
      const row = currentRow(card);
      if (!row.length) row.push(card);
      applyLayouts(row, row.map(c => c === card ? value : centered(c)));
    }
    slider.oninput = () => resize(slider.valueAsNumber);
    number.oninput = () => {
      if (number.value && number.validity.valid) resize(number.valueAsNumber);
    };
    number.onblur = () => { number.value = layout(input.value).width; };
    for (const button of buttons) button.onclick = () => {
      if (button.getAttribute("aria-pressed") !== "true") separate(cardLayout(card).width + "-" + button.dataset.align);
    };
    reset.onclick = () => separate(DEFAULT);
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
