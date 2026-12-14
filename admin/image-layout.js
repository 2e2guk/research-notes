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

  const selector = '[data-component-name="linked-image"] [data-key-path$=":notesLayout"]';
  const controls = new WeakMap();
  function attach(field, input) {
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
      <button class="notes-reset" type="button" title="본문 너비 100%, 가운데 정렬">초기화</button>`;
    const slider = panel.querySelector('[type="range"]');
    const number = panel.querySelector('[type="number"]');
    const buttons = panel.querySelectorAll("[data-align]");
    const reset = panel.querySelector(".notes-reset");
    const sync = () => {
      const { width, align } = layout(input.value);
      if (slider.value !== width) slider.value = width;
      if (document.activeElement !== number && number.value !== width) number.value = width;
      for (const button of buttons) {
        const active = String(button.dataset.align === align);
        if (button.getAttribute("aria-pressed") !== active) button.setAttribute("aria-pressed", active);
      }
      for (const el of panel.querySelectorAll("button,input")) el.disabled = input.disabled || input.readOnly;
    };
    function set(width, align) {
      const value = width + "-" + align;
      if (input.disabled || input.readOnly || !layoutPattern.test(value)) return;
      // Update the native Sveltia field, never the Lexical contenteditable.
      input.value = value === DEFAULT ? "" : value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      sync();
    }
    slider.oninput = () => set(slider.value, layout(input.value).align);
    number.oninput = () => {
      if (number.value && number.validity.valid) set(number.valueAsNumber, layout(input.value).align);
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
      for (const field of document.querySelectorAll(selector)) {
        const input = field.querySelector('input[type="text"]');
        if (!input) continue;
        if (controls.has(input)) controls.get(input)();
        else attach(field, input);
      }
    });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("keyup", schedule);
  schedule();
})();
