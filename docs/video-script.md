# 막간 데모 영상 대본 (5분) · Makgan demo video script (5 min)

대상: 영상을 보실 교수님. 녹화할 때 읽는 용도로, 구간마다 화면에서 할 일, 영어 대사(낭독용), 한국어 대사(자막용)를 나란히 적었다.
영어 대사는 약 510단어로, 1분에 140단어로 말하면 약 3.6분이다. 클릭하고 화면이 바뀌는 시간을 더해도 5분 안에 끝난다.
용어는 보고서 영어판과 같다: 설정 노트 = setting notes, 설정 카드 = setting cards, 충돌 점검 = conflict check, 연결 지도 = connection map.

## 녹화 전 준비 · Before recording

- Chrome 창 크기 1280×800 정도, 화면 배율 100~125%. 브라우저 확장 아이콘과 북마크 바는 숨긴다.
- `dist-single/makgan.html`(또는 `npm run dev`의 주소)을 연다. 예시 대본 「막차」가 보이는지 확인한다.
  다른 대본이 남아 있으면 오른쪽 위 **새 대본 → 예시 대본 다시 불러오기**.
- `demo/makcha-demo.txt`를 바로 찾을 수 있는 곳에 둔다.
- 제목 카드 `docs/video/title-open.png`, 맺는 카드 `docs/video/title-close.png`(3840×2160)를 편집 프로그램에 넣어 둔다.
- 한 번 끝까지 리허설한 뒤, 예시 대본을 다시 불러와 깨끗한 상태에서 녹화한다.

---

## 0:00–0:30 여는 말 · Opening

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| 제목 카드 `docs/video/title-open.png` | Hello, I’m Chanwoo Kim, a business administration student, class of 2021. Today I’ll introduce Makgan, a playwriting tool I built. | 안녕하세요, 경영학과 21학번 김찬우입니다. 오늘은 제가 만든 희곡 작성 도구, 막간을 소개하겠습니다. |
| 제목 카드 그대로 | Makgan means the interval between two acts of a play — and also a short break, as in the Korean phrase “막간을 이용해.” | 막간은 연극에서 막과 막 사이를 뜻하고, "막간을 이용해"라는 말처럼 잠시 숨을 돌리는 틈이라는 뜻도 있습니다. |
| 예시 대본 「막차」 워드 보기 | When you write a play, that kind of gap comes often: the next scene won’t come, or you lose track of what you decided. Makgan helps writers use that gap to fill the space between the acts. | 희곡을 쓰다 보면 이런 틈이 자주 찾아옵니다. 다음 장면이 떠오르지 않거나, 정해 둔 설정이 헷갈리는 순간입니다. 막간은 그 틈을 이용해 막과 막 사이를 채우도록 돕습니다. |

## 0:30–1:00 어떤 불편에서 시작했나 · The problem

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| 보고서 그림 1(같은 대사, 세 형식) 또는 워드에서 탭이 깨진 화면 | It started from two problems. In a word processor, names and dialogue fall out of line, and you retype every name. | 이 도구는 두 가지 불편에서 시작했습니다. 워드에서는 이름과 대사의 줄이 어긋나고, 이름을 매번 다시 쳐야 합니다. |
| 다시 막간 워드 보기 | The bigger one is getting stuck: when the weather or a relationship is still undecided, the next line won’t come, and in a long script the setting quietly stops matching. Let me first show how writing works. | 더 큰 불편은 막히는 순간입니다. 날씨나 관계를 아직 정하지 않으면 다음 줄이 나오지 않고, 원고가 길어지면 설정이 슬그머니 어긋납니다. 먼저 쓰는 모습부터 보여 드리겠습니다. |

## 1:00–1:50 쓰기: 이름과 정렬은 막간이 맡는다 · Writing

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| 마지막 대사 끝을 클릭하고 **Enter** → 다음 화자가 자동으로 들어온 것을 보여 준다 | You write in blocks — a name column and a dialogue column. Press Enter, and the next speaker is filled in from the exchange. | 인물 칸과 대사 칸이 나뉜 블록으로 씁니다. Enter를 치면 주고받는 흐름에 맞춰 다음 사람이 채워집니다. |
| 새 줄 맨 앞에 `역장:` 을 치고 대사를 입력 | A new character is just a name and a colon. No alignment to worry about. | 새 인물은 이름 뒤에 콜론만 치면 됩니다. 정렬은 신경 쓸 필요가 없습니다. |
| 오른쪽 분량 패널을 가리킨다 | The side panel shows the sheet count and running time. | 옆에서는 원고지 매수와 공연 시간이 보입니다. |
| **책 보기** 탭 → ← → 로 두세 쪽 넘긴다(인물별 보기는 잠깐 눌러 보여 줘도 된다) | The book view reads like a published play and prints to PDF, and the per-character view makes role sheets in one click. | 책 보기는 희곡집처럼 넘겨 보고 PDF로 인쇄되며, 인물별 보기에서는 배역 대본이 한 번에 뽑힙니다. |

## 1:50–2:10 데모 대본 불러오기 · Importing a script

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| **가져오기** → `demo/makcha-demo.txt` 선택 → 인물 후보 칩(수진·역무원·경호)을 보여 주고 **가져오기** | A script written in Word can be imported; Makgan splits the characters and scenes. Now let me show what happens when you’re stuck. | 워드로 쓴 대본도 가져오면 막간이 인물과 장면을 나눕니다. 이제 막혔을 때를 보여 드리겠습니다. |

## 2:10–3:45 막혔을 때: 설정 노트 · When you are stuck: the setting notes

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| 워드 보기에서 2장 대사 "나도. 라면 진짜 맛있다."를 클릭 → **설정 노트** 탭 | Say I’m stuck in Scene 2. I open the setting notes. | 2장에서 막혔다고 해 보겠습니다. 설정 노트를 엽니다. |
| **질문 받기** → 질문 3개가 나온다 | Makgan won’t write the dialogue. It asks what I haven’t decided yet: the weather outside the store, what Sujin wants, and what the two are to each other. | 막간은 대사를 대신 쓰지 않습니다. 아직 정하지 않은 것을 묻습니다. 편의점 밖의 날씨, 수진이 원하는 것, 두 사람의 관계입니다. |
| 질문 아래 **근거** 링크 하나를 눌러 워드 보기의 그 줄로 갔다가 설정 노트로 돌아온다 | Each question links to the lines it came from. | 질문마다 근거가 된 대사로 바로 갈 수 있습니다. |
| **다른 질문 받기**를 몇 번 눌러 "수진은 경호에게 어떤 말투를 쓰나요?"가 나오면 **존댓말** | Let me answer one: Sujin speaks politely to Gyeongho. The answer is saved to a setting card. | 하나 답해 보겠습니다. 수진은 경호에게 존댓말을 씁니다. 답은 설정 카드에 저장됩니다. |
| 아래 설정 카드 영역의 카드 추가 칸에 `첫차` 입력 → **카드 추가** | I also add a card for the first train. | 첫차도 카드로 만들어 둡니다. |
| 위로 올라가 **충돌 점검**을 보여 준다(네 묶음) | Now Makgan shows where the notes and the script disagree: polite speech was set, but she talks casually in Scene 2; the first train is five-thirty in Scene 1 but five in Scene 2; and Scene 3 is set earlier in the day than Scene 2. | 이제 막간이 노트와 대본이 어긋나는 곳을 보여 줍니다. 존댓말로 정했는데 2장에서는 반말이고, 첫차는 1장에서 다섯 시 반, 2장에서 다섯 시입니다. 3장은 2장보다 이른 시간으로 적혀 있습니다. |
| 충돌 하나의 근거를 눌러 그 줄로 갔다 오고, 다른 하나에 **의도한 변화예요** | A mistake? Jump to the line and fix it. On purpose? Mark it as intended. The writer decides. | 실수라면 그 줄로 가서 고치고, 일부러라면 "의도한 변화예요"로 숨깁니다. 판단은 작가가 합니다. |
| **연결 지도**로 내려가 인물 점에 마우스를 올린다 | And the connection map shows which characters and props link to which scenes. | 연결 지도에서는 인물과 소품이 어느 장면에 이어지는지 보입니다. |

## 3:45–4:35 AI는 어떻게 동작하나 · How the AI works

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| 보고서 그림 4(데모 대본 하나가 네 기능에서 처리되는 과정) | So how does it work? Because the script is written in blocks, it is data. All four features read it, and only what the writer chooses is saved. | 어떻게 동작할까요? 블록으로 쓰기 때문에 대본이 곧 데이터입니다. 네 기능이 모두 이를 읽고, 작가가 고른 것만 저장됩니다. |
| 보고서 5.5절(모델 구성 문단과 표 12 후보 비교) | Today, rules and statistics fill these places. Next, a language model will word the questions and a Korean model will judge speech level. The inputs and outputs are already fixed, so the screens stay the same. | 지금은 규칙과 통계가 이 자리를 채웁니다. 다음에는 언어 모델이 질문을 다듬고 한국어 모델이 말투를 판정합니다. 입력과 출력이 이미 정해져 있어 화면은 그대로입니다. |
| 보고서 6.3절 표 | On Chekhov’s The Seagull, a script it had never seen, every feature worked — and it showed where models are needed: ordering questions for a large cast, and filtering wrong candidates. | 처음 보는 대본인 체호프의 『갈매기』에서도 모든 기능이 동작했고, 모델이 필요한 곳도 드러났습니다. 인물이 많을 때 질문 순서, 그리고 잘못된 후보 걸러내기입니다. |

## 4:35–5:00 맺는 말 · Closing

| 화면 | English (낭독) | 한국어 (자막) |
|---|---|---|
| 다시 막간 설정 노트 또는 책 보기 표지 | To sum up: Makgan’s AI never writes dialogue. It asks, organizes and shows what doesn’t fit. The writer stays the writer. | 정리하면, 막간의 AI는 대사를 쓰지 않습니다. 묻고, 정리하고, 어긋난 곳을 보여 줄 뿐입니다. 쓰는 사람은 끝까지 작가입니다. |
| 맺는 카드 `docs/video/title-close.png` | When you pause while writing, 막간을 이용해 — fill the space between the acts. Thank you. | 쓰다가 멈춘 그 틈, 막간을 이용해 막과 막 사이를 채워 보세요. 감사합니다. |

---

## 녹화 메모 · Notes

- 각 구간은 따로 녹화해서 이어 붙여도 된다. 설정 노트 구간(2:10–3:45)이 가장 길고 중요하니 먼저 연습한다.
- "다른 질문 받기"는 말투 질문이 나올 때까지 몇 번 눌러야 할 수 있다. 녹화 전에 몇 번 만에 나오는지 확인해 둔다.
- 보고서 그림을 보여 주는 구간(3:45–4:35)은 PDF를 화면에 띄워 확대하거나, 그림 파일 `docs/report/figures/fanout-ko.png`(영어 자막이면 `fanout-en.png`)를 열어 보여 준다.
- 시간이 넘치면 3:45–4:35의 『갈매기』 문장을 먼저 뺀다.
- 영어로 말할 때도 관용구 "막간을 이용해"는 한국어 그대로 말한다(여는 말과 맺는 말).
- 영어로 말하고 한국어 칸을 자막으로 쓴다. 한국어 자막은 영어 대사와 같은 내용으로 맞췄다.
