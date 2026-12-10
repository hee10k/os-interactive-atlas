# OS Interactive Atlas (M3: 4부 가상 메모리 + 5부 파일시스템·스토리지) 구현 계획서

**Goal:** M2(23페이지) 위에 4부(가상 메모리·주소 변환·페이징 9페이지)와 5부(영속성·파일시스템·스토리지 7페이지), Linux 실습 6개, 브라우저 모의 시뮬레이터 2개를 추가해 누적 39페이지의 검증된 단일 파일 `index.html`을 완성합니다.

## Global Constraints
- 런타임·빌드 외부 의존성 0개 (Python 3 표준 라이브러리 전용)
- 콘텐츠·코드 100% 분리 (`content/` JSON 전용, JS 하드코딩 0건)
- 모든 요소·엣지·단계 해설 45자 이상, 모든 도식 `chapter`에 `#### 동작과 관계`·`#### 핵심 구분` 포함, 모든 도식에 `docsKeywords`·`refs`·`faqs`·`check` 포함
- 퀴즈·확인 문항 정답 인덱스 고르게 분산(`0`, `1`, `2`, `3`)
- 자연스러운 한국어(엠대시 금지, 종결어미 완결), 불필요한 외부 도메인 용어 0건
- Conventional Commits (`<= 72` chars, 마침표·푸터 없음), 원격 푸시 금지

## Tasks

### M3 Task 1: `svg_layout.py` 경로·배경 pill 개선 + 4·5부 `elements.json` 및 `reference.json` 확장
- `scripts/svg_layout.py`: 교차 컬럼 경로 간격(`col_gap`) 확대 + 경로 라벨 반투명 흰색 pill 추가 + 동일 컬럼(`abs(b[0] - a[0]) < 1.0`) 경로 외곽 우측 라우팅 지원(TDD 단위 테스트 추가).
- `content/elements.json`: 4부·5부 도식에 등장하는 핵심 요소 약 65개 추가 (모든 요소 45자 이상 상세 해설 + `location` + `contrast`; `drill`은 Task 2/3에서 해당 뷰 추가 시 연결).
- `content/reference.json`: 4·5부 공식 참고 문헌(`man_mmap`, `man_pmap`, `man_free`, `man_slabtop`, `man_open`, `man_fsync`, `man_stat`, `man_df`, `man_du`, `man_ln`, `kernel_mm`, `kernel_oom`, `kernel_vfs`, `kernel_ext4`, `kernel_block`), 추가 용어(20개+ → 누적 85개+), 한글 검색 별칭 추가.

### M3 Task 2: 4부 가상 메모리 · 주소 변환 · 페이징 9개 도식 (`content/views/04-memory.json`)
- 도식 9개: `C2-04`, `LAY-04`, `AUX-07`, `C3-04`, `DYN-08`, `DYN-09`, `AUX-08`, `C3-05`, `DYN-10`.
- `content/curriculum.json`: 파트 4 등록, `order`에 9개 추가(누적 32개), `layerSets.LAY`에 `["LAY-04", "가상 주소 공간"]` 추가, `parentMap`·`nav` 및 `elements.json` `drill` 연결(`virt_mem -> C2-04`, `mmu -> C3-04` 등).

### M3 Task 3: 5부 영속성 · 파일시스템 · 스토리지 스택 7개 도식 (`content/views/05-storage.json`)
- 도식 7개: `C2-05`, `C3-06`, `LAY-05`, `DYN-11`, `DYN-12`, `AUX-09`, `AUX-10`.
- `content/curriculum.json`: 파트 5 등록, `order`에 7개 추가(누적 39개), `layerSets.LAY`에 `["LAY-05", "디스크 레이아웃"]` 추가, `parentMap`·`nav` 및 `elements.json` `drill` 연결(`vfs -> C2-05`, `vfs_inode -> C3-06` 등).

### M3 Task 4: M3 실습 6개 + 브라우저 모의 시뮬레이터 2개 (`content/labs.json`) 및 `index.html` 빌드
- 총 8개 신규 패널 추가 (누적 18개 패널, 시뮬레이터 5개):
  1. `LAY-04` (실습 9 · `Linux·Docker`): `/proc/<pid>/maps`, `pmap`으로 프로세스 가상 주소 공간 관측
  2. `DYN-08` (실습 10 · `Linux·Docker`): `vmstat`, `/usr/bin/time -v`로 Minor/Major Page Fault 관측
  3. `AUX-08` (시뮬레이터 4 · `브라우저 모의`): 페이지 교체(FIFO/LRU/Clock) 폴트 분석 및 스래싱 판단
  4. `C3-05` (실습 11 · `Linux·Docker`): `free -h`, `/proc/meminfo`, `slabtop`으로 가용 메모리·Slab 캐시 해석
  5. `DYN-10` (실습 12 · `커널·VM`): OOM Killer 로그(`dmesg`) 진단 및 `oom_score_adj`·메모리 제한 설정
  6. `C3-06` (실습 13 · `로컬 셸`): `stat`, `ls -li`, `lsof`로 하드 링크·심볼릭 링크·삭제된 열린 파일 추적
  7. `DYN-12` (실습 14 · `Linux·Docker`): `df -h`, `df -i`, `du`, `iostat`, `sync`로 디스크 용량·inode·I/O 진단
  8. `AUX-09` (시뮬레이터 5 · `브라우저 모의`): 디스크 블록 고갈 vs inode 고갈 vs 삭제된 열린 파일(`lsof +L1`) 장애 판별

### M3 Task 5: 39페이지 전체 Playwright E2E·시뮬레이터 검증 및 시각 검수
- `tests/test_atlas_e2e.py`에 M3 다중 계층 드릴다운(`C2-01 → C2-04 → C3-04 → DYN-08`, `C2-01 → C2-05 → C3-06 → DYN-11`) 및 `LAY-04`/`LAY-05` 레이어 전환 검증 추가.
- 전체 39페이지·5개 라이브 시뮬레이터·4개 뷰포트 Playwright 실행 및 M3 대표 6종 스크린샷(`LAY-04`, `C3-04`, `DYN-08`, `C3-06`, `LAY-05`, `AUX-09` 시뮬레이터) 육안 검수.
