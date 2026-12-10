"""Comprehensive Playwright E2E, history SSOT, accessibility, and 4-viewport responsive suite."""

import json
import re
from pathlib import Path


def attach_error_tracker(page):
    """Attach a pageerror collector to a Playwright page."""
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    return errors


def assert_no_page_errors(errors, context_name):
    """Assert that zero uncaught page errors occurred."""
    assert not errors, f"{context_name} recorded page errors: {errors}"


def wait_for_atlas(page):
    """Ensure window.OSAtlas is initialized and the active SVG is mounted."""
    page.wait_for_function(
        "() => Boolean(window.OSAtlas && window.OSAtlas.view && document.querySelector('#world svg'))"
    )


def get_unlabeled_visible_buttons(page):
    """Return identifiers of any visible <button> or #world [role='button'] without an accessible name."""
    return page.evaluate(
        """() => {
            const isVisible = (el) => {
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
            };
            const accName = (el) => {
                const al = (el.getAttribute('aria-label') || '').trim();
                if (al) return al;
                const lb = (el.getAttribute('aria-labelledby') || '').trim();
                if (lb) {
                    const ref = document.getElementById(lb);
                    if (ref && ref.textContent.trim()) return ref.textContent.trim();
                }
                const clone = el.cloneNode(true);
                clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
                return (clone.textContent || '').trim();
            };
            const bad = [];
            for (const el of document.querySelectorAll('button, #world [role="button"]')) {
                if (!isVisible(el)) continue;
                if (!accName(el)) {
                    bad.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + (el.className || ''));
                }
            }
            return bad;
        }"""
    )


def measure_layout(page):
    """Collect document/header overflow and visible control button bounding boxes."""
    return page.evaluate(
        """() => {
            const docW = document.documentElement.scrollWidth;
            const bodyW = document.body.scrollWidth;
            const innerW = window.innerWidth;
            const hdr = document.querySelector('header');
            const hdrRect = hdr ? hdr.getBoundingClientRect() : null;
            const isVisible = (el) => {
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
            };
            const clippedHeaderButtons = [];
            if (hdr) {
                for (const b of hdr.querySelectorAll('button')) {
                    if (!isVisible(b)) continue;
                    const r = b.getBoundingClientRect();
                    if (r.right > innerW + 0.5 || r.left < -0.5) {
                        clippedHeaderButtons.push({ id: b.id, left: r.left, right: r.right, innerW });
                    }
                }
            }
            const smallButtons = [];
            for (const b of document.querySelectorAll('button')) {
                if (!isVisible(b)) continue;
                const r = b.getBoundingClientRect();
                if (r.width < 23.5 || r.height < 23.5) {
                    smallButtons.push({ id: b.id || b.className || b.textContent.trim(), w: r.width, h: r.height });
                }
            }
            return {
                docW,
                bodyW,
                innerW,
                docOverflow: docW > innerW || bodyW > innerW,
                hdrScrollW: hdr ? hdr.scrollWidth : 0,
                hdrClientW: hdr ? hdr.clientWidth : 0,
                hdrOverflow: hdr ? (hdr.scrollWidth > hdr.clientWidth || clippedHeaderButtons.length > 0) : false,
                clippedHeaderButtons,
                smallButtons,
            };
        }"""
    )


def suite_1_full_traversal(browser, url):
    """Suite 1: Visit every view in OSAtlas.order and every interactive SVG element."""
    context = browser.new_context(viewport={"width": 1440, "height": 960})
    page = context.new_page()
    errors = attach_error_tracker(page)
    page.goto(url)
    wait_for_atlas(page)

    order = page.evaluate("() => window.OSAtlas.order")
    expected_coverage = page.evaluate("() => window.OSAtlas.coverage")
    elements_count = page.evaluate("() => window.OSAtlas.elementsCount")
    assert len(order) >= 7, f"Expected at least 7 registered views, got {order}"

    attr_types = ["node", "edge", "actor", "step", "slot", "route"]
    per_type_counts = {t: 0 for t in attr_types}
    per_view_counts = {}

    for vid in order:
        nav_btn = page.locator(f"#nav .navitem[data-go='{vid}']")
        if nav_btn.count() > 0 and nav_btn.first.is_visible():
            nav_btn.first.click()
        else:
            page.evaluate("(id) => window.OSAtlas.go(id)", vid)

        page.wait_for_function("(id) => window.OSAtlas.view?.id === id", arg=vid)

        svg_box = page.locator("#world svg").first.bounding_box()
        assert svg_box and svg_box["width"] > 0 and svg_box["height"] > 0, (
            f"View {vid} SVG did not render with positive dimensions: {svg_box}"
        )

        overview_text = page.locator("#detail-content .os-explanation").first.inner_text().strip()
        assert len(overview_text) >= 15, f"View {vid} overview explanation unexpectedly short: {overview_text!r}"
        assert "undefined" not in overview_text and "NaN" not in overview_text

        # Exercise section tabs and 10-second concept check on overview
        for tab_name in ("flow", "contrast", "overview"):
            tab_btn = page.locator(f"#detail-content [data-tab='{tab_name}']")
            if tab_btn.count() > 0:
                tab_btn.first.click()
                assert tab_btn.first.get_attribute("aria-selected") == "true"

        check_ans = page.evaluate("() => window.OSAtlas.view?.check?.a ?? window.OSAtlas.view?.check?.answer")
        if check_ans is not None:
            check_btn = page.locator(f"#detail-content button[data-concept-check='{vid}:{check_ans}']")
            check_btn.click()
            assert "ok" in (check_btn.get_attribute("class") or "")
            assert page.locator("#detail-content .os-check .os-quiz-why").is_visible()

        view_visited = 0
        for attr in attr_types:
            keys = page.evaluate(
                "(a) => [...document.querySelectorAll('#world [data-' + a + ']')].map((el) => el.dataset[a])",
                attr,
            )
            for key in keys:
                locator = page.locator(f"#world [data-{attr}='{key}']").first
                locator.focus()
                page.keyboard.press("Enter")

                state = page.evaluate("() => ({ selected: window.OSAtlas.selected, step: window.OSAtlas.step })")
                assert state["selected"] == {"type": attr, "key": key}, (
                    f"View {vid} failed to select {attr}={key}: got {state['selected']}"
                )
                if attr == "step":
                    assert state["step"] == int(key), f"View {vid} step mismatch: {state['step']} != {key}"

                cls = locator.get_attribute("class") or ""
                assert "selected" in cls.split(), f"View {vid} {attr}={key} missing .selected class: {cls!r}"

                detail_info = page.evaluate(
                    """() => {
                        const dc = document.querySelector('#detail-content');
                        const exp = dc?.querySelector('.os-explanation')?.textContent?.trim() || '';
                        const h2 = dc?.querySelector('h2')?.textContent?.trim() || '';
                        const full = dc?.textContent?.trim() || '';
                        return { exp, h2, full };
                    }"""
                )
                assert detail_info["h2"], f"View {vid} {attr}={key} missing detail heading"
                assert len(detail_info["exp"]) >= 10, (
                    f"View {vid} {attr}={key} explanation empty or too short: {detail_info['exp']!r}"
                )
                assert "undefined" not in detail_info["full"] and "NaN" not in detail_info["full"], (
                    f"View {vid} {attr}={key} rendered undefined/NaN in detail panel"
                )

                per_type_counts[attr] += 1
                view_visited += 1

        per_view_counts[vid] = view_visited

    total_visited = sum(per_type_counts.values())
    assert total_visited == expected_coverage, (
        f"Visited element count {total_visited} != OSAtlas.coverage {expected_coverage}"
    )
    assert_no_page_errors(errors, "Suite 1 (full traversal)")
    context.close()

    return {
        "views": len(order),
        "order": order,
        "elementsCatalogCount": elements_count,
        "expectedCoverage": expected_coverage,
        "visitedTotal": total_visited,
        "byType": per_type_counts,
        "byView": per_view_counts,
    }


def click_nav_view(page, vid):
    """Expand the containing sidebar part accordion if collapsed and click a view button."""
    btn = page.locator(f"#nav .navitem[data-go='{vid}']")
    if not btn.is_visible():
        page.locator("#nav details", has=page.locator(f".navitem[data-go='{vid}']")).locator("summary").first.click()
    btn.click()
    page.wait_for_function("(id) => window.OSAtlas.view?.id === id", arg=vid)


def drill_from_node(page, node_key, target_vid):
    """Select an SVG node via keyboard and drill into its target view."""
    page.locator(f"#world [data-node='{node_key}']").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("() => window.OSAtlas.selected") == {"type": "node", "key": node_key}
    page.locator(f"#detail-content button[data-drill='{target_vid}']").click()
    page.wait_for_function("(id) => window.OSAtlas.view?.id === id", arg=target_vid)
    assert not page.locator("#parent").is_disabled(), f"#parent must be enabled on drilled view {target_vid}"


def verify_live_simulators(page, labs):
    """Exercise every lab simulator from content/labs.json across mismatch and ok states."""
    sim_labs = [lab for lab in labs if isinstance(lab.get("sim"), dict)]
    assert len(sim_labs) >= 3, f"Expected at least 3 simulator labs, got {[l.get('view') for l in sim_labs]}"
    tested_sims = []

    for lab in sim_labs:
        vid = lab["view"]
        sim = lab["sim"]
        fields = sim.get("fields", [])
        assert fields, f"Simulator {vid} must define at least one field"

        click_nav_view(page, vid)

        lab_panel = page.locator("details.os-lab")
        if lab_panel.get_attribute("open") is None:
            lab_panel.locator("> summary").click()
        assert lab_panel.get_attribute("open") is not None, f"Failed to open lab panel on {vid}"

        sim_box = lab_panel.locator(f".os-sim[data-sim-lab='{vid}']")
        assert sim_box.is_visible(), f"Simulator container not visible on {vid}"

        out_el = sim_box.locator(".os-sim-out")
        assert not out_el.is_visible(), f"Simulator {vid} output must start hidden"

        default_vals = []
        for idx, _field in enumerate(fields):
            select_el = sim_box.locator(f"select[data-sim-field='{idx}']")
            assert select_el.is_visible(), f"Simulator {vid} missing select field {idx}"
            default_vals.append(select_el.input_value())

        assert any(val != f["correct"] for val, f in zip(default_vals, fields)), (
            f"Simulator {vid} default dropdown values must not start in the passing state: {default_vals}"
        )
        first_mismatch_key = next(
            (
                r["outputKey"]
                for r in sim.get("rules", [])
                if default_vals[int(r["mismatchIndex"])] != fields[int(r["mismatchIndex"])]["correct"]
            ),
            "bad",
        )
        expected_bad = (sim["outputs"].get(first_mismatch_key) or sim["outputs"].get("bad", "")).strip()
        assert expected_bad, f"Simulator {vid} missing diagnostic output for key {first_mismatch_key}"

        run_btn = sim_box.locator(f"button[data-run-sim='{vid}']")
        run_btn.click()

        assert out_el.is_visible(), f"Simulator {vid} output stayed hidden after bad run"
        bad_classes = (out_el.get_attribute("class") or "").split()
        assert "bad" in bad_classes and "ok" not in bad_classes, (
            f"Simulator {vid} expected .bad class on default values, got {bad_classes}"
        )
        actual_bad = (out_el.locator("code").text_content() or "").strip()
        assert actual_bad and actual_bad == expected_bad, (
            f"Simulator {vid} diagnostic output mismatch: got {actual_bad!r}, expected {expected_bad!r}"
        )

        for idx, field in enumerate(fields):
            sim_box.locator(f"select[data-sim-field='{idx}']").select_option(field["correct"])
        run_btn.click()

        assert out_el.is_visible(), f"Simulator {vid} output stayed hidden after ok run"
        ok_classes = (out_el.get_attribute("class") or "").split()
        assert "ok" in ok_classes and "bad" not in ok_classes, (
            f"Simulator {vid} expected .ok class on correct values, got {ok_classes}"
        )
        expected_ok = (sim["outputs"].get("ok") or "").strip()
        actual_ok = (out_el.locator("code").text_content() or "").strip()
        assert expected_ok and actual_ok == expected_ok, (
            f"Simulator {vid} ok output mismatch: got {actual_ok!r}, expected {expected_ok!r}"
        )
        tested_sims.append(vid)

    return tested_sims


def suite_2_drilldown_labs_sim_search_modals(browser, url):
    """Suite 2: Drilldown, sequential pager, labs + reload persistence, evaluateSim, search, modals, and filters."""
    root = Path(__file__).resolve().parents[1]
    curriculum = json.loads((root / "content" / "curriculum.json").read_text(encoding="utf-8"))
    labs = json.loads((root / "content" / "labs.json").read_text(encoding="utf-8"))
    reference = json.loads((root / "content" / "reference.json").read_text(encoding="utf-8"))
    lab_by_view = {l["view"]: l for l in labs}
    lay01_quiz = lab_by_view["LAY-01"]["quiz"]
    lay01_ans = lay01_quiz.get("answer", lay01_quiz.get("a", 0))
    mixed_drills = reference.get("mixedDrills", [])
    mixed_total = len(mixed_drills)
    mixed0_ans = mixed_drills[0].get("a", mixed_drills[0].get("answer", 0))
    order_ids = curriculum.get("order", [])

    context = browser.new_context(viewport={"width": 1440, "height": 960})
    page = context.new_page()
    errors = attach_error_tracker(page)
    page.goto(url)
    wait_for_atlas(page)

    # 1. Multi-level drilldown + #parent restoration across M1/M2 Part 2 & Part 3 trees:
    # C1-01 -> kernel -> C2-01 -> proc_sched -> C2-02 -> pcb -> C3-01
    # -> #parent -> C2-02 -> #parent -> C2-01
    # -> sync_ipc -> C2-03 -> mutex_lock -> C3-03 -> futex -> DYN-07 -> #parent -> C3-03
    page.locator("#nav .navitem[data-go='C1-01']").click()
    drill_from_node(page, "kernel", "C2-01")
    crumb_text = page.locator("#crumb").inner_text()
    assert "컴퓨터 시스템" in crumb_text and "커널" in crumb_text, f"Unexpected breadcrumb: {crumb_text!r}"

    drill_from_node(page, "proc_sched", "C2-02")
    drill_from_node(page, "pcb", "C3-01")

    page.locator("#parent").click()
    restored = page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })")
    assert restored == {"id": "C2-02", "selected": {"type": "node", "key": "pcb"}}, (
        f"#parent did not restore C2-02 + pcb selection: {restored}"
    )

    page.locator("#parent").click()
    restored = page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })")
    assert restored == {"id": "C2-01", "selected": {"type": "node", "key": "proc_sched"}}, (
        f"#parent did not restore C2-01 + proc_sched selection: {restored}"
    )

    drill_from_node(page, "sync_ipc", "C2-03")
    drill_from_node(page, "mutex_lock", "C3-03")
    drill_from_node(page, "futex", "DYN-07")

    page.locator("#parent").click()
    restored = page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })")
    assert restored == {"id": "C3-03", "selected": {"type": "node", "key": "futex"}}, (
        f"#parent did not restore C3-03 + futex selection: {restored}"
    )

    # M3 Part 4 & Part 5 multi-level drilldown + #parent + LAY-04/LAY-05 layer tabs
    click_nav_view(page, "C2-01")
    drill_from_node(page, "virt_mem", "C2-04")
    drill_from_node(page, "mmu", "C3-04")
    drill_from_node(page, "page_walker", "DYN-08")
    page.locator("#parent").click()
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "C3-04",
        "selected": {"type": "node", "key": "page_walker"},
    }
    page.locator("#parent").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "C2-04"
    page.locator("#parent").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "C2-01"

    drill_from_node(page, "vfs", "C2-05")
    drill_from_node(page, "posix_file_api", "C3-06")
    drill_from_node(page, "fd_table", "DYN-11")
    page.locator("#parent").click()
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "C3-06",
        "selected": {"type": "node", "key": "fd_table"},
    }

    # Verify LAY-04, LAY-05, and LAY-06 layer quick-switch tabs
    click_nav_view(page, "LAY-01")
    for lay_id in ("LAY-04", "LAY-05", "LAY-06"):
        page.locator(f"#layers button[data-go='{lay_id}']").click()
        page.wait_for_function("(id) => window.OSAtlas.view?.id === id", arg=lay_id)
        assert page.locator(f"#layers button[data-go='{lay_id}']").get_attribute("aria-current") == "page"

    # M4 Part 6 & Part 8 multi-level drilldowns + 56th-page completion CTA
    click_nav_view(page, "C2-01")
    drill_from_node(page, "io_net", "C2-06")
    drill_from_node(page, "dma_controller", "DYN-13")
    page.locator("#parent").click()
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "C2-06",
        "selected": {"type": "node", "key": "dma_controller"},
    }
    drill_from_node(page, "net_driver", "DYN-14")
    page.locator("#parent").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "C2-06"

    click_nav_view(page, "AUX-14")
    drill_from_node(page, "load_avg_metric", "DYN-16")
    page.locator("#parent").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "AUX-14"
    drill_from_node(page, "dmesg_ringbuf", "AUX-15")
    assert f"{len(order_ids)} / {len(order_ids)}" in page.locator("#detail-content .os-pager-pos").inner_text()
    assert page.locator("#detail-content .os-pager button[data-diag-guide]").count() == 1

    # 2. Sequential pager and '[' / ']' keyboard navigation
    click_nav_view(page, "LAY-01")
    page.locator("#title").click()
    page.keyboard.press("]")
    assert page.evaluate("() => window.OSAtlas.view.id") == "C1-01"
    assert page.locator("#nav .navitem[data-go='LAY-01'] .done").count() == 1

    page.keyboard.press("[")
    assert page.evaluate("() => window.OSAtlas.view.id") == "LAY-01"

    # Also test sequential pager button inside detail panel
    page.locator(".os-pager [data-seq-go='C1-01']").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "C1-01"

    # 3. Labs: #lab-start opens LAY-01 lab, copy shows '복사됨', checkbox updates badge & persists reload, #lab-reset clears
    page.locator("#lab-start").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "LAY-01"
    lab_panel = page.locator("details.os-lab")
    assert lab_panel.get_attribute("open") is not None, "#lab-start should open LAY-01 lab panel"

    lab_panel.locator("details > summary", has_text="실행 명령과 해설").click()
    copy_btn = lab_panel.locator("details[open] .os-copy").first
    copy_btn.click()
    assert copy_btn.inner_text().strip() == "복사됨", "Copy button must display '복사됨'"

    lab_panel.locator(f"button[data-lab-quiz='LAY-01:{lay01_ans}']").click()
    assert "ok" in (lab_panel.locator(f"button[data-lab-quiz='LAY-01:{lay01_ans}']").get_attribute("class") or "")
    assert lab_panel.locator(".os-quiz-why").is_visible()

    lab_checkbox = page.locator("input[data-lab-complete='LAY-01']")
    lab_checkbox.check()
    assert lab_checkbox.is_checked()
    assert "실습 1/" in page.locator("#progress").inner_text()
    assert page.locator("#nav .navitem[data-go='LAY-01'] .os-done").count() == 1

    page.reload()
    wait_for_atlas(page)
    assert page.evaluate("() => window.OSAtlas.view.id") == "LAY-01"
    assert "실습 1/" in page.locator("#progress").inner_text()
    assert page.locator("#nav .navitem[data-go='LAY-01'] .os-done").count() == 1
    page.locator("details.os-lab > summary").click()
    assert page.locator("input[data-lab-complete='LAY-01']").is_checked(), (
        "Lab completion must persist across reload"
    )

    page.locator("#lab-reset").click()
    assert not page.locator("input[data-lab-complete='LAY-01']").is_checked()
    assert "실습 0/" in page.locator("#progress").inner_text()
    assert page.locator("#nav .navitem[data-go='LAY-01'] .os-done").count() == 0
    assert "초기화" in page.locator("#status").inner_text()

    # 4. Unit check OSAtlas.evaluateSim(fixtureSim, values)
    sim_results = page.evaluate(
        """() => {
            const fixtureSim = {
                fields: [
                    { label: 'Mode', correct: 'Ring 0' },
                    { label: 'Flag', correct: 'O_RDONLY' },
                ],
                rules: [
                    { mismatchIndex: 0, outputKey: 'mode_err' },
                ],
                outputs: {
                    ok: 'OK_PASS',
                    mode_err: 'RULE_MODE_ERR',
                    bad: 'DEFAULT_BAD',
                },
            };
            return {
                okBranch: window.OSAtlas.evaluateSim(fixtureSim, ['Ring 0', 'O_RDONLY']),
                ruleBranch: window.OSAtlas.evaluateSim(fixtureSim, ['Ring 3', 'O_RDONLY']),
                defaultBadBranch: window.OSAtlas.evaluateSim(fixtureSim, ['Ring 0', 'O_WRONLY']),
                nullSim: window.OSAtlas.evaluateSim(null, []),
            };
        }"""
    )
    assert sim_results["okBranch"] == {"ok": True, "key": "ok", "output": "OK_PASS"}
    assert sim_results["ruleBranch"] == {"ok": False, "key": "mode_err", "output": "RULE_MODE_ERR"}
    assert sim_results["defaultBadBranch"] == {"ok": False, "key": "bad", "output": "DEFAULT_BAD"}
    assert sim_results["nullSim"] == {"ok": False, "key": "bad", "output": ""}

    # 4b. Live browser simulator UI E2E across all simulator entries in content/labs.json
    tested_sims = verify_live_simulators(page, labs)

    # 5. Search modal (#search-open), Korean alias lookup, #search-count
    page.locator("#search-open").click()
    assert page.locator("#modal").get_attribute("open") is not None
    assert page.evaluate("() => document.activeElement?.id") == "query"
    page.locator("#query").fill("시스템콜")
    count_text = page.locator("#search-count").text_content().strip()
    assert re.match(r"^검색 결과 \d+건$", count_text), f"Unexpected search-count status: {count_text!r}"
    results_text = page.locator("#results").inner_text()
    assert "DYN-01" in results_text or "시스템 콜" in results_text, (
        f"Korean alias '시스템콜' did not match expected results: {results_text!r}"
    )
    page.locator("#results button.result[data-go='DYN-01']").first.click()
    assert page.locator("#modal").get_attribute("open") is None
    assert page.evaluate("() => window.OSAtlas.view.id") == "DYN-01"

    # 6. Diagnostic table modal (#diag-open) + mixed drill click
    page.locator("#diag-open").click()
    assert page.locator("#modal").get_attribute("open") is not None
    assert page.locator("#modal table.diag-table").count() >= 5
    assert f"0 / {mixed_total}" in page.locator("#mixed-score").inner_text()
    page.locator(f"#modal button[data-mixed-quiz='0:{mixed0_ans}']").click()
    assert "ok" in (page.locator(f"#modal button[data-mixed-quiz='0:{mixed0_ans}']").get_attribute("class") or "")
    assert f"1 / {mixed_total}" in page.locator("#mixed-score").inner_text()
    assert "정답 1개" in page.locator("#mixed-score").inner_text()
    page.locator("#modal-close").click()

    # 7. prepGuide roadmap/cheatsheet modal
    click_nav_view(page, "LAY-01")
    page.locator("#detail-content button.diag-inline-btn[data-prep-guide]").click()
    assert page.locator("#modal").get_attribute("open") is not None
    assert "로드맵" in page.locator("#modal-title").inner_text()
    assert page.locator("#modal .os-part-card").count() >= 1
    assert page.locator("#modal table.diag-table").count() >= 1
    page.locator("#modal-close").click()

    # 8. Glossary term modal
    page.locator("#detail-content > details.os-terms > summary").click()
    page.locator("#detail-content > details.os-terms button[data-term-modal]").first.click()
    assert page.locator("#modal").get_attribute("open") is not None
    assert page.locator("#modal-title").inner_text().startswith("기초·핵심 용어 · ")
    assert len(page.locator("#modal-body .os-explanation").inner_text().strip()) >= 10
    page.locator("#modal-close").click()

    # 9. Sidebar 4-filter buttons (all, lab, portable, sim) + aria-pressed sync
    expected_counts = {
        "all": len(order_ids),
        "lab": sum(1 for vid in order_ids if vid in lab_by_view),
        "portable": sum(
            1 for vid in order_ids
            if vid in lab_by_view and lab_by_view[vid].get("env") in ("로컬 셸", "Linux·Docker")
        ),
        "sim": sum(1 for vid in order_ids if vid in lab_by_view and lab_by_view[vid].get("sim")),
    }
    for fkey, expected_n in expected_counts.items():
        page.locator(f"#nav-filters button[data-nav-filter='{fkey}']").click()
        states = page.evaluate(
            """() => [...document.querySelectorAll('#nav-filters button')].map((b) => ({
                key: b.dataset.navFilter,
                pressed: b.getAttribute('aria-pressed'),
                active: b.classList.contains('active'),
            }))"""
        )
        for st in states:
            should_on = st["key"] == fkey
            assert st["pressed"] == ("true" if should_on else "false"), f"Filter {fkey} aria-pressed mismatch: {states}"
            assert st["active"] == should_on, f"Filter {fkey} active class mismatch: {states}"

        actual_n = page.locator("#nav .navitem").count()
        assert actual_n == expected_n, f"Filter {fkey} expected {expected_n} items, got {actual_n}"
        if expected_n == 0:
            assert "조건에 맞는 도식이 없습니다." in page.locator("#nav").inner_text()

    page.locator("#nav-filters button[data-nav-filter='all']").click()
    assert page.locator("#nav .navitem").count() == expected_counts["all"]

    # Also test #by-type / #by-part toggle and #theme toggle
    page.locator("#by-type").click()
    assert page.locator("#by-type").get_attribute("aria-pressed") == "true"
    assert page.locator("#by-part").get_attribute("aria-pressed") == "false"
    page.locator("#by-part").click()
    assert page.locator("#by-part").get_attribute("aria-pressed") == "true"

    page.locator("#theme").click()
    assert "dark" in (page.locator("body").get_attribute("class") or "").split()
    assert page.locator("#theme").get_attribute("aria-pressed") == "true"
    page.locator("#theme").click()
    assert "dark" not in (page.locator("body").get_attribute("class") or "").split()
    assert page.locator("#theme").get_attribute("aria-pressed") == "false"

    assert_no_page_errors(errors, "Suite 2 (interactions, labs, sim, search, modals, filters)")
    context.close()
    return {"simulators": tested_sims, "filters": expected_counts}


def suite_3_browser_history_ssot(browser, url):
    """Suite 3: Browser session history SSOT across pushState, replaceState, popstate, buttons, and hashes."""
    context = browser.new_context(viewport={"width": 1440, "height": 960})
    page = context.new_page()
    errors = attach_error_tracker(page)

    # Fresh load (LAY-01)
    page.goto(url)
    wait_for_atlas(page)
    assert page.evaluate("() => window.OSAtlas.view.id") == "LAY-01"
    assert page.locator("#back").is_disabled(), "#back must be disabled on initial load"
    assert page.locator("#forward").is_disabled(), "#forward must be disabled on initial load"
    assert "LAY-01" in page.title()

    # Navigate: LAY-01 -> C1-01 -> select node 'kernel' -> DYN-01 step 3 -> C2-01
    page.locator("#nav .navitem[data-go='C1-01']").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "C1-01"
    assert not page.locator("#back").is_disabled()
    assert page.locator("#forward").is_disabled()

    page.locator("#world [data-node='kernel']").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("() => window.OSAtlas.selected") == {"type": "node", "key": "kernel"}
    assert "OS 커널" in page.title()

    page.locator("#nav .navitem[data-go='DYN-01']").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "DYN-01"
    for _ in range(3):
        page.locator("#nextstep").click()
    assert page.evaluate("() => ({ step: window.OSAtlas.step, sel: window.OSAtlas.selected })") == {
        "step": 3,
        "sel": {"type": "step", "key": "3"},
    }

    page.locator("#nav .navitem[data-go='C2-01']").click()
    assert page.evaluate("() => window.OSAtlas.view.id") == "C2-01"

    # go_back() 4 times sequentially
    page.go_back()
    page.wait_for_function("() => window.OSAtlas.view?.id === 'DYN-01'")
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, step: window.OSAtlas.step })") == {
        "id": "DYN-01",
        "step": 3,
    }

    page.go_back()
    page.wait_for_function("() => window.OSAtlas.view?.id === 'C1-01'")
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "C1-01",
        "selected": {"type": "node", "key": "kernel"},
    }

    page.go_back()
    page.wait_for_function("() => window.OSAtlas.selected === null")
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "C1-01",
        "selected": None,
    }

    page.go_back()
    page.wait_for_function("() => window.OSAtlas.view?.id === 'LAY-01'")
    assert page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "LAY-01",
        "selected": None,
    }
    assert page.locator("#back").is_disabled()
    assert not page.locator("#forward").is_disabled()

    # go_forward() restores C1-01
    page.go_forward()
    page.wait_for_function("() => window.OSAtlas.view?.id === 'C1-01'")
    assert page.evaluate("() => window.OSAtlas.view.id") == "C1-01"

    # go_back() to LAY-01 then select(slot) truncates forward history (#forward disabled)
    page.go_back()
    page.wait_for_function("() => window.OSAtlas.view?.id === 'LAY-01'")
    assert not page.locator("#forward").is_disabled()

    page.locator("#world [data-slot='bm-cpu']").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("() => window.OSAtlas.selected") == {"type": "slot", "key": "bm-cpu"}
    assert not page.locator("#back").is_disabled()
    assert page.locator("#forward").is_disabled(), (
        "Selecting a slot after going back must truncate forward history"
    )

    # App #back and #forward button clicks
    page.locator("#back").click()
    page.wait_for_function("() => window.OSAtlas.selected === null")
    assert page.evaluate("() => window.OSAtlas.view.id") == "LAY-01"
    assert page.locator("#back").is_disabled()
    assert not page.locator("#forward").is_disabled()

    page.locator("#forward").click()
    page.wait_for_function("() => window.OSAtlas.selected?.key === 'bm-cpu'")
    assert page.evaluate("() => window.OSAtlas.selected") == {"type": "slot", "key": "bm-cpu"}
    assert not page.locator("#back").is_disabled()
    assert page.locator("#forward").is_disabled()

    # Direct hash load (#C1-01/node/kernel) in a fresh page
    direct_page = context.new_page()
    direct_errors = attach_error_tracker(direct_page)
    direct_page.goto(url + "#C1-01/node/kernel")
    wait_for_atlas(direct_page)
    assert direct_page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "C1-01",
        "selected": {"type": "node", "key": "kernel"},
    }
    assert direct_page.locator("#back").is_disabled(), "Direct hash entry must start with #back disabled"
    assert direct_page.locator("#forward").is_disabled(), "Direct hash entry must start with #forward disabled"
    assert_no_page_errors(direct_errors, "Suite 3 (direct hash load)")
    direct_page.close()

    # Invalid hash (#INVALID) and malformed URI hashes in fresh pages
    invalid_page = context.new_page()
    invalid_errors = attach_error_tracker(invalid_page)
    invalid_page.goto(url + "#INVALID")
    wait_for_atlas(invalid_page)
    assert invalid_page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "LAY-01",
        "selected": None,
    }
    assert_no_page_errors(invalid_errors, "Suite 3 (#INVALID fallback)")
    invalid_page.close()

    malformed_view_page = context.new_page()
    malformed_view_errors = attach_error_tracker(malformed_view_page)
    malformed_view_page.goto(url + "#%E0%A4%A")
    wait_for_atlas(malformed_view_page)
    assert malformed_view_page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })") == {
        "id": "LAY-01",
        "selected": None,
    }
    assert_no_page_errors(malformed_view_errors, "Suite 3 (#%E0%A4%A malformed view fallback)")
    malformed_view_page.close()

    malformed_key_page = context.new_page()
    malformed_key_errors = attach_error_tracker(malformed_key_page)
    malformed_key_page.goto(url + "#C1-01/node/%E0%A4%A")
    wait_for_atlas(malformed_key_page)
    mk_state = malformed_key_page.evaluate("() => ({ id: window.OSAtlas.view.id, selected: window.OSAtlas.selected })")
    assert mk_state == {"id": "C1-01", "selected": None}, (
        f"Malformed key hash expected clean C1-01 without selection, got {mk_state}"
    )
    assert_no_page_errors(malformed_key_errors, "Suite 3 (#C1-01/node/%E0%A4%A malformed key fallback)")
    malformed_key_page.close()

    assert_no_page_errors(errors, "Suite 3 (browser history SSOT)")
    context.close()


def suite_4_accessibility(browser, url):
    """Suite 4: WCAG 2.2 AA landmarks, labels, dialog focus restore, tables, SVG Space activation, ARIA sync."""
    context = browser.new_context(viewport={"width": 1440, "height": 960})
    page = context.new_page()
    errors = attach_error_tracker(page)
    page.goto(url)
    wait_for_atlas(page)

    a11y_attrs = page.evaluate(
        """() => {
            const skip = document.querySelector("a.skip-link[href='#title']");
            const title = document.querySelector("#title[tabindex='-1']");
            const modal = document.querySelector("#modal[closedby='any'][aria-labelledby='modal-title']");
            const sidebarLabel = document.querySelector("aside#sidebar")?.getAttribute("aria-label") || "";
            const detailsLabel = document.querySelector("aside#details")?.getAttribute("aria-label") || "";
            const crumbLabel = document.querySelector("nav#crumb")?.getAttribute("aria-label") || "";
            const navLabel = document.querySelector("nav#nav")?.getAttribute("aria-label") || "";
            return {
                hasSkip: Boolean(skip),
                hasTitleTabindex: Boolean(title),
                hasModalAttrs: Boolean(modal),
                sidebarLabel,
                detailsLabel,
                crumbLabel,
                navLabel,
            };
        }"""
    )
    assert a11y_attrs["hasSkip"], "Missing a.skip-link[href='#title']"
    assert a11y_attrs["hasTitleTabindex"], "Missing #title[tabindex='-1']"
    assert a11y_attrs["hasModalAttrs"], "Missing #modal[closedby='any'][aria-labelledby='modal-title']"
    assert a11y_attrs["sidebarLabel"] and a11y_attrs["detailsLabel"]
    assert a11y_attrs["sidebarLabel"] != a11y_attrs["detailsLabel"], "Sidebar and details aria-labels must differ"
    assert a11y_attrs["crumbLabel"] and a11y_attrs["navLabel"]

    all_views = page.evaluate("() => window.OSAtlas.order")
    for vid in all_views:
        page.evaluate("(id) => window.OSAtlas.go(id)", vid)
        unlabeled = get_unlabeled_visible_buttons(page)
        assert not unlabeled, f"Found unlabeled visible buttons on {vid}: {unlabeled}"

    page.evaluate("() => window.OSAtlas.go('AUX-05')")
    page.locator("details.os-lab > summary").click()
    unlabeled_sim = get_unlabeled_visible_buttons(page)
    assert not unlabeled_sim, f"Found unlabeled visible buttons in AUX-05 open simulator lab: {unlabeled_sim}"

    # Opening #diag-open renders accessible table wrapper + col scopes, and #modal-close restores focus to #diag-open
    page.locator("#diag-open").focus()
    page.locator("#diag-open").click()
    assert page.locator("#modal").get_attribute("open") is not None
    assert page.locator("#modal .table-wrapper[role='region'][tabindex='0']").count() >= 1
    assert page.locator("#modal th[scope='col']").count() >= 4
    unlabeled_modal = get_unlabeled_visible_buttons(page)
    assert not unlabeled_modal, f"Found unlabeled visible buttons in diagnostic modal: {unlabeled_modal}"

    page.locator("#modal-close").click()
    assert page.locator("#modal").get_attribute("open") is None
    assert page.evaluate("() => document.activeElement?.id") == "diag-open", (
        "Closing modal must restore focus to triggering button #diag-open"
    )

    # Pressing Escape closes open modal and restores focus
    page.locator("#help").focus()
    page.locator("#help").click()
    assert page.locator("#modal").get_attribute("open") is not None
    page.keyboard.press("Escape")
    assert page.locator("#modal").get_attribute("open") is None
    assert page.evaluate("() => document.activeElement?.id") == "help"

    # Focusing #world [data-node='kernel'] on C1-01 and pressing Space selects kernel
    page.evaluate("() => window.OSAtlas.go('C1-01')")
    page.locator("#world [data-node='kernel']").focus()
    page.keyboard.press("Space")
    assert page.evaluate("() => window.OSAtlas.selected") == {"type": "node", "key": "kernel"}
    assert "OS 커널" in page.locator("#detail-content h2").inner_text()

    # #menu toggles aria-expanded ('true' <-> 'false')
    menu_btn = page.locator("#menu")
    assert menu_btn.get_attribute("aria-expanded") == "true"
    menu_btn.click()
    assert menu_btn.get_attribute("aria-expanded") == "false"
    menu_btn.click()
    assert menu_btn.get_attribute("aria-expanded") == "true"

    assert_no_page_errors(errors, "Suite 4 (WCAG AA accessibility)")
    context.close()


def suite_5_responsive_4_viewports(browser, url):
    """Suite 5: 4-viewport responsive layout verification (1440x960, 820x1024, 390x844, 320x640)."""
    viewports = [(1440, 960), (820, 1024), (390, 844), (320, 640)]

    for vw, vh in viewports:
        context = browser.new_context(viewport={"width": vw, "height": vh})
        page = context.new_page()
        errors = attach_error_tracker(page)
        page.goto(url)
        wait_for_atlas(page)

        metrics = measure_layout(page)
        assert not metrics["docOverflow"], f"Viewport {vw}x{vh} has docOverflow on LAY-01: {metrics}"
        assert not metrics["hdrOverflow"], f"Viewport {vw}x{vh} has hdrOverflow on LAY-01: {metrics}"
        assert not metrics["smallButtons"], f"Viewport {vw}x{vh} has buttons < 24x24px: {metrics['smallButtons']}"

        shell_classes = (page.locator(".shell").get_attribute("class") or "").split()

        if vw == 820:
            assert "hide-side" in shell_classes, f"820px tablet should start with hide-side: {shell_classes}"
            assert "hide-detail" not in shell_classes, f"820px tablet should show #details: {shell_classes}"
            det_box = page.locator("#details").bounding_box()
            assert det_box and det_box["width"] > 200 and det_box["height"] > 200

        if vw <= 390:
            assert "hide-side" in shell_classes and "hide-detail" in shell_classes, (
                f"Mobile {vw}x{vh} should start with hide-side and hide-detail: {shell_classes}"
            )
            search_box = page.locator("#search-open").bounding_box()
            assert search_box and search_box["width"] >= 24 and search_box["height"] >= 24

            # #menu click shows #mobile-scrim, Escape hides #mobile-scrim
            page.locator("#menu").click()
            assert "hide-side" not in (page.locator(".shell").get_attribute("class") or "").split()
            scrim = page.locator("#mobile-scrim")
            assert scrim.get_attribute("hidden") is None
            scrim_box = scrim.bounding_box()
            assert scrim_box and scrim_box["width"] > 0 and scrim_box["height"] > 0

            page.keyboard.press("Escape")
            assert "hide-side" in (page.locator(".shell").get_attribute("class") or "").split()
            assert scrim.get_attribute("hidden") is not None

            # Selecting a node opens #details sheet with height < 500px
            page.evaluate("() => window.OSAtlas.go('C1-01')")
            page.locator("#world [data-node='kernel']").focus()
            page.keyboard.press("Enter")
            assert "hide-detail" not in (page.locator(".shell").get_attribute("class") or "").split()
            det_box = page.locator("#details").bounding_box()
            assert det_box and 100 < det_box["height"] < 500, (
                f"Mobile {vw}x{vh} #details height must be < 500px, got {det_box}"
            )
            sheet_metrics = measure_layout(page)
            assert not sheet_metrics["docOverflow"], f"Mobile {vw}x{vh} sheet caused docOverflow: {sheet_metrics}"

            # Close sheet and reopen via floating #mobile-read-cta
            page.locator("#close-detail").click()
            assert "hide-detail" in (page.locator(".shell").get_attribute("class") or "").split()
            cta = page.locator("#mobile-read-cta")
            assert cta.is_visible()
            cta.click()
            assert "hide-detail" not in (page.locator(".shell").get_attribute("class") or "").split()
            reopened_box = page.locator("#details").bounding_box()
            assert reopened_box and 100 < reopened_box["height"] < 500

        # Also check M1-M4 layout, sequence & simulator views for zero overflow across all 4 viewports
        for extra_vid in ("DYN-01", "DYN-07", "AUX-05", "LAY-04", "LAY-05", "LAY-06", "DYN-08", "AUX-09", "DYN-16", "DYN-19"):
            page.evaluate("(id) => window.OSAtlas.go(id)", extra_vid)
            extra_metrics = measure_layout(page)
            assert not extra_metrics["docOverflow"], f"Viewport {vw}x{vh} has docOverflow on {extra_vid}: {extra_metrics}"
            assert not extra_metrics["hdrOverflow"], f"Viewport {vw}x{vh} has hdrOverflow on {extra_vid}: {extra_metrics}"
            assert not extra_metrics["smallButtons"], (
                f"Viewport {vw}x{vh} {extra_vid} small buttons: {extra_metrics['smallButtons']}"
            )
            if vw <= 720 and extra_vid == "DYN-07":
                crumb_overlap = page.evaluate("""() => {
                  const items = [...document.querySelectorAll('#crumb button, #crumb strong')]
                    .map(el => ({ text: el.textContent.trim(), r: el.getBoundingClientRect() }))
                    .filter(x => x.r.width > 0 && x.r.height > 0);
                  for (let i = 0; i + 1 < items.length; i++) {
                    if (items[i].r.right > items[i + 1].r.left + 1) {
                      return { a: items[i].text, aRight: items[i].r.right, b: items[i + 1].text, bLeft: items[i + 1].r.left };
                    }
                  }
                  return null;
                }""")
                assert crumb_overlap is None, f"Viewport {vw}x{vh} #crumb overlap on DYN-07: {crumb_overlap}"

        assert_no_page_errors(errors, f"Suite 5 ({vw}x{vh})")
        context.close()


def main():
    index_path = Path(__file__).resolve().parents[1] / "index.html"
    assert index_path.exists(), f"Built index.html not found at {index_path}. Run python3 scripts/build.py first."
    url = index_path.resolve().as_uri()

    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            coverage = suite_1_full_traversal(browser, url)
            suite2_info = suite_2_drilldown_labs_sim_search_modals(browser, url)
            suite_3_browser_history_ssot(browser, url)
            suite_4_accessibility(browser, url)
            suite_5_responsive_4_viewports(browser, url)
        finally:
            browser.close()

    summary = {
        "status": "PASS",
        "coverage": coverage,
        "simulators": suite2_info["simulators"],
        "filters": suite2_info["filters"],
        "suites": [
            "suite_1_full_traversal",
            "suite_2_drilldown_labs_sim_search_modals",
            "suite_3_browser_history_ssot",
            "suite_4_accessibility",
            "suite_5_responsive_4_viewports",
        ],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
