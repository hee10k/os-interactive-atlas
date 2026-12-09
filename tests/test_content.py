import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build
import validate_content


class TestValidateContent(unittest.TestCase):
    def _minimal_bundle(self):
        long_exp = "충분히 긴 설명을 작성하여 45자 이상 규칙을 충족하도록 합니다. 사용자 앱입니다."
        return {
            "curriculum": {
                "title": "OS Atlas",
                "subtitle": "운영체제 아키텍처",
                "parts": [{"id": "p1", "title": "1부"}],
                "order": ["C1-01"],
                "nav": {},
                "parentMap": {},
                "layerSets": {},
            },
            "elements": {
                "app": {
                    "name": "앱",
                    "kind": "Process",
                    "kindKo": "프로세스",
                    "short": "실행",
                    "summary": "요약",
                    "explanation": long_exp,
                    "location": "User Space",
                    "contrast": "커널과 다릅니다.",
                    "related": [],
                }
            },
            "views": [
                {
                    "id": "C1-01",
                    "part": "1부",
                    "typ": "graph",
                    "title": "전체 구조",
                    "scope": "전체 시스템",
                    "summary": "요약",
                    "chapter": "개요\n\n#### 동작과 관계\n\n설명\n\n#### 핵심 구분\n\n구분",
                    "docsKeywords": "man 2 syscalls",
                    "refs": ["ostep"],
                    "related": [],
                    "faqs": [],
                    "check": {"q": "질문?", "c": ["A", "B"], "a": 0, "why": "이유"},
                    "nodes": [{"id": "app", "col": 0, "row": 0, "tone": "green"}],
                    "edges": [],
                }
            ],
            "labs": [],
            "reference": {
                "references": {"ostep": ["OSTEP", "https://pages.cs.wisc.edu/~remzi/OSTEP/"]},
                "glossary": [],
                "diagTables": [],
                "mixedDrills": [],
                "prepGuide": {},
                "searchAliases": {},
            },
        }

    def test_valid_bundle_has_no_errors(self):
        bundle = self._minimal_bundle()
        geoms = {"C1-01": {"width": 400, "height": 300, "boxes": [{"id": "app", "x": 40, "y": 40, "w": 180, "h": 80}]}}
        self.assertEqual(validate_content.validate_bundle(bundle, geoms), [])

    def test_detects_missing_section_and_overlap(self):
        bundle = self._minimal_bundle()
        bundle["views"][0]["chapter"] = "섹션 누락"
        geoms = {
            "C1-01": {
                "width": 400,
                "height": 300,
                "boxes": [
                    {"id": "a", "x": 10, "y": 10, "w": 100, "h": 50},
                    {"id": "b", "x": 50, "y": 20, "w": 100, "h": 50},
                ],
            }
        }
        errs = validate_content.validate_bundle(bundle, geoms)
        self.assertTrue(any("동작과 관계" in e for e in errs))
        self.assertTrue(any("overlap" in e for e in errs))

    def test_detects_out_of_bounds_and_parent_map_cycle(self):
        bundle = self._minimal_bundle()
        bundle["curriculum"]["parentMap"] = {"A": "B", "B": "A"}
        geoms = {
            "C1-01": {
                "width": 200,
                "height": 150,
                "boxes": [{"id": "app", "x": 100, "y": 40, "w": 120, "h": 80}],
            }
        }
        errs = validate_content.validate_bundle(bundle, geoms)
        self.assertTrue(any("Circular parentMap" in e for e in errs))
        self.assertTrue(any("outside viewBox" in e for e in errs))

    def test_detects_sequence_layout_and_reference_errors(self):
        bundle = self._minimal_bundle()
        long_exp = "충분히 긴 설명을 작성하여 45자 이상 규칙을 충족하도록 합니다. 커널 동작 설명입니다."
        bundle["curriculum"]["order"] = ["C1-01", "MISSING-VIEW"]
        bundle["elements"]["bad"] = {
            "name": "불량",
            "explanation": "짧음",
            "drill": "NO-VIEW",
        }
        bundle["views"].append(
            {
                "id": "C1-02",
                "part": "1부",
                "typ": "sequence",
                "title": "흐름",
                "scope": "호출",
                "summary": "요약",
                "chapter": "#### 동작과 관계\n\n내용\n\n#### 핵심 구분\n\n구분",
                "docsKeywords": "",
                "refs": ["unknown-ref"],
                "related": ["NO-SUCH-VIEW"],
                "participants": [{"label": "앱", "tone": "blue"}],
                "steps": [{"from": 0, "to": 3, "labelKo": "호출", "explanation": "짧은 설명"}],
            }
        )
        bundle["views"].append(
            {
                "id": "C1-03",
                "part": "1부",
                "typ": "layout",
                "title": "배치",
                "scope": "메모리",
                "summary": "요약",
                "chapter": "#### 동작과 관계\n\n내용\n\n#### 핵심 구분\n\n구분",
                "docsKeywords": "mmap",
                "check": {"q": "?", "c": ["1", "2"], "a": 0, "why": "이유"},
                "columns": [{"title": "열1", "slots": [{"id": "s1", "label": "슬롯", "element": "missing-el"}]}],
                "routes": [{"fromSlot": "s1", "toSlot": "missing-slot", "label": "경로"}],
            }
        )
        bundle["labs"] = [{"id": "lab1", "view": "UNKNOWN-LAB-VIEW"}]

        errs = validate_content.validate_bundle(bundle)
        self.assertTrue(any("MISSING-VIEW" in e for e in errs))
        self.assertTrue(any("shorter than 45 chars" in e for e in errs))
        self.assertTrue(any("invalid drill target" in e for e in errs))
        self.assertTrue(any("missing docsKeywords" in e for e in errs))
        self.assertTrue(any("missing both concept check and lab" in e for e in errs))
        self.assertTrue(any("unknown ref key" in e for e in errs))
        self.assertTrue(any("unknown related view" in e for e in errs))
        self.assertTrue(any("participant index out of range" in e for e in errs))
        self.assertTrue(any("unknown element missing-el" in e for e in errs))
        self.assertTrue(any("unknown slot" in e for e in errs))
        self.assertTrue(any("lab references unknown view" in e for e in errs))


class TestBuildSite(unittest.TestCase):
    def _populate_fixture_repo(self, root: Path) -> None:
        long_exp = "충분히 긴 설명을 작성하여 45자 이상 규칙을 충족하도록 합니다. 커널과 사용자 공간의 경계를 설명합니다."
        cdir = root / "content"
        vdir = cdir / "views"
        vdir.mkdir(parents=True)

        curriculum = {
            "title": "OS Atlas",
            "subtitle": "운영체제 아키텍처",
            "parts": [{"id": "p1", "title": "1부"}],
            "order": ["G-01", "S-01", "L-01"],
            "nav": {"G-01": "전체 구조"},
            "parentMap": {},
            "layerSets": {},
        }
        elements = {
            "records": {
                "app": {
                    "name": "앱 <script>",
                    "kind": "Process",
                    "kindKo": "프로세스",
                    "short": "실행",
                    "summary": "요약",
                    "explanation": long_exp,
                    "location": "User Space",
                    "contrast": "커널과 다릅니다.",
                    "related": [],
                },
                "kernel": {
                    "name": "커널",
                    "kind": "Kernel",
                    "kindKo": "커널",
                    "short": "제어",
                    "summary": "요약",
                    "explanation": long_exp,
                    "location": "Kernel Space",
                    "contrast": "앱과 다릅니다.",
                    "related": [],
                },
            }
        }
        views = [
            {
                "id": "G-01",
                "part": "1부",
                "typ": "graph",
                "title": "전체 구조",
                "scope": "시스템",
                "summary": "요약",
                "chapter": "#### 동작과 관계\n\n설명\n\n#### 핵심 구분\n\n구분",
                "docsKeywords": "man 2 syscalls",
                "refs": ["ostep"],
                "related": [],
                "check": {"q": "질문?", "c": ["A", "B"], "a": 0, "why": "이유"},
                "nodes": [
                    {"id": "app", "col": 0, "row": 0, "tone": "green"},
                    {"id": "kernel", "col": 1, "row": 0, "tone": "blue"},
                ],
                "edges": [
                    {
                        "source": "app",
                        "target": "kernel",
                        "kind": "System Call",
                        "kindCode": "A",
                        "labelKo": "시스템 콜",
                        "explanation": long_exp,
                    }
                ],
            },
            {
                "id": "S-01",
                "part": "1부",
                "typ": "sequence",
                "title": "트랩 흐름",
                "scope": "트랩",
                "summary": "요약",
                "chapter": "#### 동작과 관계\n\n설명\n\n#### 핵심 구분\n\n구분",
                "docsKeywords": "int 0x80",
                "refs": ["ostep"],
                "related": ["G-01"],
                "check": {"q": "질문?", "c": ["A", "B"], "a": 0, "why": "이유"},
                "participants": [
                    {"label": "사용자 앱", "tone": "green"},
                    {"label": "커널 핸들러", "tone": "blue"},
                ],
                "steps": [
                    {
                        "from": 0,
                        "to": 1,
                        "kindCode": "A",
                        "labelKo": "트랩 진입",
                        "explanation": long_exp,
                    }
                ],
            },
            {
                "id": "L-01",
                "part": "1부",
                "typ": "layout",
                "title": "메모리 배치",
                "subtitle": "가상 주소 공간",
                "template": "memory-map",
                "scope": "메모리",
                "summary": "요약",
                "chapter": "#### 동작과 관계\n\n설명\n\n#### 핵심 구분\n\n구분",
                "docsKeywords": "mmap",
                "refs": ["ostep"],
                "related": ["G-01"],
                "check": {"q": "질문?", "c": ["A", "B"], "a": 0, "why": "이유"},
                "columns": [
                    {"title": "사용자", "tone": "green", "slots": [{"id": "u1", "label": "스택", "sub": "지역 변수", "element": "app"}]},
                    {"title": "커널", "tone": "blue", "slots": [{"id": "k1", "label": "커널 코드", "sub": "특권 모드", "element": "kernel"}]},
                ],
                "routes": [{"fromSlot": "u1", "toSlot": "k1", "label": "매핑", "kindCode": "D"}],
            },
        ]
        reference = {
            "references": {"ostep": ["OSTEP", "https://pages.cs.wisc.edu/~remzi/OSTEP/"]},
            "glossary": [],
            "diagTables": [],
            "mixedDrills": [],
            "prepGuide": {},
            "searchAliases": {},
        }

        (cdir / "curriculum.json").write_text(json.dumps(curriculum, ensure_ascii=False), encoding="utf-8")
        (cdir / "elements.json").write_text(json.dumps(elements, ensure_ascii=False), encoding="utf-8")
        (cdir / "labs.json").write_text("[]", encoding="utf-8")
        (cdir / "reference.json").write_text(json.dumps(reference, ensure_ascii=False), encoding="utf-8")
        (vdir / "part1.json").write_text(json.dumps(views, ensure_ascii=False), encoding="utf-8")

        styles_dir = root / "src" / "styles"
        styles_dir.mkdir(parents=True)
        (styles_dir / "base.css").write_text("body{margin:0;}", encoding="utf-8")
        (styles_dir / "components.css").write_text(".card{padding:8px;}", encoding="utf-8")

        js_dir = root / "src" / "js"
        js_dir.mkdir(parents=True)
        for name in build.JS_MODULES:
            (js_dir / name).write_text(f"/* {name} */", encoding="utf-8")

        template = (
            "<!doctype html><html><head><style>/*STYLE*/</style></head>"
            '<body><script id="atlas-data" type="application/json">/*PAYLOAD*/</script>'
            "<script>/*APP*/</script></body></html>"
        )
        (root / "src" / "template.html").write_text(template, encoding="utf-8")

    def test_build_site_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._populate_fixture_repo(root)

            out = build.build_site(root)
            self.assertEqual(out, root / "index.html")
            self.assertTrue(out.exists())

            html = out.read_text(encoding="utf-8")
            self.assertIn("body{margin:0;}", html)
            self.assertIn(".card{padding:8px;}", html)
            self.assertIn("(function(){\n'use strict';", html)
            self.assertIn("/* state.js */", html)
            self.assertIn("/* app.js */", html)
            self.assertNotIn("/*STYLE*/", html)
            self.assertNotIn("/*PAYLOAD*/", html)
            self.assertNotIn("/*APP*/", html)
            self.assertIn(r"\u003cscript>", html)

            start = html.index('<script id="atlas-data" type="application/json">') + len(
                '<script id="atlas-data" type="application/json">'
            )
            end = html.index("</script>", start)
            payload = json.loads(html[start:end])
            self.assertEqual([v["id"] for v in payload["views"]], ["G-01", "S-01", "L-01"])
            for v in payload["views"]:
                self.assertIn("<svg", v["svg"])

    def test_build_site_rejects_invalid_marker(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._populate_fixture_repo(root)
            (root / "src" / "template.html").write_text("<html>/*STYLE*//*PAYLOAD*/</html>", encoding="utf-8")
            with self.assertRaises(ValueError):
                build.build_site(root)


if __name__ == "__main__":
    unittest.main()
