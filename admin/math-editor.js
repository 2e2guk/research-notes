/* Sveltia's public component API owns the document and undo history.
   Only these components' disposable preview surfaces are typeset by MathJax. */
(() => {
  "use strict";
  const CMS = window.CMS;
  const math = window.CMSMathPreview;
  if (!CMS?.registerEditorComponent || !math || window.CMSMathEditor) return;

  // An odd backslash run escapes a dollar; an even run does not.
  const INLINE = /(?<!\$)(?<!(?<!\\)(?:\\\\)*\\)\$(?![\s$])(?<tex>(?:\\[^\n]|[^\\$\n])+?)(?<!\s)\$(?![\d$])/;
  const BLOCK = /^ {0,3}\$\$(?<tex>(?:\\[^\r]|[^\\])*?)\$\$[ \t]*(?=\n|$)/m;
  const BLOCK_DELIMITER = /(?<!(?<!\\)(?:\\\\)*\\)\$\$/;
  const examples = [
    ["아래첨자", "a_t"],
    ["분수", "\\frac{a}{b}"],
    ["그리스 문자", "\\Delta x"],
    ["벡터", "[\\Delta x,\\Delta y,\\Delta z]"],
    ["행렬", "\\begin{bmatrix}a & b \\\\ c & d\\end{bmatrix}"],
  ];

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function insertExample(input, tex) {
    input.setRangeText(tex, input.selectionStart, input.selectionEnd, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }

  // Used in both the inline dialog and the native block dialog's custom field.
  // The caller receives TeX only. Delimiters are supplied by the component.
  function createInput({ value, display, id, onChange }) {
    const root = element("div", "cms-math-field");
    const input = element("textarea", "cms-math-input");
    input.id = id;
    input.value = value;
    input.rows = display ? 5 : 3;
    input.spellcheck = false;
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.setAttribute("aria-label", "LaTeX 수식");
    const description = element("p", "cms-math-help", "수식만 입력해 주세요. 앞뒤의 $ 표시는 자동으로 붙습니다.");
    description.id = `${id}-help`;
    input.setAttribute("aria-describedby", description.id);
    const sampleBar = element("div", "cms-math-examples");
    sampleBar.setAttribute("aria-label", "수식 예시 삽입");
    for (const [name, tex] of examples) {
      const button = element("button", "", name);
      button.type = "button";
      button.title = tex;
      button.addEventListener("click", () => insertExample(input, tex));
      sampleBar.append(button);
    }
    const heading = element("p", "cms-math-preview-label", "미리보기");
    const live = element("div", "cms-math-live");
    const surface = math.createSurface();
    live.append(surface);
    const status = element("p", "cms-math-status");
    status.setAttribute("role", "status");
    const retry = element("button", "cms-math-retry", "미리보기 다시 시도");
    retry.type = "button";
    retry.hidden = true;
    root.append(description, input, sampleBar, heading, live, status, retry);
    let timer;
    let revision = 0;
    let disposed = false;
    const paint = async () => {
      const current = ++revision;
      const tex = input.value;
      status.textContent = tex.trim() ? "미리보기를 준비하고 있어요…" : "위에 수식을 입력해 주세요.";
      retry.hidden = true;
      const result = await math.typesetOwned(surface, tex, display);
      if (disposed || current !== revision) return;
      if (result.status === "unavailable") {
        status.textContent = "미리보기를 불러오지 못했어요. 입력한 수식은 그대로 유지됩니다.";
        retry.hidden = false;
      } else if (result.status === "error") {
        status.textContent = "수식 문법을 확인해 주세요. 원문은 그대로 적용할 수 있어요.";
      } else if (result.status === "ready") status.textContent = "";
    };
    input.addEventListener("input", () => {
      revision++;
      onChange(input.value);
      clearTimeout(timer);
      timer = setTimeout(paint, 180);
    });
    retry.addEventListener("click", async () => { await math.retry(); paint(); });
    const frame = requestAnimationFrame(paint);
    return {
      root, input,
      dispose() { disposed = true; revision++; clearTimeout(timer); cancelAnimationFrame(frame); },
    };
  }

  let dialogSerial = 0;
  let activeDialog;
  function editInline(value = "", inserting = false) {
    if (activeDialog) return Promise.resolve(null);
    return new Promise((resolve) => {
      const previouslyFocused = document.activeElement;
      const dialog = element("dialog", "cms-math-dialog");
      const title = element("h2", "", inserting ? "인라인 수식 삽입" : "인라인 수식 편집");
      title.id = `cms-math-title-${++dialogSerial}`;
      dialog.setAttribute("aria-labelledby", title.id);
      const editor = createInput({ value, display: false, id: `cms-math-input-${dialogSerial}`, onChange: () => {} });
      const notice = element("p", "cms-math-validation");
      notice.setAttribute("role", "alert");
      const keys = element("p", "cms-math-help", "⌘/Ctrl + Enter로 적용 · Esc로 취소");
      const footer = element("div", "cms-math-actions");
      const cancel = element("button", "", "취소");
      cancel.type = "button";
      cancel.dataset.mathCancel = "";
      const apply = element("button", "cms-math-primary", "적용");
      apply.type = "button";
      apply.dataset.mathApply = "";
      footer.append(cancel, apply);
      dialog.append(title, editor.root, notice, keys, footer);
      let settled = false;
      const finish = (data) => {
        if (settled) return;
        settled = true;
        editor.dispose();
        activeDialog = undefined;
        if (dialog.open) dialog.close();
        dialog.remove();
        if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
        resolve(data);
      };
      const submit = () => {
        const tex = editor.input.value.trim();
        if (!tex) { notice.textContent = "수식을 입력해 주세요."; editor.input.focus(); return; }
        if (/[\r\n]/.test(tex)) { notice.textContent = "여러 줄 수식은 ‘블록 수식’으로 삽입해 주세요."; return; }
        const serialized = `$${tex}$`;
        if (INLINE.exec(serialized)?.[0] !== serialized) {
          notice.textContent = "앞뒤의 $를 빼고 수식만 입력해 주세요. 달러 기호 자체는 \\$로 적습니다.";
          return;
        }
        finish({ tex });
      };
      apply.addEventListener("click", submit);
      cancel.addEventListener("click", () => finish(null));
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); finish(null); });
      dialog.addEventListener("close", () => finish(null));
      dialog.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); submit(); }
        // Keep editing shortcuts out of the rich-text editor underneath the dialog.
        event.stopPropagation();
      });
      document.body.append(dialog);
      activeDialog = dialog;
      dialog.showModal();
      editor.input.focus();
      editor.input.setSelectionRange(editor.input.value.length, editor.input.value.length);
    });
  }

  function equationPreview({ tex = "" } = {}, display = false) {
    const wrapper = element(display ? "div" : "span", `cms-math-equation${display ? " cms-math-equation-block" : ""}`);
    wrapper.title = "클릭해서 수식 편집";
    const surface = math.createSurface();
    surface.textContent = tex || "수식";
    wrapper.append(surface);
    const frame = requestAnimationFrame(() => math.typesetOwned(surface, tex, display));
    wrapper.addEventListener("Unmount", () => cancelAnimationFrame(frame), { once: true });
    return wrapper;
  }

  function keepBlockCaretAfterApply(host) {
    const dialog = host.closest("dialog");
    const keyPath = host.closest("[data-key-path]")?.dataset.keyPath;
    if (!dialog || !keyPath?.endsWith(":tex")) return () => {};
    const prefix = keyPath.slice(0, -"tex".length);
    const block = Array.from(document.querySelectorAll('[data-component-name="x-math-block"]'))
      .find(node => node.dataset.keyPathPrefix === prefix);
    const root = block?.closest('[data-lexical-editor="true"]');
    if (!root) return () => {};
    let applying = false;
    let caret;
    const restoreRange = () => {
      if (!caret?.startContainer.isConnected || !root.isConnected) return false;
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(caret);
      return true;
    };
    const prepareRange = () => {
      if (!applying || !block.isConnected) return;
      caret = document.createRange();
      // Native block insertion already creates the following paragraph. An
      // existing block can also be last, so keep that case at its boundary.
      let next = block.nextElementSibling;
      while (next?.hasAttribute("data-lexical-decorator-boundary")) next = next.nextElementSibling;
      if (next && next.getAttribute("contenteditable") !== "false") caret.selectNodeContents(next);
      else caret.setStartAfter(block);
      caret.collapse(true);
      restoreRange();
    };
    const rememberAction = (event) => {
      const button = event.target.closest?.("button");
      if (button && dialog.contains(button)) applying = button.classList.contains("primary");
    };
    const cancel = () => { applying = false; caret = undefined; };
    const beforeClose = (event) => {
      if (event.newState === "closed") prepareRange();
    };
    const afterClose = () => {
      if (!applying) return;
      // Closing confirms native validation succeeded. Set the browser range
      // before focus: focusing an editor with the dialog's range otherwise
      // makes Sveltia select its first paragraph. This also claims focus before
      // the native dialog's deferred opener restoration, without moving scroll.
      if (!caret) prepareRange();
      if (restoreRange()) {
        root.focus({ preventScroll: true });
        restoreRange();
      }
      cancel();
    };
    dialog.addEventListener("click", rememberAction, true);
    dialog.addEventListener("cancel", cancel);
    dialog.addEventListener("beforetoggle", beforeClose);
    dialog.addEventListener("close", afterClose);
    return () => {
      dialog.removeEventListener("click", rememberAction, true);
      dialog.removeEventListener("cancel", cancel);
      dialog.removeEventListener("beforetoggle", beforeClose);
      dialog.removeEventListener("close", afterClose);
    };
  }

  // A multiline component uses Sveltia's native dialog. Its draft buffering,
  // cancellation, new-node removal and undo handling stay with the CMS.
  const React = CMS.React;
  function MathSourceField({ value, onChange, forID, ref }) {
    const host = React.useRef(null);
    const change = React.useRef(onChange);
    change.current = onChange;
    React.useImperativeHandle(ref, () => ({
      isValid(candidate) {
        const tex = String(candidate ?? "");
        if (!tex.trim()) return { error: { message: "수식을 입력해 주세요." } };
        if (BLOCK_DELIMITER.test(tex)) return { error: { message: "앞뒤의 $$를 빼고 수식만 입력해 주세요." } };
        return true;
      },
    }), []);
    React.useEffect(() => {
      const editor = createInput({
        value: String(value ?? "").trim(), display: true, id: forID,
        onChange: (tex) => change.current(`\n${tex}\n`),
      });
      host.current.replaceChildren(editor.root);
      const releaseCaret = keepBlockCaretAfterApply(host.current);
      return () => { releaseCaret(); editor.dispose(); host.current?.replaceChildren(); };
      // Native dialog remounts this control for each editing session. Do not reset
      // textarea selection on every controlled-value update while typing.
    }, [forID]);
    return React.createElement("div", { ref: host, className: "cms-math-block-field" });
  }
  CMS.registerFieldType("cms-math-source", MathSourceField);

  CMS.registerEditorComponent({
    id: "math-inline", label: "인라인 수식", icon: "functions", type: "inline",
    pattern: INLINE, trigger: "$",
    fromInline: (match) => ({ tex: match.groups.tex }),
    toInline: ({ tex = "x^2" } = {}) => `$${tex}$`,
    toPreview: (data) => equationPreview(data, false),
    onInsert: ({ selectedText }) => editInline(selectedText || "", true),
    onEdit: ({ data }) => editInline(data.tex || "", false),
  });
  CMS.registerEditorComponent({
    id: "math-block", label: "블록 수식", icon: "function", trigger: "button", mode: "dialog",
    summary: "{{tex}}",
    fields: [{ name: "tex", label: "LaTeX 수식", widget: "cms-math-source", required: false }],
    pattern: BLOCK,
    fromBlock: (match) => ({ tex: match.groups.tex }),
    toBlock: ({ tex = "\nx^2\n" } = {}) => `$$${tex}$$`,
    toPreview: (data) => equationPreview(data, true),
  });
  window.CMSMathEditor = Object.freeze({ version: 2 });
})();
