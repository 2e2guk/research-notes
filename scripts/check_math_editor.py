#!/usr/bin/env python3
"""Check math authoring in the pinned CMS's actual rich-text editor.

An ephemeral test-repo backend stores seeded entries in an isolated Chromium
profile. The script does not authenticate, access a user profile, or publish.
"""
from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright, expect


SOURCE = r'''Before $a_t$ after.

$$
y = W_0 x + \frac{\alpha}{r}BAx
$$

![fixture](/math-test/assets/fixture.svg)

Code `$not_math$` stays code.

Final paragraph.
'''

CONFIG = {
    'load_config_file': False,
    'backend': {'name': 'test-repo'},
    'media_folder': 'assets',
    'public_folder': '/math-test/assets',
    'collections': [{
        'name': 'posts', 'label': 'Posts', 'folder': 'posts', 'create': True,
        'fields': [
            {'name': 'title', 'widget': 'string'},
            {'name': 'body', 'widget': 'richtext', 'modes': ['rich_text', 'raw'],
             'editor_components': ['image', 'code-block', 'table', 'hr', 'math-inline', 'math-block', 'text-color']},
        ],
    }],
}


class FixtureHandler(SimpleHTTPRequestHandler):
    draft_source = None
    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = self.path.split('?')[0]
        if path.startswith('/math-test/vendor/'):
            self.path = self.path.replace('/math-test/vendor/', '/admin/vendor/', 1)
            return super().do_GET()
        routes = {
            '/math-test/seed.json': ('application/json', json.dumps({'files': ['posts/review.md', 'assets/fixture.svg']})),
            '/math-test/posts/review.md': ('text/plain', '---\ntitle: Math fixture\n---\n\n' + SOURCE),
            '/math-test/assets/fixture.svg': ('image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="teal"/></svg>'),
        }
        if self.draft_source is not None:
            routes['/math-test/seed.json'] = ('application/json', json.dumps({'files': ['posts/review.md', 'posts/draft.md', 'assets/fixture.svg']}))
            routes['/math-test/posts/draft.md'] = ('text/plain', '---\ntitle: Actual draft fixture\n---\n\n' + self.draft_source)
        if path == '/math-test/':
            routes[path] = ('text/html', '''<!doctype html><html lang="en"><head>
<meta charset="UTF-8"><link rel="cms-seed-url" href="/math-test/seed.json">
<script>window.CMS_MANUAL_INIT=true</script>
<link rel="stylesheet" href="/admin/math-preview.css">
<link rel="stylesheet" href="/admin/math-editor.css">
<link rel="stylesheet" href="/admin/reading-preview.css">
<link rel="stylesheet" href="/admin/text-color-dialog.css">
<link rel="stylesheet" href="/admin/text-color-editor.css">
</head><body><script src="/admin/vendor/sveltia-cms.js"></script>
<script src="/admin/math-preview.js"></script><script src="/admin/math-editor.js"></script>
<script src="/admin/text-color-dialog.js"></script><script src="/admin/text-color-editor.js"></script>
<script>CMS.init({config:''' + json.dumps(CONFIG) + '''});</script></body></html>''')
        if path in routes:
            mime, body = routes[path]
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.end_headers()
            self.wfile.write(body.encode())
            return
        return super().do_GET()


def open_fixture(page, base, title='Math fixture'):
    page.goto(base + '/math-test/', wait_until='domcontentloaded')
    page.get_by_role('button', name='Start Demo', exact=True).click()
    page.get_by_role('button', name='Get Started', exact=True).click()
    page.get_by_text(title, exact=True).click()
    page.locator('[data-lexical-editor=true]').wait_for()


def source_mode(page):
    raw = page.locator('textarea[id$="-plain-text"]')
    if not raw.is_visible():
        page.get_by_role('button', name='Edit in Markdown', exact=True).click()
    raw.wait_for(state='visible')
    return raw


def rich_mode(page):
    editor = page.locator('[data-lexical-editor=true]')
    if not editor.is_visible():
        page.get_by_role('button', name='Edit in Markdown', exact=True).click()
    editor.wait_for(state='visible')
    return editor


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--browser', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--screenshots-dir', type=Path)
    parser.add_argument('--draft', type=Path, help='Private local Markdown to seed; remains in localhost/isolated browser')
    args = parser.parse_args()
    root = args.source_dir.resolve()
    if args.draft:
        FixtureHandler.draft_source = args.draft.read_text()
    assert (root / 'admin/math-editor.js').is_file(), 'Math editor implementation is required'
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(FixtureHandler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    checks = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=args.browser, headless=True)
            context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='en-US', reduced_motion='reduce',color_scheme='dark')
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            def screenshot(name, locator=None):
                if args.screenshots_dir:
                    args.screenshots_dir.mkdir(parents=True, exist_ok=True)
                    (locator or page).screenshot(path=str(args.screenshots_dir / name), animations='disabled')
            open_fixture(page, base)
            editor = rich_mode(page)
            try:
                page.wait_for_function('document.querySelectorAll("[data-lexical-editor] mjx-container").length>=1', timeout=45000)
            except Exception:
                print(json.dumps({'errors': errors, 'editor': editor.inner_html(), 'body': page.locator('body').inner_text()}, ensure_ascii=False), flush=True)
                raise
            assert editor.locator('code').inner_text() == '$not_math$'
            assert editor.locator('[data-component-name="linked-image"]').count() == 1
            assert editor.locator('[data-component-name="x-math-block"]').count() == 1
            checks.append('seeded inline/block equations coexist with images and code')
            raw = source_mode(page).input_value()
            assert '$a_t$' in raw and r'\frac{\alpha}{r}BAx' in raw
            assert '![fixture](/math-test/assets/fixture.svg)' in raw
            assert '<mjx-' not in raw and 'data-cms-math' not in raw
            rich_mode(page)
            checks.append('rich/raw round trip preserves TeX and image Markdown')
            inline = editor.locator('[data-component-name="x-math-inline"]').first
            inline.click()
            dialog = page.locator('.cms-math-dialog[open]')
            field = dialog.locator('.cms-math-input')
            expect(field).to_have_value('a_t')
            field.fill('a_{t+1}')
            dialog.locator('.cms-math-live mjx-mn').wait_for()
            screenshot('cms-inline-dialog.png', dialog)
            dialog.locator('[data-math-cancel]').click()
            inline.click()
            expect(field).to_have_value('a_t')
            field.fill('a_{t+1}')
            dialog.locator('[data-math-apply]').click()
            inline.click()
            expect(field).to_have_value('a_{t+1}')
            dialog.locator('[data-math-cancel]').click()
            checks.append('inline click, live preview, cancel/reopen and apply')
            editor.focus()
            page.keyboard.press('Meta+z')
            inline.click()
            expect(field).to_have_value('a_t')
            dialog.locator('[data-math-cancel]').click()
            checks.append('inline editing participates in native undo history')

            block = editor.locator('[data-component-name="x-math-block"]').first
            block.click()
            block_dialog = page.locator('dialog[open]').filter(has=page.locator('.cms-math-block-field'))
            block_field = block_dialog.locator('.cms-math-input')
            expect(block_field).to_have_value(r'y = W_0 x + \frac{\alpha}{r}BAx')
            block_field.fill('')
            block_dialog.get_by_role('button',name='Update',exact=True).click()
            expect(block_dialog).to_be_visible()
            expect(block_dialog.get_by_role('alert')).to_contain_text('수식을 입력해 주세요.')
            block_field.fill('$$x$$')
            block_dialog.get_by_role('button',name='Update',exact=True).click()
            expect(block_dialog).to_be_visible()
            expect(block_dialog.get_by_role('alert')).to_contain_text('앞뒤의 $$')
            block_dialog.get_by_role('button',name='Cancel',exact=True).click()
            block.click()
            expect(block_field).to_have_value(r'y = W_0 x + \frac{\alpha}{r}BAx')
            checks.append('empty block and pasted delimiters are rejected without changing source')
            matrix = r'\begin{bmatrix} x_1 & x_2 \\ y_1 & y_2 \end{bmatrix}'
            block_field.fill(matrix)
            block_dialog.locator('.cms-math-live mjx-mtable').wait_for()
            block_dialog.get_by_role('button',name='Cancel',exact=True).click()
            block.click()
            expect(block_field).to_have_value(r'y = W_0 x + \frac{\alpha}{r}BAx')
            block_field.fill(matrix)
            block_dialog.get_by_role('button',name='Update',exact=True).click()
            block.click()
            expect(block_field).to_have_value(matrix)
            block_dialog.locator('.cms-math-live mjx-mtable').wait_for()
            screenshot('cms-block-dialog.png', block_dialog)
            block_dialog.get_by_role('button',name='Cancel',exact=True).click()
            checks.append('block live preview, cancel/reopen, update and matrix source preservation')

            # A syntax error remains editable and survives apply without data loss.
            inline.click()
            field.fill(r'\frac{')
            dialog.locator('.cms-math-live [data-cms-math-status="error"]').wait_for()
            expect(field).to_have_value(r'\frac{')
            dialog.locator('[data-math-apply]').click()
            inline.click()
            expect(field).to_have_value(r'\frac{')
            field.fill(r'\href{javascript:alert(1)}{x}')
            dialog.locator('.cms-math-live [data-cms-math-status="ready"]').wait_for()
            assert dialog.locator('.cms-math-live a[href]').count() == 0
            field.fill('a_t')
            dialog.locator('[data-math-apply]').click()
            checks.append('malformed TeX remains editable; unsafe TeX URL cannot create a link')

            # Use standard DOM selection to put the caret at the end, then real toolbar controls.
            def caret_at_end():
                editor.evaluate('''node => {node.focus();const r=document.createRange();r.selectNodeContents(node);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);}''')
                page.evaluate('() => new Promise(requestAnimationFrame)')
            caret_at_end()
            page.get_by_role('button', name='Insert', exact=True).click()
            page.get_by_role('menuitem', name='인라인 수식', exact=True).click()
            field.fill('z_{new}=3')
            dialog.locator('[data-math-cancel]').click()
            assert editor.locator('[data-component-name="x-math-inline"]').count() == 1
            caret_at_end()
            page.get_by_role('button', name='Insert', exact=True).click()
            page.get_by_role('menuitem', name='인라인 수식', exact=True).click()
            field.fill('z_{new}=3')
            dialog.locator('[data-math-apply]').click()
            expect(editor.locator('[data-component-name="x-math-inline"]')).to_have_count(2)
            checks.append('toolbar inserts inline equation; cancel inserts nothing')
            caret_at_end()
            page.locator('button[aria-label="블록 수식"]').click()
            block_field.fill(r'\sum_{i=1}^{7} a_i')
            block_dialog.get_by_role('button',name='Insert',exact=True).click()
            expect(editor.locator('[data-component-name="x-math-block"]')).to_have_count(2)
            checks.append('toolbar inserts block equation')
            final_source = source_mode(page).input_value()
            for value in ('$a_t$', '$z_{new}=3$', matrix, r'\sum_{i=1}^{7} a_i', '![fixture](/math-test/assets/fixture.svg)', '`$not_math$`'):
                assert value in final_source, (value,final_source)
            assert '<mjx-' not in final_source
            rich_mode(page)
            screenshot('cms-math-editor.png')
            checks.append('edited/inserted math serializes to TeX while preserving image and code')

            # Save only into this isolated browser's OPFS test repository.
            page.get_by_role('button',name='Save',exact=True).click()
            page.wait_for_function('''async () => {
              const root=await navigator.storage.getDirectory();const repo=await root.getDirectoryHandle('sveltia-cms-test');
              const posts=await repo.getDirectoryHandle('posts');const file=await posts.getFileHandle('review.md');
              return (await (await file.getFile()).text()).includes('z_{new}=3');
            }''')
            checks.append('save writes TeX to isolated test backend')

            if args.draft:
                draft_context = browser.new_context(viewport={'width':1440,'height':1000},locale='en-US',reduced_motion='reduce')
                draft_page = draft_context.new_page()
                open_fixture(draft_page,base,'Actual draft fixture')
                draft_source = source_mode(draft_page).input_value()
                assert draft_source.strip() == FixtureHandler.draft_source.strip(), 'Initial draft source changed'
                rich_mode(draft_page)
                roundtrip = source_mode(draft_page).input_value()
                assert roundtrip == draft_source, 'Actual draft source changed on rich/raw round trip'
                checks.append('actual private draft preserves exact Markdown through rich/raw round trip')
                print('ACTUAL DRAFT: exact source preserved',len(draft_source),'characters',flush=True)
                draft_context.close()

            offline_context = browser.new_context(viewport={'width':1440,'height':1000},locale='en-US',reduced_motion='reduce')
            offline = offline_context.new_page()
            offline.route('**/mathjax@3.2.2/**', lambda route: route.abort())
            open_fixture(offline,base)
            offline.locator('[data-lexical-editor] [data-component-name="x-math-inline"]').click()
            offline_dialog = offline.locator('.cms-math-dialog[open]')
            offline_dialog.locator('.cms-math-live [data-cms-math-status="unavailable"]').wait_for(timeout=30000)
            offline_field = offline_dialog.locator('.cms-math-input')
            expect(offline_field).to_have_value('a_t')
            offline_field.fill('offline_x')
            offline_dialog.locator('[data-math-apply]').click()
            # Native Sveltia disables formatting while a component is focused.
            # Returning focus to the document restores the normal toolbar.
            offline.locator('[data-lexical-editor=true]').get_by_text('Final paragraph.',exact=True).click()
            assert '$offline_x$' in source_mode(offline).input_value()
            checks.append('MathJax network failure keeps equation editing and source usable')
            offline_context.close()

            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print(json.dumps({'passed': len(checks), 'checks': checks}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
