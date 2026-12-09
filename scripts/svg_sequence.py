"""Deterministic sequence diagram SVG generator for OS runtime flows."""
from __future__ import annotations

from svg_common import PALETTE, TONES, esc, hit_path, svg_header, text_element, wrap_korean_text


def render_sequence(view: dict, elements: dict[str, dict]) -> tuple[str, dict]:
    participants = view.get("participants", [])
    steps = view.get("steps", [])
    n = max(1, len(participants))
    col_w = 210 if n <= 5 else 184
    actor_w = min(168, col_w - 22)
    actor_h = 48
    pad_x = 34
    top_y = 24
    step_h = 56

    has_right_self = any(int(st["from"]) == int(st["to"]) == n - 1 for st in steps)
    width = pad_x * 2 + (n - 1) * col_w + actor_w + (130 if has_right_self else 0)
    body_top = top_y + actor_h + 26
    body_bottom = body_top + max(1, len(steps)) * step_h + 24
    height = body_bottom + 24

    centers: list[float] = []
    boxes: list[dict] = []
    out = [svg_header(width, height, "os-sequence")]

    # Lifelines & Actor headers
    for i, p in enumerate(participants):
        x = float(pad_x + i * col_w)
        cx = x + actor_w / 2
        centers.append(cx)
        boxes.append({"id": f"actor:{i}", "x": x, "y": float(top_y), "w": float(actor_w), "h": float(actor_h)})
        fill, stroke = TONES.get(p.get("tone", "blue"), TONES["blue"])
        lines = wrap_korean_text(p["label"], actor_w - 16, 12.5, 2)
        out.append(
            f'<line x1="{cx:.1f}" y1="{top_y + actor_h:.1f}" x2="{cx:.1f}" y2="{body_bottom:.1f}" '
            f'stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="5 4"/>'
        )
        actor_parts = [
            f'<g data-actor="{i}" tabindex="0" role="button" aria-label="참여자 · {esc(p["label"])}">',
            f'<rect x="{x:.1f}" y="{top_y:.1f}" width="{actor_w:.1f}" height="{actor_h:.1f}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>',
        ]
        if len(lines) == 1:
            actor_parts.append(text_element(cx, top_y + 29, lines[0], 12.5, "700", "#14283c", "middle", actor_w - 14))
        else:
            actor_parts.append(text_element(cx, top_y + 21, lines[0], 12.0, "700", "#14283c", "middle", actor_w - 14))
            actor_parts.append(text_element(cx, top_y + 37, lines[1], 12.0, "700", "#14283c", "middle", actor_w - 14))
        actor_parts.append("</g>")
        out.append("".join(actor_parts))

    # Steps
    for idx, st in enumerate(steps):
        y = body_top + idx * step_h + 22
        a, b = int(st["from"]), int(st["to"])
        x1, x2 = centers[a], centers[b]
        color, dashed = PALETTE.get(st.get("kindCode", "A"), PALETTE["A"])
        dash_attr = ' stroke-dasharray="5 3"' if dashed else ""
        label_ko = st.get("labelKo") or st.get("label", "")
        aria = f"{idx + 1}단계 · {participants[a]['label']} → {participants[b]['label']} · {label_ko}"

        if a == b:
            d_path = f"M{x1:.1f} {y - 8:.1f} H{x1 + 54:.1f} V{y + 12:.1f} H{x1 + 4:.1f}"
            lx, ly = x1 + 60, y + 6
            anchor = "start"
            badge_x, badge_y = x1 - 14, y + 2
        else:
            d_path = f"M{x1:.1f} {y:.1f} L{x2:.1f} {y:.1f}"
            lx, ly = (x1 + x2) / 2, y - 9
            anchor = "middle"
            badge_x, badge_y = (x1 + 16 if x2 > x1 else x1 - 16), y

        out.append(
            f'<g data-step="{idx}" tabindex="0" role="button" aria-label="{esc(aria)}">'
            f"{hit_path(d_path)}"
            f'<path d="{d_path}" fill="none" stroke="{color}" stroke-width="2.1"{dash_attr} marker-end="url(#os-arrow)"/>'
            f'<circle cx="{badge_x:.1f}" cy="{badge_y:.1f}" r="10" fill="{color}"/>'
            f'<text x="{badge_x:.1f}" y="{badge_y + 3.8:.1f}" fill="#ffffff" font-size="10.5" font-weight="700" text-anchor="middle">{idx + 1}</text>'
            f'{text_element(lx, ly, label_ko, 11.5, "600", "#14283c", anchor, abs(x2 - x1) - 34 if a != b else 150)}'
            f"</g>"
        )

    out.append("</svg>")
    return "".join(out), {"width": width, "height": height, "boxes": boxes}
