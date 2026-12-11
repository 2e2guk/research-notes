#!/usr/bin/env python3
"""Exercise math dialog focus/Enter in a long, isolated CMS test document.

Uses check_math_editor's test-repo backend; no user session or draft is opened.
Assertions use the real DOM selection and saved Markdown, not editor internals.
"""
from __future__ import annotations

import argparse
from functools import partial
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import threading

import check_math_editor as fixture
from playwright.sync_api import expect, sync_playwright


def caret_at_end(page, paragraph):
    paragraph.click()
    paragraph.evaluate("""node => {
      const range = document.createRange(); range.selectNodeContents(node); range.collapse(false);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    }""")
    page.evaluate('() => new Promise(requestAnimationFrame)')


def scroll_top(editor):
    return editor.evaluate("""node => {
      for (let parent = node.parentElement; parent; parent = parent.parentElement) {
        if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent.scrollTop;
      }
      return document.scrollingElement.scrollTop;
    }""")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--browser', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--screenshots-dir', type=Path)
    args = parser.parse_args()
    root = args.source_dir.resolve()
    fixture.SOURCE = '\n\n'.join(
        [f'Paragraph {i:03}: Long document position test. ' * 3 for i in range(40)]
        + ['Middle anchor.', 'Following middle paragraph.',
           '$$\nx_{old}=1\n$$', 'After existing equation.',
           '![fixture](/math-test/assets/fixture.svg)', 'Code `$not_math$` stays code.']
        + [f'Paragraph {i:03}: Long document position test. ' * 3 for i in range(40, 60)]
        + ['Final anchor.']
    )
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(fixture.FixtureHandler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    checks, errors = [], []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=args.browser, headless=True)
            for location, confirmation in [('Middle anchor.', 'click'), ('Final anchor.', 'keyboard')]:
                context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='en-US', reduced_motion='reduce')
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)))
                fixture.open_fixture(page, base)
                editor = fixture.rich_mode(page)
                caret_at_end(page, editor.get_by_text(location, exact=True))
                before_scroll = scroll_top(editor)
                assert before_scroll > 500, 'Fixture must exercise an off-screen document start'
                page.locator('button[aria-label="블록 수식"]').click()
                dialog = page.locator('dialog[open]').filter(has=page.locator('.cms-math-block-field'))
                field = dialog.locator('.cms-math-input')
                field.fill(r'y_{t,1}=a_t')

                # Enter in the formula source is a newline, not a document command.
                field.press('End')
                field.press('Enter')
                expect(dialog).to_be_visible()
                expect(field).to_be_focused()
                assert '\n' in field.input_value()
                field.fill(r'y_{t,1}=a_t')
                insert = dialog.get_by_role('button', name='Insert', exact=True)
                if confirmation == 'keyboard':
                    insert.focus()
                    page.keyboard.press('Enter')
                else:
                    insert.click()
                expect(dialog).to_be_hidden()
                expect(editor).to_be_focused()
                page.wait_for_function("""() => {
                  const editor = document.querySelector('[data-lexical-editor=true]');
                  const node = getSelection()?.anchorNode;
                  if (!node || !editor.contains(node)) return false;
                  let paragraph = node.nodeType === 1 ? node : node.parentElement;
                  while (paragraph.parentElement !== editor) paragraph = paragraph.parentElement;
                  return paragraph.previousElementSibling?.dataset.componentName === 'x-math-block';
                }""", timeout=5000)
                assert scroll_top(editor) >= before_scroll - 100, 'Inserting math jumped toward document start'

                # Do not click/refocus the editor: continue exactly where the dialog left it.
                page.keyboard.press('Enter')
                marker = f'CONTINUED_AFTER_{confirmation.upper()}'
                page.keyboard.type(marker)
                assert scroll_top(editor) >= before_scroll - 100, 'Enter after math jumped toward document start'
                if args.screenshots_dir:
                    args.screenshots_dir.mkdir(parents=True, exist_ok=True)
                    page.screenshot(path=str(args.screenshots_dir / f'math-enter-{confirmation}.png'))
                source = fixture.source_mode(page).input_value()
                assert source.startswith('Paragraph 000:'), 'Typing changed the start of the document'
                assert source.index(location) < source.index('y_{t,1}=a_t') < source.index(marker), source[-500:]
                if location == 'Middle anchor.':
                    assert source.index(marker) < source.index('Following middle paragraph.')
                assert '![fixture](/math-test/assets/fixture.svg)' in source
                assert '`$not_math$`' in source
                checks.append(f'{location} {confirmation}: insert, Enter and typing remain after the equation; surrounding text/image/code preserved')
                context.close()

            # Editing and cancelling an existing equation must not lose its position.
            context = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='en-US', reduced_motion='reduce')
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            fixture.open_fixture(page, base)
            editor = fixture.rich_mode(page)
            equation = editor.locator('[data-component-name="x-math-block"]')
            equation.click()
            dialog = page.locator('dialog[open]').filter(has=page.locator('.cms-math-block-field'))
            field = dialog.locator('.cms-math-input')
            field.fill('cancelled_value')
            cancelled_field = field.element_handle()
            dialog.get_by_role('button', name='Cancel', exact=True).click()
            expect(dialog).to_be_hidden()
            # Native close removes `open` before its exit transition unmounts
            # the field. Reopen a completed session, not that closing control.
            page.wait_for_function('(input) => !input.isConnected', arg=cancelled_field)
            equation.click()
            expect(field).to_have_value('x_{old}=1')
            field.fill('x_{new}=2')
            updated_field = field.element_handle()
            dialog.get_by_role('button', name='Update', exact=True).click()
            expect(dialog).to_be_hidden()
            expect(editor).to_be_focused()
            # Restoring the caret must not add document mutations or break undo.
            page.wait_for_function('(input) => !input.isConnected', arg=updated_field)
            page.keyboard.press('Meta+z')
            equation.click()
            expect(field).to_have_value('x_{old}=1')
            field.fill('x_{new}=2')
            dialog.get_by_role('button', name='Update', exact=True).click()
            expect(dialog).to_be_hidden()
            expect(editor).to_be_focused()
            page.keyboard.press('Enter')
            page.keyboard.type('CONTINUED_AFTER_UPDATE')
            source = fixture.source_mode(page).input_value()
            assert source.startswith('Paragraph 000:')
            assert 'cancelled_value' not in source
            assert source.index('x_{new}=2') < source.index('CONTINUED_AFTER_UPDATE') < source.index('After existing equation.')
            checks.append('existing equation cancel and undo preserve source; update and Enter continue at its location')
            context.close()
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print(json.dumps({'passed': len(checks), 'checks': checks}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
