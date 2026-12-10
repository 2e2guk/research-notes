#!/usr/bin/env python3
"""Exercise the pinned CMS Markdown/sanitizer pipeline and preview-only math rendering.

Requires Playwright for Python and an installed Chromium/Chrome. Does not connect
any user browser profile, authenticate, save a CMS entry, or publish content.
"""
from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import threading

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--browser', default='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    parser.add_argument('--screenshots-dir', type=Path)
    parser.add_argument('--draft', type=Path, help='Optional private local Markdown to render; never uploaded')
    args = parser.parse_args()
    root = args.source_dir.resolve()
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    results = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=args.browser, headless=True)
            context = browser.new_context(viewport={'width':1200,'height':800})
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            # Manual initialization exposes the exact real renderer without login.
            page.goto(base + '/admin/help.html', wait_until='domcontentloaded')
            page.set_content('''<!doctype html><html><head><meta charset="utf-8">
<style>body{background:#17191d;color:#eee;font:19px system-ui;margin:30px}main{border:1px solid #586170;padding:24px;border-radius:12px}textarea{width:95%;height:75px;background:#252a30;color:#eee}#editor{margin:16px}</style>
<script>window.CMS_MANUAL_INIT=true</script></head><body>
<h1>CMS math preview verification</h1><textarea id="source">Untouched source: $raw_x$</textarea>
<div id="editor" contenteditable="true">Untouched editor: $$raw_y$$</div><main id="preview"></main>
</body></html>''')
            page.add_script_tag(url=base + '/admin/vendor/sveltia-cms.js')
            page.add_style_tag(url=base + '/admin/math-preview.css')
            page.add_script_tag(url=base + '/admin/math-preview.js')
            page.evaluate('''() => {
              window.disposers = new Map();
              window.show = (id, value) => {
                window.disposers.get(id)?.();
                let host = document.getElementById(id);
                if (!host) {host=document.createElement('section');host.id=id;document.body.append(host);}
                window.disposers.set(id, CMS.renderRichText(host, value));
              };
            }''')
            source_before = page.locator('#source').input_value()
            editor_before = page.locator('#editor').inner_html()

            def check_visible_math(target_page, selector):
                """CHTML must actually draw glyphs, rather than expose only assistive MathML."""
                target_page.evaluate('document.fonts.ready')
                findings = target_page.locator(selector).evaluate_all('''nodes => nodes.map(node => {
                  const container = node.querySelector('mjx-container');
                  const math = container.querySelector('mjx-math');
                  const glyphs = [...math.querySelectorAll('mjx-c')];
                  return {
                    display: container.getAttribute('display') === 'true',
                    expectedDisplay: node.dataset.cmsMathDisplay === 'true',
                    width: math.getBoundingClientRect().width,
                    // U+2061..2064 are intentional invisible math operators.
                    missingGlyphs: glyphs.filter(g => !/mjx-c206[1-4](?:\\s|$)/.test(g.className) && ['none','normal','""'].includes(
                      getComputedStyle(g, '::before').content)).map(g => g.className),
                  };
                })''')
                assert all(f['width'] > 0 and not f['missingGlyphs'] and
                           f['display'] == f['expectedDisplay'] for f in findings), findings
                return findings

            def show(md: str, count: int, name: str, host='preview'):
                page.evaluate('async ([id,md]) => {window.show(id,md); await new Promise(requestAnimationFrame);}', [host,md])
                page.wait_for_function('''([id,n]) => {
                  const host=document.getElementById(id);
                  return host.querySelectorAll('mjx-container').length===n &&
                    !host.querySelector('[data-cms-math-status="loading"]');
                }''', arg=[host,count], timeout=45000)
                assert page.locator(f'#{host} [data-mjx-error],#{host} mjx-merror').count()==0, name
                check_visible_math(page, f'#{host} [data-cms-math]')
                results.append(name)

            action = r'a_t = [\Delta x_t,\Delta y_t,\Delta z_t,\Delta \phi_t,\Delta \theta_t,\Delta \psi_t,g_t]'
            show('7D robot action은 다음과 같이 표현한다.\n\n$$\n'+action+'\n$$',1,'real CMS: user action equation')
            # Capture inputs to the actual MathJax converter, not a duplicate parser.
            page.evaluate('''() => {
              window.convertedTex=[];
              const original=MathJax.tex2chtmlPromise.bind(MathJax);
              MathJax.tex2chtmlPromise=(tex,options)=>{
                window.convertedTex.push(tex);return original(tex,options);
              };
            }''')
            inline = r'a_t \in \mathbb{R}^{7}'
            show('State $'+inline+'$ and a normal sentence.',1,'inline math')
            assert inline in page.evaluate('window.convertedTex')

            matrix = r'\begin{bmatrix} x_1 & x_2 \\ y_1 & y_2 \end{bmatrix}'
            aligned = r'\begin{aligned} y &= W_0 x + \frac{\alpha}{r}BAx \\ \mathcal{L}_{\mathrm{action}} &= -\sum_{i=1}^{7}\log p(a_i) \end{aligned}'
            show('$$\n'+matrix+'\n$$\n\n$$\n'+aligned+'\n$$',2,'matrix and aligned TeX survive Markdown/sanitizer')
            converted=page.evaluate('window.convertedTex')
            assert matrix in converted and aligned in converted, converted
            assert page.locator('#preview em').count()==0

            show('`$inline_code$`\n\n```latex\n$$\nfenced_code\n$$\n```\n\nRegular $x^2$.',1,'code spans and fenced code excluded')
            assert '$inline_code$' in page.locator('#preview code').all_text_contents()
            assert '$$\nfenced_code\n$$' in page.locator('#preview pre').inner_text()

            show(r'Escaped \$5, prices $5 and $10, and $x$.',1,'escaped dollar and currency remain text')
            show(r'$\href{javascript:alert(1)}{x}$',1,'unsafe TeX URLs removed')
            assert page.locator('#preview a[href]').count()==0
            show('$$\nx_{old}=1\n$$',1,'initial equation')
            show('$$\nx_{new}=2\n$$',1,'updated equation replaces prior output')
            assert 'x_{new}=2' in page.evaluate('window.convertedTex')
            show('Equation removed.',0,'removing all equations')
            assert page.locator('#preview').inner_text().strip()=='Equation removed.'
            show('New pane $z=3$.',1,'new preview pane',host='second-preview')
            page.evaluate('''() => {window.disposers.get('second-preview')(); document.getElementById('second-preview').remove();}''')
            show('$$\na=4\n$$',1,'remaining pane after detached preview')

            # Incomplete input must stay editable/readable and not retry forever.
            show('Pending input: $x +\n\nNormal text.',0,'incomplete math remains text')
            assert '$x +' in page.locator('#preview').inner_text()
            assert page.locator('#source').input_value()==source_before
            assert page.locator('#editor').inner_html()==editor_before
            assert page.locator('#editor mjx-container').count()==0
            results.append('source textarea and contenteditable unchanged')

            show('7D robot action은 다음과 같이 표현한다.\n\n$$\n'+action+'\n$$\n\nLoRA: $y=W_0x+\\frac{\\alpha}{r}BAx$.',2,'final user preview')
            if args.screenshots_dir:
                args.screenshots_dir.mkdir(parents=True,exist_ok=True)
                page.locator('#preview').screenshot(path=str(args.screenshots_dir/'cms-math-preview.png'))
            # Retry is explicit; a failed CDN request must not trigger a busy loop.
            failed_page = context.new_page()
            failed_page.goto(base + '/admin/help.html', wait_until='domcontentloaded')
            failed_page.set_content('<script>window.CMS_MANUAL_INIT=true</script><textarea id="source">Keep me</textarea><main id="preview"></main>')
            blocked_requests = []
            def block_math(route):
                blocked_requests.append(route.request.url)
                route.abort()
            failed_page.route('**/mathjax@3.2.2/**', block_math)
            failed_page.add_script_tag(url=base + '/admin/vendor/sveltia-cms.js')
            failed_page.add_style_tag(url=base + '/admin/math-preview.css')
            failed_page.add_script_tag(url=base + '/admin/math-preview.js')
            failed_page.evaluate("() => {window.removeFailure=CMS.renderRichText(document.getElementById('preview'),'$x=1$');}")
            
            try:
                failed_page.locator('.cms-math-notice').wait_for(timeout=30000)
            except Exception:
                print(json.dumps({'blocked':blocked_requests,'failed_html':failed_page.locator('#preview').inner_html(),'math':failed_page.evaluate('typeof window.MathJax'), 'api':failed_page.evaluate('typeof window.CMSMathPreview')},ensure_ascii=False),flush=True)
                raise
            assert '$x=1$' in failed_page.locator('#preview').inner_text()
            before_retry = len(blocked_requests)
            failed_page.evaluate('async () => {await CMSMathPreview.render(); await CMSMathPreview.render();}')
            assert len(blocked_requests)==before_retry==1
            assert failed_page.locator('#source').input_value()=='Keep me'
            failed_page.unroute('**/mathjax@3.2.2/**', block_math)
            failed_page.get_by_role('button',name='다시 시도').click()
            failed_page.wait_for_function("document.querySelector('#preview mjx-container')",timeout=45000)
            assert failed_page.locator('.cms-math-notice').count()==0
            results.append('CDN failure preserves input, avoids loop, and explicit retry recovers')
            if args.draft:
                draft = args.draft.read_text()
                page.evaluate('async (md) => {window.show("preview",md); await new Promise(requestAnimationFrame);}',draft)
                page.wait_for_function("document.querySelector('#preview mjx-container') && [...document.querySelectorAll('#preview [data-cms-math]')].every(node => node.dataset.cmsMathStatus === 'ready')",timeout=45000)
                assert page.locator('#preview [data-mjx-error],#preview mjx-merror').count()==0
                check_visible_math(page, '#preview [data-cms-math]')
                if args.screenshots_dir:
                    page.locator('#preview [data-cms-math]').first.screenshot(path=str(args.screenshots_dir/'cms-actual-draft-equation.png'))
                results.append('actual local user draft renders through real CMS pipeline')

            # Initializing the real app injects its universal vertical-align:top reset.
            # A manual-init renderer alone misses the interaction with MathJax layout.
            styled_page = context.new_page()
            styled_page.goto(base + '/admin/', wait_until='domcontentloaded')
            styled_page.wait_for_function('window.CMS && window.CMSMathPreview')
            styled_page.evaluate('''() => {
              const fixture = document.createElement('div');
              fixture.id = 'styled-preview';
              fixture.setAttribute('role','document');
              fixture.style.cssText = 'position:fixed;inset:20px;z-index:100000;background:#1b2024;color:#ddd;padding:30px;font:30px/1.6 system-ui;overflow:auto';
              document.body.append(fixture);
              const probe=document.createElement('span');probe.id='reset-probe';fixture.append(probe);
            }''')
            styled_page.wait_for_function("getComputedStyle(document.getElementById('reset-probe')).verticalAlign==='top'")
            styled_page.evaluate("() => {window.disposeStyled=CMS.renderRichText(document.getElementById('styled-preview'),'Initial $x$.');}")
            styled_page.wait_for_function("document.querySelector('#styled-preview [data-cms-math-status=ready]')", timeout=45000)
            check_visible_math(styled_page, '#styled-preview [data-cms-math]')
            styled_page.evaluate("window.initialMathStyle=document.getElementById('MJX-CHTML-styles')")
            styled_markdown = ('7D robot action $[\\Delta X, \\Delta \\theta, \\Delta Grip]$ 으로 표현한다.\n\n'
                               'Inline $a_t$, fraction $\\frac{a}{b}$ and $x^2$.\n\n$$\n' + matrix + '\n$$')
            styled_page.evaluate('''md => {
              window.disposeStyled();
              window.disposeStyled=CMS.renderRichText(document.getElementById('styled-preview'),md);
            }''', styled_markdown)
            styled_page.wait_for_function("document.querySelectorAll('#styled-preview [data-cms-math-status=ready]').length===5", timeout=45000)
            check_visible_math(styled_page, '#styled-preview [data-cms-math]')
            assert styled_page.evaluate("document.getElementById('MJX-CHTML-styles')===window.initialMathStyle && window.initialMathStyle.sheet.cssRules.length>0")
            alignment = styled_page.locator('#styled-preview .cms-math-preview[data-cms-math-display="false"]').evaluate_all('''nodes => nodes.map(node => ({
              wrapper:getComputedStyle(node).verticalAlign,
              container:getComputedStyle(node.querySelector('mjx-container')).verticalAlign,
              math:getComputedStyle(node.querySelector('mjx-math')).verticalAlign,
              assistive:[...node.querySelectorAll('mjx-assistive-mml')].every(m => getComputedStyle(m).position==='absolute' && getComputedStyle(m).clip!=='auto'),
            }))''')
            assert all(a['wrapper']==a['container']=='baseline' and a['math']!='top' and a['assistive'] for a in alignment), alignment
            if args.screenshots_dir:
                styled_page.locator('#styled-preview').screenshot(path=str(args.screenshots_dir/'cms-real-styles-preview.png'))
            results.append('initialized CMS reset: inline baseline, visible CHTML, new glyphs and one connected stylesheet')
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print(json.dumps({'passed':len(results),'checks':results},ensure_ascii=False,indent=2))
    return 0

if __name__=='__main__':
    raise SystemExit(main())
