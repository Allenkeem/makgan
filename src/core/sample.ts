import { PALETTE, uid, type Block, type IdGen, type Script } from './model';

/** 예시 대본 「막차」(창작 예시). 처음 열 때와 '예시 대본 다시 불러오기'에 쓴다. */
const RAW: [string, string][] = [
  ['act', '1막'],
  ['scene', '1장 — 자정 무렵, 지하철 종착역 승강장'],
  ['dir', '텅 빈 승강장. 벤치 하나. 형광등 하나가 깜빡인다. 수진이 캐리어를 끌고 들어온다.'],
  ['수진', '저기요, 막차 아직 안 끊겼죠?'],
  ['dir', '역무원, 빗자루질을 멈추지 않는다.'],
  ['역무원', '방금 떠났어요. 한 이 분 차이로.'],
  ['수진', '이 분이요? 시계가 빠른 거 아니에요?'],
  ['역무원', '시계는 늘 정확해요.\n사람들이 늦는 거지.'],
  ['dir', '경호가 계단을 뛰어 내려온다. 숨을 고르며 전광판을 올려다본다.'],
  ['경호', '끊겼네.'],
  ['수진', '끊겼대요. 이 분 차이로.'],
  ['경호', '그쪽도 이 분이에요? (웃음) 저는 삼 분인데.'],
  ['수진', '그게 자랑할 일이에요?'],
  ['역무원', '두 분 다 나가셔야 돼요. 셔터 내립니다.'],
  ['경호', '잠깐만요. 첫차는 몇 시예요?'],
  ['역무원', '다섯 시 삼십 분. 그때도 정확할 거예요.'],
  ['dir', '형광등이 완전히 꺼진다. 암전.'],
  ['scene', '2장 — 역 앞 편의점 파라솔'],
  ['dir', '플라스틱 의자 두 개. 수진과 경호가 컵라면을 사이에 두고 앉아 있다.'],
  ['수진', '그러니까, 세 시간 반.'],
  ['경호', '세 시간 이십팔 분이요. 정확하게.'],
];

export function sample(gen: IdGen = uid): Script {
  const chars = ['수진', '경호', '역무원'].map((name, i) => ({ id: gen(), name, color: PALETTE[i] }));
  const idOf = (n: string) => chars.find((c) => c.name === n)!.id;
  const blocks: Block[] = RAW.map(([t, text]) =>
    t === 'act' || t === 'scene' || t === 'dir'
      ? { id: gen(), type: t, text }
      : { id: gen(), type: 'line', charId: idOf(t), text },
  );
  return { title: '막차', chars, blocks };
}
