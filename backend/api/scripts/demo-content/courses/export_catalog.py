"""Writes out/catalog.json (titles, descriptions, prices and lesson order from content.py) for seed-courses.js.
Plain Python, no packages needed:  python export_catalog.py [out]"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from content import COURSES, VIDEOS  # noqa: E402

out = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / "out")
out.mkdir(parents=True, exist_ok=True)
catalog = {
    "videos": [{k: v[k] for k in ("key", "title", "description", "category")} for v in VIDEOS],
    "courses": [
        {
            **{k: c[k] for k in ("key", "title", "description", "category", "level", "priceMinor")},
            "sections": [{"title": s["title"], "lessons": [{"key": l["key"], "title": l["title"]} for l in s["lessons"]]} for s in c["sections"]],
        }
        for c in COURSES
    ],
}
(out / "catalog.json").write_text(json.dumps(catalog, indent=2), encoding="utf-8")
print(f"catalog.json: {len(catalog['courses'])} courses, {len(catalog['videos'])} videos")
