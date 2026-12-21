#!/usr/bin/env python3
"""Fail when public source files reference missing local /assets files."""
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1] / "public"
refs = set()
for source in root.rglob("*"):
    if source.suffix.lower() not in {".html", ".css", ".js", ".xml", ".txt"}:
        continue
    text = source.read_text(errors="ignore")
    refs.update(
        match.lstrip("/")
        for match in re.findall(r"/assets/[A-Za-z0-9_./-]+", text)
        if "..." not in match
    )

missing = sorted(path for path in refs if not (root / path).exists())
empty = sorted(
    path for path in refs
    if (root / path).is_file() and (root / path).stat().st_size == 0
)
if missing:
    print("Missing local production assets:")
    print("\n".join(missing))
if empty:
    print("Zero-byte local production assets:")
    print("\n".join(empty))
if missing or empty:
    sys.exit(1)

required = [
    "assets/media/web/showreel-action.mp4",
    "assets/media/web/hero-story-poster.jpg",
]
missing_required = [
    path for path in required
    if not (root / path).is_file() or (root / path).stat().st_size == 0
]
if missing_required:
    print("Missing or empty required production media:")
    print("\n".join(missing_required))
    sys.exit(1)

print(f"Production asset references OK ({len(refs)} local asset references checked; no referenced file is empty).")
