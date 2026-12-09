# OS Interactive Atlas (M2: 2부 프로세스·CPU + 3부 병행성·동기화) 구현 계획서

**Goal:** M1 기반(7페이지) 위에 2부(프로세스·스레드·CPU 스케줄링 9페이지)와 3부(병행성·동기화·교착 상태 7페이지), Linux 실습 5개, 브라우저 모의 시뮬레이터 3개를 추가해 누적 23페이지의 검증된 단일 파일 `index.html`을 완성합니다.

## Global Constraints
- 런타임·빌드 외부 의존성 0개 (Python 3 표준 라이브러리 전용)
- 콘텐츠·코드 100% 분리 (`content/` JSON 전용, JS 하드코딩 0건)
- 모든 요소·엣지·단계 해설 45자 이상, 모든 도식 `chapter`에 `#### 동작과 관계`·`#### 핵심 구분` 포함, 모든 도식에 `docsKeywords`·`refs`·`faqs`·`check` 포함
- 퀴즈·확인 문항 정답 인덱스 분산(`0`, `1`, `2`, `3` 고르게 배치 — all-0 금지)
- 자연스러운 한국어(엠대시 `—` 금지, 종결어미 완결), 쿠버네티스/CKA 용어 0건
- Conventional Commits (`<= 72` chars, 마침표·푸터 없음), 원격 푸시 금지

## Tasks

### M2 Task 1: `svg_graph.py` 양방향 엣지 개선 + 2·3부 `elements.json` 및 `reference.json` 확장
- `scripts/svg_graph.py`: 동일 노드 쌍 `(src, dst)`에 2개 이상 엣지가 걸릴 때 `pair_totals`를 사전 집계해 대칭 오프셋(`(occ - (total - 1) / 2) * 32.0`)으로 경로와 라벨 pill이 겹치지 않도록 개선 (`tests/test_svg_generators.py`에 양방향 엣지 pill 비중첩 단위 테스트 추가).
- `content/elements.json`: 2부·3부 도식에 등장하는 핵심 요소 약 60개 추가 (모든 요소 45자 이상 상세 해설 + `location` + `contrast`; `drill`은 M2 완료 후 실제 존재하는 뷰 ID만 지정할 수 있으므로 Task 1에서는 `drill` 생략 또는 기존 M1 뷰만 지정하고, Task 2/3에서 해당 뷰 추가 시점에 연결).
- `content/reference.json`: 2·3부 공식 참고 문헌(`man_fork`, `man_execve`, `man_wait`, `man_clone`, `man_signal`, `man_futex`, `man_pthreads`, `man_sched`, `man_ipc`, `man_pipe`, `man_unix`, `man_taskset`, `man_nice`, `man_gdb`, `kernel_cfs`), 추가 용어(20개+ → 누적 60개+), 한글 검색 별칭 추가.

### M2 Task 2: 2부 프로세스·스레드·CPU 스케줄링 9개 도식 (`content/views/02-process-cpu.json`)
- 도식 9개: `C2-02`, `C3-01`, `DYN-03`, `AUX-01`, `DYN-04`, `AUX-02`, `C3-02`, `DYN-05`, `AUX-03`.
- `content/curriculum.json`: 파트 2(`2. 프로세스 · 스레드 · CPU 스케줄링`) 추가, `order`에 9개 추가, `parentMap`·`nav` 연결(`proc_sched -> C2-02`, `pcb -> C3-01`, `cfs_sched -> C3-02` 등), `elements.json`의 해당 요소 `drill` 연결.
- `validate_content.py` 및 `build.py` 통과 확인.

### M2 Task 3: 3부 병행성·동기화·교착 상태 7개 도식 (`content/views/03-concurrency.json`)
- 도식 7개: `C2-03`, `DYN-06`, `C3-03`, `DYN-07`, `AUX-04`, `AUX-05`, `AUX-06`.
- `content/curriculum.json`: 파트 3(`3. 병행성 · 동기화 · 교착 상태`) 추가, `order`에 7개 추가(누적 23개), `parentMap`·`nav` 연결(`sync_ipc -> C2-03`, `mutex_lock`/`futex` -> `C3-03`, `C3-03 -> DYN-07` 등), `elements.json`의 해당 요소 `drill` 연결.
- `validate_content.py` 및 `build.py` 통과 확인.

### M2 Task 4: M2 실습 5개 + 브라우저 모의 시뮬레이터 3개 (`content/labs.json`) 및 `index.html` 빌드
- 총 7개 신규 항목 추가 (누적 10개 패널: M1 3개 + M2 7개, 시뮬레이터 3개):
  1. `C3-01` (실습 4 · `Linux·Docker`): `/proc/<pid>/status`, `ps`, `pstree`로 프로세스 내부 관측
  2. `DYN-03` (실습 5 · `로컬 셸`): 좀비·고아 프로세스 재현 및 `SIGTERM`/`SIGKILL` 제어
  3. `AUX-02` (시뮬레이터 1 · `브라우저 모의`): 워크로드별 스케줄링 지연·Convoy·기아 판별
  4. `C3-02` (실습 6 · `Linux·Docker`): `top`, `nice`/`renice`, `taskset` CPU 친화도 실습
  5. `AUX-03` (실습 7 · `Linux·Docker`): 파이프·유닉스 소켓·공유 메모리 `lsof`/`ipcs` 관측
  6. `DYN-07` (시뮬레이터 2 · `브라우저 모의`): Spinlock vs Mutex 선택 및 문맥 전환 비용 판별
  7. `AUX-05` (실습 8 + 시뮬레이터 3 · `로컬 셸`): 교착 상태 스레드 스택 분석 및 락 획득 순서 수정
- `validate_content.py`, `build.py`, `unittest` 통과 확인.

### M2 Task 5: 23페이지 전체 Playwright E2E·시뮬레이터 검증 및 시각 검수
- `tests/test_atlas_e2e.py` 확장:
  - 23개 전 도식·요소·엣지·단계·슬롯 전수 순회(0 pageerror)
  - M2 다중 계층 드릴다운(`C1-01 → C2-01 → C2-02 → C3-01/C3-02`, `C2-01 → C2-03 → C3-03 → DYN-07`) 및 `#parent` 복귀 검증
  - 실제 3개 브라우저 모의 시뮬레이터(`AUX-02`, `DYN-07`, `AUX-05`) UI 조작 검증(오답 분기 출력 확인 → 정답 선택 → `ok` 복구 출력 확인)
  - 사이드바 4종 필터(`all: 23`, `lab: 10`, `portable`, `sim: 3`) 동적 정합성 검증
- 신규 대표 도식(`C2-02`, `C3-01`, `DYN-03`, `C2-03`, `DYN-07`, `AUX-05` + 시뮬레이터 UI) 스크린샷 캡처 및 육안 검수.
