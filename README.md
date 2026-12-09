# OS Atlas · 운영체제 아키텍처 학습 지도

OSTEP·공룡책의 운영체제 핵심 이론과 Linux 커널 실전 관측·장애 진단을 하나의 인터랙티브 아키텍처 지도로 학습하는 단일 파일 정적 웹 사이트입니다.

## 빌드 및 실행

Node.js나 외부 패키지 없이 Python 3 표준 라이브러리만으로 `index.html`을 빌드합니다.

```bash
python3 scripts/build.py
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000`에 접속하거나 `index.html`을 직접 열 수 있습니다.

## 검증

```bash
python3 -m unittest discover -s tests -p "test_*.py" -v
python3 tests/test_atlas_e2e.py
```
