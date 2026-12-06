/* Progressively enhance the server-rendered list; without JS all posts remain readable. */
(() => {
  "use strict";

  document.querySelectorAll("[data-reading-catalog]").forEach((catalog) => {
    const controls = catalog.querySelector("[data-catalog-controls]");
    const search = catalog.querySelector("[data-catalog-search]");
    const buttons = Array.from(catalog.querySelectorAll("[data-filter-tag]"));
    const counter = catalog.querySelector("[data-catalog-count]");
    const empty = catalog.querySelector("[data-catalog-empty]");
    const fallback = catalog.querySelector("[data-catalog-fallback]");
    const reset = catalog.querySelector("[data-catalog-reset]");
    const normalize = (value) => value.normalize("NFC").trim().toLocaleLowerCase();
    const posts = Array.from(catalog.querySelectorAll("[data-catalog-post]")).map((element) => ({
      element,
      title: normalize(element.dataset.postTitle || ""),
      tags: JSON.parse(element.dataset.postTags || "[]"),
    }));
    const allowedTags = new Set(buttons.map((button) => button.dataset.filterTag));
    let selectedTag = "";

    const render = () => {
      const query = normalize(search.value);
      let visibleCount = 0;
      posts.forEach((post) => {
        const visible = (!selectedTag || post.tags.includes(selectedTag)) && (!query || post.title.includes(query));
        post.element.hidden = !visible;
        if (visible) visibleCount += 1;
      });
      buttons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.filterTag === selectedTag));
      });
      counter.textContent = selectedTag || query ? `전체 ${posts.length}편 중 ${visibleCount}편` : `전체 ${posts.length}편`;
      if (empty) empty.hidden = visibleCount > 0;
    };

    const writeUrl = (method) => {
      const url = new URL(window.location.href);
      if (selectedTag) url.searchParams.set("tag", selectedTag);
      else url.searchParams.delete("tag");
      const query = search.value.trim();
      if (query) url.searchParams.set("q", query);
      else url.searchParams.delete("q");
      if (url.href !== window.location.href) window.history[method](null, "", url);
    };

    const readUrl = () => {
      const params = new URL(window.location.href).searchParams;
      const tag = params.get("tag") || "";
      selectedTag = allowedTags.has(tag) ? tag : "";
      search.value = params.get("q") || "";
      render();
    };

    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        selectedTag = button.dataset.filterTag;
        render();
        writeUrl("pushState");
      });
    });
    search.addEventListener("input", () => {
      render();
      writeUrl("replaceState");
    });
    if (reset) {
      reset.addEventListener("click", () => {
        selectedTag = "";
        search.value = "";
        render();
        writeUrl("pushState");
        buttons[0].focus();
      });
    }
    window.addEventListener("popstate", readUrl);
    readUrl();
    controls.hidden = false;
    fallback.hidden = true;
  });
})();
