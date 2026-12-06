/* The theme's article TOC only selects h2/h3. Keep its general runtime intact
 * and build this navigation from the rendered article, without editing it. */
(() => {
  const content = document.getElementById("markdown-content");
  const sidebar = document.getElementById("toc-sidebar");
  if (!content || !sidebar || !content.closest(".post")) return;

  // This deferred script precedes common.js's DOMContentLoaded handler. Giving
  // the owned navigation a separate ID prevents the theme from replacing it or
  // assigning new IDs to article headings.
  sidebar.id = "article-toc-sidebar";
  sidebar.className = "article-toc-sidebar";
  sidebar.setAttribute("aria-label", "이 글의 목차");

  const contentColumn = content.closest(".col-sm-9");
  const sidebarColumn = sidebar.closest(".col-sm-3");
  contentColumn?.classList.add("article-content-column");
  sidebarColumn?.classList.add("article-toc-column");

  const headings = Array.from(content.querySelectorAll("h2, h3, h4, h5, h6"))
    .filter((heading) => !heading.closest("[data-toc-skip]"));

  if (!headings.length) {
    if (sidebarColumn) sidebarColumn.hidden = true;
    contentColumn?.classList.add("article-content-without-toc");
    return;
  }

  const targets = new Map();
  const makeList = () => {
    const root = document.createElement("ul");
    root.className = "article-toc-list";
    const stack = [{ level: 1, list: root, item: null }];

    headings.forEach((heading) => {
      const level = Number(heading.tagName.slice(1));
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
      const parent = stack[stack.length - 1];
      let list = parent.list;

      // Nest beneath the nearest preceding, shallower heading. Missing heading
      // levels do not create empty list items (for example h3 directly to h5).
      if (parent.item) {
        list = parent.childList;
        if (!list) {
          list = document.createElement("ul");
          list.className = "article-toc-list";
          parent.item.appendChild(list);
          parent.childList = list;
        }
      }

      const item = document.createElement("li");
      item.className = "article-toc-item";
      item.dataset.headingLevel = String(level);
      const link = document.createElement(heading.id ? "a" : "button");
      link.className = "article-toc-link";
      link.textContent = heading.dataset.tocText || heading.textContent.trim();
      if (heading.id) {
        link.setAttribute("href", `#${encodeURIComponent(heading.id)}`);
      } else {
        // Raw HTML headings may lack IDs. They can still be reached without
        // manufacturing an ID or changing the article's saved/rendered body.
        link.type = "button";
        link.addEventListener("click", () => heading.scrollIntoView({ block: "start" }));
      }
      targets.set(link, heading);
      item.appendChild(link);
      list.appendChild(item);
      stack.push({ level, list, item });
    });
    return root;
  };

  const title = document.createElement("p");
  title.className = "article-toc-title";
  title.textContent = "이 글의 목차";
  sidebar.replaceChildren(title, makeList());

  const mobile = document.createElement("details");
  mobile.className = "article-toc-mobile";
  const summary = document.createElement("summary");
  summary.textContent = "이 글의 목차";
  const count = document.createElement("span");
  count.className = "article-toc-count";
  count.textContent = `${headings.length}개 항목`;
  summary.appendChild(count);
  const mobileNav = document.createElement("nav");
  mobileNav.setAttribute("aria-label", "이 글의 목차");
  mobileNav.appendChild(makeList());
  mobile.append(summary, mobileNav);
  content.before(mobile);

  let scheduled = false;
  let current = null;
  const updateCurrent = () => {
    scheduled = false;
    let active = headings[0];
    const offset = 112;
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= offset) active = heading;
      else break;
    }
    // A short final section may never reach the offset: native fragment
    // navigation is clamped at the document's maximum scroll position. Select
    // its visible heading there, without treating a short page's top as bottom.
    const scrollRoot = document.scrollingElement || document.documentElement;
    const viewportHeight = window.innerHeight || scrollRoot?.clientHeight || 0;
    const scrollTop = window.scrollY ?? scrollRoot?.scrollTop ?? 0;
    const maxScroll = Math.max(0, (scrollRoot?.scrollHeight || 0) - viewportHeight);
    const last = headings[headings.length - 1];
    const lastRect = last.getBoundingClientRect();
    if (maxScroll > 2 && scrollTop > 0 && scrollTop >= maxScroll - 2
        && lastRect.top < viewportHeight && lastRect.bottom > 0) active = last;
    if (active === current) return;
    current = active;
    targets.forEach((heading, link) => {
      if (heading === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  const scheduleUpdate = () => {
    if (!scheduled) {
      scheduled = true;
      window.requestAnimationFrame(updateCurrent);
    }
  };
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate, { passive: true });
  window.addEventListener("hashchange", scheduleUpdate);
  window.addEventListener("load", scheduleUpdate);
  mobile.addEventListener("toggle", scheduleUpdate);
  updateCurrent();
})();
