/**
 * 말투 점검(FR-AI-01 v1) 평가.
 *
 *   node node_modules/tsx/dist/cli.mjs eval/voice-eval.ts sample   # 표본 200문장 뽑기 → eval/private/label-set.json
 *   (eval/label.html 로 정답을 달아 eval/private/labels.json 으로 저장)
 *   node node_modules/tsx/dist/cli.mjs eval/voice-eval.ts score    # 채점 → eval/results.md
 *
 * 입력: eval/private/<name>-speeches.json  [{act, speaker, text}]  (extract_pdf_play.py 출력)
 * 원문과 정답은 eval/private/ 에만 두고 저장소에는 올리지 않는다. results.md 에는 집계와 짧은 인용만 쓴다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEVELS, LEVEL_LABEL, analyzeVoice, classifySentence, splitSentences, type Level } from '../src/core/voice';
import { PALETTE, type Block, type Script } from '../src/core/model';

const NAME = process.env.EVAL_NAME || 'chayka';
const TITLE = process.env.EVAL_TITLE || '갈매기 (체호프, 서기수 공연용 번역본)';
const SAMPLE_SIZE = 200;
const SEED = 20261214;
const dir = resolve(process.cwd(), 'eval/private');
const speeches: { act: string; speaker: string; text: string }[] = JSON.parse(
  readFileSync(resolve(dir, `${NAME}-speeches.json`), 'utf8'),
);

export type Gold = Level | 'none';
interface Item {
  id: number;
  act: string;
  speaker: string;
  sentence: string;
  question: boolean;
  context: string;
}

/** 모든 대사 문장 (판정 여부와 관계없이) */
const all: (Item & { pred: Level | null })[] = [];
for (const sp of speeches) {
  for (const rs of splitSentences(sp.text)) {
    all.push({ id: all.length, act: sp.act, speaker: sp.speaker, sentence: rs.text, question: rs.question, context: sp.text, pred: classifySentence(rs) });
  }
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toScript(): Script {
  const chars: Script['chars'] = [];
  const blocks: Block[] = [];
  let lastAct = '';
  let n = 0;
  for (const sp of speeches) {
    if (sp.act !== lastAct) {
      blocks.push({ id: 'b' + n++, type: 'act', text: sp.act });
      lastAct = sp.act;
    }
    let c = chars.find((x) => x.name === sp.speaker);
    if (!c) chars.push((c = { id: 'c' + chars.length, name: sp.speaker, color: PALETTE[chars.length % PALETTE.length] }));
    blocks.push({ id: 'b' + n++, type: 'line', charId: c.id, text: sp.text });
  }
  return { title: TITLE, chars, blocks };
}

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '–');

function sample() {
  const r = rng(SEED);
  const idx = all.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const picked = idx.slice(0, SAMPLE_SIZE).sort((a, b) => a - b);
  // 정답을 다는 사람이 판정 결과에 끌려가지 않도록 예측은 넣지 않는다
  const set = picked.map((i) => {
    const { pred: _pred, ...rest } = all[i];
    return rest;
  });
  writeFileSync(resolve(dir, 'label-set.json'), JSON.stringify({ title: TITLE, seed: SEED, total: all.length, items: set }, null, 1));
  console.log(`문장 ${all.length}개 중 ${set.length}개를 뽑아 eval/private/label-set.json 에 저장했습니다.`);
}

function score() {
  const labelsPath = resolve(dir, 'labels.json');
  if (!existsSync(labelsPath)) throw new Error('eval/private/labels.json 이 없습니다. eval/label.html 로 정답을 먼저 다세요.');
  const labelFile = JSON.parse(readFileSync(labelsPath, 'utf8'));
  const labels: Record<string, Gold> = labelFile.labels;
  // 누가 레이블을 달았는지(사람 / LLM)를 결과에 그대로 밝힌다. labeler가 없으면 label.html로 사람이 단 것.
  const labeler: string = labelFile.labeler || '사람(eval/label.html, 판정 결과를 보지 않고)';
  const rows = Object.entries(labels).map(([id, gold]) => ({ ...all[+id], gold }));
  const classes: (Level | 'none')[] = [...LEVELS, 'none'];
  const name = (c: Level | 'none' | null) => (c === null || c === 'none' ? '판정 안 함' : LEVEL_LABEL[c]);
  const cm = new Map<string, number>();
  for (const r of rows) cm.set(`${r.gold}|${r.pred ?? 'none'}`, (cm.get(`${r.gold}|${r.pred ?? 'none'}`) || 0) + 1);
  const get = (g: string, p: string) => cm.get(`${g}|${p}`) || 0;

  const withLevel = rows.filter((r) => r.gold !== 'none');
  const predicted = rows.filter((r) => r.pred !== null);
  const correctPred = predicted.filter((r) => r.pred === r.gold).length;
  const covered = withLevel.filter((r) => r.pred !== null).length;
  const exact = rows.filter((r) => (r.pred ?? 'none') === r.gold).length;

  const out: string[] = [];
  out.push(`# 말투 판정 평가 — ${TITLE}`, '');
  out.push(`- 대사 ${speeches.length}개, 문장 ${all.length}개 (괄호 지시 제외, . ? ! … 줄바꿈으로 나눔)`);
  out.push(`- 무작위 표본 ${rows.length}문장 (시드 ${SEED}), 레이블: ${labeler}`);
  out.push(`- 전체 문장 중 판정한 비율: ${pct(all.filter((a) => a.pred).length, all.length)}`, '');
  out.push('## 핵심 지표', '');
  out.push('| 지표 | 값 | 뜻 |', '|---|---|---|');
  out.push(`| 판정했을 때 정확도 (precision) | ${pct(correctPred, predicted.length)} (${correctPred}/${predicted.length}) | 말투를 말했을 때 맞은 비율 |`);
  out.push(`| 말투가 있는 문장 중 판정 비율 (coverage) | ${pct(covered, withLevel.length)} (${covered}/${withLevel.length}) | 정답 말투가 있는 문장 중 판정을 내린 비율 |`);
  out.push(`| 전체 일치율 ("판정 안 함" 포함) | ${pct(exact, rows.length)} (${exact}/${rows.length}) | |`, '');
  out.push('## 말투별', '');
  out.push('| 말투 | 정답 수 | precision | recall |', '|---|---|---|---|');
  for (const l of LEVELS) {
    const tp = get(l, l);
    const predN = classes.reduce((s, g) => s + get(g, l), 0);
    const goldN = classes.reduce((s, p) => s + get(l, p), 0);
    out.push(`| ${LEVEL_LABEL[l]} | ${goldN} | ${pct(tp, predN)} | ${pct(tp, goldN)} |`);
  }
  out.push('', '## 혼동 행렬 (행 = 정답, 열 = 판정)', '');
  out.push(`| 정답 \\ 판정 | ${classes.map(name).join(' | ')} |`, `|---|${classes.map(() => '---').join('|')}|`);
  for (const g of classes) out.push(`| ${name(g)} | ${classes.map((p) => get(g, p)).join(' | ')} |`);
  out.push('', '## 틀린 판정 (판정을 내렸는데 정답과 다른 문장)', '');
  for (const r of predicted.filter((r) => r.pred !== r.gold))
    out.push(`- ${r.speaker}: “${r.sentence.slice(0, 40)}${r.sentence.length > 40 ? '…' : ''}” — 판정 ${name(r.pred)}, 정답 ${name(r.gold)}`);
  out.push('', '## 놓친 문장 예 (정답 말투가 있는데 판정 안 함, 최대 15개)', '');
  for (const r of withLevel.filter((r) => r.pred === null).slice(0, 15))
    out.push(`- ${r.speaker}: “${r.sentence.slice(0, 40)}${r.sentence.length > 40 ? '…' : ''}” — 정답 ${name(r.gold)}`);
  out.push('', report().join('\n'));
  writeFileSync(resolve(process.cwd(), `eval/results-${NAME}.md`), out.join('\n') + '\n');
  console.log(out.slice(0, 22).join('\n'));
}

/** 대본 전체에 말투 점검을 돌린 결과 (정답 없이, 정성 분석용) */
function report(): string[] {
  const s = toScript();
  const v = analyzeVoice(s);
  const nm = (id: string) => s.chars.find((c) => c.id === id)!.name;
  const out = ['## 대본 전체에 말투 점검을 돌린 결과', ''];
  out.push('| 인물 | 합쇼체 | 해요체 | 반말 | 표시된 문장 |', '|---|---|---|---|---|');
  for (const c of s.chars) {
    const p = v.profile[c.id];
    if (!p) continue;
    const n = p.formal + p.polite + p.plain;
    if (n < 5) continue;
    out.push(`| ${c.name} | ${pct(p.formal, n)} | ${pct(p.polite, n)} | ${pct(p.plain, n)} | ${v.flags.filter((f) => f.charId === c.id).length} |`);
  }
  out.push('', `표시된 문장 ${v.flags.length}개 (놀람도 3비트 이상):`, '');
  for (const f of v.flags.slice(0, 20))
    out.push(`- ${nm(f.charId)}: “${f.sentence.slice(0, 40)}${f.sentence.length > 40 ? '…' : ''}” — ${LEVEL_LABEL[f.level]}, 평소 ${LEVEL_LABEL[f.usual]}, P=${(f.prob * 100).toFixed(1)}%, ${f.bits.toFixed(1)}비트`);
  out.push('', `막별 말투 변화 ${v.drift.length}건 (KL 1비트 이상):`, '');
  for (const d of v.drift)
    out.push(`- ${nm(d.charId)} · ${d.scene}: ${LEVEL_LABEL[d.rising]} 쪽으로 ${d.bits.toFixed(2)}비트 (이 막 ${LEVELS.map((l) => d.sceneCounts[l]).join('/')}, 나머지 ${LEVELS.map((l) => d.restCounts[l]).join('/')} — 합쇼/해요/반말)`);
  return out;
}

const cmd = process.argv[2];
if (cmd === 'sample') sample();
else if (cmd === 'score') score();
else if (cmd === 'report') console.log(report().join('\n'));
else console.log('사용법: voice-eval.ts sample | score | report');
