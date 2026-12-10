"""Deterministic spatial layout SVG generator for memory maps, hardware hierarchies, disk layouts, and comparisons."""
from __future__ import annotations

from svg_common import PALETTE, TONES, esc, estimate_text_width, hit_path, rects_overlap, svg_header, text_element


def render_layout(view: dict, elements: dict[str, dict]) -> tuple[str, dict]:
    template = view.get("template", "comparison-columns")
    columns = view.get("columns", [])
    routes = view.get("routes", [])
    n_cols = max(1, len(columns))

    pad_x = 28
    top_banner_h = 54
    col_gap = 36 if routes else 22
    slot_h = 54 if template == "memory-map" else 48
    slot_gap = 8
    col_w = 460 if n_cols == 1 else (360 if n_cols == 2 else 280)

    slot_col: dict[str, int] = {}
    for ci, col in enumerate(columns):
        for slot in col.get("slots", []):
            slot_col[slot["id"]] = ci
    has_right_same_col = any(
        slot_col.get(rt.get("fromSlot", "")) == slot_col.get(rt.get("toSlot", "")) == n_cols - 1
        for rt in routes
        if rt.get("fromSlot") in slot_col and rt.get("toSlot") in slot_col
    )

    max_slots = max((len(c.get("slots", [])) for c in columns), default=1)
    col_body_h = 42 + max_slots * (slot_h + slot_gap) + 14
    width = pad_x * 2 + n_cols * col_w + (n_cols - 1) * col_gap + (76 if has_right_same_col else 0)
    height = top_banner_h + 20 + col_body_h + (54 if routes else 22)

    out = [svg_header(width, height, f"os-layout os-layout-{template}")]
    out.append(
        f'<rect x="16" y="10" width="{width - 32}" height="42" rx="8" fill="#f5f8fc" stroke="#cbd5e1"/>'
        f'{text_element(width / 2, 29, view.get("title", ""), 14.5, "700", "#14283c", "middle", width - 64)}'
        f'{text_element(width / 2, 45, view.get("subtitle", ""), 11.0, "normal", "#475569", "middle", width - 64)}'
    )

    slot_coords: dict[str, tuple[float, float, float, float]] = {}
    boxes: list[dict] = []
    start_y = top_banner_h + 16

    for ci, col in enumerate(columns):
        cx = float(pad_x + ci * (col_w + col_gap))
        c_fill, c_stroke = TONES.get(col.get("tone", "slate"), TONES["slate"])
        out.append(
            f'<rect x="{cx:.1f}" y="{start_y:.1f}" width="{col_w:.1f}" height="{col_body_h:.1f}" rx="10" '
            f'fill="{c_fill}" fill-opacity="0.35" stroke="{c_stroke}" stroke-width="1.5"/>'
            f'{text_element(cx + col_w / 2, start_y + 24, col["title"], 13.0, "700", c_stroke, "middle", col_w - 20)}'
        )
        sy = start_y + 38
        for slot in col.get("slots", []):
            sid = slot["id"]
            sx = cx + 12
            sw = col_w - 24
            sh = float(slot_h)
            s_fill, s_stroke = TONES.get(slot.get("tone", "blue"), TONES["blue"])
            slot_coords[sid] = (sx, sy, sw, sh)
            boxes.append({"id": sid, "x": sx, "y": sy, "w": sw, "h": sh})
            aria = f"{col['title']} · {slot['label']} · {slot.get('sub', '')}"
            out.append(
                f'<g data-slot="{esc(sid)}" tabindex="0" role="button" aria-label="{esc(aria)}">'
                f'<rect x="{sx:.1f}" y="{sy:.1f}" width="{sw:.1f}" height="{sh:.1f}" rx="7" fill="{s_fill}" stroke="{s_stroke}" stroke-width="1.4"/>'
                f'{text_element(sx + sw / 2, sy + 22, slot["label"], 12.5, "700", "#14283c", "middle", sw - 16)}'
                f'{text_element(sx + sw / 2, sy + 40, slot.get("sub", ""), 10.5, "normal", "#334155", "middle", sw - 16)}'
                f"</g>"
            )
            sy += slot_h + slot_gap

    placed_pills: list[tuple[float, float, float, float]] = []
    for idx, rt in enumerate(routes):
        a = slot_coords.get(rt["fromSlot"])
        b = slot_coords.get(rt["toSlot"])
        if not a or not b:
            continue
        label = rt["label"]
        if abs(b[0] - a[0]) < 1.0:
            x1 = a[0] + a[2]
            y1 = a[1] + a[3] / 2
            x2 = b[0] + b[2]
            y2 = b[1] + b[3] / 2
            is_rightmost = slot_col.get(rt["fromSlot"]) == n_cols - 1
            rx = x1 + (44.0 if is_rightmost else 40.0)
            d_path = f"M{x1:.1f} {y1:.1f} C{rx:.1f} {y1:.1f} {rx:.1f} {y2:.1f} {x2:.1f} {y2:.1f}"
            curve_x = x1 + 0.75 * (rx - x1)
            pill_w = min(104.0 if is_rightmost else 120.0, max(52.0, estimate_text_width(label, 11.0) + 16.0))
            lx = min(width - pill_w / 2 - 8.0, curve_x + pill_w / 2 + 6.0) if is_rightmost else curve_x
            ly = (y1 + y2) / 2 + 3.0
        else:
            x1 = a[0] + a[2] if b[0] > a[0] else a[0]
            y1 = a[1] + a[3] / 2
            x2 = b[0] if b[0] > a[0] else b[0] + b[2]
            y2 = b[1] + b[3] / 2
            mx = (x1 + x2) / 2
            d_path = f"M{x1:.1f} {y1:.1f} C{mx:.1f} {y1:.1f} {mx:.1f} {y2:.1f} {x2:.1f} {y2:.1f}"
            pill_w = min(148.0, max(52.0, estimate_text_width(label, 11.0) + 16.0))
            lx = mx
            ly = (y1 + y2) / 2 - 6.0

        for step in (0.0, 22.0, -22.0, 44.0, -44.0):
            cand_y = ly + step
            if 12.0 <= cand_y <= height - 8.0:
                cand_rect = (lx - pill_w / 2, cand_y - 12.0, pill_w, 18.0)
                if not any(rects_overlap(cand_rect, prev, margin=2.0) for prev in placed_pills):
                    ly = cand_y
                    placed_pills.append(cand_rect)
                    break
        else:
            placed_pills.append((lx - pill_w / 2, ly - 12.0, pill_w, 18.0))

        color, dashed = PALETTE.get(rt.get("kindCode", "D"), PALETTE["D"])
        dash_attr = ' stroke-dasharray="5 3"' if dashed else ""
        aria = f"연결 경로 · {label}"
        out.append(
            f'<g data-route="{idx}" tabindex="0" role="button" aria-label="{esc(aria)}">'
            f"{hit_path(d_path)}"
            f'<path d="{d_path}" fill="none" stroke="{color}" stroke-width="2.2"{dash_attr} marker-end="url(#os-arrow)"/>'
            f'<rect x="{lx - pill_w / 2:.1f}" y="{ly - 12:.1f}" width="{pill_w:.1f}" height="18" rx="4" fill="#ffffff" fill-opacity="0.92"/>'
            f'{text_element(lx, ly + 1, label, 11.0, "700", color, "middle", pill_w - 8)}'
            f"</g>"
        )

    out.append("</svg>")
    return "".join(out), {"width": width, "height": height, "boxes": boxes}
