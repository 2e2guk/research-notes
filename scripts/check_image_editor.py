#!/usr/bin/env python3
"""Test the built CMS in Chromium with Sveltia's isolated test-repo backend.
Run after the Jekyll build with Playwright installed. No real drafts or logins.
"""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import threading

from playwright.sync_api import expect, sync_playwright

import check_math_editor as fixture

ROOT = Path(__file__).resolve().parents[1] / "_site"
CARD = '[data-component-name="linked-image"]'
fixture.SOURCE = '''Before text.

![Photo](/math-test/assets/fixture.svg "test-title")

<figure><a href="https://example.org/"><img src="/math-test/assets/fixture.svg" alt="Linked"></a><figcaption>Fig. 3</figcaption></figure>

Final paragraph.'''


class Handler(fixture.FixtureHandler):
    def do_GET(self):
        if self.path != "/math-test/":
            return super().do_GET()
        page = (ROOT / "admin/index.html").read_text().replace('="./', '="/admin/')
        page = page.replace(
            '<link rel="cms-config-url" type="text/yaml" href="/admin/config.yml" />',
            '<link rel="cms-seed-url" href="/math-test/seed.json"><script>window.CMS_MANUAL_INIT=true</script>',
        ).replace("</body>", "<script>CMS.init({config:" + json.dumps(fixture.CONFIG) + "});</script></body>")
        assert "CMS_MANUAL_INIT" in page and "test-repo" in page
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(page.encode())


def check_row(page, count, match_height=False):
    # The preview may still be opening after navigating back to the entry.
    page.wait_for_function("""([count, matchHeight]) => {
      const figures = [...document.querySelectorAll('[data-rich-text-preview] figure[data-notes-column]')];
      if (figures.length !== count || !figures.every(f => f.querySelector('img')?.naturalWidth)) return false;
      const boxes = figures.map(f => f.getBoundingClientRect());
      const heights = figures.map(f => f.querySelector('img').getBoundingClientRect().height);
      return (!matchHeight || Math.max(...heights) - Math.min(...heights) < 1) &&
        boxes.every((b, i) => b.width > 0 && Math.abs(b.top - boxes[0].top) < 1 &&
          (!i || Math.abs(b.left - boxes[i - 1].right - 12) < 1));
    }""", arg=[count, match_height], timeout=5000)


def exercise(page, base):
    fixture.open_fixture(page, base)
    page.locator(".notes-storage-button").click()
    expect(page.locator("#notes-storage progress")).to_be_visible()
    page.keyboard.press("Escape")
    cards = page.locator(CARD)
    expect(cards).to_have_count(2)
    first = cards.first.locator(".notes-layout")
    last = cards.last.locator(".notes-layout")
    preview = page.locator("[data-rich-text-preview]").last
    columns = preview.locator("figure[data-notes-column]")
    first.locator("[data-pair=equal]").click()
    expect(columns).to_have_count(2)
    first.locator("[type=range]").fill("60")
    expect(last.locator("[type=number]")).to_have_value("40")
    expect(columns.last).to_have_attribute("data-notes-column", "40")
    page.get_by_role("button", name="Save", exact=True).click()
    page.locator("[data-entry-draft-root]").wait_for(state="detached")
    page.get_by_text("Math fixture", exact=True).click()
    expect(columns.first).to_have_attribute("data-notes-column", "60")
    expect(columns.last.locator("figcaption")).to_have_text("Fig. 3")
    expect(columns.first).to_be_visible()
    expect(columns.last).to_be_visible()
    check_row(page, 2)
    left, right = columns.evaluate_all("ns => ns.map(n => n.getBoundingClientRect().toJSON())")
    assert abs(left["top"] - right["top"]) < 1 and abs(right["left"] - left["right"] - 12) < 1
    assert abs(left["width"] / right["width"] - 1.5) < 0.01
    first.locator("[data-pair=split]").click()
    expect(columns).to_have_count(0)
    expect(preview.locator("figure.notes-figure-center")).to_have_count(2)
    first.locator("[type=number]").fill("63")
    first.locator("[data-align=right]").click()
    cards.last.evaluate("e => e.scrollIntoView({block:'end'})")
    last.locator("[type=range]").fill("41")
    last.locator("[data-align=left]").click()
    expect(preview.locator(".notes-figure-left figcaption")).to_have_text("Fig. 3")
    page.locator("[data-lexical-editor] > p").last.click()
    raw = fixture.source_mode(page).input_value()
    assert 'class="notes-figure-right" style="width: 63%"' in raw and 'title="test-title"' in raw
    assert 'class="notes-figure-left" style="width: 41%"' in raw and 'href="https://example.org/"' in raw
    fixture.rich_mode(page)
    page.get_by_role("button", name="Save", exact=True).click()
    page.locator("[data-entry-draft-root]").wait_for(state="detached")
    page.get_by_text("Math fixture", exact=True).click()
    expect(first.locator("[type=number]")).to_have_value("63")
    expect(preview.locator(".notes-figure-left figcaption")).to_have_text("Fig. 3")
    first.locator(".notes-reset").click()
    expect(preview.locator(".notes-figure-right")).to_have_count(0)
    expect(preview.locator(".notes-figure-left")).to_have_count(1)

    page.locator("[data-lexical-editor] > p").last.click()
    page.keyboard.press("End")
    page.keyboard.press("Enter")
    page.evaluate("""async () => {
      const canvas = new OffscreenCanvas(256, 256);
      canvas.getContext("2d").fillRect(0, 0, 128, 128);
      const png = await canvas.convertToBlob();
      const dt = new DataTransfer();
      dt.items.add(new File([png], 'paper.png', { type: 'image/png' }));
      window.addEventListener('notes:png', e => { window.pngStats = e.detail; }, { once: true });
      document.querySelector('[data-lexical-editor=true]').dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }""")
    expect(cards).to_have_count(3)
    assert page.evaluate("pngStats.after > 0 && pngStats.after < pngStats.before")
    print("PASS: storage, paired and separate images, caption/link, Markdown, save/reopen, reset and PNG paste")


def exercise_rows(page, base):
    # Give the middle image a different aspect ratio from the 2:1 fixture.
    page.route("**/math-test/seed.json", lambda r: r.fulfill(json={
        "files": ["posts/review.md", "assets/fixture.svg", "assets/square.svg"],
    }))
    page.route("**/math-test/assets/square.svg", lambda r: r.fulfill(
        content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>'))
    page.route("**/math-test/posts/review.md", lambda r: r.fulfill(content_type="text/plain", body='''---
title: Row fixture
---

![A](/math-test/assets/fixture.svg)

<figure><img src="/math-test/assets/square.svg" alt="B"><figcaption>Middle</figcaption></figure>

<figure><img src="/math-test/assets/fixture.svg" alt="C"><figcaption>오른쪽</figcaption></figure>

![D](/math-test/assets/fixture.svg)

Do not cross this paragraph.

![E](/math-test/assets/fixture.svg)
'''))
    fixture.open_fixture(page, base, "Row fixture")
    cards = page.locator(CARD)
    expect(cards).to_have_count(5)
    first = cards.first.locator(".notes-layout")
    count = first.locator("select[data-row-count]")
    preview = page.locator("[data-rich-text-preview]").last
    columns = preview.locator("figure[data-notes-column]")
    individual = first.locator("[data-caption-mode=individual]")
    group = first.locator("[data-caption-mode=group]")
    field = first.locator("[data-group-caption]")
    caption = preview.locator(".notes-group-caption:visible")
    text = '그림 3. "정답" & 예측 <em>비교</em> + 95%'

    def check_group_caption():
        expect(field).to_have_value(text)
        expect(caption).to_have_count(1)
        expect(caption).to_have_text(text)
        expect(caption.locator("em")).to_have_count(0)
        expect(columns.locator("figcaption:visible")).to_have_count(0)
        expect(caption).to_have_css("text-align", "center")
        assert caption.evaluate("""el => {
          const box = el.getBoundingClientRect();
          const images = [...el.closest('[data-rich-text-preview]').querySelectorAll('figure[data-notes-column] img')];
          const rects = images.map(img => img.getBoundingClientRect());
          return rects.every(r => r.bottom <= box.top + 1) &&
            Math.abs(box.left + box.right - rects[0].left - rects.at(-1).right) < 2;
        }""")

    expect(group).to_be_hidden()
    expect(count).to_have_value("2")
    assert count.locator("option").evaluate_all("opts => opts.map(o => o.value)") == ["2", "3", "4"]
    count.select_option("3")
    first.locator("[data-pair=equal]").click()
    check_row(page, 3)
    widths = columns.evaluate_all("ns => ns.map(n => n.getBoundingClientRect().width)")
    assert max(widths) - min(widths) < 1
    expect(cards.locator("[data-caption-mode=group]:visible")).to_have_count(1)
    expect(field).to_be_hidden()
    expect(columns.locator("figcaption:visible")).to_have_text(["Middle", "오른쪽"])
    group.click()
    field.fill(text)
    check_group_caption()
    expect(cards.first.locator('[data-key-path$=":caption"]')).to_be_hidden()
    cards.nth(1).locator(".notes-layout [type=number]").fill("28")
    expect(columns.nth(1)).to_have_attribute("data-notes-column", "28")
    check_group_caption()
    page.get_by_role("button", name="Save", exact=True).click()
    page.locator("[data-entry-draft-root]").wait_for(state="detached")
    page.get_by_text("Row fixture", exact=True).click()
    expect(count).to_have_value("3")
    check_row(page, 3)
    expect(columns.nth(1)).to_have_attribute("data-notes-column", "28")
    check_group_caption()
    individual.click()
    expect(caption).to_have_count(0)
    expect(field).to_be_hidden()
    expect(cards.first.locator('[data-key-path$=":caption"]')).to_be_visible()
    expect(columns.locator("figcaption:visible")).to_have_text(["Middle", "오른쪽"])
    expect(columns.nth(1).locator("figcaption")).to_have_text("Middle")
    group.click()
    check_group_caption()
    count.select_option("4")
    first.locator("[data-pair=height]").click()
    check_row(page, 4, match_height=True)
    expect(columns.last.locator("img")).to_have_attribute("alt", "D")
    check_group_caption()
    count.select_option("3")
    first.locator("[data-pair=height]").click()
    check_row(page, 3, match_height=True)
    expect(columns.last.locator("img")).to_have_attribute("alt", "C")
    cards.nth(1).locator('button[aria-expanded="true"]').first.click()
    expect(cards.nth(1).locator(".notes-layout")).to_have_count(0)
    expect(count).to_have_value("3")
    first.locator("[data-pair=split]").click()
    expect(columns).to_have_count(0)
    expect(preview.locator("figure.notes-figure-center")).to_have_count(4)
    expect(caption).to_have_count(0)
    expect(group).to_be_hidden()
    expect(preview.locator("figcaption:visible")).to_have_text(["Middle", "오른쪽"])
    print("PASS: 3/4 images, paragraph boundary, gutters, equal widths, resize, save/reopen, height, caption modes and split")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel="chrome", headless=True)
                for test in (exercise, exercise_rows):
                    tab = browser.new_page(viewport={"width": 1512, "height": 982}, locale="en-US", reduced_motion="reduce")
                    test(tab, f"http://127.0.0.1:{server.server_port}")
                    tab.close()
                browser.close()
        finally:
            server.shutdown()
