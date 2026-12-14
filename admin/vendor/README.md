# Vendored Sveltia CMS 5.3.0

Official npm package: https://registry.npmjs.org/@sveltia/cms/-/cms-5.3.0.tgz
Source and MIT license: https://github.com/sveltia/sveltia-cms
See VERSION.txt for package integrity and LICENSE.txt for the license.

The dist JS bundle and all lazy-loaded dist/chunks/*.js are included. All locales
and the original package font assets (with licenses) are local too.

The locale fetch base `https://unpkg.com/@sveltia/cms@5.3.0/locales`
is replaced with `./vendor/locales`, relative to the admin document. This keeps
Korean UI working on first offline launch. The upload hook is documented below.
`fonts/local-fonts.css` selects local fonts using distinct family names.

The core editor and normal PNG/JPEG image operations work locally. Optional
PDF previews, HEIC conversion, syntax highlighting and remote image sources may
still require the network. Do not claim every optional CMS feature works offline.

To upgrade, download a reviewed official npm release; verify its integrity;
replace the bundle, all chunks, locales and fonts together; reapply and verify the
locale and upload changes. Run image/save/reopen and network-blocked QA.

## Local image processing

The second local change runs `globalThis.optimizeNotesImage` in the shared
`gqe` upload function after validation and filename handling, before the
existing `if(n)try{e=await ONe(e,n)}` transform. It skips configured transforms
and keeps the original on errors. The asset dialog also checks for this hook
when setting its processing flag. Keep both hooks when updating Sveltia.

`oxipng/` contains the unchanged single-threaded `codec/pkg/squoosh_oxipng.js`
and `squoosh_oxipng_bg.wasm` from @jsquash/oxipng 2.3.0, plus LICENSE and
codec/LICENSE.codec.md as .txt files. No external image service is involved.
npm tarball integrity:
`sha512-aQ8wiEp6ztlTMXc+RMt/CG8crU3mEHDU+h+JYkIi6ctMhlh8+Ltj5XwQFfBuyzKYrp8NxaFW80Dp824bqjr+zA==`.

The image factory `q5e` also passes each built-in definition from `uD` through
`globalThis.extendNotesImage` (identity fallback). The extension in
`../image-layout.js` keeps the built-in image ID and asset field. It stores
custom layout on the figure, leaving the asset URL and text fields unchanged.
In the rich-text component field loop (`clt`), the lazy field wrapper `i9`
mounts the `notesLayout` field eagerly. This lets the first image's side-by-side
controls update the next image through its native input even below the viewport.
Other fields still mount lazily. Run `scripts/check_image_editor.py` on upgrades.
