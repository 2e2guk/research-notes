/* Only read the public build report. Editing or saving never needs this file. */
(() => {
  const limit = 1_000_000_000;
  const reportURL = new URL("./storage.json", document.currentScript.src);
  const button = document.createElement("button");
  if (!("popoverTargetElement" in button)) return;
  button.type = "button";
  button.className = "notes-storage-button";
  button.title = "블로그 저장 공간";
  button.innerHTML = '<span>저장 공간</span><b>…</b>';
  const readout = button.querySelector("b");
  const panel = document.createElement("section");
  panel.id = "notes-storage";
  panel.popover = "auto";
  panel.setAttribute("aria-label", "블로그 저장 공간");
  panel.innerHTML = `
    <h3>블로그 저장 공간</h3>
    <div data-summary hidden>
      <div class="storage-total"><strong></strong> / 1 GB</div>
      <progress aria-label="배포 용량 사용률" max="1000000000"></progress>
      <dl>
        <div><dt>남은 공간</dt><dd data-remaining></dd></div>
        <div><dt>전체 이미지</dt><dd data-images></dd></div>
        <div data-article><dt>이 글의 이미지</dt><dd data-current></dd></div>
      </dl>
      <p data-time></p>
    </div>
    <p role="status"></p>
    <p data-png hidden></p>`;
  document.body.append(panel);
  button.popoverTargetElement = panel;
  const field = selector => panel.querySelector(selector);
  const status = field('[role="status"]');
  const size = bytes => bytes && bytes < 1_000_000
    ? `${(bytes / 1000).toFixed(1)} KB`
    : `${(bytes / 1_000_000).toFixed(2)} MB`;
  const images = (count, bytes) => `${count}장 · ${size(bytes)}`;
  let report, loading = false;

  function render() {
    field("[data-summary]").hidden = !report;
    const percent = report ? `${(100 * report.bytes / limit).toFixed(1)}%` : loading ? "…" : "—";
    readout.textContent = percent;
    button.setAttribute("aria-label", `블로그 저장 공간 ${percent}`);
    if (!report) {
      status.textContent = loading ? "배포 용량을 확인하고 있어요." : "배포 정보를 불러오지 못했어요. 온라인에서 다시 열어 주세요.";
      return;
    }
    field("strong").textContent = size(report.bytes);
    field("progress").value = report.bytes;
    field("[data-remaining]").textContent = size(Math.max(0, limit - report.bytes));
    field("[data-images]").textContent = images(report.images, report.imageBytes);
    field("[data-article]").hidden = !button.closest("[data-entry-draft-root]");
    const path = location.hash.split(/[?#]/).find(part => part.includes("/entries/")) || "";
    const slug = path.split(/\/|%2f/i).filter(Boolean).pop();
    const post = Object.hasOwn(report.posts, slug) && report.posts[slug];
    field("[data-current]").textContent = post ? images(post.images, post.bytes) : "배포된 이미지 없음";
    const time = new Date(report.builtAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
    field("[data-time]").textContent = `${time} 빌드 기준`;
    status.textContent = "저장한 변경 사항은 블로그 배포가 끝나면 반영돼요.";
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    render();
    try {
      const response = await fetch(reportURL, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (![data.bytes, data.images, data.imageBytes].every(Number.isFinite) || !data.posts ||
          !Number.isFinite(Date.parse(data.builtAt))) throw new Error();
      report = data;
    } catch {
      report = undefined;
    } finally {
      loading = false;
      render();
    }
  }

  function position() {
    const bounds = button.getBoundingClientRect();
    panel.style.top = `${bounds.bottom + 6}px`;
    panel.style.right = `clamp(10px, ${innerWidth - bounds.right}px, 100vw - 21rem - 10px)`;
  }
  panel.addEventListener("beforetoggle", event => {
    if (event.newState === "open") { position(); refresh(); }
  });
  window.addEventListener("resize", () => {
    if (panel.matches(":popover-open")) position();
  });
  // Do not pass the popover's Escape on to the editor's cancel command.
  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && panel.matches(":popover-open")) {
      event.stopImmediatePropagation();
      event.preventDefault();
      panel.hidePopover();
    }
  }, true);
  window.addEventListener("notes:png", ({ detail: { before, after } }) => {
    const recent = field("[data-png]");
    recent.hidden = false;
    recent.textContent = after < before
      ? `최근 PNG 무손실 압축 · ${size(before)} → ${size(after)}`
      : `최근 PNG 원본 유지 · ${size(before)}`;
  });

  // Sveltia replaces the toolbar as the user moves between the list and editor.
  function mount() {
    const save = document.querySelector("[data-entry-draft-root] > .toolbar.primary .save-progress");
    if (save) {
      if (button.nextSibling === save) return;
      save.before(button);
    } else {
      const list = document.querySelector("#collection-container > .toolbar.primary > .inner");
      const anchor = list?.querySelector(".description") || list?.querySelector("h2");
      if (!anchor || button.previousSibling === anchor) return;
      anchor.after(button);
    }
    if (!report) refresh();
  }
  new MutationObserver(mount).observe(document.body, { subtree: true, childList: true });
  mount();
})();
