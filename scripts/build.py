"""Build single-file offline OS Interactive Atlas index.html with zero external dependencies."""
from __future__ import annotations

import json
import re
from pathlib import Path

from svg_graph import render_graph
from svg_layout import render_layout
from svg_sequence import render_sequence
from validate_content import load_bundle, validate_bundle

JS_MODULES = ["state.js", "canvas.js", "inspector.js", "modals.js", "app.js"]
CSS_FILES = ["base.css", "components.css"]


def build_site(root: Path) -> Path:
    bundle = load_bundle(root)
    elements = bundle["elements"]
    nav = bundle["curriculum"].get("nav", {})
    geometries: dict[str, dict] = {}
    rendered_views: list[dict] = []

    for view in bundle["views"]:
        vcopy = dict(view)
        if view["typ"] == "graph":
            svg, geom = render_graph(view, elements, nav)
        elif view["typ"] == "sequence":
            svg, geom = render_sequence(view, elements)
        elif view["typ"] == "layout":
            svg, geom = render_layout(view, elements)
        else:
            raise ValueError(f"Unsupported view type: {view['typ']}")
        vcopy["svg"] = svg
        geometries[view["id"]] = geom
        rendered_views.append(vcopy)

    errors = validate_bundle(bundle, geometries)
    if errors:
        raise ValueError("Content/SVG validation failed:\n" + "\n".join(errors))

    payload = {
        "curriculum": bundle["curriculum"],
        "elements": elements,
        "views": rendered_views,
        "labs": bundle["labs"],
        "reference": bundle["reference"],
    }
    safe_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")

    css = "\n".join((root / "src" / "styles" / name).read_text(encoding="utf-8") for name in CSS_FILES)
    js_body = "\n".join((root / "src" / "js" / name).read_text(encoding="utf-8") for name in JS_MODULES)
    js = "(function(){\n'use strict';\n" + js_body + "\n})();"

    html = (root / "src" / "template.html").read_text(encoding="utf-8")
    replacements = {"/*STYLE*/": css, "/*PAYLOAD*/": safe_json, "/*APP*/": js}
    for marker in replacements:
        if html.count(marker) != 1:
            raise ValueError(f"Template marker invalid: {marker}")
    html = re.sub(r"/\*(?:STYLE|PAYLOAD|APP)\*/", lambda m: replacements[m.group(0)], html)

    out_path = root / "index.html"
    out_path.write_text(html, encoding="utf-8")
    return out_path


if __name__ == "__main__":
    root_dir = Path(__file__).resolve().parents[1]
    out = build_site(root_dir)
    print(f"Generated OS Atlas single-file site: {out}")
