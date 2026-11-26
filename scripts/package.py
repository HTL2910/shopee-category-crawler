#!/usr/bin/env python3
"""Package and verify crawler Shoppe Chrome extension ZIP archives (stdlib only)."""

from __future__ import annotations

import argparse
import json
import re
import struct
import subprocess
import tempfile
import zipfile
from pathlib import Path


def verify_png_size(path: Path, expected: int) -> None:
    data = path.read_bytes()
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"Invalid PNG signature: {path}")
    if data[12:16] != b"IHDR":
        raise AssertionError(f"Missing PNG IHDR chunk: {path}")
    width, height = struct.unpack(">II", data[16:24])
    if (width, height) != (expected, expected):
        raise AssertionError(f"{path}: expected {expected}x{expected}, got {width}x{height}")


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    manifest = json.loads((root / "extension" / "manifest.json").read_text(encoding="utf-8"))
    pkg = json.loads((root / "package.json").read_text(encoding="utf-8"))
    if manifest["version"] != pkg["version"]:
        raise AssertionError(
            f"Version mismatch: manifest.json={manifest['version']} != package.json={pkg['version']}"
        )

    parser = argparse.ArgumentParser(description="Package crawler Shoppe Chrome extension.")
    parser.add_argument(
        "output",
        nargs="?",
        help="Output ZIP path (default: output/crawler-Shoppe-v<version>.zip)",
    )
    parser.add_argument(
        "--runtime-only",
        action="store_true",
        help="Package only extension runtime files (Chrome Web Store ready; omits development/ and docs).",
    )
    args = parser.parse_args()

    suffix = "-runtime" if args.runtime_only else ""
    default_out = root / "output" / f"crawler-Shoppe-v{manifest['version']}{suffix}.zip"
    out = Path(args.output).resolve() if args.output else default_out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)

    for js_file in sorted((root / "extension").glob("*.js")):
        subprocess.run(["node", "--check", str(js_file)], check=True)

    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted((root / "extension").rglob("*")):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(root / "extension"))
        if not args.runtime_only:
            zf.write(root / "README.md", "HUONG-DAN.md")
            zf.write(root / "TEST-REPORT.md", "KIEM-THU.md")
            for file_path in sorted(root.rglob("*")):
                if not file_path.is_file() or file_path.resolve() == out:
                    continue
                rel = file_path.relative_to(root)
                if not any(part in rel.parts for part in (".git", "node_modules", "output")):
                    zf.write(file_path, Path("development") / rel)

    with tempfile.TemporaryDirectory() as td:
        with zipfile.ZipFile(out) as zf:
            assert zf.testzip() is None
            names = zf.namelist()
            assert "manifest.json" in names
            assert not any(".." in Path(n).parts or n.startswith("/") for n in names)
            if args.runtime_only:
                assert not any(n.startswith("development/") for n in names)
            zf.extractall(td)
        base = Path(td)
        refs = [
            manifest["background"]["service_worker"],
            manifest["action"]["default_popup"],
            *manifest["icons"].values(),
        ]
        for cs in manifest["content_scripts"]:
            refs.extend(cs["js"])
        refs += re.findall(
            r'(?:src|href)="([^"]+)"',
            (base / "popup.html").read_text(encoding="utf-8"),
        )
        for ref in refs:
            assert (base / ref).is_file(), f"Missing referenced file: {ref}"
        for size, icon_rel in manifest["icons"].items():
            verify_png_size(base / icon_rel, int(size))

    print(
        json.dumps(
            {
                "file": str(out),
                "bytes": out.stat().st_size,
                "version": manifest["version"],
                "runtimeOnly": args.runtime_only,
                "manifestAtRoot": True,
                "references": "valid",
                "zipCRC": "valid",
            }
        )
    )


if __name__ == "__main__":
    main()
