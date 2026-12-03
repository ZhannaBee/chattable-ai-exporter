"""
Build and verify the clean Chrome Web Store upload package:
  dist/chattable-exporter-v1.0.0.zip

Only runtime files under extension/ are included (no tests, docs, or build scripts).
"""

from __future__ import annotations

import json
from pathlib import Path
import sys
import zipfile

ROOT_DIR = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT_DIR / "extension"
DIST_DIR = ROOT_DIR / "dist"

ALLOWED_EXTENSIONS = {".json", ".js", ".css", ".html", ".png", ".svg"}
FORBIDDEN_NAMES = {".ds_store", "thumbs.db"}


def build_zip() -> Path:
    manifest = json.loads((EXT_DIR / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = DIST_DIR / f"chattable-exporter-v{version}.zip"

    files_to_pack: list[Path] = []
    for path in sorted(EXT_DIR.rglob("*")):
        if not path.is_file():
            continue
        if path.name.lower() in FORBIDDEN_NAMES:
            continue
        if path.suffix.lower() not in ALLOWED_EXTENSIONS:
            raise ValueError(f"Unexpected file type in extension/: {path}")
        files_to_pack.append(path)

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for fpath in files_to_pack:
            arcname = fpath.relative_to(EXT_DIR).as_posix()
            zf.write(fpath, arcname)

    # Verify archive integrity & required root manifest.json
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"Built zip failed CRC check on {bad}")
        names = zf.namelist()
        assert "manifest.json" in names, "manifest.json must be at archive root"
        assert not any(n.startswith("tests/") or n.startswith("scripts/") for n in names)

    print(f"Built clean store package: {zip_path.relative_to(ROOT_DIR)} ({zip_path.stat().st_size:,} bytes)")
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            print(f"  - {info.filename} ({info.file_size:,} bytes)")
    return zip_path


if __name__ == "__main__":
    try:
        build_zip()
    except Exception as exc:  # noqa: BLE001
        print(f"Build failed: {exc}", file=sys.stderr)
        sys.exit(1)
