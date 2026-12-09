"""Static integrity, curriculum coverage, and SVG geometry validator for OS Atlas."""
from __future__ import annotations

import json
import sys
from pathlib import Path

from svg_common import rects_overlap


def load_bundle(root: Path) -> dict:
    cdir = root / "content"
    curriculum = json.loads((cdir / "curriculum.json").read_text(encoding="utf-8"))
    elements = json.loads((cdir / "elements.json").read_text(encoding="utf-8"))["records"]
    labs = json.loads((cdir / "labs.json").read_text(encoding="utf-8"))
    reference = json.loads((cdir / "reference.json").read_text(encoding="utf-8"))
    views: list[dict] = []
    for path in sorted((cdir / "views").glob("*.json")):
        views.extend(json.loads(path.read_text(encoding="utf-8")))
    return {
        "curriculum": curriculum,
        "elements": elements,
        "views": views,
        "labs": labs,
        "reference": reference,
    }


def validate_bundle(bundle: dict, geometries: dict[str, dict] | None = None) -> list[str]:
    errors: list[str] = []
    cur = bundle["curriculum"]
    elements = bundle["elements"]
    views = bundle["views"]
    labs = bundle["labs"]
    refs = bundle["reference"].get("references", {})

    view_map = {v["id"]: v for v in views}
    lab_views = {l["view"] for l in labs}

    if len(view_map) != len(views):
        errors.append("Duplicate view id detected")

    for vid in cur.get("order", []):
        if vid not in view_map:
            errors.append(f"curriculum.order references missing view: {vid}")

    # Check drilldown cycles in parentMap
    pmap = cur.get("parentMap", {})
    for start in pmap:
        seen = {start}
        curr = pmap[start]
        while curr in pmap:
            if curr in seen:
                errors.append(f"Circular parentMap detected at {start}")
                break
            seen.add(curr)
            curr = pmap[curr]

    for eid, el in elements.items():
        if len(el.get("explanation", "")) < 45:
            errors.append(f"element {eid}: explanation shorter than 45 chars")
        if el.get("drill") and el["drill"] not in view_map:
            errors.append(f"element {eid}: invalid drill target {el['drill']}")

    for v in views:
        vid = v["id"]
        chap = v.get("chapter", "")
        if "#### 동작과 관계" not in chap or "#### 핵심 구분" not in chap:
            errors.append(f"{vid}: chapter missing '#### 동작과 관계' or '#### 핵심 구분'")
        if not v.get("docsKeywords"):
            errors.append(f"{vid}: missing docsKeywords")
        if not v.get("check") and vid not in lab_views:
            errors.append(f"{vid}: missing both concept check and lab")
        for rkey in v.get("refs", []):
            if rkey not in refs:
                errors.append(f"{vid}: unknown ref key {rkey}")
        for rel_id in v.get("related", []):
            if rel_id not in view_map:
                errors.append(f"{vid}: unknown related view {rel_id}")

        if v["typ"] == "graph":
            node_ids = [n["id"] for n in v.get("nodes", [])]
            for nid in node_ids:
                if nid not in elements:
                    errors.append(f"{vid}: unknown node element {nid}")
            for i, e in enumerate(v.get("edges", [])):
                if e["source"] not in node_ids or e["target"] not in node_ids:
                    errors.append(f"{vid}: edge {i} references node not in view")
                if len(e.get("explanation", "")) < 45:
                    errors.append(f"{vid}: edge {i} explanation shorter than 45 chars")
        elif v["typ"] == "sequence":
            p_count = len(v.get("participants", []))
            for i, st in enumerate(v.get("steps", [])):
                if not (0 <= st["from"] < p_count and 0 <= st["to"] < p_count):
                    errors.append(f"{vid}: step {i} participant index out of range")
                if len(st.get("explanation", "")) < 45:
                    errors.append(f"{vid}: step {i} explanation shorter than 45 chars")
        elif v["typ"] == "layout":
            slot_ids = set()
            for col in v.get("columns", []):
                for slot in col.get("slots", []):
                    slot_ids.add(slot["id"])
                    if slot.get("element") and slot["element"] not in elements:
                        errors.append(f"{vid}: slot {slot['id']} references unknown element {slot['element']}")
            for i, rt in enumerate(v.get("routes", [])):
                if rt["fromSlot"] not in slot_ids or rt["toSlot"] not in slot_ids:
                    errors.append(f"{vid}: route {i} references unknown slot")

    for lab in labs:
        if lab["view"] not in view_map:
            errors.append(f"lab references unknown view {lab['view']}")

    if geometries:
        for vid, geom in geometries.items():
            boxes = geom.get("boxes", [])
            w, h = geom["width"], geom["height"]
            for b in boxes:
                if b["x"] < 0 or b["y"] < 0 or b["x"] + b["w"] > w or b["y"] + b["h"] > h:
                    errors.append(f"{vid}: box {b['id']} outside viewBox ({w}x{h})")
            for i in range(len(boxes)):
                for j in range(i + 1, len(boxes)):
                    a, b = boxes[i], boxes[j]
                    if rects_overlap((a["x"], a["y"], a["w"], a["h"]), (b["x"], b["y"], b["w"], b["h"])):
                        errors.append(f"{vid}: overlap between {a['id']} and {b['id']}")

    return errors


if __name__ == "__main__":
    from svg_graph import render_graph
    from svg_layout import render_layout
    from svg_sequence import render_sequence

    repo_root = Path(__file__).resolve().parents[1]
    bundle = load_bundle(repo_root)
    nav = bundle["curriculum"].get("nav", {})
    geoms = {}
    for v in bundle["views"]:
        if v["typ"] == "graph":
            _, geoms[v["id"]] = render_graph(v, bundle["elements"], nav)
        elif v["typ"] == "sequence":
            _, geoms[v["id"]] = render_sequence(v, bundle["elements"])
        elif v["typ"] == "layout":
            _, geoms[v["id"]] = render_layout(v, bundle["elements"])
    errs = validate_bundle(bundle, geoms)
    if errs:
        for line in errs:
            print("ERROR:", line, file=sys.stderr)
        sys.exit(1)
    print("Content and SVG geometry validation passed.")
