#!/usr/bin/env python3
"""Exercise the real CMS color toolbar in an isolated, local test repository.

No login, user browser profile, GitHub write, or live draft is used. Optional
--draft only seeds a private local fixture to check an exact source round trip.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright, expect
import check_math_editor as fixture


SIMPLE = 'Before **selected bold** after.'
COLOR_NODE = '[data-component-name="x-text-color"]'
DIALOG = '.cms-text-color-dialog[open]'


def select_text(page, editor, text, offset=0, length=None):
    """Use the browser's DOM Range, just as a mouse/keyboard selection would."""
    editor.evaluate('''(editor, {text, offset, length}) => {
      editor.focus();
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      const nodes = []; let node; let content = '';
      while (node = walker.nextNode()) { nodes.push([node, content.length]); content += node.textContent; }
      const at = content.indexOf(text);
      if (at < 0) throw Error('Selection text missing: ' + text);
      const start = at + offset, end = start + (length ?? text.length - offset);
      const range = document.createRange();
      const a = nodes.find(([n, pos]) => pos <= start && start < pos + n.length);
      const b = nodes.find(([n, pos]) => pos < end && end <= pos + n.length);
      if (!a || !b) throw Error('Selection bounds missing');
      range.setStart(a[0], start-a[1]); range.setEnd(b[0], end-b[1]);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    }''', {'text': text, 'offset': offset, 'length': length})
    page.evaluate('() => new Promise(requestAnimationFrame)')


def caret_end(page, editor):
    editor.evaluate('''e => { e.focus(); const r = document.createRange();
      r.selectNodeContents(e); r.collapse(false); const s = getSelection();
      s.removeAllRanges(); s.addRange(r); }''')
    page.evaluate('() => new Promise(requestAnimationFrame)')


def open_palette(page, route='toolbar'):
    if route == 'toolbar':
        page.get_by_role('button', name='글자색 선택', exact=True).click()
    else:
        page.get_by_role('button', name='Insert', exact=True).click()
        item = page.get_by_role('menuitem', name='글자색', exact=True)
        if route == 'keyboard':
            item.focus()
            page.keyboard.press('Enter')
        else:
            item.click()
    dialog = page.locator(DIALOG)
    dialog.wait_for()
    return dialog


def apply_blue(page, route='toolbar'):
    dialog = open_palette(page, route)
    dialog.get_by_role('button', name='파랑', exact=True).click()
    dialog.locator('[data-color-apply]').click()
    expect(page.locator('[data-lexical-editor] ' + COLOR_NODE)).to_have_count(1)
    expect(page.locator('[data-lexical-editor] ' + COLOR_NODE + ' strong')).to_have_css('color', 'rgb(59, 130, 246)')


def source(page):
    editor = page.locator('[data-lexical-editor=true]')
    if editor.is_visible():
        caret_end(page, editor)
    return fixture.source_mode(page).input_value()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--browser', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--screenshots-dir', type=Path)
    parser.add_argument('--draft', type=Path)
    parser.add_argument('--only', help='Run checks whose names contain this substring')
    args = parser.parse_args()
    root = args.source_dir.resolve()
    fixture.SOURCE = SIMPLE
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(fixture.FixtureHandler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    results = []
    if args.screenshots_dir:
        args.screenshots_dir.mkdir(parents=True, exist_ok=True)

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=args.browser, headless=True)

            @contextmanager
            def seeded(body=SIMPLE, scheme='dark'):
                fixture.SOURCE = body
                context = browser.new_context(viewport={'width':1440,'height':1000}, locale='en-US', reduced_motion='reduce', color_scheme=scheme)
                page = context.new_page()
                page.set_default_timeout(8000)
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                try:
                    fixture.open_fixture(page, base)
                    yield page, fixture.rich_mode(page)
                    assert not errors, errors
                finally:
                    context.close()

            def check(name, run):
                if args.only and args.only not in name:
                    return
                try:
                    run()
                    results.append({'name': name, 'passed': True})
                    print('PASS:', name, flush=True)
                except Exception as error:
                    results.append({'name': name, 'passed': False, 'error': str(error)})
                    print('FAIL:', name, str(error), flush=True)

            def insertion(partial=False, plain=False, route='toolbar'):
                body = 'Before selected plain after.' if plain else SIMPLE
                target = 'selected plain' if plain else 'selected bold'
                with seeded(body) as (page, editor):
                    select_text(page, editor, target, offset=2 if partial else 0, length=9 if partial else None)
                    apply_blue(page, route)
                    expected_text = target[2:11] if partial else target
                    expect(editor.locator(COLOR_NODE)).to_have_text(expected_text)
                    if partial:
                        assert editor.locator('strong:not(.cms-color-text)').all_text_contents() == ['se', 'ld']
                    editor.focus(); page.keyboard.press('Meta+z')
                    expect(editor.locator(COLOR_NODE)).to_have_count(0)
                    assert editor.locator('strong').all_text_contents() == ([] if plain else [target])
                    page.keyboard.press('Meta+Shift+z')
                    expect(editor.locator(COLOR_NODE)).to_have_count(1)
                    output = source(page)
                    assert 'data-color="#3b82f6" style="color:#3b82f6"' in output
                    assert expected_text in output
                    fixture.rich_mode(page)
                    # Insertion must also work after a rich/raw cycle.
                    expect(editor.locator(COLOR_NODE + ' strong')).to_have_css('color', 'rgb(59, 130, 246)')

            check('plain text selection becomes chosen colored bold; undo/redo', lambda: insertion(plain=True))
            check('full bold selection keeps text and chosen color; undo/redo', insertion)
            check('partial bold selection preserves surrounding bold; undo/redo', lambda: insertion(partial=True))
            check('native Insert menu click uses safe palette', lambda: insertion(route='menu'))
            check('native Insert menu Enter uses safe palette', lambda: insertion(route='keyboard'))

            def cancellation():
                with seeded() as (page, editor):
                    caret_end(page, editor); page.keyboard.type(' JUST TYPED')
                    select_text(page, editor, 'selected bold')
                    dialog = open_palette(page)
                    dialog.get_by_role('button', name='파랑', exact=True).click()
                    dialog.locator('[data-color-cancel]').click()
                    assert editor.locator('strong').all_text_contents() == ['selected bold']
                    expect(editor).to_have_text('Before selected bold after. JUST TYPED')
                    editor.focus(); page.keyboard.press('Meta+z')
                    expect(editor).to_have_text('Before selected bold after.')
                    page.keyboard.press('Meta+Shift+z')
                    expect(editor).to_have_text('Before selected bold after. JUST TYPED')
                    assert source(page) == SIMPLE + ' JUST TYPED'
            check('palette cancel is no-op and preserves typing undo/redo', cancellation)

            def editing():
                with seeded() as (page, editor):
                    select_text(page, editor, 'selected bold'); apply_blue(page)
                    colored = editor.locator(COLOR_NODE)
                    colored.click()
                    dialog = page.locator(DIALOG)
                    text = dialog.locator('.cms-text-color-text')
                    expect(text).to_have_value('selected bold')
                    text.fill('cancelled edit'); dialog.get_by_role('button',name='빨강',exact=True).click()
                    dialog.locator('[data-color-cancel]').click()
                    expect(colored).to_have_text('selected bold')
                    expect(colored.locator('strong')).to_have_css('color','rgb(59, 130, 246)')
                    colored.click(); text.fill('updated words')
                    dialog.get_by_role('button',name='빨강',exact=True).click()
                    dialog.locator('[data-color-apply]').click()
                    expect(colored).to_have_text('updated words')
                    expect(colored.locator('strong')).to_have_css('color','rgb(217, 72, 72)')
                    colored.click(); dialog.get_by_role('button',name='기본 초록색',exact=True).click()
                    dialog.locator('[data-color-apply]').click()
                    output = source(page)
                    assert 'data-color="auto">updated words</strong>' in output
                    assert 'style="color:' not in output
            check('click edit cancel/apply updates text and color; auto removes fixed color', editing)

            def invalid_hex():
                with seeded() as (page, editor):
                    select_text(page, editor, 'selected bold')
                    dialog = open_palette(page)
                    dialog.locator('.cms-text-color-hex').fill('#xyz123')
                    dialog.locator('[data-color-apply]').click()
                    expect(dialog).to_be_visible()
                    expect(dialog.locator('[role="alert"]')).to_contain_text('유효한')
                    assert editor.locator(COLOR_NODE).count() == 0
                    dialog.locator('.cms-text-color-hex').fill('9A3BF0')
                    dialog.locator('[data-color-apply]').click()
                    expect(editor.locator(COLOR_NODE + ' strong')).to_have_css('color','rgb(154, 59, 240)')
                    assert 'data-color="#9a3bf0"' in source(page)
            check('invalid hex cannot mutate content; valid custom hex is normalized', invalid_hex)

            def unsupported(kind):
                bodies = {
                    'italic': 'Before *italic words* after.',
                    'link': 'Before [linked words](https://example.com/) after.',
                    'math': 'Before $a_t$ after.',
                    'paragraph': 'First paragraph.\n\nSecond paragraph.',
                }
                with seeded(bodies[kind]) as (page, editor):
                    original = source(page); fixture.rich_mode(page)
                    if kind == 'paragraph':
                        editor.evaluate('''e => { e.focus(); const r=document.createRange();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r); }''')
                    elif kind == 'math':
                        node = editor.locator('[data-component-name="x-math-inline"]')
                        node.evaluate('''n => { n.closest('[data-lexical-editor]').focus();const r=document.createRange();r.selectNodeContents(n.closest('p'));const s=getSelection();s.removeAllRanges();s.addRange(r); }''')
                    else:
                        select_text(page, editor, 'italic words' if kind == 'italic' else 'linked words')
                    page.evaluate('() => new Promise(requestAnimationFrame)')
                    page.get_by_role('button',name='글자색 선택',exact=True).click()
                    expect(page.locator('.cms-color-status')).to_contain_text('일반 글자나 굵은 글자만')
                    assert page.locator(DIALOG).count() == 0
                    assert source(page) == original
            for kind in ('italic','link','math','paragraph'):
                check(f'{kind} selection is rejected without source mutation', lambda kind=kind: unsupported(kind))

            def literals_and_save():
                body = 'Before **selected bold** after.\n\nInline $a_t$ and `literal code`.\n\n$$\ny=Wx\n$$\n\n![fixture](/math-test/assets/fixture.svg)\n\nLast paragraph.'
                with seeded(body) as (page, editor):
                    select_text(page, editor, 'selected bold'); apply_blue(page)
                    colored = editor.locator(COLOR_NODE); colored.click()
                    dialog = page.locator(DIALOG)
                    literal = '<x> & "quotes" \'apostrophe\' $a_t$ **bold?**'
                    dialog.locator('.cms-text-color-text').fill(literal)
                    dialog.locator('[data-color-apply]').click()
                    expect(colored).to_have_text(literal)
                    output = source(page)
                    assert '&lt;x&gt; &amp; &quot;quotes&quot; &#39;apostrophe&#39;' in output
                    assert '![fixture](/math-test/assets/fixture.svg)' in output
                    assert 'Inline $a_t$ and `literal code`.' in output and 'y=Wx' in output
                    fixture.rich_mode(page)
                    expect(colored).to_have_text(literal)
                    assert colored.locator('mjx-container,x,script').count() == 0
                    assert editor.locator('[data-component-name="x-math-inline"]').count() == 1
                    assert editor.locator('[data-component-name="x-math-block"]').count() == 1
                    assert editor.locator('[data-component-name="linked-image"]').count() == 1
                    # Only this isolated profile's OPFS test backend is saved.
                    editor.get_by_text('Last paragraph.',exact=True).click()
                    page.get_by_role('button',name='Save',exact=True).click()
                    page.wait_for_function('''async () => {
                      const root=await navigator.storage.getDirectory();const repo=await root.getDirectoryHandle('sveltia-cms-test');
                      const posts=await repo.getDirectoryHandle('posts');const file=await posts.getFileHandle('review.md');
                      return (await (await file.getFile()).text()).includes('data-color="#3b82f6"');
                    }''')
                    page.get_by_role('button',name='Cancel Editing',exact=True).wait_for(state='hidden')
                    page.get_by_text('Math fixture',exact=True).click()
                    page.locator('[data-lexical-editor=true]').wait_for(state='visible')
                    expect(page.locator('[data-lexical-editor] ' + COLOR_NODE)).to_have_text(literal)
                    page.reload(wait_until='domcontentloaded')
                    page.locator('[data-lexical-editor=true]').wait_for(state='visible')
                    expect(page.locator('[data-lexical-editor] ' + COLOR_NODE)).to_have_text(literal)
                    assert source(page) == output
                    fixture.rich_mode(page)
                    if args.screenshots_dir:
                        page.screenshot(path=str(args.screenshots_dir/'cms-text-color-editor.png'),animations='disabled')
                        page.locator('[data-lexical-editor] '+COLOR_NODE).click()
                        page.locator(DIALOG).screenshot(path=str(args.screenshots_dir/'cms-text-color-dialog.png'),animations='disabled')
            check('literal markup/math stays literal; math/images coexist; save/reload preserves exact source', literals_and_save)

            def no_selection(route='toolbar'):
                with seeded() as (page, editor):
                    caret_end(page, editor)
                    if route == 'toolbar':
                        page.get_by_role('button',name='글자색 선택',exact=True).click()
                    else:
                        page.get_by_role('button',name='Insert',exact=True).click()
                        page.get_by_role('menuitem',name='글자색',exact=True).click()
                    expect(page.locator('.cms-color-status')).to_contain_text('먼저 선택')
                    assert page.locator(DIALOG).count() == 0
                    editor.get_by_text('selected bold',exact=True).click()
                    assert source(page) == SIMPLE
            check('collapsed selection gives guidance without insertion', no_selection)
            check('native Insert with collapsed selection closes menu and preserves usable editor', lambda: no_selection('menu'))

            def regular_bold():
                with seeded('Before selected plain after.') as (page, editor):
                    select_text(page, editor, 'selected plain')
                    page.keyboard.press('Meta+b')
                    expect(editor.locator('strong')).to_have_text('selected plain')
                    assert editor.locator(COLOR_NODE).count() == 0
                    assert source(page) == 'Before **selected plain** after.'
                    fixture.rich_mode(page)
                    select_text(page, editor, 'selected plain')
                    apply_blue(page)
                    assert 'data-color="#3b82f6"' in source(page)
            check('ordinary Cmd+B remains normal bold; color toolbar still works after mode change', regular_bold)

            def draft_roundtrip():
                with seeded(args.draft.read_text()) as (page, editor):
                    initial = source(page)
                    assert initial.strip() == args.draft.read_text().strip()
                    fixture.rich_mode(page)
                    assert source(page) == initial
            if args.draft:
                check('latest saved private draft keeps exact source through rich/raw cycle', draft_roundtrip)
            browser.close()
    finally:
        server.shutdown(); server.server_close()
    report = {'passed':sum(r['passed'] for r in results),'total':len(results),'checks':results}
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
    if args.screenshots_dir:
        (args.screenshots_dir/'text-color-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    if not all(r['passed'] for r in results):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
