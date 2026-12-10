import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import svg_common
import svg_graph
import svg_layout
import svg_sequence


class TestSvgGenerators(unittest.TestCase):
    def setUp(self):
        self.elements = {
            "app": {"name": "사용자 앱", "kindKo": "프로세스", "short": "업무 로직 실행", "summary": "앱 요약"},
            "kernel": {"name": "OS 커널", "kindKo": "핵심 시스템", "short": "자원 관리·격리", "summary": "커널 요약", "drill": "C2-01"},
            "cpu": {"name": "CPU", "kindKo": "하드웨어", "short": "명령어 실행", "summary": "CPU 요약"},
        }

    def test_render_graph_produces_valid_non_overlapping_svg(self):
        view = {
            "id": "C1-01",
            "typ": "graph",
            "groups": [{"id": "sys", "label": "컴퓨터 시스템", "nodes": ["kernel", "cpu"], "tone": "blue"}],
            "nodes": [
                {"id": "app", "col": 0, "row": 0, "tone": "green"},
                {"id": "kernel", "col": 1, "row": 0, "tone": "blue"},
                {"id": "cpu", "col": 1, "row": 1, "tone": "slate"},
            ],
            "edges": [
                {"source": "app", "target": "kernel", "label": "syscall", "labelKo": "시스템 콜", "kind": "호출", "kindCode": "A", "explanation": "설명이 충분히 길어야 합니다. 시스템 콜을 통해 커널 기능을 요청하는 경로입니다."},
                {"source": "kernel", "target": "cpu", "label": "dispatch", "labelKo": "명령 실행", "kind": "제어", "kindCode": "D", "explanation": "커널이 선택된 스레드의 문맥을 CPU 레지스터에 적재하여 실행합니다."},
            ],
        }
        svg, geom = svg_graph.render_graph(view, self.elements, {"kernel": "C2-01"})
        root = ET.fromstring(svg)
        self.assertTrue(root.tag.endswith("svg"))
        self.assertIn('data-node="app"', svg)
        self.assertIn('data-edge="0"', svg)
        self.assertIn('class="hit"', svg)
        self.assertIn(">+<", svg)  # drill badge on kernel
        boxes = geom["boxes"]
        self.assertEqual(len(boxes), 3)
        for i in range(len(boxes)):
            b = boxes[i]
            self.assertGreaterEqual(b["x"], 0)
            self.assertLessEqual(b["x"] + b["w"], geom["width"])
            for j in range(i + 1, len(boxes)):
                a = boxes[j]
                self.assertFalse(svg_common.rects_overlap((b["x"], b["y"], b["w"], b["h"]), (a["x"], a["y"], a["w"], a["h"])))

    def test_render_sequence_produces_actors_and_steps(self):
        view = {
            "id": "DYN-01",
            "typ": "sequence",
            "participants": [
                {"id": "app", "label": "사용자 앱", "element": "app"},
                {"id": "kernel", "label": "OS 커널", "element": "kernel"},
            ],
            "steps": [
                {"from": 0, "to": 1, "label": "syscall read", "labelKo": "시스템 콜 진입", "kind": "트랩", "kindCode": "A", "state": "Ring 3 → Ring 0", "explanation": "사용자 모드에서 커널 모드로 전환하며 트랩 핸들러를 호출합니다."},
                {"from": 1, "to": 0, "label": "sysret", "labelKo": "결과 복귀", "kind": "응답", "kindCode": "D", "state": "Ring 0 → Ring 3", "explanation": "읽은 바이트 수를 레지스터에 담아 사용자 모드로 복귀합니다."},
            ],
        }
        svg, geom = svg_sequence.render_sequence(view, self.elements)
        ET.fromstring(svg)
        self.assertIn('data-actor="0"', svg)
        self.assertIn('data-step="0"', svg)
        self.assertIn('data-step="1"', svg)
        self.assertEqual(len(geom["boxes"]), 2)

    def test_render_sequence_rightmost_self_message_expands_viewbox_width(self):
        participants = [
            {"id": "app", "label": "사용자 앱", "element": "app"},
            {"id": "kernel", "label": "OS 커널", "element": "kernel"},
        ]
        left_view = {
            "id": "DYN-LEFT",
            "typ": "sequence",
            "participants": participants,
            "steps": [{"from": 0, "to": 0, "labelKo": "내부 검사", "kindCode": "O"}],
        }
        right_view = {
            "id": "DYN-RIGHT",
            "typ": "sequence",
            "participants": participants,
            "steps": [{"from": 1, "to": 1, "labelKo": "커널 내부 분배 및 검증", "kindCode": "O"}],
        }
        _, left_geom = svg_sequence.render_sequence(left_view, self.elements)
        right_svg, right_geom = svg_sequence.render_sequence(right_view, self.elements)
        ET.fromstring(right_svg)
        self.assertEqual(right_geom["width"], left_geom["width"] + 130)
        self.assertIn(f'viewBox="0 0 {right_geom["width"]} {right_geom["height"]}"', right_svg)

    def test_render_layout_all_templates(self):
        for tpl in ("memory-map", "layered-stack", "disk-blocks", "comparison-columns"):
            view = {
                "id": "LAY-01",
                "typ": "layout",
                "template": tpl,
                "subtitle": "테스트 배치",
                "columns": [
                    {
                        "id": "c1",
                        "title": "영역 1",
                        "tone": "blue",
                        "slots": [
                            {"id": "s1", "label": "슬롯 A", "sub": "설명 A", "tone": "green", "explanation": "슬롯 A 해설입니다."},
                            {"id": "s2", "label": "슬롯 B", "sub": "설명 B", "tone": "amber", "explanation": "슬롯 B 해설입니다."},
                        ],
                    },
                    {
                        "id": "c2",
                        "title": "영역 2",
                        "tone": "slate",
                        "slots": [
                            {"id": "s3", "label": "슬롯 C", "sub": "설명 C", "tone": "blue", "explanation": "슬롯 C 해설입니다."},
                        ],
                    },
                ],
                "routes": [
                    {"id": "r0", "fromSlot": "s1", "toSlot": "s3", "label": "경로 1", "kindCode": "D", "text": "경로 설명입니다.", "related": []}
                ],
            }
            svg, geom = svg_layout.render_layout(view, self.elements)
            ET.fromstring(svg)
            self.assertIn('data-slot="s1"', svg)
            self.assertIn('data-route="0"', svg)
            self.assertGreaterEqual(len(geom["boxes"]), 3)

    def test_interactive_elements_have_aria_labels_and_geometry_contracts(self):
        # Graph with 2-line Korean name, bidirectional edges, self-drill exclusion, and span
        elements = {
            **self.elements,
            "vmm": {"name": "가상 메모리 관리자 서브시스템", "kindKo": "메모리", "short": "페이지 매핑", "drill": "C1-01"},
        }
        g_view = {
            "id": "C1-01",
            "typ": "graph",
            "nodes": [
                {"id": "app", "col": 0, "row": 0, "tone": "green"},
                {"id": "kernel", "col": 1, "row": 0, "tone": "blue"},
                {"id": "vmm", "col": 0, "row": 1, "spanCol": 2, "tone": "purple"},
            ],
            "edges": [
                {"source": "app", "target": "kernel", "label": "req", "labelKo": "요청", "kind": "호출", "kindCode": "A"},
                {"source": "kernel", "target": "app", "label": "ret", "labelKo": "복귀", "kind": "응답", "kindCode": "O"},
            ],
        }
        g_svg, g_geom = svg_graph.render_graph(g_view, elements, {"kernel": "C2-01"})
        g_root = ET.fromstring(g_svg)
        self.assertIsInstance(g_geom["width"], int)
        self.assertIsInstance(g_geom["height"], int)
        # vmm drills to C1-01 (self), so only kernel should render drill badge
        self.assertEqual(g_svg.count(">+<"), 1)
        self.assertIn('stroke-dasharray="5 3"', g_svg)
        for el in g_root.iter():
            if el.attrib.get("tabindex") == "0":
                self.assertTrue(el.attrib.get("aria-label"))
                self.assertEqual(el.attrib.get("role"), "button")

        # Sequence with self-message and >5 participants
        s_view = {
            "id": "DYN-02",
            "typ": "sequence",
            "participants": [{"id": f"p{i}", "label": f"참여자 긴 이름 {i}"} for i in range(6)],
            "steps": [
                {"from": 0, "to": 0, "labelKo": "내부 점검", "kindCode": "S"},
                {"from": 5, "to": 1, "labelKo": "인터럽트 전달", "kindCode": "O"},
            ],
        }
        s_svg, s_geom = svg_sequence.render_sequence(s_view, elements)
        s_root = ET.fromstring(s_svg)
        self.assertEqual(len(s_geom["boxes"]), 6)
        self.assertEqual(s_svg.count('class="hit"'), 2)
        for i, b in enumerate(s_geom["boxes"]):
            self.assertGreaterEqual(b["x"], 0)
            self.assertLessEqual(b["x"] + b["w"], s_geom["width"])
            for a in s_geom["boxes"][i + 1 :]:
                self.assertFalse(svg_common.rects_overlap((b["x"], b["y"], b["w"], b["h"]), (a["x"], a["y"], a["w"], a["h"])))
        for el in s_root.iter():
            if el.attrib.get("tabindex") == "0":
                self.assertTrue(el.attrib.get("aria-label"))

        # Layout without routes (single column)
        l_view = {
            "id": "LAY-02",
            "typ": "layout",
            "template": "layered-stack",
            "title": "단일 계층",
            "subtitle": "경로 없음",
            "columns": [
                {"id": "c1", "title": "계층", "slots": [{"id": "s1", "label": "유저", "sub": "Ring 3"}]}
            ],
            "routes": [],
        }
        l_svg, l_geom = svg_layout.render_layout(l_view, elements)
        l_root = ET.fromstring(l_svg)
        self.assertEqual(len(l_geom["boxes"]), 1)
        for el in l_root.iter():
            if el.attrib.get("tabindex") == "0":
                self.assertTrue(el.attrib.get("aria-label"))

    def test_bidirectional_edge_pills_do_not_overlap_horizontal_or_vertical(self):
        elements = {
            "a": {"name": "실행 상태", "kindKo": "상태", "short": "CPU 점유"},
            "b": {"name": "준비 상태", "kindKo": "상태", "short": "런큐 대기"},
            "c": {"name": "대기 상태", "kindKo": "상태", "short": "I/O 대기"},
            "d": {"name": "종료 상태", "kindKo": "상태", "short": "자원 회수"},
        }
        view = {
            "id": "C2-02",
            "typ": "graph",
            "nodes": [
                {"id": "a", "col": 0, "row": 0, "tone": "green"},
                {"id": "b", "col": 1, "row": 0, "tone": "blue"},
                {"id": "c", "col": 0, "row": 1, "tone": "amber"},
                {"id": "d", "col": 1, "row": 1, "tone": "slate"},
            ],
            "edges": [
                {"source": "a", "target": "b", "label": "preempt", "labelKo": "타임슬라이스 만료", "kind": "전환", "kindCode": "A"},
                {"source": "b", "target": "a", "label": "dispatch", "labelKo": "스케줄러 선택 디스패치", "kind": "전환", "kindCode": "D"},
                {"source": "a", "target": "c", "label": "sleep", "labelKo": "I/O 대기 진입", "kind": "전환", "kindCode": "O"},
                {"source": "c", "target": "a", "label": "wakeup", "labelKo": "완료 인터럽트 깨움", "kind": "전환", "kindCode": "D"},
            ],
        }
        svg, _ = svg_graph.render_graph(view, elements, {})
        root = ET.fromstring(svg)
        pill_rects: dict[int, tuple[float, float, float, float]] = {}
        for g in root.iter():
            if "data-edge" in g.attrib:
                idx = int(g.attrib["data-edge"])
                rect = next((ch for ch in g if ch.tag.endswith("rect")), None)
                self.assertIsNotNone(rect)
                rx = float(rect.attrib["x"])
                ry = float(rect.attrib["y"])
                rw = float(rect.attrib["width"])
                rh = float(rect.attrib["height"])
                self.assertEqual(rh, 18.0)
                pill_rects[idx] = (rx, ry, rw, rh)

        self.assertEqual(set(pill_rects.keys()), {0, 1, 2, 3})
        # Horizontal pair (a <-> b): pills must not overlap and must stay >= 24px apart vertically
        h0, h1 = pill_rects[0], pill_rects[1]
        self.assertFalse(svg_common.rects_overlap(h0, h1), f"Horizontal pills overlap: {h0} vs {h1}")
        self.assertGreaterEqual(abs(h1[1] - h0[1]), 24.0)

        # Vertical pair (a <-> c): pills must not overlap and must be horizontally separated
        v0, v1 = pill_rects[2], pill_rects[3]
        self.assertFalse(svg_common.rects_overlap(v0, v1), f"Vertical pills overlap: {v0} vs {v1}")
        cx0 = v0[0] + v0[2] / 2.0
        cx1 = v1[0] + v1[2] / 2.0
        self.assertGreaterEqual(abs(cx1 - cx0), 32.0)

    def test_render_graph_handles_empty_element_name_safely(self):
        elements = {"empty": {"name": "", "kindKo": "플레이스홀더", "short": "빈 이름"}}
        view = {"id": "T-EMPTY", "typ": "graph", "nodes": [{"id": "empty", "col": 0, "row": 0}], "edges": []}
        svg, geom = svg_graph.render_graph(view, elements, {})
        ET.fromstring(svg)
        self.assertEqual(len(geom["boxes"]), 1)
        self.assertIn('data-node="empty"', svg)

    def test_render_layout_same_column_route_and_label_pills(self):
        import re

        base_cols = [
            {
                "id": "c1",
                "title": "가상 주소 공간",
                "tone": "blue",
                "slots": [
                    {"id": "s1", "label": "스택 영역", "sub": "아래로 성장", "tone": "green"},
                    {"id": "s2", "label": "매핑 영역", "sub": "공유 라이브러리", "tone": "purple"},
                    {"id": "s3", "label": "힙 영역", "sub": "위로 성장", "tone": "amber"},
                ],
            }
        ]
        no_route_view = {
            "id": "LAY-04",
            "typ": "layout",
            "template": "memory-map",
            "title": "단일 컬럼",
            "subtitle": "경로 없음",
            "columns": base_cols,
            "routes": [],
        }
        _, no_route_geom = svg_layout.render_layout(no_route_view, self.elements)

        same_col_view = {
            **no_route_view,
            "subtitle": "동일 컬럼 경로",
            "routes": [
                {"id": "r0", "fromSlot": "s1", "toSlot": "s3", "label": "가상 공간 대치", "kindCode": "O"}
            ],
        }
        svg, geom = svg_layout.render_layout(same_col_view, self.elements)
        root = ET.fromstring(svg)

        # Single (rightmost) column same-column route expands width by 76
        self.assertEqual(geom["width"], no_route_geom["width"] + 76)

        slot_s1 = next(b for b in geom["boxes"] if b["id"] == "s1")
        slot_right = slot_s1["x"] + slot_s1["w"]
        slot_center_x = slot_s1["x"] + slot_s1["w"] / 2.0

        route_g = next((el for el in root.iter() if el.attrib.get("data-route") == "0"), None)
        self.assertIsNotNone(route_g)
        children = list(route_g)
        visible_path = next(
            ch for ch in children if ch.tag.endswith("path") and ch.attrib.get("class") != "hit"
        )
        nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", visible_path.attrib["d"])]
        # Expect M x1 y1 C rx y1 rx y2 x2 y2 -> 8 coordinates
        self.assertEqual(len(nums), 8)
        x_coords = [nums[0], nums[2], nums[4], nums[6]]
        self.assertTrue(all(x >= slot_right for x in x_coords), f"Route crossed inside slot: {x_coords}")
        self.assertGreater(nums[2], slot_right, "Cubic control point must route outside right side of slot")
        self.assertNotAlmostEqual(nums[2], slot_center_x, delta=5.0)
        self.assertTrue(all(x <= geom["width"] for x in x_coords))

        pill_rect = next((ch for ch in children if ch.tag.endswith("rect")), None)
        self.assertIsNotNone(pill_rect, "Route label must have a background pill <rect>")
        self.assertEqual(pill_rect.attrib.get("fill"), "#ffffff")
        self.assertEqual(pill_rect.attrib.get("fill-opacity"), "0.92")
        px = float(pill_rect.attrib["x"])
        py = float(pill_rect.attrib["y"])
        pw = float(pill_rect.attrib["width"])
        ph = float(pill_rect.attrib["height"])
        self.assertGreaterEqual(px, slot_right)
        self.assertLessEqual(px + pw, geom["width"])
        self.assertGreaterEqual(py, 0.0)
        self.assertLessEqual(py + ph, geom["height"])
        # Pill must precede text in DOM order so text renders on top
        text_idx = next(i for i, ch in enumerate(children) if ch.tag.endswith("text"))
        rect_idx = next(i for i, ch in enumerate(children) if ch.tag.endswith("rect"))
        self.assertLess(rect_idx, text_idx)

        # Two-column layout: col_gap expands from 22 to 36 when routes exist, and all route labels have pills
        two_cols = [
            base_cols[0],
            {
                "id": "c2",
                "title": "물리 프레임",
                "tone": "slate",
                "slots": [
                    {"id": "p1", "label": "프레임 A", "sub": "4KB", "tone": "blue"},
                    {"id": "p2", "label": "프레임 B", "sub": "4KB", "tone": "blue"},
                ],
            },
        ]
        _, two_no_routes = svg_layout.render_layout(
            {"id": "L2-A", "typ": "layout", "template": "memory-map", "columns": two_cols, "routes": []},
            self.elements,
        )
        cross_svg, two_cross = svg_layout.render_layout(
            {
                "id": "L2-B",
                "typ": "layout",
                "template": "memory-map",
                "columns": two_cols,
                "routes": [
                    {"id": "rc", "fromSlot": "s1", "toSlot": "p1", "label": "페이지 매핑", "kindCode": "O"},
                    {"id": "rs", "fromSlot": "s1", "toSlot": "s3", "label": "내부 성장", "kindCode": "A"},
                ],
            },
            self.elements,
        )
        self.assertEqual(two_cross["width"] - two_no_routes["width"], 14)
        cross_root = ET.fromstring(cross_svg)
        for ridx in ("0", "1"):
            rg = next(el for el in cross_root.iter() if el.attrib.get("data-route") == ridx)
            prect = next((ch for ch in rg if ch.tag.endswith("rect")), None)
            self.assertIsNotNone(prect)
            self.assertEqual(prect.attrib.get("fill"), "#ffffff")
            self.assertEqual(prect.attrib.get("fill-opacity"), "0.92")


if __name__ == "__main__":
    unittest.main()
