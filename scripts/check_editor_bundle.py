#!/usr/bin/env python3
"""Verify the deployed editor includes the exact vendored runtime and no launcher."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys


def verify(source: Path, built: Path) -> None:
    vendor = source / "admin/vendor"
    output_vendor = built / "admin/vendor"
    files = {path.relative_to(vendor): path for path in vendor.rglob("*") if path.is_file()}
    if not files or Path("sveltia-cms.js") not in files:
        raise ValueError("CMS vendor runtime is missing from the source")

    output_files = {
        path.relative_to(output_vendor): path
        for path in output_vendor.rglob("*")
        if path.is_file()
    }
    missing = files.keys() - output_files.keys()
    extra = output_files.keys() - files.keys()
    changed = [
        name for name in files.keys() & output_files.keys()
        if files[name].read_bytes() != output_files[name].read_bytes()
    ]
    if missing or extra or changed:
        raise ValueError(
            f"CMS vendor output differs: missing={sorted(map(str, missing))}; "
            f"extra={sorted(map(str, extra))}; changed={sorted(map(str, changed))}"
        )

    for relative in ("admin/index.html", "admin/config.yml"):
        if not (built / relative).is_file():
            raise ValueError(f"CMS page or configuration is missing: {relative}")
    if (source / "admin/config.yml").read_bytes() != (built / "admin/config.yml").read_bytes():
        raise ValueError("The deployed CMS configuration differs from its source")

    for name in ("image-layout.js", "image-layout.css", "image-optimizer.js", "png-worker.js", "storage.js", "storage.css"):
        if not (built / "admin" / name).is_file():
            raise ValueError(f"Missing image or storage asset: {name}")
    runtime = (output_vendor / "sveltia-cms.js").read_text()
    if not all(hook in runtime for hook in ("globalThis.extendNotesImage", "globalThis.optimizeNotesImage",
                                            "eager:R(n).name===`notesLayout`")):
        raise ValueError("Reapply the Sveltia image hooks when upgrading the vendor bundle")
    report = json.loads((built / "admin/storage.json").read_text())
    pages_bytes = sum(path.stat().st_size for path in built.rglob("*")
                      if path.is_file() and not path.is_symlink()
                      and not any(part.startswith(".") for part in path.relative_to(built).parts))
    if report["bytes"] != pages_bytes:
        raise ValueError(f"Storage report does not match final Pages files: {report['bytes']} vs {pages_bytes}")
    print(f"PASS: Pages report includes all {pages_bytes} bytes")

    launchers = list(built.rglob("*.command"))
    if launchers or (built / "scripts/serve_editor.py").exists():
        raise ValueError("A local editor launcher or server was included in the public site")

    print(f"PASS: {len(files)} CMS vendor files match byte for byte; config and launcher boundaries verified")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--production-dir", type=Path, default=Path("_site"))
    args = parser.parse_args()
    try:
        verify(args.source_dir.resolve(), args.production_dir.resolve())
    except (OSError, ValueError) as error:
        print(f"FAIL: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
