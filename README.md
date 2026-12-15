# 막간 (Makgan)

희곡 전용 대사 블록 에디터. 문단이 아니라 "인물 + 대사" 블록을 기본 단위로 써서,
워드에서 인물마다 문단을 나누고 정렬을 맞추던 수고와 인물명 반복 입력을 없앤다.

Makgan is a stage-play editor built on "speaker + dialogue" blocks instead of paragraphs.

## 실행 방법
Node.js 20 이상이 필요하다.

```bash
npm install
npm run dev        # 개발 서버 (주소가 터미널에 나온다)
npm test           # 단위 테스트 114개
npm run build      # dist/ 에 배포용 파일
```

설치 없이 보려면 `prototype/index.html`(처음 만든 단일 파일 MVP)을 브라우저로 열어도 된다.
처음 열면 예시 대본 「막차」가 들어 있고, 작성 내용은 그 브라우저에만 저장된다.

## 화면
| 워드 보기 | 책 보기 | 인물별 보기 |
|---|---|---|
| ![워드 보기](figures/word-view.png) | ![책 보기](figures/book-view.png) | ![인물별 보기](figures/role-view.png) |

.docx 가져오기 확인 단계: ![가져오기](figures/import-docx.png)

### 말투 점검 (AI 보조, 선택)
인물별 보기에서 "말투 점검"을 켜면, 대본 안에서 그 인물이 평소 쓰는 말투(합쇼체·해요체·반말 분포)를 보여 주고
평소와 다른 문장과 말투가 바뀐 장을 표시한다. 표시만 하고 본문은 바꾸지 않는다.
`demo/voice-demo.txt`를 가져오기로 불러오면 바로 볼 수 있다.

| 평소와 다른 문장 | 장별 말투 변화 |
|---|---|
| ![말투 다름](figures/voice-check.png) | ![말투 변화](figures/voice-drift.png) |

## 폴더 구성
| 경로 | 내용 |
|---|---|
| `prototype/index.html` | 동작하는 단일 파일 MVP (HTML + CSS + JavaScript) |
| `docs/proposal.txt` | 제품 제안서 — 영어(Part A) + 한국어(Part B) |
| `docs/progress.md` | 진행 기록 |
| `src/` | 본 구현 (TypeScript + Vite), `src/core/` 순수 로직, `src/ui/` 화면, `src/__tests__/` 테스트 |
| `scripts/browser-check.mjs` | 실제 Chrome으로 확인하고 화면 캡처 |
| `figures/` | 화면 캡처 |
| `CLAUDE.md` | 개발용 프로젝트 맥락 문서 |

## 현재 상태 (중간 점검)
**구현됨 (MVP)**
- 대사 블록 에디터: 인물 칸·대사 칸 2열 격자, 막·장·지문·대사 블록
- 화자 자동 제안(교대 규칙), Alt+1~9 지정, `이름:` 입력으로 인물 자동 등록
- 분량: 글자 수, 200자 원고지 매수, 예상 공연 시간, 단막/중막/장막 구분
- 보기 4종: 워드 보기 / 책 보기(희곡집처럼 펼친 두 쪽, 넘기기, 인쇄·PDF) / 인물별 보기(큐 대사, 배역 대본 복사) / 설정 노트
- 기존 대본 가져오기(.txt, .docx, 붙여넣기)와 구조 자동 인식
- 텍스트 내보내기, 브라우저 자동 저장, 되돌리기

- TypeScript + Vite 본 구현, 단위 테스트 114개(프로토타입과의 차등 테스트 포함), 실제 Chrome 확인
- 말투 점검(AI 보조) 1단계: 어미 기반 말투 판정, 놀람도·KL divergence로 평소와 다른 문장·장 표시

**계획 (다음 단계)**
- .docx / .hwpx / PDF 내보내기
- 여러 대본 관리와 스냅샷
- 선택형 AI 보조 기능(말투 일관성 점검, 대본 리딩 음성 등)

## 주요 단축키
| 키 | 동작 |
|---|---|
| Enter | 다음 대사 (화자 자동 제안) |
| Shift+Enter | 대사 안 줄바꿈 |
| Alt(⌥)+1~9 | 인물 지정 |
| `이름:` | 줄 맨 앞에서 인물 지정·자동 등록 |
| Tab | 대사 ↔ 지문 |
| Alt(⌥)+↑/↓ | 블록 이동 |
| Alt(⌥)+Z | 되돌리기 |
