# Operating Systems Interactive Atlas 설계 명세서

- **프로젝트명**: `os-interactive-atlas` (표시명: `OS Atlas · 운영체제 아키텍처 학습 지도`)
- **로컬 저장소 경로**: `/Users/aigo/Projects/os-interactive-atlas`
- **원격 저장소 및 배포 URL**: `https://github.com/hee10k/os-interactive-atlas` (`https://hee10k.github.io/os-interactive-atlas/`)
- **작성일**: 2026-12-09
- **기반 레퍼런스**: [kubernetes-interactive-atlas](file:///Users/aigo/Projects/kubernetes-interactive-atlas)의 단일 오프라인 `index.html` 배포 모델, 인터랙티브 SVG 탐색, 접근성·반응형·브라우저 히스토리 기준을 계승하되, 단일 계층 엔진과 100% 데이터 분리 구조로 새롭게 설계합니다.

---

## 1. 목표와 대상 독자

### 1.1 핵심 목표
OSTEP과 공룡책(Silberschatz)의 핵심 운영체제 이론(가상화·병행성·영속성·입출력)을 실제 Linux 커널 내부 구조 및 실전 관측·트러블슈팅(`ps`, `strace`, `/proc`, `vmstat`, `free`, `iostat`, `lsof`, `ss`, `perf`)과 하나의 인터랙티브 아키텍처 지도로 연결합니다.

### 1.2 대상 독자
1. 운영체제 이론을 실제 Linux 시스템과 연결해 이해하려는 컴퓨터공학 학습자 및 백엔드·시스템 개발자
2. 기술면접 및 실무 장애 대응(CPU 100%, 메모리 누수·OOM, 디스크·inode 고갈, 데드락·프로세스 Hang)을 구조적 멘탈 모델로 익히려는 실무자

### 1.3 전역 제약 조건 (Global Constraints)
- **런타임 외부 의존성 0개**: CDN, Node.js 번들러, React, 외부 CSS/JS 라이브러리 없이 순수 HTML·CSS·ES2022 JS와 인라인 SVG로 구성된 단일 파일 `index.html`로 동작해야 합니다.
- **빌드 의존성 최소화**: 빌드는 Python 3.10 이상 표준 라이브러리만으로 실행(`python3 scripts/build.py`)되어야 하며, 테스트 단계에서만 Playwright(Chromium)를 사용합니다.
- **콘텐츠와 코드의 완전 분리**: 도식, 요소 해설, 관계 해설, FAQ, 10초 확인 퀴즈, 실습, 모의 시뮬레이터, 용어 사전, 진단 표, 참고 문헌은 모두 `content/` JSON 파일에만 존재해야 하며 JS 소스 파일에 도메인 데이터를 하드코딩하지 않습니다.
- **브라우저 세션 히스토리 단일 진실 공급원(SSOT)**: 도식 이동(`go`)과 사용자 선택(`select`)은 `history.pushState`를 사용하고, 시퀀스 단계 변경(`setStep`)과 선택 해제(`Escape`)는 `history.replaceState`만 수행합니다. 브라우저 뒤로·앞으로 가기, 앱 내 `#back`/`#forward` 버튼, URL 해시, `document.title`은 항상 일치해야 합니다.
- **웹 접근성(WCAG 2.2 AA)**: Skip Link, 모든 아이콘 버튼 `aria-label`, 구분되는 `aside`/`nav` 랜드마크, `<dialog closedby="any" aria-labelledby="modal-title">` 및 미지원 브라우저 폴백·포커스 복원, 표 래퍼(`.table-wrapper[role="region"][tabindex="0"]` + `<th scope="col">`), SVG `Enter`(keydown)/`Space`(keyup) 활성화, 명도 대비 4.5:1 이상, 최소 클릭·터치 영역(데스크탑 24px 이상, 터치 환경 40~44px)을 충족해야 합니다.
- **4개 뷰포트 반응형 무결성**: `1440×960`(데스크탑), `820×1024`(태블릿), `390×844`(모바일), `320×640`(초소형 모바일) 4개 해상도 모두에서 헤더 및 문서 가로 오버플로우가 0건이어야 합니다.
- **오프라인 및 안전한 폴백**: `file://` 직접 열기와 정적 웹서버(GitHub Pages) 모두에서 동작하며, `localStorage` 차단 환경과 잘못된 URL 해시(`#INVALID`)에서도 오류 없이 첫 페이지(`LAY-01`)로 안전하게 복구되어야 합니다.
- **GitHub Pages 배포 호환**: `main` 브랜치 루트(`/`)에 `.nojekyll`과 빌드된 `index.html`을 배치합니다.

---

## 2. 아키텍처 개요

```mermaid
flowchart TD
  C["content/ JSON 데이터<br/>(curriculum, elements, views 8개, labs, reference)"] --> V["scripts/validate_content.py<br/>(참조 무결성 · 커버리지 · 겹침 검증)"]
  V --> G["scripts/svg_graph.py<br/>(관계망 SVG)"]
  V --> S["scripts/svg_sequence.py<br/>(시퀀스 SVG)"]
  V --> L["scripts/svg_layout.py<br/>(메모리·하드웨어 배치 SVG)"]
  G --> B["scripts/build.py<br/>(단일 HTML 결합기)"]
  S --> B
  L --> B
  SRC["src/ 단일 계층 UI 엔진<br/>(template.html, styles 2개, js 5개)"] --> B
  B --> OUT["index.html<br/>(오프라인 단일 파일 · GitHub Pages)"]
  OUT --> T["tests/test_atlas_e2e.py<br/>(Playwright E2E · 히스토리 · 접근성 · 4개 뷰포트)"]
```

### 2.1 저장소 디렉터리 구조

```text
os-interactive-atlas/
├── .nojekyll
├── .github/
│   └── workflows/
│       └── atlas-test.yml       # Python 검증 + 빌드 + Playwright Chromium CI
├── README.md
├── docs/
│   ├── specs/
│   │   └── 2026-12-09-os-atlas-design.md
│   └── plans/
│       └── 2026-12-09-m1-foundation-plan.md
├── content/
│   ├── curriculum.json          # 파트 정의, 56개 페이지 순서, 드릴다운 맵, 레이어 탭
│   ├── elements.json            # 고유 OS 개념·커널 객체 (~230개)
│   ├── labs.json                # Linux 실습 23개 + 단독 모의 시뮬레이터 4개 (총 27개 패널, 시뮬레이터 8개 포함)
│   ├── reference.json           # 용어 사전, 진단 표 5종, 혼합 문제 6개, 로드맵·치트시트, 참고 URL, 한글 별칭
│   └── views/
│       ├── 01-foundations.json
│       ├── 02-process-cpu.json
│       ├── 03-concurrency.json
│       ├── 04-memory.json
│       ├── 05-storage.json
│       ├── 06-io-network.json
│       ├── 07-virtualization-security.json
│       └── 08-troubleshooting.json
├── scripts/
│   ├── svg_common.py            # 공통 SVG 유틸, 한글 폭 추정·줄바꿈, 팔레트, 마커
│   ├── svg_graph.py             # graph 도식 결정론적 SVG 생성기
│   ├── svg_sequence.py          # sequence 도식 결정론적 SVG 생성기
│   ├── svg_layout.py            # layout(메모리·캐시·권한·디스크·비교) SVG 생성기
│   ├── validate_content.py      # 스키마·참조·커버리지·SVG 겹침 정적 검증기
│   └── build.py                 # 검증 → SVG 생성 → 단일 index.html 빌드
├── src/
│   ├── template.html            # WCAG AA 시맨틱 HTML 골격
│   ├── styles/
│   │   ├── base.css             # 토큰, 대비, 타이포, 포커스, 반응형 셸
│   │   └── components.css       # 인스펙터, 실습, 시뮬레이터, 퀴즈, 표 래퍼, 페이저
│   └── js/
│       ├── state.js             # 상태 저장, localStorage, 브라우저 히스토리 SSOT
│       ├── canvas.js            # 팬·줌, 의미적 드릴다운, 미니맵, SVG 키보드 조작
│       ├── inspector.js         # 도식·요소·관계·단계·슬롯 해설, 실습·시뮬레이터·퀴즈·페이저
│       ├── modals.js            # 검색(별칭·점수), 진단 표, 로드맵·치트시트, 모달 포커스 관리
│       └── app.js               # 부트스트랩, 네비게이션, ARIA 동기화, 단축키
├── tests/
│   ├── test_content.py          # Python 단위 테스트 (스키마, SVG 생성, 겹침 검출)
│   └── test_atlas_e2e.py        # Playwright E2E, 히스토리, 접근성, 4개 뷰포트 반응형
└── index.html                   # 빌드 산출물 (GitHub Pages 서빙 대상)
```

---

## 3. 전체 커리큘럼 청사진 (8개 파트 · 56개 도식)

### 3.1 도식 ID 및 유형 규칙
- `C1-xx` (`graph`): 최상위 시스템 전체 구조 (드릴다운 루트)
- `C2-xx` (`graph`): 운영체제 핵심 서브시스템 지도
- `C3-xx` (`graph`): 커널 서브시스템 내부 메커니즘 드릴다운
- `LAY-xx` (`layout`): 하드웨어·메모리·권한·디스크·가상화 공간 배치도
- `DYN-xx` (`sequence`): 시간 순서에 따른 커널·하드웨어 동작 시퀀스 (단계 재생 지원)
- `AUX-xx` (`graph`): 개념 비교, 알고리즘 트레이드오프, 장애 진단 프레임워크

### 3.2 실습 환경 필터 규칙 (사이드바 4종 필터)
- `전체` (`all`): 56개 전체 페이지
- `실습·시뮬레이터` (`lab`): 실습 또는 모의 시뮬레이터가 포함된 27개 페이지 (Linux 실습 23개 + 브라우저 단독 시뮬레이터 4개)
- `로컬·Docker` (`portable`): macOS/Linux 로컬 셸(`로컬 셸`) 또는 일반 Docker 컨테이너(`Linux·Docker`)에서 즉시 실행 가능한 실습 페이지 (19개)
- `모의 시뮬레이터` (`sim`): 브라우저 안에서 바로 장애를 진단·수정할 수 있는 8개 시뮬레이터 페이지

### 3.3 56개 페이지 전체 목록

#### 1부. 입문 · 컴퓨터 구조와 운영체제의 역할 (7페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 1 | `LAY-01` | layout | OS 없는 베어메탈에서 운영체제로 | - | 실습 1 (`uname`, `lscpu`, `/proc/cpuinfo` · `로컬 셸`) |
| 2 | `C1-01` | graph | 컴퓨터 시스템과 운영체제의 전체 구조 | - | 10초 핵심 확인 + 학습 로드맵 연결 |
| 3 | `LAY-02` | layout | CPU 실행 모드와 권한 경계 (User vs Kernel Mode) | `C1-01` | 10초 핵심 확인 |
| 4 | `DYN-01` | sequence | 시스템 콜 왕복 흐름 (`open`·`read` 트랩 진입과 복귀) | `LAY-02` | 실습 2 (`strace` 시스템 콜 추적 · `Linux·Docker`) |
| 5 | `LAY-03` | layout | 하드웨어 메모리 계층과 버스 구조 (L1·L2·L3·RAM·NVMe) | `C1-01` | 10초 핵심 확인 |
| 6 | `DYN-02` | sequence | 전원 인가부터 첫 사용자 프로세스까지 (부팅 시퀀스) | `C1-01` | 실습 3 (`dmesg`, `systemd-analyze` · `커널·VM`) |
| 7 | `C2-01` | graph | 운영체제 커널의 5대 핵심 서브시스템 지도 | `C1-01` | 10초 핵심 확인 (각 `C2-*` 드릴다운 허브) |

#### 2부. 프로세스 · 스레드 · CPU 스케줄링 (9페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 8 | `C2-02` | graph | 프로세스 관리와 생명주기 구조 | `C2-01` | 10초 핵심 확인 |
| 9 | `C3-01` | graph | PCB(`task_struct`)와 프로세스 컨텍스트 내부 구조 | `C2-02` | 실습 4 (`/proc/<pid>/status`, `ps`, `pstree` · `Linux·Docker`) |
| 10 | `DYN-03` | sequence | 프로세스 생성과 교체 (`fork` → CoW → `exec` → `wait`) | `C2-02` | 실습 5 (좀비·고아 프로세스·시그널 제어 · `로컬 셸`) |
| 11 | `AUX-01` | graph | 프로세스 vs 스레드 vs 코루틴(유저 스레드) | `C2-02` | 10초 핵심 확인 |
| 12 | `DYN-04` | sequence | 타이머 인터럽트와 문맥 전환(Context Switch) 흐름 | `C2-02` | 10초 핵심 확인 |
| 13 | `AUX-02` | graph | CPU 스케줄링 알고리즘 비교 (FIFO·SJF·RR·MLFQ) | `C2-02` | **시뮬레이터 1** (워크로드별 스케줄링 지연·기아 판별) |
| 14 | `C3-02` | graph | Linux 스케줄러 내부 구조 (CFS · EEVDF와 실행 큐) | `C2-02` | 실습 6 (`top`, `nice`/`renice`, `taskset` · `Linux·Docker`) |
| 15 | `DYN-05` | sequence | 시그널(Signal) 전달과 비동기 예외 처리 흐름 | `C2-02` | 10초 핵심 확인 |
| 16 | `AUX-03` | graph | 프로세스 간 통신(IPC) 방식 비교 | `C2-02` | 실습 7 (파이프·유닉스 소켓·공유 메모리 `lsof`/`ipcs` · `Linux·Docker`) |

#### 3부. 병행성 · 동기화 · 교착 상태 (7페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 17 | `C2-03` | graph | 병행성 문제와 동기화 메커니즘 전체 지도 | `C2-01` | 10초 핵심 확인 |
| 18 | `DYN-06` | sequence | 경쟁 상태(Race Condition) 발생 단계 (`count++` 끼어들기) | `C2-03` | 10초 핵심 확인 |
| 19 | `C3-03` | graph | 하드웨어 원자 명령과 락 구현 (CAS · Spinlock · Mutex · Futex) | `C2-03` | 10초 핵심 확인 |
| 20 | `DYN-07` | sequence | Futex 경합 시 유저 빠른 경로와 커널 대기 큐 흐름 | `C3-03` | **시뮬레이터 2** (Spinlock vs Mutex 선택 및 비용 판단) |
| 21 | `AUX-04` | graph | 세마포어 · 조건 변수 · RWLock · 생산자-소비자 패턴 | `C2-03` | 10초 핵심 확인 |
| 22 | `AUX-05` | graph | 교착 상태(Deadlock) 4가지 필요조건과 대응 전략 | `C2-03` | 실습 8 + **시뮬레이터 3** (데드락 스레드 스택 분석 및 락 순서 수정 · `로컬 셸`) |
| 23 | `AUX-06` | graph | 멀티코어 캐시 일관성과 메모리 가시성 (MESI · False Sharing) | `C2-03` | 10초 핵심 확인 |

#### 4부. 가상 메모리 · 주소 변환 · 페이징 (9페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 24 | `C2-04` | graph | 가상 메모리 시스템 전체 구조 | `C2-01` | 10초 핵심 확인 |
| 25 | `LAY-04` | layout | 프로세스 가상 주소 공간 레이아웃 (Text·Heap·mmap·Stack·Kernel) | `C2-04` | 실습 9 (`/proc/<pid>/maps`, `pmap` · `Linux·Docker`) |
| 26 | `AUX-07` | graph | 연속 할당 · 세그먼테이션에서 페이징으로의 진화 | `C2-04` | 10초 핵심 확인 |
| 27 | `C3-04` | graph | MMU · TLB · x86-64 4단계 페이지 테이블 내부 구조 | `C2-04` | 10초 핵심 확인 |
| 28 | `DYN-08` | sequence | 가상 주소 변환과 페이지 폴트(Minor / Major Fault) 처리 흐름 | `C3-04` | 실습 10 (`vmstat`, `/usr/bin/time -v` 폴트 관측 · `Linux·Docker`) |
| 29 | `DYN-09` | sequence | Copy-on-Write(CoW)와 `mmap()` 지연 할당 흐름 | `C2-04` | 10초 핵심 확인 |
| 30 | `AUX-08` | graph | 페이지 교체 정책과 스래싱 (LRU · Clock · Working Set) | `C2-04` | **시뮬레이터 4** (페이지 교체 폴트 분석 및 스래싱 판단) |
| 31 | `C3-05` | graph | 커널 동적 메모리 할당기 내부 구조 (Buddy System & Slab/Slub) | `C2-04` | 실습 11 (`free -h`, `/proc/meminfo`, `slabtop` 해석 · `Linux·Docker`) |
| 32 | `DYN-10` | sequence | 메모리 압박, `kswapd` 회수, OOM Killer 발동 흐름 | `C2-04` | 실습 12 (OOM Killer 로그 진단 및 메모리 제한 · `커널·VM`) |

#### 5부. 영속성 · 파일시스템 · 스토리지 스택 (7페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 33 | `C2-05` | graph | Linux 스토리지 · 파일시스템 전체 계층 구조 | `C2-01` | 10초 핵심 확인 |
| 34 | `C3-06` | graph | VFS 4대 객체와 파일 디스크립터 테이블 (`fd`·`dentry`·`inode`) | `C2-05` | 실습 13 (`stat`, `ls -li`, `lsof` 링크·삭제 파일 추적 · `로컬 셸`) |
| 35 | `LAY-05` | layout | 온-디스크 레이아웃 (Superblock · Bitmap · Inode · Extent) | `C2-05` | 10초 핵심 확인 |
| 36 | `DYN-11` | sequence | 경로 탐색과 파일 `open()` → `read()` 흐름 (페이지 캐시) | `C3-06` | 10초 핵심 확인 |
| 37 | `DYN-12` | sequence | 파일 `write()` → Dirty Page → `fsync()` 영속화 흐름 | `C2-05` | 실습 14 (`df`, `du`, `iostat`, `sync` 진단 · `Linux·Docker`) |
| 38 | `AUX-09` | graph | 크래시 일관성과 저널링 (WAL Journal vs CoW FS) | `C2-05` | **시뮬레이터 5** (디스크 블록·inode·삭제된 열린 파일 장애 판별) |
| 39 | `AUX-10` | graph | RAID · LVM · 가상 파일시스템 (`/proc`, `/sys`, `tmpfs`) | `C2-05` | 10초 핵심 확인 |

#### 6부. I/O 서브시스템 · 인터럽트 · 네트워크 스택 (6페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 40 | `C2-06` | graph | 입출력(I/O) 서브시스템과 장치 드라이버 구조 | `C2-01` | 10초 핵심 확인 |
| 41 | `DYN-13` | sequence | DMA 기반 디스크 I/O 완료와 인터럽트 (Top / Bottom Half) | `C2-06` | 10초 핵심 확인 |
| 42 | `AUX-11` | graph | I/O 모델 진화 (Blocking · Non-blocking · `epoll` · `io_uring`) | `C2-06` | 10초 핵심 확인 |
| 43 | `C3-07` | graph | Linux `epoll` 내부 구조와 네트워크 소켓 버퍼 | `C2-06` | 실습 15 (`ss -lntp`, `ulimit -n` FD 한도·소켓 큐 진단 · `Linux·Docker`) |
| 44 | `DYN-14` | sequence | NIC 패킷 수신부터 애플리케이션 `recv()`까지의 커널 경로 | `C2-06` | 10초 핵심 확인 |
| 45 | `AUX-12` | graph | Zero-Copy (`sendfile` · `mmap`)와 문맥 전환 최적화 | `C2-06` | 10초 핵심 확인 |

#### 7부. 가상화 · 컨테이너 격리 · 시스템 보안 (5페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 46 | `C2-07` | graph | 보안 경계와 접근 제어 전체 구조 (UID · Capabilities · seccomp · LSM) | `C2-01` | 실습 16 (`chmod`, `getcap`, 최소 권한 검증 · `Linux·Docker`) |
| 47 | `LAY-06` | layout | 전통 프로세스 vs 컨테이너 vs 가상머신(Hypervisor) 배치 비교 | `C1-01` | 10초 핵심 확인 |
| 48 | `C3-08` | graph | Linux 컨테이너를 만드는 커널 기능 (`namespace` · `cgroup v2` · OverlayFS) | `LAY-06` | 실습 17 (`unshare`, `/sys/fs/cgroup` 컨테이너 원리 체험 · `커널·VM`) |
| 49 | `DYN-15` | sequence | 하드웨어 지원 가상화 트랩과 메모리 변환 (KVM · VT-x · EPT) | `LAY-06` | 10초 핵심 확인 |
| 50 | `AUX-13` | graph | Meltdown · Spectre와 커널 페이지 테이블 격리(KPTI) | `LAY-02` | 10초 핵심 확인 |

#### 8부. Linux 실전 관측 · 성능 분석 · 장애 트러블슈팅 (6페이지)
| 순서 | ID | 유형 | 제목 | 드릴다운 부모 | 실습 / 시뮬레이터 / 환경 |
| :---: | :---: | :---: | :--- | :---: | :--- |
| 51 | `AUX-14` | graph | USE 방법론 기반 시스템 병목 진단 지도 | `C2-01` | 실습 18 (60초 Linux 1차 점검 루틴 · `Linux·Docker`) |
| 52 | `DYN-16` | sequence | CPU 100% · Load Average 급증 장애 추적 흐름 | `AUX-14` | 실습 19 + **시뮬레이터 6** (CPU 바운드 vs I/O Wait `D` 상태 판별 · `Linux·Docker`) |
| 53 | `DYN-17` | sequence | 메모리 누수 · 스왑 폭주(Thrashing) · OOM 장애 추적 흐름 | `AUX-14` | 실습 20 + **시뮬레이터 7** (페이지 캐시 정상 vs 누수·스래싱 판별 · `Linux·Docker`) |
| 54 | `DYN-18` | sequence | 디스크 공간 부족 · `iowait` 급증 장애 추적 흐름 | `AUX-14` | 실습 21 (`df -i`, `lsof +L1`, `iostat` 진단 · `Linux·Docker`) |
| 55 | `DYN-19` | sequence | 프로세스 응답 없음(Hang) · 데드락 · FD 고갈 추적 흐름 | `AUX-14` | 실습 22 + **시뮬레이터 8** (`strace` 블로킹·FD 고갈 단서 판별 · `Linux·Docker`) |
| 56 | `AUX-15` | graph | Linux 관측 도구 생태계 (`procfs` · `strace` · `perf` · `eBPF`) | `AUX-14` | 실습 23 (`perf`/eBPF 관측 구조 + 전체 혼합 진단 훈련 · `커널·VM`) |

---

## 4. JSON 데이터 스키마 명세

### 4.1 `content/curriculum.json`
```json
{
  "title": "OS Atlas",
  "subtitle": "운영체제 아키텍처 학습 지도",
  "parts": [
    { "id": "p1", "title": "1. 입문 · 컴퓨터 구조와 OS 역할" }
  ],
  "order": ["LAY-01", "C1-01", "LAY-02"],
  "nav": { "kernel": "C2-01", "proc": "C2-02", "pcb": "C3-01" },
  "parentMap": { "C2-01": "C1-01", "C2-02": "C2-01", "C3-01": "C2-02" },
  "layerSets": {
    "LAY": [
      ["LAY-01", "베어메탈→OS"],
      ["LAY-02", "User/Kernel"],
      ["LAY-03", "캐시 계층"],
      ["LAY-04", "가상 주소 공간"],
      ["LAY-05", "디스크 레이아웃"],
      ["LAY-06", "컨테이너 vs VM"]
    ]
  }
}
```

### 4.2 `content/elements.json`
```json
{
  "version": 1,
  "records": {
    "mmu": {
      "name": "MMU",
      "kind": "Hardware",
      "kindKo": "하드웨어 장치",
      "short": "가상→물리 주소 변환",
      "summary": "CPU가 생성한 가상 주소를 물리 메모리 주소로 변환하는 하드웨어 장치입니다.",
      "explanation": "모든 메모리 접근마다 TLB 캐시와 커널의 페이지 테이블을 참조해 가상 주소를 실제 RAM 프레임 주소로 변환하고 읽기·쓰기·실행 권한을 검사합니다.",
      "location": "CPU 패키지 내부 (코어 메모리 파이프라인 경로)",
      "contrast": "소프트웨어인 OS 커널은 페이지 테이블 항목을 작성하고 관리할 뿐, 매 명령어마다의 실시간 주소 변환은 하드웨어인 MMU가 수행합니다.",
      "drill": "C3-04",
      "related": ["C2-04", "DYN-08", "LAY-04"]
    }
  }
}
```

### 4.3 `content/views/<part>.json`
각 도식 객체는 공통 메타데이터와 유형별 선언적 레이아웃(`graph`, `sequence`, `layout`)을 가집니다.
- **공통 필드**: `id`, `part`, `typ` (`"graph" | "sequence" | "layout"`), `title`, `scope`, `summary`, `chapter` (`#### 동작과 관계`와 `#### 핵심 구분` 섹션 필수), `docsKeywords` (`man` 페이지 또는 `kernel.org` 검색 키워드), `refs` (참고 문헌 키 배열), `related` (관련 도식 ID 배열), `faqs` (`[["질문", "답변", "go|find", "대상ID", "버튼문구"]]` 배열), `check` (`{ "q": "질문 문장", "c": ["선택지1", "선택지2"], "a": 0, "why": "해설 문장" }`).
- **`typ: "graph"` 전용**:
  - `canvas`: `{ "cols": 4, "rows": 3, "colW": 240, "rowH": 130 }` (선택적 미세 조정 허용)
  - `groups`: `[{ "id": "kernel", "label": "OS 커널 (Ring 0)", "nodes": ["sched", "mm", "vfs"], "tone": "blue" }]`
  - `nodes`: `[{ "id": "app", "col": 0, "row": 0, "spanCol": 1, "spanRow": 1, "tone": "green" }]` (`id`는 `elements.json` 키)
  - `edges`: `[{ "source": "app", "target": "syscall", "label": "read(fd, buf, n)", "labelKo": "시스템 콜 호출", "kind": "제어 호출", "kindCode": "A", "explanation": "사용자 프로세스가 파일을 읽기 위해 syscall 명령으로 커널의 VFS 진입점을 호출합니다." }]`
- **`typ: "sequence"` 전용**:
  - `participants`: `[{ "id": "app", "label": "사용자 프로세스", "element": "app" }]`
  - `steps`: `[{ "from": 0, "to": 1, "label": "syscall (SYS_read)", "labelKo": "트랩 진입", "kind": "권한 전환", "kindCode": "A", "state": "User Mode → Kernel Mode 전환", "explanation": "CPU가 권한 모드를 Ring 3에서 Ring 0으로 전환하고 커널 스택으로 갈아탑니다." }]`
- **`typ: "layout"` 전용**:
  - `template`: `"memory-map" | "layered-stack" | "disk-blocks" | "comparison-columns"`
  - `subtitle`: 상단 보조 설명
  - `columns` / `bands`: 영역 블록과 내부 슬롯(`id`, `label`, `sub`, `element?`, `tone`, `explanation`, `location`, `contrast`)
  - `routes`: 블록 간 연결 화살표(`id`, `fromSlot`, `toSlot`, `label`, `kindCode`, `text`, `related`)

### 4.4 `content/labs.json` 및 `content/reference.json`
- `labs.json`: 총 27개 항목(Linux CLI 실습 23개 + 브라우저 단독 시뮬레이터 4개)을 정의합니다. 각 항목은 `view`, `title`, `env` (`"로컬 셸" | "Linux·Docker" | "커널·VM" | "브라우저 모의"`), `start`, `task`, `success`, `files`(선택), `commands`, `answer`, `docs`, `next`, `quiz`, `sim`(선택)을 가집니다. `sim`은 JS 하드코딩 없이 선언적으로 판정할 수 있도록 `prompt`, `broken`, `fields` (`[{ "label": "항목명", "options": ["선택지A", "선택지B"], "correct": "선택지A" }]`), `rules` (`[{ "mismatchIndex": 0, "outputKey": "bad_first" }]`), `outputs` (`{ "ok": "정상 복구 결과", "bad": "오류 진단 결과" }`) 구조를 따릅니다.
- `reference.json`: `glossary` (용어 사전 60개 이상), `diagTables` (명령 비교·CPU/Load·메모리/OOM·디스크/inode·프로세스 Hang 5대 진단 표), `mixedDrills` (혼합 실전 판단 6문항), `prepGuide` (4단계 학습 로드맵 + Linux 관측 치트시트 + Docker Ubuntu 1줄 연습 환경), `references` (man7.org, kernel.org, OSTEP 공식 링크), `searchAliases` (한글 검색 별칭 사전).

---

## 5. 3종 선언적 SVG 생성기 명세

### 5.1 공통 시각 규격 (`scripts/svg_common.py`)
- **관계 색상·선종 팔레트** (WCAG 대비 충족):
  - `A` (실행·제어 호출): `#1e56b5` 실선
  - `D` (데이터 이동·I/O): `#0f7061` 실선
  - `O` (관측·참조·매핑): `#6d43a3` 점선 (`5 3`)
  - `S` (저장·영속화): `#945916` 실선
  - `F` (예외·트랩·장애): `#b91c1c` 실선
  - `L` (논리·격리 경계): `#475569` 점선 (`5 3`)
- **텍스트 폭 추정 및 줄바꿈**: 한글 전각 문자(`1.0em`)와 영문·숫자 반각 문자(`0.58em`)를 구분해 폭을 계산하고, 박스 내부 여백을 초과하면 최대 2줄로 자동 줄바꿈하며, 그래도 넘칠 경우에만 SVG `textLength`로 미세 보정합니다.
- **인터랙티브 속성 규약**: 모든 클릭 가능 요소에 `data-node`, `data-edge`, `data-actor`, `data-step`, `data-slot`, `data-route` 중 하나와 `tabindex="0"`, `role="button"`, 의미 있는 한국어 `aria-label`을 부여합니다. 선형 요소(`data-edge`, `data-step`, `data-route`)에는 클릭 편의를 위한 투명 히트 경로(`.hit`, `stroke-width: 20`)를 자동 삽입합니다.
- **드릴다운 표시**: `curriculum.nav` 또는 `element.drill`이 현재 도식과 다른 대상을 가리키면 노드 우상단에 `+` 원형 배지를 표시합니다.

### 5.2 정적 기하 검증 (`scripts/validate_content.py`)
SVG 생성 직후 모든 노드·슬롯의 `(x, y, w, h)` 바운딩 박스를 계산하여 다음 조건을 강제합니다.
1. 동일 도식 내 두 노드 박스의 교차 면적이 0이어야 합니다(겹침 금지).
2. 모든 노드·그룹·라벨 좌표가 `viewBox` 내부(`0 <= x`, `x + w <= width`, `0 <= y`, `y + h <= height`)에 위치해야 합니다.
3. 모든 엣지·단계의 `explanation` 길이가 최소 45자 이상이어야 합니다.

---

## 6. 단일 계층 JS 엔진 인터페이스 명세

| 모듈 | 책임 | 공개 인터페이스 (`window.OSAtlas` 내부 모듈) |
| :--- | :--- | :--- |
| `src/js/state.js` | 데이터 로드, 현재 상태(`view`, `selected`, `step`, `trail`, `tab`, `read`, `marks`, `completedLabs`), `localStorage` 안전 저장, **브라우저 히스토리 SSOT** | `go(id, opts)`, `select(pick, show, opts)`, `setStep(n, show, opts)`, `parent()`, `back(delta)`, `syncHistoryButtons()`, `restoreFromBrowser(st)` |
| `src/js/canvas.js` | SVG 마운트, 휠·핀치·드래그 팬/줌, 의미적 확대 드릴다운, 미니맵 동기화, `ResizeObserver` 중앙 유지, SVG `Enter`/`Space` 키보드 활성화 | `renderDiagram()`, `fit()`, `zoom(factor, cx, cy)`, `applySelection()` |
| `src/js/inspector.js` | 우측/하단 해설 패널 렌더링(도식 개요, 요소·관계·단계·슬롯 해설, 실습, 모의 시뮬레이터, 10초 확인, FAQ, 용어 팝업, 순차 페이저) | `renderDetail()`, `renderStateStrip()`, `openLab(id)` |
| `src/js/modals.js` | `<dialog closedby="any">` 열기/닫기, Safari 폴백, 포커스 복원, 통합 검색(한글 별칭+점수+`#search-count`), 진단 표, 로드맵·치트시트, 용어 팝업 | `openModal(title, html)`, `openSearch()`, `openDiagGuide()`, `openPrepGuide()`, `openTermModal(term)` |
| `src/js/app.js` | 사이드바 트리·필터·정렬 렌더링, 헤더·브레드크럼·레이어 탭 갱신, `syncPanelAria()`, 단축키(`/`, `[`, `]`, `+`, `-`, `0`, `Escape`), 초기 부트스트랩 | `renderNav()`, `renderHeader()`, `syncPanelAria()`, `init()` |

### 6.1 에러 및 예외 처리
- **잘못된 URL 해시**: `#UNKNOWN`이나 깨진 URL 인코딩(`%E0%A4%A`)이 들어오면 예외를 삼키고 첫 도식(`LAY-01`)으로 `replaceState`합니다.
- **스토리지 제한**: `localStorage` 접근 시 예외가 발생해도 메모리 `Set`으로 계속 동작합니다.
- **시뮬레이터 평가**: 미선택 또는 오답 시 증상에 맞는 구체적 Linux 오류 출력을 보여 주고, 정답 조건을 모두 맞추면 정상 복구 출력과 해설을 표시합니다.

---

## 7. 마일스톤(M1~M4) 분해 및 검증 계획

이 프로젝트는 4개 마일스톤으로 나누어 각 단계마다 완전히 동작·검증·배포 가능한 산출물을 만듭니다.

1. **M1 (기반 구축 + 코어 엔진 + 3종 SVG 생성기 + 1부 7페이지)**:
   - `/Users/aigo/Projects/os-interactive-atlas` 초기화, `scripts/` 전체(3종 SVG 생성기·검증기·빌더), `src/` 전체(단일 JS 엔진·WCAG AA·반응형 CSS), 1부 7페이지·실습 3개·로드맵/치트시트 모달, 단위 테스트 및 Playwright E2E/히스토리/접근성/4개 뷰포트 테스트 구축.
2. **M2 (2부 프로세스·CPU 9페이지 + 3부 병행성·동기화 7페이지)**:
   - 누적 23페이지, `C1 → C2 → C3` CPU·동기화 드릴다운, 실습 5개, 모의 시뮬레이터 3개 추가 및 전수 검증.
3. **M3 (4부 가상 메모리 9페이지 + 5부 스토리지·파일시스템 7페이지)**:
   - 누적 39페이지, `LAY-04`/`C3-04`/`LAY-05` 정밀 공간 도식, 실습 6개, 모의 시뮬레이터 2개 추가 및 전수 검증.
4. **M4 (6부 I/O·네트워크 6 + 7부 가상화·보안 5 + 8부 장애 진단 6 + 전수 감사 및 배포)**:
   - 최종 56페이지·실습 패널 27개(Linux 실습 23개 + 단독 시뮬레이터 4개, 모의 시뮬레이터 총 8개)·진단 표 5종·혼합 문제 6문항 완성, 56페이지 전체 학습자 관점 1차 품질 감사, GitHub 공개 저장소(`hee10k/os-interactive-atlas`) 생성 및 GitHub Pages 배포 확인.

> **구현 계획(Implementation Plan) 분할 전략**: M1은 새 저장소 부트스트랩과 코어 엔진·SVG 생성기·테스트 인프라를 구축하는 독립 서브프로젝트이므로, 먼저 **M1 상세 구현 계획서**를 `writing-plans` 형식으로 작성하여 완전히 검증된 v0.1을 완성한 뒤, 검증된 스키마와 SVG 렌더러 위에서 M2 → M3 → M4 구현 계획을 순차 실행합니다.
