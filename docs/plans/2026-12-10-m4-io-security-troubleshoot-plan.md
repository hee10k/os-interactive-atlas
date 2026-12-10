# OS Interactive Atlas (M4: 6부 I/O·네트워크 + 7부 가상화·보안 + 8부 실전 장애 진단 + 56페이지 전수 감사) 구현 계획서

**Goal:** M3(39페이지) 위에 6부(I/O·인터럽트·네트워크 6페이지), 7부(가상화·컨테이너·보안 5페이지), 8부(Linux 실전 장애 진단 6페이지), 실습 9개, 브라우저 모의 시뮬레이터 3개를 추가해 설계 명세서의 **전체 56페이지 · 27개 실습 패널 · 8개 시뮬레이터 · 6개 혼합 실전 문제**를 완성하고, 56페이지 전체 학습자 관점 1차 품질 감사를 완료합니다.

## Global Constraints
- 런타임·빌드 외부 의존성 0개 (Python 3 표준 라이브러리 전용)
- 콘텐츠·코드 100% 분리 (`content/` JSON 전용, JS 하드코딩 0건)
- 모든 요소·엣지·단계·슬롯·경로 해설 45자 이상, 모든 도식 `chapter`에 `#### 동작과 관계`·`#### 핵심 구분` 포함, 모든 도식에 `docsKeywords`·`refs`·`faqs`·`check` 포함
- 퀴즈·확인 문항 정답 인덱스 고르게 분산(`0`, `1`, `2`, `3`)
- 자연스러운 한국어(엠대시 금지, 종결어미 완결), 불필요한 외부 도메인 용어 0건
- Conventional Commits (`<= 72` chars, 마침표·푸터 없음), 원격 푸시 금지 (사용자 승인 후 배포)

## Tasks

### M4 Task 1: 6·7·8부 `elements.json` (~65개 추가) 및 `reference.json` 확장
- `content/elements.json`: 6부(I/O·DMA·`epoll`·`io_uring`·TCP/IP·Zero-Copy), 7부(Capabilities·seccomp·LSM·namespace·cgroup v2·OverlayFS·KVM/VT-x/EPT·Meltdown/Spectre/KPTI), 8부(USE 방법론·Load/`D`상태·`perf`/eBPF·`wchan`/FD 누수) 핵심 요소 약 65개 추가(누적 ~242개).
- `content/reference.json`: 공식 참고 문헌(`man_epoll`, `man_io_uring`, `man_sendfile`, `man_capabilities`, `man_seccomp`, `man_namespaces`, `man_cgroups`, `man_unshare`, `man_perf`, `kernel_kvm`, `kernel_kpti`, `kernel_ebpf`, `kernel_overlayfs`), 추가 용어 25개+(누적 115개+), 한글 검색 별칭 추가, 6번째 혼합 실전 문제 추가(총 6문항 완성).

### M4 Task 2: 6부(`06-io-network.json` 6페이지) + 7부(`07-virtualization-security.json` 5페이지) 작성
- 6부: `C2-06`, `DYN-13`, `AUX-11`, `C3-07`, `DYN-14`, `AUX-12`.
- 7부: `C2-07`, `LAY-06` (`comparison-columns` 3컬럼 비교), `C3-08`, `DYN-15`, `AUX-13`.
- `curriculum.json` 파트 6·7 등록, `LAY-06` 탭 추가(총 6개), `elements.json` 1:1 `nav`/`drill` 연결(누적 50페이지).

### M4 Task 3: 8부(`08-troubleshooting.json` 6페이지) 작성 및 전체 56페이지 완결
- 8부: `AUX-14`, `DYN-16`, `DYN-17`, `DYN-18`, `DYN-19`, `AUX-15`.
- `curriculum.json` 파트 8 등록(총 56페이지), `elements.json` 1:1 `nav`/`drill` 완결, `reference.json` `prepGuide` 로드맵 버튼 최종 56페이지 흐름 반영.

### M4 Task 4: M4 실습 9개 + 브라우저 모의 시뮬레이터 3개 (`content/labs.json`) 및 `index.html` 빌드
- 총 9개 신규 패널 추가(최종 27개 패널, 시뮬레이터 8개):
  `C3-07`(실습 15), `C2-07`(실습 16), `C3-08`(실습 17), `AUX-14`(실습 18), `DYN-16`(실습 19 + 시뮬레이터 6), `DYN-17`(실습 20 + 시뮬레이터 7), `DYN-18`(실습 21), `DYN-19`(실습 22 + 시뮬레이터 8), `AUX-15`(실습 23).

### M4 Task 5: 56페이지 전체 Playwright E2E · 8개 시뮬레이터 검증 및 시각 검수
- `tests/test_atlas_e2e.py`에 M4 다중 드릴다운(`C2-01 → C2-06 → C3-07`, `C1-01 → LAY-06 → C3-08`, `C2-01 → AUX-14 → DYN-16`) 및 `LAY-06` 탭 추가, 전체 56페이지·8개 시뮬레이터·4개 뷰포트 통과 및 M4 대표 6종 스크린샷 시각 검수.

### M4 Task 6: 56페이지 전체 품질 감사 및 README·최종 마무리
- 56페이지 전체 학습 순서, 드릴다운 완전성, SVG 텍스트 압축·겹침, 퀴즈 정답 분포, 56번 마지막 페이지 완주 CTA, `README.md` 최종 통계(56페이지·27실습·8시뮬레이터) 점검 후 마무리 커밋.
