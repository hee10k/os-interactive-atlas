"""Common SVG primitives, WCAG-safe palette, Korean text width estimation, and geometry checks."""
from __future__ import annotations

NS = "http://www.w3.org/2000/svg"

PALETTE: dict[str, tuple[str, bool]] = {
    "A": ("#1e56b5", False),
    "D": ("#0f7061", False),
    "O": ("#6d43a3", True),
    "S": ("#945916", False),
    "F": ("#b91c1c", False),
    "L": ("#475569", True),
}

TONES: dict[str, tuple[str, str]] = {
    "blue": ("#eaf2fd", "#1e56b5"),
    "green": ("#e6f6f1", "#0f7061"),
    "purple": ("#f3ecfc", "#6d43a3"),
    "amber": ("#fdf4e3", "#945916"),
    "slate": ("#eef2f7", "#475569"),
    "red": ("#fdecec", "#b91c1c"),
    "neutral": ("#ffffff", "#64748b"),
}

FONT_FAMILY = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", -apple-system, sans-serif'


def esc(text: str) -> str:
    return (
        str(text)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#39;")
    )


def estimate_text_width(text: str, font_size: float = 13.0) -> float:
    width = 0.0
    for ch in text:
        code = ord(ch)
        if ch.isspace():
            width += font_size * 0.32
        elif (0xAC00 <= code <= 0xD7A3) or (0x3131 <= code <= 0x318E) or (0x4E00 <= code <= 0x9FFF):
            width += font_size * 0.98
        elif ch in "ilI1.,:;|!'\"`":
            width += font_size * 0.34
        elif ch in "MW@#%&":
            width += font_size * 0.85
        else:
            width += font_size * 0.58
    return width


def wrap_korean_text(text: str, max_width: float, font_size: float = 13.0, max_lines: int = 2) -> list[str]:
    clean = " ".join(str(text).split())
    if not clean or estimate_text_width(clean, font_size) <= max_width or max_lines <= 1:
        return [clean] if clean else []
    words = clean.split(" ")
    if len(words) == 1:
        mid = max(1, len(clean) // 2)
        return [clean[:mid], clean[mid:]]
    lines: list[str] = []
    cur = ""
    for word in words:
        candidate = f"{cur} {word}".strip()
        if not cur or estimate_text_width(candidate, font_size) <= max_width or len(lines) == max_lines - 1:
            cur = candidate
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines[:max_lines]


def text_element(
    x: float,
    y: float,
    text: str,
    font_size: float = 13.0,
    weight: str = "normal",
    fill: str = "#14283c",
    anchor: str = "middle",
    max_width: float | None = None,
) -> str:
    extra = ""
    if max_width is not None and estimate_text_width(text, font_size) > max_width and max_width > 24:
        extra = f' textLength="{max_width:.1f}" lengthAdjust="spacingAndGlyphs"'
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{esc(FONT_FAMILY)}" '
        f'font-size="{font_size:.1f}" font-weight="{weight}" text-anchor="{anchor}" '
        f'fill="{fill}"{extra}>{esc(text)}</text>'
    )


def svg_header(width: int, height: int, css_class: str = "") -> str:
    cls = f' class="{esc(css_class)}"' if css_class else ""
    return (
        f'<svg xmlns="{NS}" viewBox="0 0 {width} {height}" width="{width}" height="{height}"{cls}>'
        f'<rect width="100%" height="100%" fill="#ffffff"/>'
        f"{arrow_defs()}"
    )


def arrow_defs() -> str:
    return (
        "<defs>"
        '<marker id="os-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">'
        '<path d="M0 0.8L7.5 4L0 7.2Z" fill="context-stroke"/>'
        "</marker>"
        "</defs>"
    )


def hit_path(d: str) -> str:
    return f'<path class="hit" d="{d}" fill="none" stroke="transparent" stroke-width="20"/>'


def rects_overlap(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
    margin: float = 0.0,
) -> bool:
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    return not (
        ax + aw + margin <= bx
        or bx + bw + margin <= ax
        or ay + ah + margin <= by
        or by + bh + margin <= ay
    )
