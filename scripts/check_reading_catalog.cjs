#!/usr/bin/env node
"use strict";

// Run the production script against a small DOM/history adapter. Jekyll output
// and browser layout are checked separately; this suite needs no npm packages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const scriptPath = path.join(__dirname, "../assets/js/reading-catalog.js");
const scriptSource = fs.readFileSync(scriptPath, "utf8");

class Element {
  constructor(dataset = {}, hidden = false) {
    this.dataset = dataset;
    this.hidden = hidden;
    this.value = "";
    this.textContent = "";
    this.attributes = new Map();
    this.listeners = new Map();
    this.focused = false;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  dispatch(type) {
    for (const listener of this.listeners.get(type) || []) listener({ type, target: this });
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  focus() {
    this.focused = true;
  }
}

const samplePosts = [
  { title: "OpenVLA 핵심 정리", tags: ["VLA", "촉각 학습"] },
  { title: "촉각 학습 데이터", tags: ["촉각 학습", "Robot Learning"] },
  { title: "Robot Learning Notes", tags: ["Robot Learning"] },
  { title: "작업 기록", tags: [] },
];

function fixture({ url = "https://example.test/research-notes/", entries = samplePosts } = {}) {
  const controls = new Element({}, true);
  const search = new Element();
  const counter = new Element();
  const empty = entries.length ? new Element({}, true) : null;
  const fallback = new Element();
  const reset = entries.length ? new Element() : null;
  const tags = ["", ...new Set(entries.flatMap((entry) => entry.tags))];
  const buttons = tags.map((tag) => new Element({ filterTag: tag }));
  const posts = entries.map((entry) => new Element({ postTitle: entry.title, postTags: JSON.stringify(entry.tags) }));
  const elements = new Map([
    ["[data-catalog-controls]", controls],
    ["[data-catalog-search]", search],
    ["[data-catalog-count]", counter],
    ["[data-catalog-empty]", empty],
    ["[data-catalog-fallback]", fallback],
    ["[data-catalog-reset]", reset],
  ]);
  const lists = new Map([
    ["[data-filter-tag]", buttons],
    ["[data-catalog-post]", posts],
  ]);
  const catalog = {
    querySelector(selector) {
      assert.ok(elements.has(selector), `Unexpected DOM selector: ${selector}`);
      return elements.get(selector);
    },
    querySelectorAll(selector) {
      assert.ok(lists.has(selector), `Unexpected DOM selector: ${selector}`);
      return lists.get(selector);
    },
  };
  const window = new Element();
  window.location = { href: new URL(url).href };
  const historyEntries = [window.location.href];
  let cursor = 0;
  let pushCount = 0;
  let replaceCount = 0;
  window.history = {
    pushState(_state, _unused, nextUrl) {
      historyEntries.splice(cursor + 1);
      historyEntries.push(String(nextUrl));
      cursor += 1;
      window.location.href = historyEntries[cursor];
      pushCount += 1;
    },
    replaceState(_state, _unused, nextUrl) {
      historyEntries[cursor] = String(nextUrl);
      window.location.href = historyEntries[cursor];
      replaceCount += 1;
    },
    back() {
      if (cursor === 0) return;
      cursor -= 1;
      window.location.href = historyEntries[cursor];
      window.dispatch("popstate");
    },
    forward() {
      if (cursor === historyEntries.length - 1) return;
      cursor += 1;
      window.location.href = historyEntries[cursor];
      window.dispatch("popstate");
    },
  };
  const document = {
    querySelectorAll(selector) {
      assert.equal(selector, "[data-reading-catalog]");
      return [catalog];
    },
  };
  vm.runInNewContext(scriptSource, { document, window, URL }, { filename: scriptPath });

  return {
    controls, search, counter, empty, fallback, reset, buttons, posts, window,
    visible: () => posts.filter((post) => !post.hidden).map((post) => post.dataset.postTitle),
    selected: () => buttons.filter((button) => button.getAttribute("aria-pressed") === "true").map((button) => button.dataset.filterTag),
    url: () => new URL(window.location.href),
    historyWrites: () => ({ push: pushCount, replace: replaceCount }),
    click(tag) {
      const button = buttons.find((candidate) => candidate.dataset.filterTag === tag);
      assert.ok(button, `Missing tag button: ${tag}`);
      button.dispatch("click");
    },
    type(query) {
      search.value = query;
      search.dispatch("input");
    },
  };
}

test("initialization reveals controls and keeps every post in server order", () => {
  const page = fixture();
  assert.equal(page.controls.hidden, false);
  assert.equal(page.fallback.hidden, true);
  assert.equal(page.empty.hidden, true);
  assert.deepEqual(page.visible(), samplePosts.map((entry) => entry.title));
  assert.deepEqual(page.selected(), [""]);
  assert.equal(page.counter.textContent, "전체 4편");
  assert.deepEqual(page.historyWrites(), { push: 0, replace: 0 });
});

test("tag selection uses exact membership, supports Korean and spaces, and avoids duplicate rows", () => {
  const page = fixture();
  page.click("촉각 학습");
  assert.deepEqual(page.visible(), ["OpenVLA 핵심 정리", "촉각 학습 데이터"]);
  assert.deepEqual(page.selected(), ["촉각 학습"]);
  assert.equal(page.url().searchParams.get("tag"), "촉각 학습");
  assert.equal(page.counter.textContent, "전체 4편 중 2편");
  page.click("Robot Learning");
  assert.deepEqual(page.visible(), ["촉각 학습 데이터", "Robot Learning Notes"]);
  assert.deepEqual(page.selected(), ["Robot Learning"]);
  page.click("VLA");
  assert.deepEqual(page.visible(), ["OpenVLA 핵심 정리"]);
  page.click("");
  assert.equal(page.visible().length, 4);
  assert.equal(page.url().searchParams.has("tag"), false);
});

test("title search intersects the selected tag and normalizes case and Korean Unicode", () => {
  const page = fixture();
  page.click("촉각 학습");
  page.type("  OPENvla  ");
  assert.deepEqual(page.visible(), ["OpenVLA 핵심 정리"]);
  assert.equal(page.url().searchParams.get("q"), "OPENvla");
  assert.deepEqual(page.selected(), ["촉각 학습"]);
  page.type("촉각".normalize("NFD"));
  assert.deepEqual(page.visible(), ["촉각 학습 데이터"]);
  page.click("VLA");
  assert.deepEqual(page.visible(), []);
  assert.equal(page.counter.textContent, "전체 4편 중 0편");
});

test("no matches exposes reset; reset restores all posts, URL, pressed state, and keyboard focus", () => {
  const page = fixture({ url: "https://example.test/research-notes/?source=bookmark#notes" });
  page.click("VLA");
  page.type("no matching title");
  assert.deepEqual(page.visible(), []);
  assert.equal(page.empty.hidden, false);
  page.reset.dispatch("click");
  assert.equal(page.visible().length, 4);
  assert.equal(page.empty.hidden, true);
  assert.equal(page.search.value, "");
  assert.deepEqual(page.selected(), [""]);
  assert.equal(page.buttons[0].focused, true);
  assert.equal(page.url().searchParams.has("tag"), false);
  assert.equal(page.url().searchParams.has("q"), false);
  assert.equal(page.url().searchParams.get("source"), "bookmark");
  assert.equal(page.url().hash, "#notes");
});

test("a shared URL restores both filters on initial load without writing history", () => {
  const url = new URL("https://example.test/research-notes/blog/");
  url.searchParams.set("tag", "촉각 학습");
  url.searchParams.set("q", "OpenVLA");
  const page = fixture({ url: url.href });
  assert.deepEqual(page.visible(), ["OpenVLA 핵심 정리"]);
  assert.deepEqual(page.selected(), ["촉각 학습"]);
  assert.equal(page.search.value, "OpenVLA");
  assert.deepEqual(page.historyWrites(), { push: 0, replace: 0 });
  assert.equal(page.url().pathname, "/research-notes/blog/");
});

test("back and forward restore tag, search, count, and pressed states via popstate", () => {
  const page = fixture();
  page.click("촉각 학습");
  page.click("Robot Learning");
  page.type("notes");
  assert.deepEqual(page.visible(), ["Robot Learning Notes"]);
  assert.deepEqual(page.historyWrites(), { push: 2, replace: 1 });
  page.window.history.back();
  assert.deepEqual(page.visible(), ["OpenVLA 핵심 정리", "촉각 학습 데이터"]);
  assert.deepEqual(page.selected(), ["촉각 학습"]);
  assert.equal(page.search.value, "");
  assert.equal(page.counter.textContent, "전체 4편 중 2편");
  page.window.history.back();
  assert.equal(page.visible().length, 4);
  assert.deepEqual(page.selected(), [""]);
  page.window.history.forward();
  page.window.history.forward();
  assert.deepEqual(page.visible(), ["Robot Learning Notes"]);
  assert.deepEqual(page.selected(), ["Robot Learning"]);
  assert.equal(page.search.value, "notes");
  assert.deepEqual(page.historyWrites(), { push: 2, replace: 1 });
});

test("an unknown tag falls back to all tags while preserving a valid title query", () => {
  const page = fixture({ url: "https://example.test/research-notes/?tag=unknown&q=robot" });
  assert.deepEqual(page.selected(), [""]);
  assert.deepEqual(page.visible(), ["Robot Learning Notes"]);
  assert.equal(page.search.value, "robot");
  page.click("");
  assert.equal(page.url().searchParams.has("tag"), false);
  assert.equal(page.url().searchParams.get("q"), "robot");
  assert.equal(page.empty.hidden, true);
});

test("reselecting the current filter does not add duplicate history entries", () => {
  const page = fixture();
  page.click("");
  page.click("촉각 학습");
  page.click("촉각 학습");
  assert.deepEqual(page.historyWrites(), { push: 1, replace: 0 });
});

test("a catalog with no published posts initializes without requiring a reset panel", () => {
  const page = fixture({ entries: [] });
  assert.deepEqual(page.visible(), []);
  assert.equal(page.counter.textContent, "전체 0편");
  assert.equal(page.controls.hidden, false);
  page.type("anything");
  assert.equal(page.counter.textContent, "전체 0편 중 0편");
});

test("loading the script on a page without a catalog is harmless", () => {
  assert.doesNotThrow(() => vm.runInNewContext(scriptSource, { document: { querySelectorAll: () => [] } }, { filename: scriptPath }));
});
