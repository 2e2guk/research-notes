/* Colored emphasis uses Sveltia's public inline-component API.
   The palette opens BEFORE the native insertion command: Sveltia 5.3's
   onInsert(null) restores selected text without its bold formatting. */
(() => {
  "use strict";
  const CMS = window.CMS;
  const picker = window.CMSTextColorDialog;
  if (!CMS?.registerEditorComponent || !picker || window.CMSTextColorEditor) return;

  const LABEL = "글자색";
  const PATTERN = /<strong class="cms-color-text tex2jax_ignore" data-color="(?<color>auto|#[0-9a-fA-F]{6})"(?: style="color:#[0-9a-fA-F]{6}")?>(?<text>[^<\r\n]*)<\/strong>/;
  const PROTECTED = 'a,code,em,i,s,del,img,br,[data-component-name],mjx-container,[contenteditable="false"]';
  let lastSelection;
  let lastColor = "auto";
  let pendingInsert;
  let busy = false;

  function escapeHTML(text) {
    return String(text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function unescapeHTML(text) {
    const area = document.createElement("textarea");
    area.innerHTML = text;
    return area.value;
  }
  function validColor(color) {
    return color === "auto" || /^#[0-9a-f]{6}$/i.test(color);
  }
  function asElement(node) { return node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement; }

  function rememberSelection() {
    // Native Insert moves focus into a modal and temporarily collapses the
    // editor selection. Keep the range captured before that menu opened.
    if (Array.from(document.querySelectorAll('dialog[open] [role="menu"]')).some(menu => menu.getClientRects().length)) return;
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const start = asElement(range.startContainer);
    const end = asElement(range.endContainer);
    const editor = start?.closest('[data-lexical-editor="true"]');
    if (!editor || !editor.contains(end)) return;
    const fragment = range.cloneContents();
    const block = node => node?.closest("p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote");
    const protectedAncestor = node => {
      const ancestor = node?.closest(PROTECTED);
      return ancestor && ancestor !== editor && editor.contains(ancestor);
    };
    const text = selection.toString();
    lastSelection = {
      editor, range: range.cloneRange(), text,
      unsupported: !!fragment.querySelector(PROTECTED) || !!protectedAncestor(start) || !!protectedAncestor(end)
        || block(start) !== block(end) || /[\r\n]/.test(text),
    };
  }
  document.addEventListener("selectionchange", rememberSelection);
  document.addEventListener("pointerdown", rememberSelection, true);

  function nativeInsertButton(editor) {
    return editor.closest(".text-editor")?.querySelector('[role="toolbar"] button[aria-haspopup="menu"][data-label]:not([data-label=""])');
  }
  function colorMenuItem() {
    return Array.from(document.querySelectorAll('[role="menuitem"]')).find(node =>
      (node.getAttribute("data-label") === LABEL || node.textContent.trim() === LABEL || node.textContent.includes(LABEL))
      && node.getClientRects().length);
  }
  const frame = () => new Promise(requestAnimationFrame);

  function notice(editor, message) {
    const host = editor?.closest(".text-editor");
    if (!host) return;
    let status = host.querySelector(".cms-color-status");
    if (!status) {
      status = document.createElement("p");
      status.className = "cms-color-status";
      status.setAttribute("role", "status");
      host.append(status);
    }
    status.textContent = message;
  }

  async function chooseColor(editor) {
    if (busy) return;
    rememberSelection();
    const saved = lastSelection;
    const openMenu = nativeInsertButton(editor);
    if (openMenu?.getAttribute("aria-expanded") === "true") openMenu.click();
    if (!saved || saved.editor !== editor || !saved.text.trim()) {
      notice(editor, "색을 바꿀 글자를 먼저 선택해 주세요. 색이 있는 문구는 클릭해서 편집할 수 있어요.");
      return;
    }
    if (saved.unsupported) {
      notice(editor, "일반 글자나 굵은 글자만 선택해 주세요. 수식·링크·이미지·다른 서식이나 여러 문단을 함께 선택하면 색을 적용하지 않습니다.");
      return;
    }
    busy = true;
    notice(editor, "");
    try {
      // Close a native Insert menu before showing the palette. Its selected
      // content has not been changed, so cancel is a genuine no-op.
      const result = await picker.open({ text: saved.text, color: lastColor, editable: false });
      if (!result) return;
      if (!validColor(result.color) || !editor.isConnected || !saved.range.startContainer.isConnected || !saved.range.endContainer.isConnected) {
        notice(editor, "선택한 문구가 바뀌었어요. 글자를 다시 선택해 주세요.");
        return;
      }
      editor.focus({ preventScroll: true });
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(saved.range);
      await frame();
      if (selection.toString() !== saved.text) {
        notice(editor, "선택 영역을 확인할 수 없어 적용하지 않았어요. 다시 선택해 주세요.");
        return;
      }
      const button = nativeInsertButton(editor);
      if (!button || button.closest("[inert]") || button.getAttribute("aria-disabled") === "true") {
        notice(editor, "편집 도구를 사용할 수 없어요. 일반 문단을 클릭한 뒤 다시 시도해 주세요.");
        return;
      }
      pendingInsert = { color: result.color, text: saved.text, editor, used: false };
      if (button.getAttribute("aria-expanded") !== "true") button.click();
      await frame();
      const item = colorMenuItem();
      if (!item) {
        notice(editor, "글자색 기능을 불러오지 못했어요. 작성한 내용은 그대로 유지됩니다.");
        return;
      }
      // Sveltia closes/animates its menu before calling onInsert. Wait for
      // that callback instead of assuming it happens in the next frame.
      lastColor = result.color;
      const applied = new Promise(resolve => {
        const timeout = setTimeout(() => resolve(false), 3000);
        pendingInsert.complete = () => { clearTimeout(timeout); resolve(true); };
      });
      item.click();
      if (!await applied) notice(editor, "글자색을 적용하지 못했어요. 선택 영역을 다시 확인해 주세요.");
    } finally {
      pendingInsert = undefined;
      busy = false;
    }
  }

  // Also route the official Insert > 글자색 menu through the preflight palette.
  // The programmatic click after Apply passes through to Sveltia unchanged.
  function interceptMenu(event) {
    if (pendingInsert || (event.type === "keydown" && !["Enter", " "].includes(event.key))) return;
    const item = asElement(event.target)?.closest('[role="menuitem"]');
    if (!item || item !== colorMenuItem()) return;
    rememberSelection();
    event.preventDefault();
    event.stopImmediatePropagation();
    const editor = lastSelection?.editor || document.querySelector('[data-key-path="body"] [data-lexical-editor="true"]');
    if (!editor) return;
    chooseColor(editor);
  }
  document.addEventListener("click", interceptMenu, true);
  document.addEventListener("keydown", interceptMenu, true);

  CMS.registerEditorComponent({
    id: "text-color", label: LABEL, icon: "format_color_text", type: "inline",
    pattern: PATTERN, trigger: "<strong",
    fromInline: match => ({ color: match.groups.color.toLowerCase(), text: unescapeHTML(match.groups.text) }),
    toInline: ({ color = "auto", text = "" } = {}) => {
      const safe = validColor(color) ? color.toLowerCase() : "auto";
      const style = safe === "auto" ? "" : ` style="color:${safe}"`;
      return `<strong class="cms-color-text tex2jax_ignore" data-color="${safe}"${style}>${escapeHTML(text)}</strong>`;
    },
    toPreview: ({ text = "", color = "auto" } = {}) => {
      const strong = document.createElement("strong");
      strong.className = "cms-color-text tex2jax_ignore";
      strong.textContent = text;
      strong.title = "클릭해서 문구와 글자색 편집";
      if (validColor(color) && color !== "auto") strong.style.color = color;
      return strong;
    },
    // Insertion is synchronous and cannot cancel after Sveltia has consumed
    // the selection. Text comes from Sveltia's actual selection, not stale UI.
    onInsert: ({ selectedText }) => {
      const request = pendingInsert;
      if (request) { request.used = true; request.complete?.(); }
      return { text: selectedText || "강조할 문구", color: request?.color || lastColor };
    },
    onEdit: ({ data }) => picker.open({ text: data.text, color: data.color, editable: true }),
  });

  function addButtons() {
    document.querySelectorAll('[data-lexical-editor="true"]').forEach(editor => {
      const host = editor.closest(".text-editor");
      const toolbar = host?.querySelector('[role="toolbar"]');
      if (!toolbar || !nativeInsertButton(editor)) return;
      let button = host.querySelector(".cms-color-toolbar-button");
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "cms-color-toolbar-button";
        button.setAttribute("aria-label", "글자색 선택");
        button.setAttribute("aria-haspopup", "dialog");
        button.title = "글자를 선택하고 색상을 지정하세요";
        button.textContent = "A";
        button.addEventListener("pointerdown", event => { rememberSelection(); event.preventDefault(); });
        button.addEventListener("click", () => chooseColor(editor));
        const group = toolbar.querySelector('[role="group"]');
        if (group) group.append(button);
        else toolbar.append(button);
      }
      button.hidden = editor.getAttribute("aria-hidden") === "true";
      button.disabled = editor.getAttribute("aria-readonly") === "true" || editor.getAttribute("aria-disabled") === "true";
    });
  }
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; addButtons(); });
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-hidden", "aria-disabled", "aria-readonly"] });
  addButtons();
  window.CMSTextColorEditor = Object.freeze({ version: 1 });
})();
