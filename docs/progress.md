# 막간 진행 기록

## 2026-11-26 — 아이디어 구체화, MVP, 제안서
- 문제 정의: 워드로 희곡을 쓰면 인물명·대사 정렬이 깨지고 인물명을 반복 입력해야 함.
- 범위 결정: 희곡 전용(영화·드라마 제외), 혼자 쓰는 툴, AI는 보조 기능.
- 기존 툴 조사: Final Draft, WriterDuet, Fade In, Arc Studio, Celtx, Fountain/Beat, 「시나리오의 거장」(Google Docs 부가기능). 대부분 할리우드 시나리오 형식 중심이라 한국 희곡(탭형, 원고지 분량)과 맞지 않음.
- 단일 HTML MVP 제작 (`prototype/index.html`).
  - 1차: 대사 블록 에디터, 화자 자동 제안, 단축키, 인물 관리.
  - 2차 추가 요청 반영: 글자 수·단막/장막 구분, 원고지 보기, 기존 희곡 업로드 시 자동 구분, 인물별 보기.
- 제품명 후보 비교 후 "막간"으로 확정.
- 제품 제안서 `docs/proposal.txt` 작성(영어 + 한국어).
- 검증: jsdom 헤드리스 테스트로 파서·버튼 동작 확인. 실제 브라우저 테스트와 .docx 가져오기는 미확인.

## 2026-12-03 — Claude Code로 개발 이전 준비 (중간 제출)
- 프로젝트 폴더 구조 정리, `CLAUDE.md`(개발 맥락), `README.md` 작성.
- 다음 작업: MVP를 TypeScript + Vite로 이식, 파서·원고지 배치 단위 테스트.

## 2026-12-03 — TypeScript + Vite 이식 시작
- git 저장소 초기화, 첫 커밋.
- Vite 8 + TypeScript 7 + Vitest 5 설정, mammoth를 npm 의존성으로 추가(CDN 대신 번들 예정, 오프라인 우선).
- `src/core/`에 UI와 분리된 순수 모듈 작성(프로토타입 로직 그대로 이식):
  model, sample, speaker(6.3, FR-SP-01), colon(6.4, FR-SP-03), manuscript(6.6, FR-LN-02·FR-VW-02),
  metrics(6.7, FR-LN-01~06), importer(6.5, FR-IM-01~08), exporter(FR-EX-01, FR-RV-02~07),
  editor(FR-BO-*), history(FR-BO-09), storage(키 `heegok-mvp-v1` 유지).
- `index.html`·`src/styles.css`: 프로토타입 마크업·CSS 복사.
- 남은 일: `src/ui/app.ts`(DOM 이식)와 `src/main.ts`, 단위 테스트(기대값 + 프로토타입 원본과의 차등 테스트),
  `src/__fixtures__`, 타입 검사·빌드 확인. 아직 테스트·빌드는 돌려 보지 않았음.

## 2026-12-04 — 이식 완료, 테스트로 동작 고정, 실제 브라우저 확인
- 화면 코드 이식: `src/ui/app.ts`(프로토타입 DOM 코드 → TypeScript, 규칙은 모두 `src/core` 호출), `src/main.ts`.
  .docx는 npm `mammoth`를 번들해 지연 로드(FR-IM-01, 오프라인 우선).
- 테스트 81개 (Vitest, `npm test`):
  - 차등 테스트 `equivalence.test.ts`: `prototype/index.html`의 원본 함수를 잘라 실행하고 TS 이식본과 결과 비교.
    회귀 자료 + 시드 고정 무작위 대본 400개·가져오기 원문 700개. 화자 제안(FR-SP-01), 원고지 배치·매수(FR-LN-02),
    분량(FR-LN-01·03), 가져오기 분석·블록 생성(FR-IM-04~06), 내보내기(FR-EX-01), 배역 대본(FR-RV-02~07).
  - 테스트가 차이를 실제로 잡는지 변형 검사: 핵심 규칙 19곳을 일부러 바꿔 보니 19곳 모두 테스트가 실패함.
  - 명세 테스트: speaker, manuscript/metrics, importer(형식별 회귀 자료, EUC-KR, .docx), editor(FR-BO-*, FR-SP-02~04, FR-CH-02·03), 저장·되돌리기.
  - 화면 스모크 테스트(jsdom): 예시 대본, Enter, IME 조합 중 Enter 무시, 콜론 입력, Alt+2, Tab, 보기 3종, 가져오기, 저장.
- 실제 Chrome 158 확인 (`npm run check:browser`) 13/13 통과. .docx·EUC-KR 가져오기 처음으로 실제 확인.
- `figures/`에 워드·원고지·인물별 보기, .docx 가져오기 화면 캡처.
- 발견한 것:
  - 프로토타입 레이아웃 버그: 원고가 290px 칸에 갇힘 → 제안서 7.2대로 `src/styles.css` 수정(원고 왼쪽, 패널 오른쪽 290px).
  - 제안서 6.5와 다른 프로토타입 동작: "공백 2칸 이상" 구분자가 강한 신호로 인식되지 않음. 동작은 유지하고 테스트로 고정, 결정 필요(CLAUDE.md).
  - 경로에 `&`가 있어 npm `.cmd` 실행 파일이 깨짐 → npm 스크립트를 `node node_modules/...` 직접 실행으로.
- 남은 확인: 실제 한글 입력기로 직접 입력, macOS ⌥ 단축키, Safari·Firefox.
