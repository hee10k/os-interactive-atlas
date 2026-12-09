import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import svg_common


class TestSvgCommon(unittest.TestCase):
    def test_palette_and_tones_cover_spec(self):
        self.assertEqual(set(svg_common.PALETTE.keys()), {"A", "D", "O", "S", "F", "L"})
        self.assertTrue(svg_common.PALETTE["O"][1])
        self.assertFalse(svg_common.PALETTE["A"][1])
        for tone in ("blue", "green", "purple", "amber", "slate", "red", "neutral"):
            self.assertIn(tone, svg_common.TONES)

    def test_korean_width_and_wrapping(self):
        ko_w = svg_common.estimate_text_width("운영체제", 14)
        en_w = svg_common.estimate_text_width("OSOS", 14)
        self.assertGreater(ko_w, en_w)
        lines = svg_common.wrap_korean_text("사용자 프로세스 가상 주소 공간 계층", max_width=130, font_size=13, max_lines=2)
        self.assertEqual(len(lines), 2)
        self.assertTrue(all(line.strip() for line in lines))

    def test_rects_overlap(self):
        self.assertTrue(svg_common.rects_overlap((0, 0, 100, 50), (80, 40, 100, 50)))
        self.assertFalse(svg_common.rects_overlap((0, 0, 100, 50), (100, 0, 100, 50)))
        self.assertTrue(svg_common.rects_overlap((0, 0, 100, 50), (102, 0, 100, 50), margin=4))

    def test_esc_and_svg_header(self):
        self.assertEqual(svg_common.esc('<a&"b">'), "&lt;a&amp;&quot;b&quot;&gt;")
        hdr = svg_common.svg_header(800, 600, "os-graph")
        self.assertIn('viewBox="0 0 800 600"', hdr)
        self.assertIn('class="os-graph"', hdr)


if __name__ == "__main__":
    unittest.main()
