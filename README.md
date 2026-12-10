# OS Atlas · 운영체제 아키텍처 학습 지도

OSTEP·공룡책의 운영체제 핵심 이론과 Linux 커널 실전 관측·장애 진단을 하나의 인터랙티브 아키텍처 지도로 학습하는 단일 파일 정적 웹 애플리케이션입니다.

- **배포 사이트(예정)**: `https://hee10k.github.io/os-interactive-atlas/`
- **외부 의존성 0개**: 빌드(Python 3 표준 라이브러리 전용)와 런타임(단일 `index.html` 오프라인 실행) 모두 외부 라이브러리 없이 동작합니다.

## 구성 요약

| 항목 | 수량 | 비고 |
| --- | ---: | --- |
| 커리큘럼 파트 | 8부 | 하드웨어·트랩 입문부터 Linux 장애 진단·eBPF까지 |
| 인터랙티브 도식 | 56개 | `graph` · `sequence` · `layout` 3종 결정적 SVG 엔진 |
| 핵심 아키텍처 요소 | 242개 | 201개 1:1 드릴다운 매핑 · 923개 클릭/키보드 대상 |
| 실습 패널 | 27개 | Linux 셸 실습 + Docker Ubuntu 1줄 연습 환경 |
| 브라우저 모의 시뮬레이터 | 8개 | 스케줄러·Futex·교착 상태·페이지 교체·디스크·Load·메모리·Hang |
| 용어 사전 · 공식 문헌 | 121개 · 57개 | Linux man-pages · kernel.org · OSTEP 원전 링크 |
| 실전 혼합 진단 문제 | 6문항 | 시스템 콜·메모리·열린 파일·Load·부팅·소켓/FD 종합 |

## 8부 56페이지 커리큘럼

1. **1부 · 운영체제 개요와 실행 경계 (7페이지)**: `LAY-01` → `C1-01` → `LAY-02` → `DYN-01` → `LAY-03` → `DYN-02` → `C2-01`
2. **2부 · 프로세스·스레드·CPU 스케줄링 (9페이지)**: `C2-02` · `C3-01` · `DYN-03` · `AUX-01` · `DYN-04` · `AUX-02` · `C3-02` · `DYN-05` · `AUX-03`
3. **3부 · 병행성·동기화·교착 상태 (7페이지)**: `C2-03` · `DYN-06` · `C3-03` · `DYN-07` · `AUX-04` · `AUX-05` · `AUX-06`
4. **4부 · 가상 메모리·페이징·커널 할당 (9페이지)**: `C2-04` · `LAY-04` · `AUX-07` · `C3-04` · `DYN-08` · `DYN-09` · `AUX-08` · `C3-05` · `DYN-10`
5. **5부 · 파일시스템·페이지 캐시·스토리지 스택 (7페이지)**: `C2-05` · `C3-06` · `LAY-05` · `DYN-11` · `DYN-12` · `AUX-09` · `AUX-10`
6. **6부 · I/O·인터럽트·네트워크·Zero-Copy (6페이지)**: `C2-06` · `DYN-13` · `AUX-11` · `C3-07` · `DYN-14` · `AUX-12`
7. **7부 · 가상화·컨테이너·시스템 보안 (5페이지)**: `C2-07` · `LAY-06` · `C3-08` · `DYN-15` · `AUX-13`
8. **8부 · Linux 실전 장애 진단·관측 생태계 (6페이지)**: `AUX-14` · `DYN-16` · `DYN-17` · `DYN-18` · `DYN-19` · `AUX-15`

## 주요 기능

- **계층형 드릴다운과 브라우저 히스토리**: `+` 배지가 있는 요소를 더블클릭하거나 연속 확대하면 내부 구조로 진입하며, 브라우저 뒤로·앞으로 가기(`#뷰ID`, `#뷰ID:선택대상`)와 완벽하게 동기화됩니다.
- **6종 비교 레이아웃 탭(`LAY`)**: 베어메탈→OS, User/Kernel, 캐시 계층, 가상 주소 공간, 디스크 레이아웃, 컨테이너 vs VM 비교 도식을 한 번에 전환합니다.
- **웹 접근성(WCAG 2.2 AA) · 4뷰포트 반응형**: 데스크탑(`1440×900`)·태블릿(`1024×768`)·모바일(`390×844`, `320×640`) 레이아웃, 다크 모드, `Tab`·`Enter`·`Shift+Enter` 키보드 탐색, 포커스 트랩 모달을 지원합니다.
- **단축키**: `/` 통합 검색 · `[` / `]` 이전·다음 학습 페이지 · `+` / `-` / `0` 확대·축소·화면 맞춤 · `Escape` 패널 닫기 및 선택 해제.

## 프로젝트 구조

```text
content/
  curriculum.json          # 8부 목차, 56개 학습 순서, 201개 드릴다운 매핑, 부모 트리
  elements.json            # 242개 핵심 아키텍처 요소 해설
  labs.json                # 27개 실습 패널 및 8개 브라우저 모의 시뮬레이터
  reference.json           # 용어 사전(121), 참고 문헌(57), 장애 진단표(5), 혼합 문제(6), 로드맵
  views/01~08-*.json       # 파트별 56개 도식 정의
scripts/
  svg_{common,graph,sequence,layout}.py  # 결정적 SVG 렌더러 및 기하 충돌 검증
  validate_content.py      # 스키마·교차 참조·1:1 드릴다운·기하 정적 검증기
  build.py                 # 단일 파일 index.html 번들러
src/
  template.html            # 앱 셸 마크업
  styles/{base,components}.css
  js/{state,canvas,inspector,modals,app}.js
tests/
  test_content.py          # 콘텐츠·빌드 무결성 단위 테스트
  test_svg_common.py       # SVG 공통 유틸·충돌 검출 단위 테스트
  test_svg_generators.py   # 3종 SVG 생성기 단위 테스트 (총 18개)
  test_atlas_e2e.py        # Playwright Chromium E2E·접근성·히스토리·4뷰포트 회귀 테스트
```

## 빌드 및 로컬 실행

Node.js나 외부 패키지 없이 Python 3 표준 라이브러리만으로 `index.html`을 검증·빌드합니다.

```bash
python3 scripts/validate_content.py
python3 scripts/build.py
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000`에 접속하거나 빌드된 `index.html`을 직접 열 수 있습니다.

## 검증

```bash
# 단위 테스트 및 SVG 기하 충돌 검증
python3 -m unittest discover -s tests -p "test_*.py" -v

# Playwright Chromium E2E (56개 도식 · 923개 인터랙션 · 8개 시뮬레이터 · 4뷰포트)
python3 tests/test_atlas_e2e.py
```
