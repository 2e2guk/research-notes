/* A standalone, non-mutating color picker. The caller owns editor updates. */
(() => {
  "use strict";
  if (window.CMSTextColorDialog) return;

  const palette = [
    ["auto", "기본 초록색"],
    ["#2b8a57", "초록"],
    ["#3b82f6", "파랑"],
    ["#9462e8", "보라"],
    ["#c77600", "주황"],
    ["#d94848", "빨강"],
    ["#6b7280", "회색"],
  ];
  let active;
  let serial = 0;
  const normalize = (value) => {
    const text = String(value ?? "").trim();
    return /^#?[\da-f]{6}$/i.test(text) ? `#${text.replace(/^#/, "").toLowerCase()}` : null;
  };
  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function luminance(hex) {
    const channels = hex.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255)
      .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  function contrast(foreground, background) {
    const a = luminance(foreground), b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  function open({ text = "", color = "auto", editable = false } = {}) {
    if (active) return Promise.resolve(null);
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const id = `cms-text-color-${++serial}`;
      const dialog = node("dialog", "cms-text-color-dialog");
      dialog.setAttribute("aria-labelledby", `${id}-title`);
      const title = node("h2", "", "글자색 선택");
      title.id = `${id}-title`;
      const help = node("p", "cms-text-color-help", "색이 지정된 문구는 클릭해서 편집할 수 있어요. 기본 초록색은 화면 테마에 맞춰 자동으로 바뀝니다.");
      const label = node("label", "cms-text-color-label", editable ? "문구" : "선택한 문구");
      label.htmlFor = `${id}-text`;
      const input = node("textarea", "cms-text-color-text");
      input.id = `${id}-text`;
      input.rows = 2;
      input.value = String(text);
      input.readOnly = !editable;
      input.spellcheck = false;
      const choices = node("div", "cms-text-color-palette");
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", "추천 글자색");
      const buttons = [];
      let selected = color === "auto" ? "auto" : normalize(color);
      let lastValid = selected || "auto";
      const custom = node("div", "cms-text-color-custom");
      const colorLabel = node("label", "cms-text-color-label", "직접 고르기");
      colorLabel.htmlFor = `${id}-picker`;
      const picker = node("input", "cms-text-color-picker");
      picker.id = `${id}-picker`;
      picker.type = "color";
      picker.value = selected && selected !== "auto" ? selected : "#17623f";
      const hexLabel = node("label", "cms-text-color-label", "HEX 색상 코드");
      hexLabel.htmlFor = `${id}-hex`;
      const hex = node("input", "cms-text-color-hex");
      hex.id = `${id}-hex`;
      hex.type = "text";
      hex.autocomplete = "off";
      hex.spellcheck = false;
      hex.maxLength = 7;
      hex.placeholder = "#3b82f6";
      hex.value = selected === "auto" ? "" : selected || String(color);
      const pickerGroup = node("div", "cms-text-color-control");
      pickerGroup.append(colorLabel, picker);
      const hexGroup = node("div", "cms-text-color-control");
      hexGroup.append(hexLabel, hex);
      custom.append(pickerGroup, hexGroup);
      const previewTitle = node("p", "cms-text-color-label", "밝은 화면 · 어두운 화면 미리보기");
      const previews = node("div", "cms-text-color-previews");
      const light = node("div", "cms-text-color-sample cms-text-color-sample-light");
      const dark = node("div", "cms-text-color-sample cms-text-color-sample-dark");
      const lightText = node("strong"), darkText = node("strong");
      light.append(lightText); dark.append(darkText); previews.append(light, dark);
      const feedback = node("p", "cms-text-color-feedback");
      feedback.setAttribute("role", "status");
      const validation = node("p", "cms-text-color-validation");
      validation.setAttribute("role", "alert");
      validation.id = `${id}-validation`;
      hex.setAttribute("aria-describedby", validation.id);
      const keys = node("p", "cms-text-color-help", "⌘/Ctrl + Enter로 적용 · Esc로 취소");
      const actions = node("div", "cms-text-color-actions");
      const cancel = node("button", "", "취소");
      cancel.type = "button";
      cancel.dataset.colorCancel = "";
      const apply = node("button", "cms-text-color-primary", "적용");
      apply.type = "button";
      apply.dataset.colorApply = "";
      actions.append(cancel, apply);

      function paint() {
        if (selected) lastValid = selected;
        for (const [value, button] of buttons) button.setAttribute("aria-pressed", String(selected === value));
        const sample = input.value || "강조할 문구의 색상을 확인해 보세요.";
        lightText.textContent = sample;
        darkText.textContent = sample;
        const lightColor = lastValid === "auto" ? "#17623f" : lastValid;
        const darkColor = lastValid === "auto" ? "#81d4aa" : lastValid;
        lightText.style.color = lightColor;
        darkText.style.color = darkColor;
        const lightRatio = contrast(lightColor, "#ffffff"), darkRatio = contrast(darkColor, "#1c1c1d");
        feedback.textContent = selected === "auto"
          ? "기본 초록색은 밝은 화면과 어두운 화면에 맞는 색을 각각 사용합니다."
          : `배경과의 대비: 밝은 화면 ${lightRatio.toFixed(1)}:1 · 어두운 화면 ${darkRatio.toFixed(1)}:1.${Math.min(lightRatio, darkRatio) < 4.5 ? " 일부 화면에서는 글자가 흐리게 보일 수 있어요." : ""}`;
        hex.setAttribute("aria-invalid", String(selected === null));
      }
      for (const [value, name] of palette) {
        const button = node("button", "cms-text-color-choice");
        button.type = "button";
        button.setAttribute("aria-label", name);
        button.title = value === "auto" ? "테마에 따라 바뀌는 기본 초록색" : `${name} ${value}`;
        const swatch = node("span", "cms-text-color-swatch");
        swatch.setAttribute("aria-hidden", "true");
        swatch.style.background = value === "auto" ? "linear-gradient(135deg, #17623f 50%, #81d4aa 50%)" : value;
        button.append(swatch, node("span", "", name));
        button.addEventListener("click", () => {
          selected = value;
          hex.value = value === "auto" ? "" : value;
          if (value !== "auto") picker.value = value;
          validation.textContent = "";
          paint();
        });
        choices.append(button);
        buttons.push([value, button]);
      }
      picker.addEventListener("input", () => {
        selected = normalize(picker.value);
        hex.value = selected || "";
        validation.textContent = "";
        paint();
      });
      hex.addEventListener("input", () => {
        selected = normalize(hex.value);
        if (selected) picker.value = selected;
        validation.textContent = selected ? "" : "색상 코드를 여섯 자리로 입력해 주세요. 예: #3b82f6";
        paint();
      });
      input.addEventListener("input", () => { validation.textContent = ""; paint(); });
      let settled = false;
      function finish(value) {
        if (settled) return;
        settled = true;
        active = undefined;
        if (dialog.open) dialog.close();
        dialog.remove();
        if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
        resolve(value);
      }
      function submit() {
        if (!input.value.trim()) { validation.textContent = "문구를 입력해 주세요."; input.focus(); return; }
        if (/[\r\n]/.test(input.value)) { validation.textContent = "한 문단 안의 문구만 선택하거나 입력해 주세요."; input.focus(); return; }
        if (!selected) { validation.textContent = "유효한 여섯 자리 색상 코드를 입력해 주세요. 예: #3b82f6"; hex.focus(); return; }
        finish({ text: input.value, color: selected });
      }
      cancel.addEventListener("click", () => finish(null));
      apply.addEventListener("click", submit);
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); finish(null); });
      dialog.addEventListener("close", () => finish(null));
      dialog.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); submit(); }
        event.stopPropagation();
      });
      dialog.append(title, help, label, input, choices, custom, previewTitle, previews, feedback, validation, keys, actions);
      document.body.append(dialog);
      active = dialog;
      paint();
      dialog.showModal();
      if (editable) input.focus();
      else (buttons.find(([value]) => value === selected)?.[1] || hex).focus();
    });
  }
  window.CMSTextColorDialog = Object.freeze({ version: 1, open });
})();
