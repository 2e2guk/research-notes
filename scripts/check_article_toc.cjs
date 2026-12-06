#!/usr/bin/env node
"use strict";

// Execute the production script in an isolated DOM/event harness. No browser,
// package installation, or post mutation is needed. This covers DOM logic;
// responsive layout and actual browser navigation need a browser check too.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const script = fs.readFileSync(path.join(root, "assets/js/article-toc.js"), "utf8");

class Events {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }
  fire(type) {
    for (const handler of this.listeners.get(type) || []) handler({ type, target: this });
  }
}

class Element extends Events {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.children = [];
    this.parentElement = null;
    this.ownText = "";
    this.top = 1000;
    this.dataset = new Proxy({}, {
      get: (_target, key) => this.getAttribute(this.dataName(key)) ?? undefined,
      set: (_target, key, value) => { this.setAttribute(this.dataName(key), value); return true; },
    });
    this.classList = {
      add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(" "); },
      contains: (name) => this.className.split(/\s+/).includes(name),
    };
  }
  dataName(key) { return `data-${String(key).replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}`; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  get id() { return this.getAttribute("id") || ""; }
  set id(value) { this.setAttribute("id", value); }
  get className() { return this.getAttribute("class") || ""; }
  set className(value) { this.setAttribute("class", value); }
  get textContent() { return this.ownText + this.children.map((child) => child.textContent).join(""); }
  set textContent(value) {
    for (const child of this.children) child.parentElement = null;
    this.children = [];
    this.ownText = String(value);
  }
  appendChild(child) {
    if (child.parentElement) child.parentElement.children.splice(child.parentElement.children.indexOf(child), 1);
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  append(...children) { children.forEach((child) => this.appendChild(child)); }
  replaceChildren(...children) { this.textContent = ""; this.append(...children); }
  before(child) {
    const parent = this.parentElement;
    assert(parent, "before() needs a parent");
    child.parentElement = parent;
    parent.children.splice(parent.children.indexOf(this), 0, child);
  }
  matches(selector) {
    return selector.split(",").some((value) => {
      const part = value.trim();
      if (part.startsWith("#")) return this.id === part.slice(1);
      if (part.startsWith(".")) return this.classList.contains(part.slice(1));
      const attr = part.match(/^\[([^=\]]+)(?:=["']?([^"'\]]+)["']?)?\]$/);
      if (attr) return this.hasAttribute(attr[1]) && (attr[2] === undefined || this.getAttribute(attr[1]) === attr[2]);
      return this.tagName.toLowerCase() === part.toLowerCase();
    });
  }
  closest(selector) {
    for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node;
    return null;
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
    ]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  getBoundingClientRect() { return { top: this.top, bottom: this.top + 32 }; }
  scrollIntoView(options) { this.lastScroll = options; }
}

class Document extends Element {
  constructor() { super("document"); }
  createElement(tag) { return new Element(tag); }
  getElementById(id) { return this.querySelectorAll("*").find((node) => node.id === id) || null; }
}
// querySelectorAll('*') is also used to snapshot all heading IDs independently.
const matches = Element.prototype.matches;
Element.prototype.matches = function (selector) { return selector === "*" || matches.call(this, selector); };

function element(tag, text = "", attrs = {}) {
  const node = new Element(tag);
  node.textContent = text;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

function fixture() {
  const document = new Document();
  const main = element("div", "", { role: "main" });
  const row = element("div", "", { class: "row" });
  const column = element("div", "", { class: "col-sm-9" });
  const post = element("div", "", { class: "post" });
  const article = element("article", "", { class: "post-content" });
  const content = element("div", "", { id: "markdown-content" });
  const sidebarColumn = element("div", "", { class: "col-sm-3" });
  const sidebar = element("nav", "", { id: "toc-sidebar", class: "sticky-top toc toc-sidebar" });
  document.append(main); main.append(row); row.append(column, sidebarColumn);
  column.append(post); post.append(article); article.append(content); sidebarColumn.append(sidebar);
  // Related/template headings outside the article must never enter this TOC.
  post.append(element("h2", "Related posts", { id: "related-posts" }));
  const window = new Events();
  document.scrollingElement = { scrollHeight: 2000, scrollTop: 0, clientHeight: 800 };
  window.innerHeight = 800;
  window.scrollY = 0;
  window.frames = [];
  window.requestAnimationFrame = (handler) => window.frames.push(handler);
  const context = vm.createContext({ document, window });
  const run = () => vm.runInContext(script, context, { filename: "article-toc.js" });
  const flush = () => { while (window.frames.length) window.frames.shift()(); };
  return { document, window, content, column, article, sidebar, sidebarColumn, context, run, flush };
}

function snapshot(node) {
  return JSON.stringify({ tag: node.tagName, attrs: [...node.attributes], text: node.ownText,
    children: node.children.map((child) => JSON.parse(snapshot(child))) });
}

function outline(list) {
  return list.children.map((item) => {
    assert.equal(item.tagName, "LI", "A list may only contain list items");
    const link = item.children[0];
    assert(link && ["A", "BUTTON"].includes(link.tagName), "Every item must have its own labeled target");
    assert(link.textContent.trim(), "Do not generate empty placeholder entries for skipped levels");
    const nested = item.children.filter((child) => child.tagName === "UL");
    assert(nested.length <= 1);
    return [link.getAttribute("href") || link.textContent, nested.length ? outline(nested[0]) : []];
  });
}

const f = fixture();
const heading = (level, text, id) => element(`h${level}`, text, id ? { id } : {});
const summary = heading(3, "0. 요약", "summary");
const parent = heading(3, "1. Problem", "problem-1");
const first = heading(5, "Repeated heading", "repeat-one");
const second = heading(5, "Repeated heading", "반복 두 번째");
const intermediate = heading(4, "Intermediate", "intermediate");
const deepest = heading(6, "Deep detail", "deep-detail");
const next = heading(3, "2. Problem", "problem-2");
const skipped = heading(5, "Hidden from TOC", "skip-me");
skipped.setAttribute("data-toc-skip", "");
const rich = heading(2, "Rich ", "rich-heading");
rich.append(element("strong", "heading"));
f.content.append(summary, parent, first, second, intermediate, deepest, next, skipped,
  element("p", "4. Limitations"), rich,
  element("img", "", { src: "/assets/figure.png", alt: "Unchanged image" }),
  element("a", "Original source", { href: "https://example.org/paper" }));
const before = snapshot(f.content);
const idsBefore = f.content.querySelectorAll("*").map((node) => node.id);
f.run();

const expected = [
  ["#summary", []],
  ["#problem-1", [
    ["#repeat-one", []],
    [`#${encodeURIComponent("반복 두 번째")}`, []],
    ["#intermediate", [["#deep-detail", []]]],
  ]],
  ["#problem-2", []],
  ["#rich-heading", []],
];
assert.deepEqual(outline(f.sidebar.querySelector(".article-toc-list")), expected);
const mobile = f.document.querySelector(".article-toc-mobile");
assert.deepEqual(outline(mobile.querySelector(".article-toc-list")), expected);
assert.equal(mobile.tagName, "DETAILS");
assert.equal(mobile.children[0].tagName, "SUMMARY");
assert.equal(mobile.parentElement, f.article, "Mobile navigation belongs outside markdown content");
assert.equal(f.document.getElementById("toc-sidebar"), null);
assert.equal(f.document.getElementById("article-toc-sidebar"), f.sidebar);
assert.equal(snapshot(f.content), before, "Article nodes, text, attributes, images, links and IDs must remain identical");
assert.deepEqual(f.content.querySelectorAll("*").map((node) => node.id), idsBefore);
assert(!f.sidebar.textContent.includes("Limitations"), "An ordinary paragraph must not become a TOC heading");
assert(!f.sidebar.textContent.includes("Related posts"), "Template headings outside the body must not appear");
assert(!f.sidebar.textContent.includes("Hidden from TOC"));
for (const link of f.sidebar.querySelectorAll("a")) {
  assert(f.document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1))), "Every fragment must resolve to an existing ID");
}
console.log("PASS: h2–h6, skipped levels, repeated text/distinct IDs, encoded fragments and identical mobile/desktop trees");
console.log("PASS: article DOM/IDs/images/links unchanged; paragraphs, skipped and out-of-article headings excluded");

const currentHrefs = () => f.document.querySelectorAll('[aria-current="location"]').map((node) => node.getAttribute("href"));
assert.deepEqual(currentHrefs(), ["#summary", "#summary"]);
summary.top = -400; parent.top = -200; first.top = 80; second.top = 300;
f.window.fire("scroll"); f.window.fire("scroll");
assert.equal(f.window.frames.length, 1, "Repeated scroll events should share one animation frame");
f.flush();
assert.deepEqual(currentHrefs(), ["#repeat-one", "#repeat-one"]);
first.top = -100; second.top = 90;
f.window.fire("hashchange"); f.flush();
assert.deepEqual(currentHrefs(), [`#${encodeURIComponent(second.id)}`, `#${encodeURIComponent(second.id)}`]);
console.log("PASS: aria-current follows scroll/hash position in both TOCs and clears the previous location");

const bottom = fixture();
const previous = heading(3, "Previous section", "previous");
const finalSection = heading(3, "3. Overall architecture", "final");
bottom.content.append(previous, finalSection);
previous.top = -200; finalSection.top = 195;
bottom.document.scrollingElement.scrollHeight = 2800;
bottom.window.scrollY = 2000;
bottom.run();
const bottomCurrent = () => bottom.document.querySelectorAll('[aria-current="location"]').map((node) => node.getAttribute("href"));
assert.deepEqual(bottomCurrent(), ["#final", "#final"], "Visible final heading must become current at the scroll limit, even below the offset");
bottom.window.scrollY = 1900; finalSection.top = 295;
bottom.window.fire("scroll"); bottom.flush();
assert.deepEqual(bottomCurrent(), ["#previous", "#previous"], "Leaving the bottom must restore position-based selection");
bottom.window.scrollY = 2000; finalSection.top = 195;
bottom.window.fire("hashchange"); bottom.flush();
assert.deepEqual(bottomCurrent(), ["#final", "#final"], "A native hash target clamped at the bottom must become current");
finalSection.top = 900;
bottom.window.fire("scroll"); bottom.flush();
assert.deepEqual(bottomCurrent(), ["#previous", "#previous"], "Bottom detection must not select a final heading outside the viewport");
bottom.document.scrollingElement.scrollHeight = 800;
bottom.window.scrollY = 0; previous.top = 80; finalSection.top = 195;
bottom.window.fire("resize"); bottom.flush();
assert.deepEqual(bottomCurrent(), ["#previous", "#previous"], "A short page at its top must not select the final heading");
bottom.document.scrollingElement.scrollHeight = 1600;
bottom.window.fire("resize"); bottom.flush();
assert.deepEqual(bottomCurrent(), ["#previous", "#previous"], "An overflowing page at its top must keep the first section current");
console.log("PASS: last heading at scroll limit and clamped hash target; short-page/top/offscreen guards prevent false current sections");

const noId = fixture();
const manual = heading(5, "Hand-written HTML without an ID");
noId.content.append(manual);
const noIdBefore = snapshot(noId.content);
noId.run();
const button = noId.sidebar.querySelector("button");
assert(button, "An ID-less heading must remain reachable");
button.fire("click");
assert.equal(manual.lastScroll.block, "start");
assert.equal(snapshot(noId.content), noIdBefore, "ID-less headings must not acquire invented IDs");
const empty = fixture();
empty.content.append(element("p", "An article with no headings"));
empty.run();
assert.equal(empty.sidebarColumn.hidden, true);
assert(empty.column.classList.contains("article-content-without-toc"));
assert.equal(empty.document.querySelector(".article-toc-mobile"), null);
console.log("PASS: ID-less raw HTML remains navigable without mutation; heading-free articles leave no empty TOC");

const themeFlag = process.argv.indexOf("--theme-root");
const themeRoot = themeFlag >= 0 ? process.argv[themeFlag + 1] : process.env.AL_FOLIO_THEME_ROOT;
if (themeFlag >= 0) assert(themeRoot, "--theme-root requires the installed al_folio_core directory");
if (themeRoot) {
  const layout = fs.readFileSync(path.join(themeRoot, "_layouts/default.liquid"), "utf8");
  const scripts = fs.readFileSync(path.join(themeRoot, "_includes/scripts.liquid"), "utf8");
  const common = fs.readFileSync(path.join(themeRoot, "assets/js/common.js"), "utf8");
  const footer = fs.readFileSync(path.join(root, "_includes/footer.liquid"), "utf8");
  const footerAt = layout.indexOf("{% include footer.liquid %}");
  const scriptsAt = layout.indexOf("{% include scripts.liquid %}");
  assert(footerAt >= 0 && scriptsAt > footerAt, "The footer must precede the theme scripts include");
  assert(/<script\s+defer\s+src="[^"\n]*article-toc\.js/.test(footer), "Custom TOC script must remain deferred");
  assert(/<script\s+defer\s+src="[^"\n]*common\.js/.test(scripts), "Theme common script must remain deferred");
  assert(common.trimStart().startsWith('document.addEventListener("DOMContentLoaded", () => {'),
    "Theme runtime no longer initializes at DOMContentLoaded; review ordering");
  const start = common.indexOf('  const tocSidebar = document.querySelector("#toc-sidebar");');
  const end = common.indexOf("  const prefersTheme =", start);
  assert(start >= 0 && end > start, "Could not isolate the installed theme TOC block; review integration");
  const themeToc = common.slice(start, end);
  // Match actual ordering: the custom defer has run; common defer registers its
  // handler; DOMContentLoaded fires only after both deferred scripts finish.
  const navBeforeTheme = snapshot(f.sidebar);
  vm.runInContext(`document.addEventListener("DOMContentLoaded", () => {\n${themeToc}\n});`, f.context,
    { filename: "installed-theme-toc-block.js" });
  f.document.fire("DOMContentLoaded");
  assert.equal(snapshot(f.sidebar), navBeforeTheme, "Theme runtime must not replace the owned navigation");
  assert.equal(snapshot(f.content), before, "Theme TOC runtime must not rewrite article IDs or content");
  console.log("PASS: installed theme footer/defer/DOMContentLoaded ordering; actual theme TOC block leaves custom TOC/body unchanged");
} else {
  console.log("SKIP: installed-theme integration (pass --theme-root /path/to/al_folio_core to verify source ordering)");
}
