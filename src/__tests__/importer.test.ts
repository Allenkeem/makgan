/** 가져오기 파이프라인 (제안서 6.5, FR-IM-01~06) — 회귀 자료 src/__fixtures__ */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import mammoth from 'mammoth';
import { analyze, buildPlay, decodeFile, fileKind, reSp } from '../core/importer';

const fx = (name: string) => readFileSync(new URL(`../__fixtures__/${name}`, import.meta.url));
const parse = (text: string) => {
  const a = analyze(text);
  const r = buildPlay(a.L, a.cand.map((c) => c.name));
  const name = (id?: string | null) => r.chars.find((c) => c.id === id)?.name;
  return {
    cand: a.cand,
    rows: r.blocks.map((b) => [b.type === 'line' ? name(b.charId)! : b.type, b.text]),
    chars: r.chars.map((c) => c.name),
  };
};

describe('형식별 회귀 자료', () => {
  it('colon.txt — "이름: 대사", 전각 콜론, 괄호 지시, 들여쓴 이어지는 줄', () => {
    const p = parse(fx('colon.txt').toString('utf8'));
    expect(p.cand).toEqual([
      { name: '수진', count: 4 },
      { name: '역무원', count: 2 },
      { name: '경호', count: 2 },
    ]);
    expect(p.rows).toEqual([
      ['dir', '막차'], // 제목 줄은 지문으로 들어간다(프로토타입 동작)
      ['act', '1막'],
      ['scene', '1장 — 자정 무렵, 지하철 종착역 승강장'],
      ['dir', '텅 빈 승강장. 벤치 하나. 형광등 하나가 깜빡인다.'],
      ['수진', '저기요, 막차 아직 안 끊겼죠?'],
      ['dir', '역무원, 빗자루질을 멈추지 않는다.'],
      ['역무원', '방금 떠났어요. 한 이 분 차이로.'],
      ['수진', '이 분이요? 시계가 빠른 거 아니에요?'],
      ['역무원', '시계는 늘 정확해요.\n사람들이 늦는 거지.'],
      ['경호', '(숨을 고르며) 끊겼네.'],
      ['수진', '끊겼대요. 이 분 차이로.'],
      ['scene', '2장 — 역 앞 편의점 파라솔'],
      ['수진', '그러니까, 세 시간 반.'],
      ['경호', '세 시간 이십팔 분이요. 정확하게.'],
    ]);
    expect(p.chars).toEqual(['수진', '역무원', '경호']); // 처음 대사가 나온 순서
  });

  it('tab.txt — "이름[탭]대사", 【막】, # 장', () => {
    const p = parse(fx('tab.txt').toString('utf8'));
    expect(p.cand.map((c) => c.name)).toEqual(['수진', '역무원', '경호']);
    expect(p.rows).toEqual([
      ['act', '1막'],
      ['scene', '1장 승강장'],
      ['수진', '저기요, 막차 아직 안 끊겼죠?'],
      ['역무원', '방금 떠났어요.'],
      ['수진', '이 분이요?\n시계가 빠른 거 아니에요?'],
      ['dir', '경호가 계단을 뛰어 내려온다.'],
      ['경호', '끊겼네.'],
      ['역무원', '두 분 다 나가셔야 돼요.'],
    ]);
  });

  it('name-line.txt — 이름만 있는 줄 다음 대사, 제N막, S#', () => {
    const p = parse(fx('name-line.txt').toString('utf8'));
    expect(p.cand.map((c) => c.name)).toEqual(['수진', '역무원', '경호']);
    expect(p.rows).toEqual([
      ['act', '제1막'],
      ['scene', 'S#1 승강장'],
      ['수진', '저기요, 막차 아직 안 끊겼죠?'],
      ['역무원', '방금 떠났어요.\n한 이 분 차이로.'],
      ['수진', '이 분이요?'],
      ['dir', '시계를 본다'], // 대사 다음 괄호 줄은 대사를 끊고 지문으로
      ['경호', '끊겼네.'],
    ]);
  });

  it('space.txt — "이름 대사"(공백), 금지어와 조사로 끝나는 말은 인물이 아니다', () => {
    const p = parse(fx('space.txt').toString('utf8'));
    // 경호는 "경호  끊겼네."(공백 2칸) 한 번뿐이라 인물로 잡히지 않는다 — 아래 '공백 2칸' 테스트 참고
    expect(p.cand.map((c) => c.name)).toEqual(['수진', '역무원']);
    expect(p.rows).toEqual([
      ['scene', '1장  승강장'],
      ['dir', '무대 어둡다. 형광등 하나가 깜빡인다.'],
      ['수진', '저기요, 막차 아직 안 끊겼죠?'],
      ['역무원', '방금 떠났어요.'],
      ['수진', '이 분이요? 시계가 빠른 거 아니에요?'],
      ['역무원', '시계는 늘 정확해요.'],
      ['dir', '조명 꺼진다.'],
      ['dir', '수진은 벤치에 앉는다.'],
      ['dir', '수진이 일어난다.'],
      ['dir', '경호  끊겼네.'],
    ]);
  });
});

describe('인물 후보 규칙', () => {
  const names = (t: string) => analyze(t).cand.map((c) => c.name);

  it('콜론이 한 번이라도 있으면 인물', () => {
    expect(names('수진: 안녕')).toEqual(['수진']);
  });

  it('한 칸 띄움만 한 번이면 인물이 아니다', () => {
    expect(names('수진 안녕')).toEqual([]);
  });

  it('한 칸 띄움이 두 번이면 인물(5자 이하, 조사로 끝나지 않음)', () => {
    expect(names('수진 안녕\n수진 잘가')).toEqual(['수진']);
    expect(names('여섯글자이름 안녕\n여섯글자이름 잘가')).toEqual([]);
    expect(names('앞으로 가자\n앞으로 간다')).toEqual([]);
  });

  it('[현재 동작, 제안서 6.5와 다름] 공백 2칸 이상도 공백 1칸과 똑같이 약한 구분자로 본다', () => {
    // 제안서는 공백 2칸 이상을 강한 구분자로 적었지만, reSp의 앞쪽 \s*가 공백을 먼저 먹어
    // 구분자 자리에는 늘 공백 1칸만 남는다. 어느 쪽이 맞는지 정해지기 전까지 프로토타입 동작을 고정한다.
    expect('수진  안녕'.match(reSp)![3]).toBe(' ');
    expect('수진     안녕'.match(reSp)![3]).toBe(' ');
    expect('수진\t안녕'.match(reSp)![3]).toBe('\t'); // 탭은 강한 구분자로 제대로 인식된다
    // 다른 강한 신호가 2개 더 있으면(sTot >= 3) 강한 신호 1번만으로도 인물: 탭은 되고 공백 2칸은 안 된다
    const ctx = '\n경호: 응\n경호: 그래';
    expect(names('수진  안녕' + ctx)).toEqual(['경호']);
    expect(names('수진\t안녕' + ctx)).toEqual(['경호', '수진']);
  });

  it('"수진이"는 어간 "수진"이 후보일 때 인물이 아니다', () => {
    expect(names('수진 안녕\n수진 잘가\n수진이 웃는다\n수진이 운다')).toEqual(['수진']);
    expect(names('수진이 웃는다\n수진이 운다')).toEqual(['수진이']);
  });

  it('금지어와 숫자는 인물이 아니다', () => {
    expect(names('조명: 꺼진다\n12: 숫자')).toEqual([]);
  });

  it('인물에서 뺀 이름의 줄은 지문이 된다 (확인 단계, FR-IM-07)', () => {
    const a = analyze('수진: 안녕\n경호: 응');
    const r = buildPlay(a.L, ['수진']);
    expect(r.blocks.map((b) => b.type)).toEqual(['line', 'dir']);
    expect(r.blocks[1].text).toBe('경호: 응');
  });
});

describe('파일 해독', () => {
  it('EUC-KR 파일은 UTF-8 실패 후 EUC-KR로 읽는다 (FR-IM-02)', () => {
    const utf8 = fx('colon.txt').toString('utf8').replace(/—/g, '-');
    expect(decodeFile(fx('colon-euckr.txt'))).toBe(utf8);
  });

  it('UTF-8 파일은 그대로', () => {
    expect(decodeFile(fx('tab.txt'))).toBe(fx('tab.txt').toString('utf8'));
  });

  it('형식 판별 (FR-IM-03)', () => {
    expect(fileKind('a.DOCX')).toBe('docx');
    expect(['a.hwp', 'a.hwpx', 'a.pdf', 'a.doc'].map(fileKind)).toEqual(Array(4).fill('unsupported'));
    expect(['a.txt', 'a.md', 'a.fountain'].map(fileKind)).toEqual(Array(3).fill('text'));
  });

  it('.docx 본문을 mammoth로 뽑으면 .txt와 같은 인물·블록이 나온다', async () => {
    const { value } = await mammoth.extractRawText({ buffer: fx('colon.docx') });
    const fromDocx = parse(value);
    const fromTxt = parse(fx('colon.txt').toString('utf8'));
    expect(fromDocx.cand).toEqual(fromTxt.cand);
    expect(fromDocx.rows).toEqual(fromTxt.rows);
  });
});
