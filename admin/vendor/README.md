# Vendored Sveltia CMS 5.3.0

Official npm package: https://registry.npmjs.org/@sveltia/cms/-/cms-5.3.0.tgz
Source and MIT license: https://github.com/sveltia/sveltia-cms
See VERSION.txt for package integrity and LICENSE.txt for the license.

The dist JS bundle and all lazy-loaded dist/chunks/*.js are included. All locales
and the original package font assets (with licenses) are local too.

One deliberate bundle change: the locale fetch base `https://unpkg.com/@sveltia/cms@5.3.0/locales`
is replaced with `./vendor/locales`, relative to the admin document. This keeps
Korean UI working on first offline launch. No auth or content logic is modified.
`fonts/local-fonts.css` selects local fonts using distinct family names.

The core editor and normal PNG/JPEG image operations work locally. Optional
PDF previews, HEIC conversion, syntax highlighting and remote image sources may
still require the network. Do not claim every optional CMS feature works offline.

To upgrade, download a reviewed official npm release; verify its integrity;
replace the bundle, all chunks, locales and fonts together; reapply and verify the
single locale URL patch; then run image/save/reopen and network-blocked QA.
