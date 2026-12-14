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

## 2026-12-14 — 말투 점검 1단계 (FR-AI-01 v1), 강의 내용 반영
- 배경: 강의계획서의 개인 프로젝트 요건이 "AI 기반 해결책을 제안하거나 구현". 기존에는 AI 기능이 계획(FR-AI-01~04)뿐이었다.
  강의 노트를 검토해 LLM 없이도 강의 수식을 직접 쓰는 말투 일관성 점검부터 구현하기로 결정.
- `src/core/voice.ts`: 문장 나누기 → 어미로 합쇼체/해요체/반말 판정(명사 조각 등은 판정 안 함) →
  인물별 분포 → 문장별 놀람도 −log₂P(말투|인물)(2강 self-information), leave-one-out + 라플라스 평활화,
  3비트 이상 표시 → 장별 KL(그 장‖나머지)(2강·5강 KL divergence), 1비트 이상 표시.
- 화면: 인물별 보기에 "말투 점검 · AI 보조" 체크(기본 꺼짐). 평소 말투 막대, 표시된 문장에 확률·비트 설명,
  장 머리글에 변화 배지, 인물 칩에 표시 개수. 본문은 바꾸지 않음(CLAUDE.md의 AI 보조 원칙).
- 데모 대본 `demo/voice-demo.txt`: 역무원의 반말 실수 1줄(3.0비트), 2장에서 반말로 바뀐 수진·경호(KL 1.2비트).
- 예시 대본 「막차」에서는 역무원의 "사람들이 늦는 거지"(반말)와 "셔터 내립니다"(합쇼체)가 표시됨.
- 테스트 114개(말투 판정 24사례, 놀람도·KL, leave-one-out, 본문 불변, 회귀 자료 2종, 화면 스모크). 실제 Chrome 15/15.
- `figures/voice-check.png`, `figures/voice-drift.png` 추가. 제안서 4.11·6.10(한·영) 갱신.
- 한계(보고서용): 어미만 보므로 어휘·억양·상대(누구에게 말하는지)는 보지 않음. 하오체 등 옛 말투 미지원.
  인물의 문장이 적으면 표시하지 않음. 정답 데이터로 정확도를 재지는 않았음.
