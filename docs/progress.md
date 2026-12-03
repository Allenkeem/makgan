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

## 2026-12-03 — TypeScript + Vite 이식 시작 (진행 중)
- git 저장소 초기화, 첫 커밋.
- Vite 8 + TypeScript 7 + Vitest 5 설정, mammoth를 npm 의존성으로 추가(CDN 대신 번들 예정, 오프라인 우선).
- `src/core/`에 UI와 분리된 순수 모듈 작성(프로토타입 로직 그대로 이식):
  model, sample, speaker(6.3, FR-SP-01), colon(6.4, FR-SP-03), manuscript(6.6, FR-LN-02·FR-VW-02),
  metrics(6.7, FR-LN-01~06), importer(6.5, FR-IM-01~08), exporter(FR-EX-01, FR-RV-02~07),
  editor(FR-BO-*), history(FR-BO-09), storage(키 `heegok-mvp-v1` 유지).
- `index.html`·`src/styles.css`: 프로토타입 마크업·CSS 복사.
- 남은 일: `src/ui/app.ts`(DOM 이식)와 `src/main.ts`, 단위 테스트(기대값 + 프로토타입 원본과의 차등 테스트),
  `src/__fixtures__`, 타입 검사·빌드 확인. 아직 테스트·빌드는 돌려 보지 않았음.
