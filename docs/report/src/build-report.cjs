// Builds docs/report/makgan-report.docx (English technical report).
// Usage: DOCX_LIB=<path to node_modules/docx> node docs/report/src/build-report.cjs
// Content source: docs/report/draft-ko.md (Korean draft, reviewed by the author). Numbers re-run 2026-12-16/17.
const path = require('path');
const fs = require('fs');
const D = require(process.env.DOCX_LIB || 'docx');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  AlignmentType, HeadingLevel, LevelFormat, ShadingType, Footer, PageNumber, TableOfContents, PageBreak,
} = D;

const ROOT = path.resolve(__dirname, '..', '..', '..');
const R = (...p) => path.join(ROOT, ...p);
const OUT = R('docs', 'report', 'makgan-report.docx');

const FONT = { ascii: 'Calibri', hAnsi: 'Calibri', eastAsia: 'Malgun Gothic', cs: 'Calibri' };
const MONO = { ascii: 'Consolas', hAnsi: 'Consolas', eastAsia: 'Malgun Gothic' };
const INK = '231C27', PLUM = '2A1F2D', MUTE = '6F6873', ACCENT = 'B8213A';
const W = 9026; // A4 width 11906 − 2 × 1440 margins (DXA)

// ── inline markup: **bold**, *italic*, `code` ──
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else if (t.startsWith('`')) out.push(new TextRun({ text: t.slice(1, -1), font: MONO, size: (base.size || 21) - 2, ...base, font: MONO }));
    else out.push(new TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const P = (text, opt = {}) => new Paragraph({ children: runs(text, opt.run), spacing: { after: 120, line: 276 }, alignment: opt.align, ...opt.p });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const B = (t, level = 0) => new Paragraph({ numbering: { reference: 'bul', level }, children: runs(t), spacing: { after: 60, line: 264 } });
const N = (t, ref = 'num') => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), spacing: { after: 60, line: 264 } });
const EQ = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 120 }, children: [new TextRun({ text: t, font: { ascii: 'Cambria Math', hAnsi: 'Cambria Math', eastAsia: 'Malgun Gothic' }, size: 22, italics: false })] });
const CODE = (lines) => lines.map((l, i) => new Paragraph({
  shading: { type: ShadingType.CLEAR, fill: 'F4F1F5', color: 'auto' },
  spacing: { before: i === 0 ? 80 : 0, after: i === lines.length - 1 ? 140 : 0, line: 240 },
  indent: { left: 120, right: 120 },
  children: [new TextRun({ text: l || ' ', font: MONO, size: 17, color: '3A3440' })],
}));

let figNo = 0, tabNo = 0;
function caption(text, kind = 'Figure') {
  const n = kind === 'Figure' ? ++figNo : ++tabNo;
  return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 200 }, keepLines: true,
    children: [new TextRun({ text: `${kind} ${n}. `, bold: true, size: 18, color: INK }), ...runs(text, { size: 18, color: MUTE })] });
}
function img(file, widthPx) {
  const data = fs.readFileSync(file);
  const w = data.readUInt32BE(16), h = data.readUInt32BE(20); // PNG IHDR
  return new ImageRun({ type: 'png', data, transformation: { width: widthPx, height: Math.round((widthPx * h) / w) } });
}
function figure(file, text, widthPx = 600) {
  return [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 0 }, children: [img(file, widthPx)] }), caption(text)];
}
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
function figurePair(f1, f2, text, labels = [], px = 290) {
  // two images side by side in one centered paragraph (a table here made Word push the figure to the next page)
  return [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 0 },
    children: [img(f1, px), new TextRun({ text: '    ' }), img(f2, px)] }), caption(text)];
}
// ── tables ──
const thin = { style: BorderStyle.SINGLE, size: 4, color: 'C9C2CC' };
function table(head, rows, widths, opt = {}) {
  const sum = widths.reduce((a, b) => a + b, 0);
  const ws = widths.map((w) => Math.round((w / sum) * W));
  ws[ws.length - 1] += W - ws.reduce((a, b) => a + b, 0);
  const mk = (cells, header) => new TableRow({ tableHeader: header, cantSplit: true, children: cells.map((c, i) => new TableCell({
    width: { size: ws[i], type: WidthType.DXA },
    shading: header ? { type: ShadingType.CLEAR, fill: 'EFEAF1', color: 'auto' } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    borders: { top: thin, bottom: thin, left: thin, right: thin },
    children: String(c).split('\n').map((line) => new Paragraph({ spacing: { after: 0, line: 252 }, alignment: opt.align?.[i],
      children: runs(line, { size: 18, bold: header || undefined }) })),
  })) });
  return [new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: ws, rows: [mk(head, true), ...rows.map((r) => mk(r, false))] }),
    ...(opt.caption ? [caption(opt.caption, 'Table')] : [new Paragraph({ spacing: { after: 120 }, children: [] })])];
}
const tableCaptionAbove = (t) => new Paragraph({ keepNext: true, spacing: { before: 120, after: 60 }, children: [new TextRun({ text: `Table ${++tabNo}. `, bold: true, size: 18 }), ...runs(t, { size: 18, color: MUTE })] });
function tbl(captionText, head, rows, widths, opt = {}) {
  return [tableCaptionAbove(captionText), ...table(head, rows, widths, opt)];
}

const FIG = (n) => R('docs', 'report', 'figures', 'crops', n + '.png');

// ═════════════════════════ CONTENT ═════════════════════════
const C = [];
const add = (...xs) => xs.flat().forEach((x) => C.push(x));

// Title block
add(
  new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 0, after: 80 }, children: [new TextRun({ text: 'Makgan', font: { ascii: 'Georgia', hAnsi: 'Georgia', eastAsia: 'Malgun Gothic' }, size: 52, bold: true, color: PLUM }), new TextRun({ text: '  막간', size: 36, color: MUTE })] }),
  new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: 'A block-based editor for Korean stage plays that helps the writer with setting notes, questions and conflict checks', size: 28, color: INK })] }),
  new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'Technical report · Data & AI (Fall 2026), Sogang University · Individual project', size: 19, color: MUTE })] }),
  new Paragraph({ spacing: { after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'C9C2CC', space: 8 } }, children: [new TextRun({ text: 'Chanwoo Kim · December 17, 2026', size: 19, color: MUTE })] }),
);

// 1 Abstract
add(H1('1. Abstract'));
add(P('Writing a play in a word processor breaks the alignment between character names and dialogue, forces the writer to retype each name for every line, and gives no help when the writer is stuck on something not yet decided or when a time or a speech level set early in the play is contradicted later. **Makgan** is a web editor in which a play is written as *speaker + dialogue* blocks. Writing in blocks removes the formatting work and, as a side effect, turns the script into structured data. On that data Makgan offers **setting notes**: it asks the writer about what has not been decided yet, keeps the setting in cards and a connection map, and shows where the setting contradicts itself, always with the evidence lines. The AI never writes dialogue. The goal of this MVP is to show, in working form, what the product looks like once AI models are in place: what it takes from the writer and what it returns, with evidence. The places where models go are filled today by rules and statistics with the same inputs and outputs, and for each feature we propose the model that would take that place. The software passes 149 unit, differential and UI tests and 21 checks in a real Chrome browser. On an external script, a Korean performance translation of Chekhov’s *The Seagull*, the rule-based speech-level classifier reaches 96.6% precision and 85.7% coverage against LLM labels, but agrees with human labels only at κ = 0.57; this gap and the failure types motivate the proposed stage-2 models.'));

// 2 Problem
add(H1('2. Problem Definition'));
add(H2('2.1 Six pain points'));
add(P('The difficulties of writing a play fall into two groups: the **hand** gets stuck on formatting, and the **head** gets stuck on the story.'));
add(tbl('The six pain points addressed by Makgan.', ['', 'Pain point', 'What writers do today'], [
  ['Hand', 'P1. Splitting a paragraph per character breaks name–dialogue alignment', 'Fix hanging indents and tab stops by hand'],
  ['Hand', 'P2. Character names are retyped for every line', '100 exchanges = 100 names; typos (“Sujin”/“Sujan”) slip in silently'],
  ['Hand', 'P3. Length (one-act, mid-length, full-length) is hard to judge', 'Competitions count running time or manuscript sheets; word processors count characters'],
  ['Hand', 'P4. Role sheets are hard to extract; old scripts cannot be structured', 'Copy each actor’s lines and cue lines by hand'],
  ['Head', 'P5. The writer gets stuck', 'Often because something is still undecided: the weather of a scene, what a character wants, what two people are to each other'],
  ['Head', 'P6. The setting contradicts itself', 'A first-train time in Scene 1 differs in Scene 3; two characters using honorifics switch to plain speech without reason. In a long script this is hard to keep in mind'],
], [1, 4, 5]));
add(H2('2.2 Target users'));
add(B('**Solo playwrights** (aspiring or amateur) writing original plays for competitions: fast drafting, clean format, length checks.'));
add(B('**University and amateur theatre members** adapting existing scripts and preparing role sheets.'));
add(B('**Playwriting students** who need to see act/scene structure and the balance of dialogue among characters.'));
add(P('Film/TV screenwriters and real-time co-writing teams are out of scope.'));
add(H2('2.3 Why existing screenwriting tools do not fit Korean plays'));
add(P('We reviewed Final Draft, WriterDuet, Fade In, Arc Studio, Celtx, Fountain-based tools and the Google Docs add-on “시나리오의 거장”. Most are built around the Hollywood screenplay format — centered uppercase names, INT./EXT. sluglines, Courier — and treat stage plays as a secondary template. Korean plays are usually written in the **tab style** (name on the left, dialogue on the right) and their length is judged in **200-character manuscript sheets** (원고지) or running time.'));

// 3 Approach
add(H1('3. Approach'));
add(H2('3.1 A structured script is data'));
add(P('Makgan starts from one idea. If the script is stored as a list of blocks rather than paragraphs, every layout on screen (word view, book view, per-character view) is just a rendering of that data — and the same data becomes input for analysis. “Does this scene mention the weather?”, “How often do these two people talk?”, “What speech level does this character usually use?” are hard to answer from paragraphs but easy to count from blocks. The structure built for the hand (P1–P4) becomes the material for the head (P5–P6).'));
add(H2('3.2 Principle: the AI asks, organizes and shows — it never writes dialogue'));
add(B('**No dialogue generation.** Only the writer edits the script.'));
add(B('**On request only.** Questions appear when the writer presses “Ask me questions”; nothing interrupts writing.'));
add(B('**Evidence for every output.** Each question and conflict links to the blocks it came from.'));
add(B('**The writer decides.** Only what the writer chooses (an answer, an accepted card, “this change is intended”) is stored in the setting notes.'));
add(P('Because of these principles Makgan is not an agent that plans its own steps but a **human-in-the-loop workflow**.'));
add(H2('3.3 The goal of the MVP: build the shape the models will fit into'));
add(P('The goal of this MVP is to show, **in working form**, what the product looks like once AI models are in place. That shape has three parts: what goes in (script blocks, setting cards), what comes back to the writer (questions, card candidates, conflicts and a map, each with evidence blocks), and how the writer’s choices become data again. The four setting-note features implement this shape end to end.'));
add(P('The places where models go are separated by component boundaries (e.g. `QuestionSource`). Today they are filled by **rules and statistics with the same inputs and outputs**. These rules are more than stand-ins: they are the **baseline** a model must beat (Section 6.3), the **default** that always works offline, and the collector of the writer’s choices as **training data**. Models enter where the rules fail first (the “proposed model” of each subsection in Section 5).'));
add(P('We do not call an LLM API yet for practical reasons: the grader must be able to use every feature without an API key or a server, the writer’s unpublished manuscript should not leave the browser, and it should cost nothing (Lecture 7).'));
add(P('Compared with the original proposal, the planned voice-consistency check (FR-AI-01) was implemented; instead of text-to-speech read-through (FR-AI-02) and scene summaries (FR-AI-04) we chose questions and conflict checks (FR-QS, FR-CF), which help the writer directly; and the manuscript-paper view was replaced by a book view.'));

// 4 System design
add(H1('4. System Design and Implementation'));
add(H2('4.1 Architecture'));
add(P('Makgan is a single-page web app written in TypeScript with Vite and no UI framework. The code has two layers:'));
add(B('`src/core/` — **pure logic, independent of the DOM**: model, import, speaker suggestion, manuscript layout, length metrics, speech level, setting notes, questions, conflicts, time expressions and the connection map. It runs unchanged in Node, so it is unit-tested directly and reused by the evaluation scripts (the *Seagull* evaluation in Section 6.3 imports the same module).'));
add(B('`src/ui/` — **the screens**: word, book and per-character views, the setting notes, and .docx import (mammoth, loaded lazily).'));
add(P('Question generation sits behind a function boundary, `QuestionSource = (script) => Question[]` — the place where a model goes. Today it is filled by a rule-based implementation with the same inputs and outputs (`ruleQuestions`); swapping in an LLM implementation (Section 5.6) changes neither the screens nor the storage.'));
add(H2('4.2 Data model'));
add(tbl('Data model, stored as JSON in localStorage. Display text is never stored; every layout is derived from the blocks.', ['Entity', 'Fields', 'Notes'], [
  ['Script', 'title, chars, blocks, cfg, notes?, qa?, okConflicts?', 'The whole play, under the key `heegok-mvp-v1`'],
  ['Block', 'id, type (act · scene · dir · line), text, charId', 'Acts and scenes are flat markers, not containers; a block belongs to the nearest preceding scene and act'],
  ['Character', 'id, name, color', 'Blocks reference characters by ID, so a rename updates every block'],
  ['Note', 'id, kind (character · scene · place · prop · other), title, aliases, facts, memo', 'A setting card; character and scene cards are saved when the first fact is written'],
  ['Fact', 'key, value, from (writer · answer)', '“key: value”; answering a question stores it with from = answer'],
  ['qa / okConflicts', 'answer counts, “not needed” list / conflicts marked intended', 'The writer’s feedback log'],
], [2, 4, 5]));
add(H2('4.3 Block editor and four views'));
add(figurePair(FIG('word-view'), FIG('book-view'), 'Word view (left) and book view (right) with the sample play “막차” (The Last Train).', ['Word view', 'Book view'], 205));
add(B('**Word view (editing).** Each line is a two-column block (name, dialogue). On Enter, the next speaker is suggested by alternation: scanning back within the scene, the last speaker and the previous different speaker are found, so an A–B exchange proposes the other person and a monologue proposes the same one. Typing `name:` at the start of a line assigns (or registers) that character; Alt+1–9 assigns by number; Tab toggles line/direction. Enter, Tab and shortcuts are ignored while the Korean IME is composing.'));
add(B('**Book view.** The script is laid out as an open two-page spread in the Korean *shin-guk* book format, turned with ← →, and printed one page per sheet to PDF. It has a title page, a new page per act, no scene heading stranded at the bottom of a page, and long lines continued on the next page at word boundaries. Pagination uses the **measured rendered height** of each block, not a character-count estimate, so pages never overflow when fonts change.'));
add(B('**Per-character view.** Collects one character’s lines with the preceding cue lines, scene by scene, and copies a role sheet.'));
add(B('**Setting notes.** Questions, conflict check, connection map and cards in one place (Section 5).'));
add(P('The length panel shows character count, 200-character manuscript sheets computed from the actual layout, estimated running time (250 characters per minute, stage directions excluded) and a one-act/mid-length/full-length badge. The 90-minute full-length threshold follows major Korean playwriting competitions; 250 characters per minute and the 60-minute one-act limit are arbitrary defaults that the user can change.'));
add(H2('4.4 Implementation notes'));
add(B('**Porting with differential tests.** The first prototype was a single HTML file. When porting it to TypeScript, behaviour was kept identical and verified by **differential tests**: the original functions are cut out of the prototype HTML and executed, and their results are compared with the TypeScript port on regression fixtures and 1,100 seeded random inputs (400 scripts, 700 import texts). To check that the tests actually catch differences, 19 core rules were deliberately mutated; the tests failed for all 19 (recorded 2026-12-04). The port also exposed a layout bug in the prototype (the manuscript was trapped in a 290 px column), first seen in a real browser and fixed.'));
add(B('**Single-file build.** For graders without Node, JS, CSS and the .docx decoder are inlined into one 386 KB HTML file. Opened by double-click (file://) without internet, the sample play, book view, questions and .docx import all work; this is part of the real-browser checks.'));
add(B('**Typography.** Script, book view and titles use a serif (Noto Serif KR); controls use Pretendard. Offline, only the controls fall back to a system font.'));

// 5 Setting notes
add(H1('5. Setting Notes: One Script, Four Paths'));
add(figure(R('docs', 'report', 'figures', 'fanout-en.png'), 'One file, the demo script `demo/makcha-demo.txt`, spreading through Makgan’s components. Every value shown is real output of the code on this file; lines are translated from Korean, with the original speech level in parentheses.', 610));
add(P('Figure 2 follows **one file** — the 30-line plain-text demo script — through Makgan. Import structures the text into blocks; four components then read the same blocks from different angles. Each subsection below uses the same frame: **raw data → current processing (stage 1, implemented) → output → proposed model (stage 2, not built).**'));

add(H2('5.1 Structuring: speaker detection on import'));
add(B('**Raw data.** Pasted text, .txt (UTF-8, falling back to EUC-KR) or .docx.'));
add(B('**Current processing** — hand-crafted features (Lecture 1). For every line the leading token (1–8 characters) and its separator are extracted, and three counts are kept: occurrences, *strong* separators (colon, tab, parenthetical, or a name-only line followed by dialogue) and colon use. Stop words (“그리고”, “조명”, “암전”, …) and numbers are excluded. A token is accepted as a character if it ever used a colon, has ≥ 2 strong separators, has 1 strong separator with ≥ 2 occurrences (or ≥ 3 strong separators in the document), or occurs ≥ 2 times, is ≤ 5 characters long and does not end in a particle. Acts, scenes and directions are recognized by regular expressions (“N막”, “N장”, “S#N”, fully parenthesized lines, …).'));
add(B('**Output.** Character chips with counts (click to exclude) and a live preview; nothing is imported before the writer confirms. The demo yields Sujin 8, Clerk 5, Gyeongho 5 and 25 blocks (3 scenes, 4 directions, 18 lines).'));
add(B('**Proposed model.** Only when many lines remain unassigned, an LLM suggests speakers for those lines for the writer to review (FR-AI-03).'));

add(H2('5.2 Questions: asking what has not been decided'));
add(figure(FIG('notes-questions'), '“Ask me questions” in the setting notes: three questions for Scene 2, each with evidence links and an answer field.', 420));
add(B('**Raw data.** Script blocks and the empty fields of setting cards.'));
add(B('**Current processing.** Nine gap rules (Table 3).'));
add(tbl('The nine question rules. Examples are real outputs on the demo script.', ['Rule', 'Condition', 'Example question', 'Answer stored in'], [
  ['Weather', 'no weather/season word in the scene', 'Scene 2, the store outside the station — what is the weather and season outside?', 'scene card “weather”'],
  ['Goal', '≥ 3 lines, no “wants” fact', 'What does Sujin want? What stands in the way?', 'character card'],
  ['Relation', 'two characters exchange ≥ 2 times, relation unset', 'What are Sujin and Gyeongho to each other? Did they just meet?', 'both character cards'],
  ['Speech level', 'A answers B ≥ 2 times, speech level unset', 'What speech level does Sujin use with Gyeongho? (honorific / plain)', 'A’s card “speech:B”'],
  ['Names', '≥ 3 exchanges, neither ever says the other’s name', 'Do they know each other’s names?', 'both character cards'],
  ['One-off prop', 'a prop/place card appears in only one block', '“Suitcase” appears once in Scene 1. Will it return?', 'that card “purpose”'],
  ['Time', 'no time word in the scene title or directions', 'What time is it in this scene?', 'scene card “time”'],
  ['Exit', 'the character no longer appears before the last scene', 'The clerk does not appear after Scene 1. What happens to him?', 'character card “after”'],
  ['Gap', 'both neighbouring scenes have a time', 'What happened between Scene 1 (midnight) and Scene 2 (4 a.m.)?', 'later scene card'],
], [1.4, 3, 4.2, 2]));
add(P('*Choosing three.* When the writer asks, distance is measured from the scene with the caret: 0 for the same scene, *d* for a scene *d* scenes earlier and 2*d* for one *d* scenes later, so the part already written is asked about first. Questions are sorted by distance and then by the rule order of Table 3, and three of different kinds are picked first. A question’s id is derived from its rule and target (e.g. `weather:<scene id>`), so a dismissed question stays dismissed.'));
add(B('**Output.** Three questions with evidence links and an answer line. *Answer* stores a fact on the card, *Later* hides it this time, *Not needed* never asks again. On the demo the rules produce 17 questions; with the caret in Scene 2 the first three rows of Table 3 are shown.'));
add(B('**Proposed model.** Keep the gaps found by the rules, and let an LLM phrase each question for the scene (Section 5.6). The Answer/Later/Not-needed log is preference data on usefulness — the role human feedback plays in InstructGPT (Lecture 4) — and can train a ranker for the questions. Today only counts are stored.'));

add(H2('5.3 Setting cards: pulling the setting out of the script'));
add(B('**Raw data.** Scene titles, stage directions and dialogue.'));
add(B('**Current processing.** The part of a scene title that is not a time expression becomes a place candidate (“지하철 종착역 승강장”, terminal platform). Nouns before the Korean object marker (-을/-를) and before counters (“벤치 하나”, a bench) in directions become prop candidates; non-counts such as “하나씩” (one by one) are filtered out. Names that are already characters or cards are skipped. Once a card exists, every block mentioning its title or an alias is linked, grouped by scene (backlinks).'));
add(B('**Output.** Candidate chips — on the demo: terminal platform, bench, suitcase, stairs, station store, cup noodles. A chip becomes a card only when the writer clicks it, as in the import review step. Cards hold “key: value” facts and a memo.'));
add(B('**Proposed model.** LLM structured extraction with a fixed JSON schema, including facts stated in dialogue: from “CLERK: Half past five.” it would extract (first train, time, 5:30, evidence block). Results are still shown as candidates that the writer must accept.'));

add(H2('5.4 Conflict check: showing where the setting collides'));
add(figure(FIG('notes-conflicts'), 'Conflict check on the demo script after the writer answered one question and created a “first train” card: four conflicts grouped by type, each with evidence links and an “intended change” button.', 420));
add(B('**Raw data.** Facts on cards, dialogue sentences, times in scene titles.'));
add(B('**Current processing.** Four checks (Table 4).'));
add(tbl('The four conflict checks and their real outputs on the demo script.', ['Check', 'Method', 'Output on the demo'], [
  ['Speech level set vs. actual', 'Compare a card’s “speech:B” fact with the classified level of sentences addressed to B', 'Sujin → Gyeongho: set to honorific, but 3 plain sentences in Scene 2'],
  ['Deviation from usual speech', 'Surprisal below, with per-addressee distribution and back-off', 'Clerk “…get out, quick”: plain; usually formal, probability 13% (3.0 bits)'],
  ['Different clock times for one item', 'Normalize time expressions in blocks that mention a card (or in the line answering “what time…?”) and compare', '“First train”: Scene 1 5:30 / Scene 2 5:00'],
  ['Time running backwards', 'Within an act, map scene times onto a “stage day” starting at 06:00; skip if “the next day” etc. appears', 'Scene 3 (11 p.m.) comes before Scene 2 (4 a.m.)'],
], [2.2, 4, 4]));
add(P('The deviation and timeline conflicts appear from the script alone; the speech-setting and clock conflicts appear after the writer answers “honorific” and creates a “first train” card (the return loop at the bottom of Figure 2). The time parser understands expressions such as “다섯 시 삼십 분”, “새벽 5시 반”, “밤 열한 시” and “자정”, and does not treat durations (“세 시간 반”) or the word “clock” as times.'));
add(H3('Speech-level classification and surprisal (FR-AI-01)'));
add(P('Parenthetical directions and double-quoted quotations are removed, each line is split into sentences, and the sentence ending is mapped to one of three Korean speech levels:'));
add(B('**Formal (합쇼체):** -ㅂ니다, -ㅂ니까, -ㅂ시다, -시오.'));
add(B('**Polite (해요체):** -요, -죠, and the one-syllable “네/예”.'));
add(B('**Plain (반말):** common 해체/해라체 final syllables; -니/-나/-까/-가/-고 only with a question mark, and -게/-걸 only after a ㄹ final consonant, to avoid nouns and adverbs.'));
add(P('Other sentences (noun fragments, which are frequent in dialogue) are left unclassified. The surprisal of sentence *s* by character *c* with level ℓ is its self-information (Lecture 2):'));
add(EQ('surprisal(s) = −log₂ P(ℓ | c),     P(ℓ | c) = (n_c,ℓ − 1 + α) / (N_c − 1 + 3α),     α = 1'));
add(P('where *n*_c,ℓ is the number of *c*’s sentences at level ℓ and *N*_c the number of *c*’s classified sentences. **Leave-one-out** (the −1 terms) removes the scored sentence from the distribution, so a sentence is never judged by itself; **Laplace smoothing** (α = 1) keeps unseen levels from having probability zero. A sentence is flagged at ≥ 3 bits (P ≤ 1/8). With smoothing, at least five other sentences at one level are needed before anything can be flagged (1/(5+3) = 1/8), so characters with little evidence are never flagged.'));
add(P('**Per-addressee distribution with back-off (FR-CF-02).** People change speech level by addressee, so the conflict check uses P(ℓ | c, addressee). The addressee is estimated as the previous different speaker in the same scene, or the next one if none. If *c* has fewer than five other sentences to that addressee, the estimate **backs off** to *c*’s overall distribution P(ℓ | c).'));
add(P('**Speech-level drift per scene.** In the per-character view, each scene (or act) is compared with the rest of the play by KL divergence (Lectures 2 and 5):'));
add(EQ('D_KL(P_scene ‖ P_rest) = Σ_ℓ P_scene(ℓ) · log₂ ( P_scene(ℓ) / P_rest(ℓ) )'));
add(P('Both distributions are smoothed with α = 1; the divergence is computed only when the scene and the rest each have ≥ 3 classified sentences, and shown at ≥ 1 bit together with the level that rose most.'));
add(figurePair(FIG('voice-check'), FIG('voice-drift'), 'Speech-level check in the per-character view: an unusual sentence with its probability and surprisal (left) and a scene whose speech level drifted (right).', ['Unusual sentence', 'Drift per scene']));
add(B('**Output.** Conflicts grouped by type (speech setting → clock → timeline → usual speech), with evidence links; four per type are shown and the rest fold under “N more”; usual-speech conflicts are ordered by surprisal. “This change is intended” hides a conflict. Nothing in the script is changed.'));
add(B('**Proposed model.** (1) A **speech-level classifier**: a small Korean encoder (e.g. KLUE-RoBERTa) fine-tuned on *sentence + preceding line* to predict the level *and* the addressee. Its data would be built as in Section 6.3 — broad labels from rules and an LLM, a human-checked subset to fix the definition, then distillation into the small model. (2) **Semantic contradiction**: a Korean NLI model (e.g. one trained on KLUE-NLI) classifying (card fact, line) pairs as contradiction/neutral/entailment, with only uncertain pairs re-checked by an LLM. Clock normalization and the timeline check are exact computations and stay rule-based.'));

add(H2('5.5 Connection map'));
add(figure(FIG('notes-graph-acts'), 'Connection map of the two-act sample play: scenes fixed on the horizontal spine, characters above, places and props below.', 520));
add(B('**Raw data.** Scenes, speaking characters, place/prop cards, and the counts of lines, mentions and exchanges between them.'));
add(B('**Current processing.** Nodes and edges are laid out with a force-directed method written from scratch. Scenes are fixed on a horizontal spine in play order, with extra space between acts; characters are pulled to a band above the spine and cards to a band below. Edges act as springs with strength ∝ min(4, 1 + log₂ weight); all node pairs repel with inverse-square force, more strongly within a band so labels do not overlap. 320 iterations with cooling and a fixed random seed give the same picture for the same script. The demo produces 7 nodes (3 scenes, 3 characters, 1 card) and 11 edges.'));
add(B('**Output.** An SVG map. Hovering or focusing a node shows only what is connected; clicking goes to the scene (word view) or the card.'));
add(B('**Proposed model.** Today names are linked only when they appear verbatim. An LLM would propose alias and coreference links (“that man” → Gyeongho) for the writer to confirm as card aliases, and relation extraction would add edge types (family, rivalry, …). The layout algorithm stays.'));

add(H2('5.6 Where models run, and what the question prompt looks like'));
add(P('**Where.** Small models that only read the script (embeddings, the speech-level classifier, NLI) run in the browser, e.g. as ONNX models via transformers.js: the script never leaves the machine and there is no per-use cost. Only tasks that must write text (question phrasing, fact extraction) call an LLM API, on request, sending only the selected scene and related cards, which are shown to the writer before sending. Cost therefore scales with the writer’s requests, not with the script (Lecture 7).'));
add(P('**LLM question generation (RAG + few-shot, design).** An `llmQuestions` implementation is placed behind the `QuestionSource` boundary:'));
add(N('The rules find the gaps for the current scene and their evidence blocks (stage 1, unchanged).', 'num1'));
add(N('Cards and blocks are embedded; the cards and blocks closest to the current scene are retrieved (RAG, Lecture 4) so that the model does not invent setting outside the writer’s world.', 'num1'));
add(N('A prompt with few-shot examples of good questions (in-context learning, Lecture 4) is built:', 'num1'));
add(CODE([
  '[System] You are a playwriting teacher. Do not write dialogue; only ask questions.',
  'Do not invent facts that are not in the notes and lines below. Cite evidence block ids.',
  '',
  '[Examples of good questions — 3 few-shot examples]',
  '- gap: weather / scene: Scene 1, platform →',
  '  "Is it raining outside the platform? Sujin\'s wet suitcase could show it." (evidence: b3)',
  '- gap: relation / Sujin, Gyeongho → "Did they meet tonight for the first time?',
  '  Is there a moment when Gyeongho learns Sujin\'s name?" (evidence: b9, b11)',
  '',
  '[Retrieved cards] suitcase (prop): Scenes 1, 2 / first train (prop): time 5:30 ...',
  '[Current scene blocks] b17 Scene 2 — 4 a.m., store outside the station / b19 (...) / b20 GYEONGHO: ...',
  '[Gaps found by rules] weather:b17, relation:Sujin|Gyeongho',
  '',
  '[Output] JSON: [{ "text": question, "evidence": [block ids], "saveTo": {card, key} }] × 3',
]));
add(N('The output is validated against the JSON schema, evidence ids are checked to exist, and the questions are shown in the same question cards; the writer’s reactions go into the same feedback log.', 'num1'));
add(H2('5.7 Mapping to the course'));
add(tbl('How the course lectures appear in Makgan.', ['Lecture', 'In Makgan'], [
  ['L1 Hand-crafted features in machine learning', 'Speaker detection, card candidates, question rules, speech-level classification — each with the place a learned model would take'],
  ['L2 Information theory', 'Surprisal −log₂P, KL divergence per scene'],
  ['L4 RAG, in-context learning', 'LLM question generation: retrieval of cards and blocks + few-shot examples'],
  ['L4 InstructGPT (human feedback)', 'Answer / Later / Not needed and “intended change” as the writer’s preference data'],
  ['L7 Cost optimization', 'Rules and small in-browser models by default; an LLM only on request'],
], [3, 7]));

// 6 Results
add(H1('6. Results and Analysis'));
add(H2('6.1 Verification'));
add(tbl('Verification results.', ['Item', 'Result', 'How'], [
  ['Unit, differential and UI tests', '**149 passed** (9 files)', '`npm test`, 2026-12-16'],
  ['Differential test inputs', 'fixtures + 1,100 seeded random inputs', 'compared with the prototype’s original functions'],
  ['Mutation check', '**19 of 19** mutated core rules caught', 'recorded 2026-12-04'],
  ['Real browser', '**21/21 passed** (Chrome 159)', 'fresh build, `check:browser`, 2026-12-16'],
  ['Single-file build', '386 KB; works from file:// offline, incl. .docx import', 'part of the browser checks'],
], [3, 3.5, 3.5]));
add(P('The 21 browser checks cover speaker suggestion on Enter, ignoring Enter during IME composition (simulated via the Chrome DevTools Protocol), `name:` registration, persistence after reload, page turning in the book view, .docx and EUC-KR import, questions, the four conflicts, the connection map, evidence links and the absence of page errors. What was not verified is listed in Section 7.'));
add(H2('6.2 Behaviour on the demo script'));
add(P('The values in Figure 2 are the results: 30 lines of plain text were structured into 3 characters and 25 blocks, and the rules produced 17 questions, 6 card candidates, 2 conflicts (4 after the writer’s answer) and a 7-node map. The demo script was written by us to exercise the features, so this demonstrates that the system works as designed, not how well it performs in general. For that we used an external script.'));
add(H2('6.3 External script, The Seagull: how far the rule baseline goes'));
add(P('**Data.** A Korean performance translation of Chekhov’s *The Seagull* (trans. Seo Gi-su) was extracted from PDF using font and position (bold names, indented dialogue), skipping the footnotes after each act: 4 acts, 13 speakers, 664 speeches, 1,956 sentences. The translation is the translator’s work, so it is not in the repository and **no sentence of it is quoted in this report**; only aggregates are given. The evaluation uses the same `voice.ts` as the app.'));
add(P('**Accuracy.** 200 sentences were sampled with a fixed seed. Labels (formal / polite / plain / none) were assigned by Claude (an LLM) with context, under a **form-based** definition: the sentence ending decides; noun phrases, vocatives, interjections and fragments ending in “…” are *none*; complete clauses ending in a connective without -요 are *plain*. These are not human gold labels, so the author independently labelled the first 41 sentences of the same sample, without seeing the LLM labels, to measure agreement.'));
add(tbl('Rule-based speech-level classifier on The Seagull (n = 200, LLM labels).', ['Metric', 'Value'], [
  ['Precision (correct when a level is given)', '**96.6%** (144/149)'],
  ['Coverage (sentences with a level that receive one)', '**85.7%** (144/168)'],
  ['Exact agreement incl. “none”', '85.5% (171/200)'],
  ['Recall per level', 'formal 100% (7/7) · polite 94.3% · **plain 74.3%**'],
  ['Share of all 1,956 sentences classified', '75.2% (1,471)'],
], [6, 4]));
add(tbl('Confusion matrix (rows = label, columns = classifier).', ['', 'Formal', 'Polite', 'Plain', 'Not classified'], [
  ['Formal', '7', '0', '0', '0'], ['Polite', '0', '82', '0', '5'], ['Plain', '0', '0', '55', '19'], ['None', '0', '0', '5', '27'],
], [2, 1.5, 1.5, 1.5, 2], { align: [undefined, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER] }));
add(P('**Failure types.** The classifier never confused one level with another; every error is about *whether* to classify. The **5 false positives** are all fragments without a speech level (a single noun, a phrase trailing off) whose last syllable happens to match a plain ending. The **19 misses** are mostly plain endings missing from the rule list — contractions, exclamatives (-람, -다니), quotative -라지, and -나 without a question mark — plus some caused by the labelling rule (connective = plain). Adding endings would raise recall but also raise noun false positives: a rule that looks at one syllable cannot tell them apart, which is why a context-aware classifier is proposed.'));
add(P('**Agreement with a human.** On the 41 sentences, the author and the LLM agreed on 30 (73.2%, Cohen’s κ = 0.57, moderate). Scored against the author’s labels, precision is 70.6% (24/34) and coverage 88.9% (32/36). The disagreements reflect a different **definition** rather than mistakes: the LLM labels followed the form of the ending, while the author often judged by the relationship and context — for example a sentence ending in a plain form from a character who speaks politely, or the plain-style monologue of the play-within-the-play. Makgan measures form, so the main results use the LLM labels; but the gap shows that what a writer means by “speech level” includes relationship and context, which is why the stage-2 classifier should take the preceding line and the addressee as input.'));
add(tbl('Act-level speech drift with KL ≥ 1 bit (counts are formal / polite / plain).', ['Character · act', 'KL', 'This act', 'Other acts'], [
  ['Medvedenko · Act 4', '1.57 bits, toward plain', '3 / 8 / 19', '8 / 23 / 1'],
  ['Treplev · Act 3', '1.05 bits, toward plain', '0 / 0 / 48', '8 / 120 / 91'],
  ['Polina · Act 4', '1.03 bits, toward plain', '0 / 7 / 8', '0 / 38 / 2'],
], [3, 3, 2, 2]));
add(P('**Drift.** All three flagged drifts match events in the play: by Act 4, two years later, Medvedenko is married to Masha and speaks plainly to his wife; Act 3 is where Treplev openly clashes with his mother. This is qualitative evidence that per-act KL finds changes that need an explanation.'));
add(P('**Usual-speech flags and the addressee.** Using each character’s overall distribution, 48 sentences reached 3 bits; most were *normal* changes by addressee (plain to family, polite to others, formal to the audience). This observation is why the conflict check uses per-addressee distributions with back-off. Yet with per-addressee distributions on the same play, flags **rose to 68** (62 of them judged by the per-addressee distribution). The addressee estimate — “the previous different speaker in the scene” — is often wrong in many-character scenes, and splitting by addressee leaves few sentences per pair, which sharpens the distributions. An approximation that works for two-person scenes like the demo breaks down in a classical play with a large cast. **The main conclusion of this evaluation is that addressee estimation itself must become a model**, which is why the proposed classifier predicts the addressee as well.'));
add(P('**Summary.** The rule baseline is almost always right when it commits (precision 96.6%), but it misses many plain sentences (recall 74.3%) and cannot handle speech that changes by addressee. These are the targets for stage 2. The 200 LLM labels and the 41-sentence human check are also a pilot of how that model’s training and evaluation data would be built.'));
add(H2('6.4 Performance on a long script'));
add(P('With the whole of *The Seagull* (778 blocks) loaded, import took about 1 s, the book view about 1.2 s (152 pages) and the setting notes about 0.3 s, without freezing the page (measured 2026-12-16 in Chrome on the author’s PC). The sample play prints to the same 12 pages as on screen, at 152 × 225 mm.'));

// 7 Limitations & future
add(H1('7. Limitations and Future Work'));
add(H2('7.1 Limitations'));
add(B('**Rules.** Questions, candidates and conflicts depend on the words and format used in the script. Weather mentioned only metaphorically, or “that man” instead of a name, is missed; semantic contradictions (a dead character speaking) are not detected.'));
add(B('**Speech level.** Only sentence endings are used; archaic levels such as 하오체 are not supported. The addressee estimate is reliable only in two-person scenes (48 → 68 in Section 6.3). Soliloquies may be attributed to the previous speaker, and a greeting such as “감사합니다” (formal) can be flagged as unusual.'));
add(B('**Evaluation.** Accuracy is measured against LLM labels, with only 41 human-checked sentences (κ = 0.57). Whether questions actually help writers was not measured with users; the feedback log stores counts only.'));
add(B('**Not verified.** Typing with a real Korean IME by a person (IME handling was verified only by CDP simulation), macOS ⌥ shortcuts, Safari and Firefox. The 60-minute one-act limit and 250 characters per minute are defaults without empirical basis.'));
add(B('**Scope.** No multiple scripts, no .docx/.hwpx export, no collaboration; storage is a single localStorage entry.'));
add(H2('7.2 Future work'));
add(N('**Stage-2 models where the rules fail first.** Build the speech-level classifier (with addressee) using the pipeline of Section 6.3 — rules + LLM labels → human check → distillation — and compare it with the rule baseline on the same sample.', 'num2'));
add(N('**LLM question generation** (Section 5.6) and a **ranker trained on the feedback log**; a user study measuring whether writers resume writing after asking.', 'num2'));
add(N('**“Ask me” as a small agent.** Let an LLM choose tools such as `find gaps`, `search cards`, `list conflicts` and `read scene` to gather evidence before asking — with no write access, so the AI still never writes dialogue.', 'num2'));
add(N('Product work: .docx/.hwpx export, multiple scripts and named snapshots (IndexedDB), and checks with a real Korean IME, macOS, Safari and Firefox.', 'num2'));

// 8 Gen AI
add(H1('8. Use of Generative AI'));
add(P('The code, tests, documents and figures of this project were produced with **Claude Code** (Anthropic’s coding agent). The 200 speech-level labels in Section 6.3 were also assigned by Claude, as stated there. Product direction and design decisions were made by the author; the main ones recorded in the progress log (`docs/progress.md`) are:'));
add(B('**Direction toward setting notes (2026-12-14).** The author pointed out that an ending-only voice check looked like an add-on unrelated to the core pain points, and decided that the AI should ask questions based on what has been written, organize the setting as linked notes, and show where it collides — instead of writing dialogue. The voice check was absorbed as one kind of conflict.'));
add(B('**An MVP whose model slots are filled by rules, with the models as a proposal (2026-12-14),** so that the grader can use every feature without an API key.'));
add(B('**Design (2026-12-15):** keep the “manuscript on a dark stage” concept and refine it, centered on the setting notes.'));
add(B('**Book view replacing the manuscript-paper view; Pretendard for the controls (2026-12-15).**'));
add(B('**Longer sample play (2026-12-15):** extended to two acts and four scenes so the book view exceeds ten pages; this exposed and fixed a bug where quoted lines of a play-within-the-play were counted as the speaker’s own speech level.'));
add(B('**Act labels on the connection map (2026-12-15)** after the author noticed scenes of different acts could not be told apart.'));
add(B('**Report stage (2026-12-17):** fixing the form-based label definition, labelling 41 sentences by hand, and choosing the data-centered Figure 2 out of three figure drafts (structure diagram, writer journey, data fan-out).'));

// References
add(H1('References'));
add(B('Sogang University, Data & AI lecture notes: L1 (hand-crafted features), L2 (information theory), L4 (RAG, in-context learning, InstructGPT), L5 (KL divergence), L7 (cost optimization).'));
add(B('Anton Chekhov, *The Seagull* (갈매기), Korean performance translation by Seo Gi-su (PDF). Used for evaluation only; not quoted.'));
add(B('Makgan product proposal `docs/proposal.txt` (reference for FR numbers) and design notes `docs/design-notes.md`.'));
add(B('Libraries: TypeScript, Vite, Vitest, jsdom, Playwright (core), mammoth.js. Fonts: Noto Serif KR, Pretendard.'));

// Appendix
add(H1('Appendix A. Screens'));
add(figurePair(FIG('role-view'), FIG('import-docx'), 'Per-character view with cue lines (left) and the .docx import review step with detected characters (right).', ['Per-character view', '.docx import review'], 235));
add(figurePair(FIG('notes-cards'), FIG('book-turning'), 'Setting cards with facts and backlinks (left) and a page turn in the book view (right).', ['Setting cards', 'Book view, page turn'], 235));
add(H1('Appendix B. Functional requirements'));
add(tbl('Status of the functional requirements of the proposal.', ['Area', 'Requirements', 'Status'], [
  ['Block editor, speaker input, block operations, structure', 'FR-ED-01–07, FR-SP-01–05, FR-BO-01–09, FR-ST-01–02', 'Implemented'],
  ['Characters', 'FR-CH-01–04', 'Implemented (character notes FR-CH-05 replaced by setting cards)'],
  ['Length', 'FR-LN-01–06', 'Implemented (A4 page estimate FR-LN-07 not built)'],
  ['Views', 'FR-VW-01–04', 'Implemented (FR-VW-02 replaced by the book view)'],
  ['Per-character view', 'FR-RV-01–07', 'Implemented'],
  ['Import', 'FR-IM-01–08', 'Implemented'],
  ['Export', 'FR-EX-01–02', 'Implemented (file export FR-EX-03 not built)'],
  ['AI assistance', 'FR-AI-01', 'v1 (statistical) implemented; v2 (model) proposed'],
  ['Setting notes, questions, conflicts', 'FR-NT-01–04, FR-QS-01–03, FR-CF-01–05', 'Implemented (rules); model versions proposed'],
], [3.5, 4, 3.5]));

// ═════════════════════════ DOCUMENT ═════════════════════════
const numbered = (ref) => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 300 } } } }] });
const doc = new Document({
  creator: 'Chanwoo Kim', title: 'Makgan — Technical Report', description: 'Data & AI individual project report',
  styles: {
    default: { document: { run: { font: FONT, size: 21, color: INK } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: { ascii: 'Georgia', hAnsi: 'Georgia', eastAsia: 'Malgun Gothic' }, size: 30, bold: true, color: PLUM },
        paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 24, bold: true, color: PLUM },
        paragraph: { spacing: { before: 220, after: 80 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 21, bold: true, italics: true, color: INK },
        paragraph: { spacing: { before: 160, after: 60 }, keepNext: true, keepLines: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } },
      { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 260 } } } }] },
    numbered('num'), numbered('num1'), numbered('num2'),
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1300, left: 1440, right: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Makgan — Technical Report · ', size: 16, color: MUTE }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTE })] })] }) },
    children: C,
  }],
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log('wrote', OUT, buf.length, 'bytes'); });
