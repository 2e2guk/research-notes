/* Format disposable preview surfaces; never scan or rewrite the editor's Markdown. */
(() => {
  "use strict";
  if (!window.marked || window.CMSMathPreview) return;

  const PREVIEW = "[data-rich-text-preview]";
  const MATH = "[data-cms-math]";
  const URL = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-mml-chtml.js";
  const INTEGRITY = "sha256-MASABpB4tYktI2Oitl4t+78w/lyA+D7b/s9GEP0JOGI=";
  const states = new WeakMap();
  const ownedSurfaces = new WeakSet();
  const ownedStates = new WeakMap();
  let loader;
  let failed = false;
  let scheduled = false;
  let queue = Promise.resolve();

  const escapeHTML = (text) => text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);

  function closingDelimiter(source, delimiter, from) {
    for (let index = source.indexOf(delimiter, from); index !== -1; index = source.indexOf(delimiter, index + delimiter.length)) {
      let slashes = 0;
      for (let n = index - 1; n >= 0 && source[n] === "\\"; n--) slashes++;
      if (slashes % 2 === 0) return index;
    }
    return -1;
  }

  // Protect TeX before Markdown interprets underscores, backslashes or angle brackets.
  // DOMPurify still sanitizes the surrounding HTML through Sveltia's normal pipeline.
  function renderToken(token) {
    const tag = token.display ? "div" : "span";
    const delimiter = token.display ? "$$" : "$";
    return `<${tag} class="cms-math-preview" data-cms-math="${escapeHTML(token.text)}" data-cms-math-display="${token.display}">${delimiter}${escapeHTML(token.text)}${delimiter}</${tag}>`;
  }

  window.marked.use({ extensions: [
    {
      name: "cmsBlockMath", level: "block",
      start: (source) => source.match(/^ {0,3}\$\$/m)?.index,
      tokenizer(source) {
        const opening = /^ {0,3}\$\$/.exec(source);
        if (!opening) return;
        const end = closingDelimiter(source, "$$", opening[0].length);
        if (end === -1) return;
        const tail = /^[ \t]*(?:\n|$)/.exec(source.slice(end + 2));
        if (!tail) return;
        return { type: "cmsBlockMath", raw: source.slice(0, end + 2 + tail[0].length), text: source.slice(opening[0].length, end).trim(), display: true };
      },
      renderer: renderToken,
    },
    {
      name: "cmsInlineMath", level: "inline",
      start: (source) => source.indexOf("$"),
      tokenizer(source) {
        if (!source.startsWith("$") || source.startsWith("$$") || /\s/.test(source[1] || " ")) return;
        const end = closingDelimiter(source, "$", 1);
        if (end < 2 || /\s/.test(source[end - 1]) || /\d/.test(source[end + 1] || "") || source.slice(1, end).includes("\n")) return;
        return { type: "cmsInlineMath", raw: source.slice(0, end + 1), text: source.slice(1, end), display: false };
      },
      renderer: renderToken,
    },
  ] });

  function loadMathJax() {
    if (loader) return loader;
    loader = new Promise((resolve, reject) => {
      if (window.MathJax?.tex2chtmlPromise) {
        Promise.resolve(window.MathJax.startup.promise).then(() => resolve(window.MathJax), reject);
        return;
      }
      // Disable automatic whole-document scanning: source/editor fields are off limits.
      window.MathJax = {
        startup: { typeset: false },
        loader: { load: ["ui/safe"] },
        tex: { tags: "none" },
        options: { enableMenu: false, safeOptions: { allow: { URLs: "none" } } },
      };
      const script = document.createElement("script");
      script.src = URL;
      script.integrity = INTEGRITY;
      script.crossOrigin = "anonymous";
      script.dataset.cmsMathLoader = "";
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (error) { script.remove(); reject(error); }
        else resolve(window.MathJax);
      };
      const timeout = setTimeout(() => finish(new Error("MathJax loading timed out")), 25000);
      script.onerror = () => finish(new Error("MathJax could not be loaded"));
      script.onload = () => Promise.resolve(window.MathJax?.startup?.promise).then(() => {
        finish(window.MathJax?.tex2chtmlPromise ? null : new Error("MathJax initialization failed"));
      }, finish);
      document.head.append(script);
    });
    return loader;
  }

  function removeNotices() {
    document.querySelectorAll(`${PREVIEW} .cms-math-notice`).forEach((node) => node.remove());
  }

  function showFailure() {
    document.querySelectorAll(PREVIEW).forEach((preview) => {
      if (!preview.querySelector(MATH) || preview.querySelector(".cms-math-notice")) return;
      const notice = document.createElement("div");
      notice.className = "cms-math-notice";
      notice.setAttribute("role", "status");
      notice.append("수식 미리보기를 불러오지 못했어요. 수식 원문은 그대로 유지됩니다. ");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "다시 시도";
      button.addEventListener("click", retry);
      notice.append(button);
      preview.append(notice);
    });
  }

  function eligible(node) {
    return node.isConnected && node.closest(PREVIEW) && !node.closest("[contenteditable],textarea,pre,code");
  }

  function render() {
    const pending = [...document.querySelectorAll(`${PREVIEW} ${MATH}`)].filter((node) => {
      if (!eligible(node)) return false;
      const previous = states.get(node);
      const source = node.getAttribute("data-cms-math");
      const display = node.getAttribute("data-cms-math-display") === "true";
      if (previous?.source === source && previous.display === display) return false;
      states.set(node, { source, display });
      return true;
    });
    if (!pending.length) return queue;
    if (failed) { pending.forEach((node) => states.delete(node)); showFailure(); return queue; }
    queue = queue.then(async () => {
      let mathjax;
      try { mathjax = await loadMathJax(); }
      catch (error) {
        failed = true;
        pending.forEach((node) => states.delete(node));
        showFailure();
        console.warn("CMS math preview:", error.message);
        return;
      }
      for (const node of pending) {
        const state = states.get(node);
        if (!state || !eligible(node)) continue;
        try {
          // Convert off-DOM, then replace this disposable preview placeholder only.
          // Unlike typeset(), conversion does not register detached previews in the MathItem list.
          const metrics = mathjax.getMetricsFor(node, state.display);
          const output = await mathjax.tex2chtmlPromise(state.source, { ...metrics, display: state.display });
          // String conversion does not install CHTML's layout/font CSS automatically.
          // Refresh after conversion so newly used glyphs and structures get styles too.
          // Keep the existing sheet connected: MathJax adds adaptive rules via CSSOM.
          const stylesheet = mathjax.chtmlStylesheet();
          if (!stylesheet.isConnected) document.head.append(stylesheet);
          if (eligible(node) && states.get(node) === state) {
            node.replaceChildren(output);
            node.dataset.cmsMathStatus = "ready";
          }
        } catch (error) {
          // A malformed equation must not interrupt the other equations or the editor.
          node.dataset.cmsMathStatus = "error";
          node.title = "수식 문법을 확인해 주세요.";
          console.warn("CMS math preview:", error.message);
        }
      }
    });
    return queue;
  }

  function retry() {
    // A secondary MathJax component can fail after the main script has loaded.
    // Do not reuse that rejected startup promise when the user retries.
    if (failed) {
      document.querySelectorAll("script[data-cms-math-loader]").forEach((script) => script.remove());
      delete window.MathJax;
    }
    failed = false;
    loader = undefined;
    removeNotices();
    return render();
  }

  // Editor components may explicitly create a disposable surface. This is separate
  // from the preview observer: no arbitrary contenteditable subtree is scanned.
  function createSurface() {
    const node = document.createElement("span");
    node.className = "cms-math-preview cms-math-owned";
    ownedSurfaces.add(node);
    return node;
  }

  function typesetOwned(node, source, display = false) {
    if (!ownedSurfaces.has(node)) return Promise.reject(new Error("Unknown math surface"));
    source = String(source ?? "");
    const state = { source, display: Boolean(display) };
    ownedStates.set(node, state);
    node.dataset.cmsMathDisplay = String(state.display);
    node.dataset.cmsMathStatus = "loading";
    node.textContent = source;
    const task = queue.then(async () => {
      if (!node.isConnected || ownedStates.get(node) !== state) return { status: "stale" };
      if (!source.trim()) {
        node.dataset.cmsMathStatus = "empty";
        return { status: "empty" };
      }
      let mathjax;
      try {
        if (failed) throw new Error("MathJax is unavailable");
        mathjax = await loadMathJax();
      } catch (error) {
        failed = true;
        if (ownedStates.get(node) === state) node.dataset.cmsMathStatus = "unavailable";
        return { status: "unavailable", error: error.message };
      }
      if (!node.isConnected || ownedStates.get(node) !== state) return { status: "stale" };
      try {
        const metrics = mathjax.getMetricsFor(node, state.display);
        const output = await mathjax.tex2chtmlPromise(source, { ...metrics, display: state.display });
        const stylesheet = mathjax.chtmlStylesheet();
        if (!stylesheet.isConnected) document.head.append(stylesheet);
        if (!node.isConnected || ownedStates.get(node) !== state) return { status: "stale" };
        const error = output.querySelector("[data-mjx-error],mjx-merror");
        node.replaceChildren(output);
        node.dataset.cmsMathStatus = error ? "error" : "ready";
        return { status: error ? "error" : "ready", error: error?.getAttribute("data-mjx-error") || error?.textContent };
      } catch (error) {
        if (ownedStates.get(node) === state) node.dataset.cmsMathStatus = "error";
        return { status: "error", error: error.message };
      }
    });
    queue = task.then(() => undefined, () => undefined);
    return task;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; render(); });
  }

  const observer = new MutationObserver((records) => {
    if (records.some((record) => {
      const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      // MathJax's own work inside a placeholder must not schedule another conversion.
      if (target?.closest(`${MATH},.cms-math-notice`)) return false;
      return [...record.addedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE && (
        node.matches(`${PREVIEW},${MATH}`) || node.querySelector(`${PREVIEW},${MATH}`)
      ));
    })) schedule();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("online", () => { if (failed) retry(); });
  window.CMSMathPreview = Object.freeze({ render, retry, createSurface, typesetOwned });
  schedule();
})();
