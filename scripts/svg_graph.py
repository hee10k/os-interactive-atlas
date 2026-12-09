"""Deterministic graph diagram SVG generator with grid layout, group bounds, and edge routing."""
from __future__ import annotations

from svg_common import PALETTE, TONES, esc, hit_path, svg_header, text_element, wrap_korean_text


def render_graph(view: dict, elements: dict[str, dict], nav: dict[str, str]) -> tuple[str, dict]:
    cfg = view.get("canvas", {})
    col_w = int(cfg.get("colW", 236))
    row_h = int(cfg.get("rowH", 136))
    node_w = int(cfg.get("nodeW", 188))
    node_h = int(cfg.get("nodeH", 82))
    pad_x = int(cfg.get("padX", 46))
    pad_y = int(cfg.get("padY", 54))

    nodes = view.get("nodes", [])
    max_col = max((n["col"] + n.get("spanCol", 1) - 1 for n in nodes), default=0)
    max_row = max((n["row"] + n.get("spanRow", 1) - 1 for n in nodes), default=0)
    width = pad_x * 2 + max_col * col_w + node_w
    height = pad_y * 2 + max_row * row_h + node_h + 26

    coords: dict[str, tuple[float, float, float, float]] = {}
    boxes: list[dict] = []
    for n in nodes:
        nid = n["id"]
        sc = n.get("spanCol", 1)
        sr = n.get("spanRow", 1)
        x = float(pad_x + n["col"] * col_w)
        y = float(pad_y + n["row"] * row_h)
        w = float(node_w + (sc - 1) * col_w)
        h = float(node_h + (sr - 1) * row_h)
        coords[nid] = (x, y, w, h)
        boxes.append({"id": nid, "x": x, "y": y, "w": w, "h": h})

    out = [svg_header(width, height, "os-graph")]

    # Group dashed frames computed around member nodes
    for grp in view.get("groups", []):
        members = [coords[m] for m in grp.get("nodes", []) if m in coords]
        if not members:
            continue
        gx1 = min(m[0] for m in members) - 16
        gy1 = min(m[1] for m in members) - 30
        gx2 = max(m[0] + m[2] for m in members) + 16
        gy2 = max(m[1] + m[3] for m in members) + 14
        fill, stroke = TONES.get(grp.get("tone", "slate"), TONES["slate"])
        out.append(
            f'<g class="os-group">'
            f'<rect x="{gx1:.1f}" y="{gy1:.1f}" width="{gx2 - gx1:.1f}" height="{gy2 - gy1:.1f}" '
            f'rx="10" fill="{fill}" fill-opacity="0.45" stroke="{stroke}" stroke-width="1.3" stroke-dasharray="6 4"/>'
            f'{text_element(gx1 + 12, gy1 + 18, grp["label"], 11.5, "700", stroke, "start", gx2 - gx1 - 24)}'
            f"</g>"
        )

    # Edges rendered beneath nodes for crisp arrowheads
    edges = view.get("edges", [])
    pair_totals: dict[tuple[str, str], int] = {}
    for edge in edges:
        src, dst = edge["source"], edge["target"]
        if src in coords and dst in coords:
            pair_key = tuple(sorted((src, dst)))
            pair_totals[pair_key] = pair_totals.get(pair_key, 0) + 1

    pair_counts: dict[tuple[str, str], int] = {}
    for idx, edge in enumerate(edges):
        src, dst = edge["source"], edge["target"]
        if src not in coords or dst not in coords:
            continue
        pair_key = tuple(sorted((src, dst)))
        occ = pair_counts.get(pair_key, 0)
        pair_counts[pair_key] = occ + 1
        total = pair_totals[pair_key]
        offset = (occ - (total - 1) / 2.0) * 32.0 if total > 1 else 0.0

        sx, sy, sw, sh = coords[src]
        dx, dy, dw, dh = coords[dst]
        scx, scy = sx + sw / 2, sy + sh / 2
        dcx, dcy = dx + dw / 2, dy + dh / 2

        if abs(dcx - scx) >= abs(dcy - scy):
            x1 = sx + sw if dcx > scx else sx
            x2 = dx if dcx > scx else dx + dw
            y1 = scy + offset * 0.5
            y2 = dcy + offset * 0.5
            mx = (x1 + x2) / 2
            cy1 = y1 + offset * 0.35
            cy2 = y2 + offset * 0.35
            d_path = f"M{x1:.1f} {y1:.1f} C{mx:.1f} {cy1:.1f} {mx:.1f} {cy2:.1f} {x2:.1f} {y2:.1f}"
            lx, ly = mx, (y1 + y2) / 2 - 6 + offset * 0.5
        else:
            x1 = scx + offset * 0.75
            x2 = dcx + offset * 0.75
            y1 = sy + sh if dcy > scy else sy
            y2 = dy if dcy > scy else dy + dh
            my = (y1 + y2) / 2
            cx1 = x1 + offset * 0.45
            cx2 = x2 + offset * 0.45
            d_path = f"M{x1:.1f} {y1:.1f} C{cx1:.1f} {my:.1f} {cx2:.1f} {my:.1f} {x2:.1f} {y2:.1f}"
            lx, ly = (x1 + x2) / 2 + offset * 1.25, my + 3 + offset * 0.65

        color, dashed = PALETTE.get(edge.get("kindCode", "A"), PALETTE["A"])
        dash_attr = ' stroke-dasharray="5 3"' if dashed else ""
        label_ko = edge.get("labelKo") or edge.get("label", "")
        src_name = elements.get(src, {}).get("name", src)
        dst_name = elements.get(dst, {}).get("name", dst)
        aria = f"{label_ko} · {edge.get('kind', '')} · {src_name} → {dst_name}"
        pill_w = min(168.0, max(64.0, len(label_ko) * 9.5 + 16))
        out.append(
            f'<g data-edge="{idx}" tabindex="0" role="button" aria-label="{esc(aria)}">'
            f"{hit_path(d_path)}"
            f'<path d="{d_path}" fill="none" stroke="{color}" stroke-width="2"{dash_attr} marker-end="url(#os-arrow)"/>'
            f'<rect x="{lx - pill_w / 2:.1f}" y="{ly - 12:.1f}" width="{pill_w:.1f}" height="18" rx="4" fill="#ffffff" fill-opacity="0.92"/>'
            f'{text_element(lx, ly + 1, label_ko, 11.0, "600", "#1e293b", "middle", pill_w - 8)}'
            f"</g>"
        )

    # Nodes
    for n in nodes:
        nid = n["id"]
        x, y, w, h = coords[nid]
        el = elements.get(nid, {"name": nid, "kindKo": "구성요소", "short": ""})
        fill, stroke = TONES.get(n.get("tone", "blue"), TONES["blue"])
        name_lines = wrap_korean_text(el["name"], w - 22, 13.5, 2)
        kind_ko = el.get("kindKo", "")
        short = n.get("short") or el.get("short", "")
        aria = f"{el['name']} · {kind_ko} · {short}"
        drill_target = el.get("drill") or nav.get(nid)
        has_drill = bool(drill_target and drill_target != view.get("id"))

        parts = [
            f'<g data-node="{esc(nid)}" tabindex="0" role="button" aria-label="{esc(aria)}">',
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>',
        ]
        if len(name_lines) <= 1:
            title_line = name_lines[0] if name_lines else el.get("name", nid)
            parts.append(text_element(x + w / 2, y + 25, title_line, 13.5, "700", "#14283c", "middle", w - 18))
            parts.append(text_element(x + w / 2, y + 44, kind_ko, 10.5, "600", stroke, "middle", w - 18))
            parts.append(text_element(x + w / 2, y + 64, short, 11.0, "normal", "#334155", "middle", w - 16))
        else:
            parts.append(text_element(x + w / 2, y + 22, name_lines[0], 12.5, "700", "#14283c", "middle", w - 18))
            parts.append(text_element(x + w / 2, y + 37, name_lines[1], 12.5, "700", "#14283c", "middle", w - 18))
            parts.append(text_element(x + w / 2, y + 54, kind_ko, 10.0, "600", stroke, "middle", w - 18))
            parts.append(text_element(x + w / 2, y + 70, short, 10.5, "normal", "#334155", "middle", w - 16))

        if has_drill:
            bx, by = x + w - 4, y + 4
            parts.append(
                f'<g aria-hidden="true" pointer-events="none">'
                f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="8" fill="#1e56b5" stroke="#ffffff" stroke-width="1.5"/>'
                f'<text x="{bx:.1f}" y="{by + 4:.1f}" fill="#ffffff" font-size="12" font-weight="700" text-anchor="middle">+</text>'
                f"</g>"
            )
        parts.append("</g>")
        out.append("".join(parts))

    out.append(
        text_element(
            width / 2,
            height - 10,
            "실선: 호출·데이터·저장 / 점선: 관측·논리 경계 / 항목·연결선 클릭: 상세 해설 / + 배지 더블클릭: 내부 구조",
            10.5,
            "normal",
            "#475569",
        )
    )
    out.append("</svg>")
    return "".join(out), {"width": width, "height": height, "boxes": boxes}
