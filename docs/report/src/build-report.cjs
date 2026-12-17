// Builds docs/report/makgan-report.docx (English technical report).
// Usage: DOCX_LIB=<path to node_modules/docx> node docs/report/src/build-report.cjs
// Content source: docs/report/draft-ko.md (Korean draft, reviewed by the author). Numbers re-run 2026-12-16/17.
const path = require('path');
const fs = require('fs');
const D = require(process.env.DOCX_LIB || 'docx');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  AlignmentType, HeadingLevel, LevelFormat, ShadingType, Footer, PageNumber, TableOfContents, PageBreak, TableLayoutType,
} = D;

const ROOT = path.resolve(__dirname, '..', '..', '..');
const R = (...p) => path.join(ROOT, ...p);
const OUT = R('docs', 'report', 'makgan-report.docx');

const FONT = { ascii: 'Calibri', hAnsi: 'Calibri', eastAsia: 'Pretendard', cs: 'Calibri' };
const MONO = { ascii: 'Consolas', hAnsi: 'Consolas', eastAsia: 'Pretendard' };
const INK = '231C27', PLUM = '2A1F2D', MUTE = '6F6873', ACCENT = 'B8213A';
const W = 9026; // A4 width 11906 − 2 × 1440 margins (DXA)

// ── inline markup: **bold**, *italic*, `code` ──
function runs(text, base = {}) {
  base = { font: FONT, ...base }; // explicit per-run font: Word ignores the document-default East Asian font
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ ...base, text: t.slice(2, -2), bold: true }));
    else if (t.startsWith('`')) out.push(new TextRun({ text: t.slice(1, -1).replace(/([,\[{])/g, '$1\u200B'), font: MONO, size: (base.size || 22) - 2, ...base, font: MONO }));
    else out.push(new TextRun({ ...base, text: t.slice(1, -1), italics: true }));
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
const EQ = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 120 }, children: [new TextRun({ text: t, font: { ascii: 'Cambria Math', hAnsi: 'Cambria Math', eastAsia: 'Pretendard' }, size: 23, italics: false })] });
const CODE = (lines) => lines.map((l, i) => new Paragraph({
  shading: { type: ShadingType.CLEAR, fill: 'F4F1F5', color: 'auto' },
  spacing: { before: i === 0 ? 80 : 0, after: i === lines.length - 1 ? 140 : 0, line: 240 },
  indent: { left: 120, right: 120 },
  children: [new TextRun({ text: l || ' ', font: MONO, size: 18, color: '3A3440' })],
}));

let figNo = 0, tabNo = 0;
function caption(text, kind = 'Figure') {
  const n = kind === 'Figure' ? ++figNo : ++tabNo;
  return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 200 }, keepLines: true,
    children: [new TextRun({ text: `${kind} ${n}. `, bold: true, size: 19, color: INK }), ...runs(text, { size: 19, color: MUTE })] });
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
      children: runs(line, { size: opt.size || 20, bold: header || undefined }) })),
  })) });
  return [new Table({ layout: TableLayoutType.FIXED, width: { size: W, type: WidthType.DXA }, columnWidths: ws, rows: [mk(head, true), ...rows.map((r) => mk(r, false))] }),
    ...(opt.caption ? [caption(opt.caption, 'Table')] : [new Paragraph({ spacing: { after: 40 }, children: [] })])];
}
const tableCaptionAbove = (t) => new Paragraph({ keepNext: true, spacing: { before: 120, after: 60 }, children: [new TextRun({ text: `Table ${++tabNo}. `, bold: true, size: 19 }), ...runs(t, { size: 19, color: MUTE })] });
function tbl(captionText, head, rows, widths, opt = {}) {
  return [tableCaptionAbove(captionText), ...table(head, rows, widths, opt)];
}

function spec(captionText, rows) {
  const ws = [1450, W - 1450];
  const r = (k, v) => new TableRow({ cantSplit: true, children: [
    new TableCell({ width: { size: ws[0], type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: 'F6F1EA', color: 'auto' }, margins: { top: 50, bottom: 50, left: 90, right: 90 }, borders: { top: thin, bottom: thin, left: thin, right: thin },
      children: [new Paragraph({ spacing: { after: 0, line: 252 }, children: runs(k, { size: 20, bold: true }) })] }),
    new TableCell({ width: { size: ws[1], type: WidthType.DXA }, margins: { top: 50, bottom: 50, left: 90, right: 90 }, borders: { top: thin, bottom: thin, left: thin, right: thin },
      children: [new Paragraph({ spacing: { after: 0, line: 252 }, children: runs(v, { size: 20 }) })] }),
  ] });
  return [tableCaptionAbove(captionText), new Table({ layout: TableLayoutType.FIXED, width: { size: W, type: WidthType.DXA }, columnWidths: ws, rows: rows.map(([k, v]) => r(k, v)) }), new Paragraph({ spacing: { after: 40 }, children: [] })];
}
const FIG = (n) => R('docs', 'report', 'figures', 'crops', n + '.png');

// ═════════════════════════ CONTENT ═════════════════════════
const C = [];
const add = (...xs) => xs.flat().forEach((x) => C.push(x));

// Title block
add(
  new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 0, after: 80 }, children: [new TextRun({ text: 'Makgan', font: { ascii: 'Georgia', hAnsi: 'Georgia', eastAsia: 'Pretendard' }, size: 52, bold: true, color: PLUM }), new TextRun({ text: '  막간', font: FONT, size: 36, color: MUTE })] }),
  new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: 'A block-based editor for Korean stage plays that helps the writer with setting notes, questions and conflict checks', size: 28, color: INK })] }),
  new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: 'Technical report · Data & AI (Fall 2026), Sogang University · Individual project', size: 19, color: MUTE })] }),
  new Paragraph({ spacing: { after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'C9C2CC', space: 8 } }, children: [new TextRun({ text: 'Chanwoo Kim · December 17, 2026', size: 19, color: MUTE })] }),
);

// 1 Abstract
add(H1('1. Abstract'));
add(P('Writing a play in a word processor breaks the alignment of names and dialogue, makes the writer retype each name, and gives no help when the writer is stuck on something undecided or when a time or speech level set early is contradicted later. **Makgan** is a web editor in which a play is written as *speaker + dialogue* blocks, which removes the formatting work and turns the script into structured data. On that data Makgan offers **setting notes**: it asks about what has not been decided, keeps the setting in cards and a connection map, and shows where the setting contradicts itself, always with the evidence lines; the AI never writes dialogue. The MVP shows, in working form, what the product looks like once AI models are in place: rules and statistics with the same inputs and outputs fill the places where models go, and a model is proposed for each. It passes 149 tests and 21 checks in Chrome. On an unseen script, a Korean translation of Chekhov’s *The Seagull*, every feature runs end to end: 81% of card candidates are real props or places, but a large cast produces many questions and wrong candidates can lead to false conflict reports; against LLM labels the speech-level rules reach 96.6% precision (70.6% against 41 sentences labelled by the author) and miss a quarter of plain speech. The proposed models are meant to address these limits.'));

// 2 Problem
add(H1('2. Problem Definition'));
add(H2('2.1 Six pain points'));
add(P('The difficulties of writing a play fall into two groups: **formatting** problems (P1–P4) and **content** problems (P5–P6).'));
add(tbl('The six pain points addressed by Makgan.', ['', 'Pain point', 'What writers do today'], [
  ['Format', 'P1. Splitting a paragraph per character breaks name–dialogue alignment', 'Fix hanging indents and tab stops by hand'],
  ['Format', 'P2. Character names are retyped for every line', '100 exchanges = 100 names; typos (“Sujin”/“Sujan”) slip in silently'],
  ['Format', 'P3. Length (one-act, mid-length, full-length) is hard to judge', 'Competitions count running time or manuscript sheets; word processors count characters'],
  ['Format', 'P4. Role sheets are hard to extract; old scripts cannot be structured', 'Copy each actor’s lines and cue lines by hand'],
  ['Content', 'P5. The writer gets stuck', 'Often because something is still undecided: the weather of a scene, what a character wants, what two people are to each other'],
  ['Content', 'P6. The setting contradicts itself', 'A first-train time in Scene 1 differs in Scene 3; two characters using honorifics switch to plain speech without reason. In a long script this is hard to keep in mind'],
], [1, 4, 5]));
add(H2('2.2 Target users'));
add(B('**Solo playwrights** (aspiring or amateur) writing original plays for competitions: fast drafting, clean format, length checks.'));
add(B('**University and amateur theatre members** adapting existing scripts and preparing role sheets.'));
add(B('**Playwriting students** who need to see act/scene structure and the balance of dialogue among characters.'));
add(P('Film/TV screenwriters and real-time co-writing teams are out of scope.'));
add(H2('2.3 Why existing screenwriting tools do not fit Korean plays'));
add(P('We reviewed Final Draft, WriterDuet, Fade In, Arc Studio, Celtx, Fountain-based tools and the Google Docs add-on “시나리오의 거장”. Most default to the Hollywood screenplay format — centered uppercase names, INT./EXT. sluglines, Courier — and treat stage plays as a secondary template. Korean plays are usually written in the **tab style** (name on the left, dialogue on the right) and their length is judged in **200-character manuscript sheets** (원고지) or running time.'));
add(P('Figure 1 shows the same lines of “막차” in the three formats. Written tab-style in a word processor, wrapped lines break the alignment, and because the format is appearance rather than data, role sheets and length cannot be computed.'));
add(figure(R('docs', 'report', 'figures', 'formats-en.png'), 'The same lines of “막차” (The Last Train) in three formats.', 560));
add(P('Other tools keep the setting: card- or wiki-style setting and world-building notes (including linked-note tools such as Obsidian) collect it well, but separately from the script, so the writer links the two by hand; AI writing tools help a stuck writer by continuing the text. Table 2 compares these categories, and Figure 2 with Table 3 shows official screens of three such tools. Makgan aims to be a tool that **treats the script as data, links the setting notes to it automatically, and asks questions instead of writing when the writer is stuck**.'));
add(tbl('Tool categories compared (● built in · ◐ partial, template or manual · ○ mostly absent). General tendencies of each category, not a complete account of any single product.', ['Category (examples)', 'Korean play format', 'Script as data', 'Setting kept separately', 'Setting linked to script automatically', 'When the writer is stuck'], [
  ['Word processors (MS Word, Hangul, Google Docs)', '◐', '○', '○', '○', 'no help'],
  ['Screenwriting tools (Final Draft, WriterDuet, Fade In, Celtx)', '◐', '●', '◐', '○', 'outline boards, index cards'],
  ['Setting and world-building notes (card or wiki notes, Obsidian)', '○', '○', '●', '◐', 'the writer organizes by hand'],
  ['AI writing tools (generate prose or dialogue)', '○', '○', '◐', '◐', 'the AI continues the text'],
  ['**Makgan**', '●', '●', '●', '●', 'the AI asks questions and shows conflicts'],
], [3.2, 1.3, 1.2, 1.4, 1.6, 2.3], { align: [undefined, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, undefined] }));
add(figure(R('docs', 'report', 'figures', 'competitors-en.png'), 'Official screens of existing tools. Images © each company, from finaldraft.com, obsidian.md/help and docs.sudowrite.com (accessed 2026-12-17), shown for comparison only.', 400));
add(tbl('What the screens in Figure 2 show, and how Makgan differs.', ['Tool · screen', 'What it shows', 'How Makgan differs'], [
  ['Final Draft · editor', 'Hollywood screenplay format (centered names, INT./EXT.) with an act outline bar', 'The script is structured, but the default format is Hollywood-style; Korean tab style and manuscript-sheet length are not the default'],
  ['Final Draft · Beat Board', 'Scene and beat cards arranged by act', 'Cards plan the structure; settings on them (times, speech levels) are not checked against the dialogue'],
  ['Obsidian · graph view', 'Notes as dots, links as lines — the idea behind Makgan’s connection map', 'Notes and links are made by hand and are not tied to lines in a script'],
  ['Sudowrite · Story Bible', 'Genre, style, characters and worldbuilding kept next to AI writing actions', 'The setting is material for the AI to write; in Makgan it is material for questions and checks'],
], [2.2, 3.6, 4.2]));

// 3 Approach
add(H1('3. Approach'));
add(H2('3.1 A structured script is data'));
add(P('If the script is stored as a list of blocks rather than paragraphs, every layout on screen (word view, book view, per-character view) is just a rendering of that data — and the same data becomes input for analysis. “Does this scene mention the weather?”, “How often do these two people talk?”, “What speech level does this character usually use?” are hard to answer from paragraphs but easy to count from blocks. The structure built for the formatting problems (P1–P4) can also be used for the content problems (P5–P6).'));
add(H2('3.2 Principle: the AI asks, organizes and shows — it never writes dialogue'));
add(B('**No dialogue generation.** Only the writer edits the script.'));
add(B('**On request only.** Questions appear when the writer presses “Ask me questions”; nothing interrupts writing.'));
add(B('**Evidence for every output.** Each question and conflict links to the blocks it came from.'));
add(B('**The writer decides.** Only what the writer chooses (an answer, an accepted card, “this change is intended”) is stored in the setting notes.'));
add(P('Because of these principles Makgan is not an agent that plans its own steps but a **human-in-the-loop workflow**.'));
add(H2('3.3 The goal of the MVP: build the shape the models will fit into'));
add(P('The goal of this MVP is to show, **in working form**, what the product looks like once AI models are in place. That shape has three parts: what goes in (script blocks, setting cards), what comes back to the writer (questions, card candidates, conflicts and a map, each with evidence blocks), and how the writer’s choices become data again. The four setting-note features implement this shape end to end.'));
add(P('The places where models go are separated by component boundaries (e.g. `QuestionSource`). Today they are filled by **rules and statistics with the same inputs and outputs**. These rules also serve as the **baseline** a model must beat (Section 6.3), the **default** that always works offline, and the collector of the writer’s choices as **training data**. Models enter where the rules fail first (the “proposed model” of each subsection in Section 5).'));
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
add(B('**Word view (editing).** Each line is a two-column block (name, dialogue). On Enter the next speaker is suggested by alternation (the other person in an exchange, the same one in a monologue); typing `name:` at the start of a line assigns or registers a character. Enter, Tab and shortcuts are ignored while the Korean IME is composing.'));
add(B('**Book view.** The script as an open two-page spread in the Korean *shin-guk* book format, turned page by page and printed one page per sheet. Pagination uses the **measured rendered height** of each block, not a character-count estimate.'));
add(B('**Per-character view** collects one character’s lines with their cue lines and copies a role sheet; the **setting notes** are described in Section 5.'));
add(P('A length panel shows character count, 200-character manuscript sheets from the actual layout, running time and a one-act/full-length badge.'));
add(H2('4.4 Implementation notes'));
add(B('**Import (structuring).** Pasted text, .txt (UTF-8, falling back to EUC-KR) and .docx become blocks. Speakers are detected with hand-crafted features (Lecture 1): occurrences of the line-initial token, *strong* separators such as colons and tabs, stop words (“조명” lighting, “암전” blackout, …) and trailing particles; acts, scenes and directions are matched by regular expressions. The writer confirms the detected characters before importing. The 30-line demo yields Sujin 8, Clerk 5, Gyeongho 5 and 25 blocks.'));
add(B('**Differential tests.** The prototype’s original functions were run against the TypeScript port on fixtures and 1,100 seeded random inputs; mutating 19 core rules made the tests fail in all 19 cases (2026-12-04).'));
add(B('**Single-file build.** JS, CSS and the .docx decoder are inlined into one 386 KB HTML file that works by double-click (file://) without internet, verified in Chrome.'));

// 5 Setting notes
add(H1('5. Setting Notes'));
add(P('The main feature of Makgan is the **setting notes**: the setting the writer would otherwise have to keep track of separately — the time and weather of each scene, places and props, what each character wants, how two people relate and speak to each other — **organized and linked to the script**. The writer and Makgan fill the notes together. Makgan asks about what is missing (questions), finds candidates in the script (cards), shows where notes and script disagree (conflict check) and draws the whole (connection map); the writer answers, chooses and edits.'));
add(figure(R('docs', 'report', 'figures', 'fanout-en.png'), 'One file, the demo script `demo/makcha-demo.txt`, processed by the four features of the setting notes. Every value shown is real output of the code on this file; lines are translated from Korean, with the original speech level in parentheses.', 560));
add(P('The four features **share the same cards**. An answer becomes a fact on a card, that fact becomes the reference for the conflict check, and the card becomes a node of the map. Figure 4 follows one file, the 30-line demo script `demo/makcha-demo.txt`, through this process with real outputs.'));
add(P('Each subsection below first describes **what is implemented now** (rules and statistics) and then gives a **specification of the model** that would take its place. The output of every specification has the same shape as an existing type in the code (`Fact`, `Question`, `Conflict`), so swapping in a model changes neither the screens nor the storage. If a model is unavailable or fails, today’s rules are used, so every feature keeps working.'));

add(H2('5.1 Setting cards'));
add(P('**Now.** Cards are of five kinds (character, scene, place, prop, other) and hold a title, aliases, facts (“key: value”) and a memo. Character cards are tied to the script’s characters and scene cards to scene blocks. Every block that mentions a card’s title or alias is linked, grouped by scene (backlinks). Candidates are found by rules: the part of a scene title that is not a time becomes a place, and nouns before the Korean object marker or a counter in stage directions (“벤치 하나”, a bench) become props. The demo yields six: terminal platform, bench, suitcase, stairs, station store, cup noodles; a candidate becomes a card only when the writer clicks it. **Limit:** facts stated in dialogue (“Half past five.”) never reach a card unless the writer types them.'));
add(spec('Proposed model — fact extraction.', [
  ['Input', 'One scene’s blocks and the existing cards, e.g. `{"scene":"Scene 1 — around midnight, terminal platform", "blocks":[{"id":"b6","speaker":"Clerk","text":"Half past five."}, …], "cards":[{"id":"prop:first train","facts":[]}]}`'],
  ['Model', '**Claude API** (`claude-opus-5-5`) with structured output, which answers only in the given JSON schema. Facts in dialogue require understanding sentences, every writer’s world is different so there is no training data in advance, and it runs only on request — so an LLM used without training fits'],
  ['Prompt', '“Extract only facts stated in the script; do not guess; every fact needs an evidence block id” + two examples + the output schema'],
  ['Output', '`[{"card":"first train","kind":"prop","key":"time","value":"5:30","evidence":["b6"],"confidence":0.9}]` → stored as the existing `Fact {key, value, from}` once accepted'],
  ['On screen', '“Fact candidates” next to today’s card candidates; the evidence line links to the word view; nothing is stored until the writer accepts'],
  ['Evaluation', 'Precision and recall against facts listed by a person, and the share of correct evidence ids'],
]));

add(H2('5.2 Questions'));
add(figure(FIG('notes-questions'), '“Ask me questions” with the caret in Scene 2: the first of three questions, with its evidence links and answer line.', 420));
add(P('**Now.** Nine gap rules find what the cards and script are missing (Table 6). On request, distance is measured from the scene with the caret (0 for the same scene, *d* for *d* scenes earlier, 2*d* for *d* scenes later); the closest questions are taken first, ties by the rule order of Table 6, three of different kinds. *Answer* stores a fact on a card, *Later* hides it this time, *Not needed* never asks again. On the demo the rules make 17 questions; with the caret in Scene 2 the first three rows of Table 6 are shown. **Limit:** the wording is fixed and cannot use the scene’s context (a wet suitcase, why someone waits for the first train).'));
add(tbl('The nine question rules. Examples are real outputs on the demo script.', ['Rule', 'Condition', 'Example question', 'Answer stored in'], [
  ['Weather', 'no weather/season word in the scene', 'Scene 2, the store outside the station — what is the weather and season outside?', 'scene card “weather”'],
  ['Goal', '≥ 3 lines, no “wants” fact', 'What does Sujin want? What stands in the way?', 'character card'],
  ['Relation', '≥ 2 exchanges, relation unset', 'What are Sujin and Gyeongho to each other?', 'both character cards'],
  ['Speech level', 'A answers B ≥ 2 times, unset', 'What speech level does Sujin use with Gyeongho?', 'A’s card “speech:B”'],
  ['Names', '≥ 3 exchanges, names never said', 'Do they know each other’s names?', 'both character cards'],
  ['One-off prop', 'a card appears in one block only', '“Suitcase” appears only once. Will it return?', 'that card “purpose”'],
  ['Time', 'no time word in title or directions', 'What time is it in this scene?', 'scene card “time”'],
  ['Exit', 'no longer appears before the last scene', 'The clerk does not appear after Scene 1. What happens to him?', 'character card “after”'],
  ['Gap', 'both neighbouring scenes have a time', 'What happened between Scene 1 (midnight) and Scene 2 (4 a.m.)?', 'later scene card'],
], [1.4, 3, 4.2, 2]));
add(spec('Proposed model — question generation (RAG + few-shot) and ranking.', [
  ['Input', 'The gaps found by the rules (the existing `Question`: id, rule, cardId, key, evidence), the current scene’s blocks, retrieved cards and blocks'],
  ['Pre-processing', 'Cards and blocks are embedded in advance (multilingual embedding model, in the browser); the 5 most similar to the current scene by cosine similarity are retrieved (RAG, Lecture 4)'],
  ['Model', 'Retrieval: **`intfloat/multilingual-e5-small`** (multilingual sentence embeddings incl. Korean; browser ONNX build `Xenova/multilingual-e5-small`). Wording: **Claude API** (`claude-opus-5-5`). Ranking: a hand-written **logistic regression** (TypeScript, no library, about ten features)'],
  ['Prompt', 'Section 5.5: system rules (“ask, do not write dialogue”, “do not invent facts outside the notes and script”) + three examples of good questions (few-shot, Lecture 4) + retrieved context + the gaps'],
  ['Output', 'The same shape as the existing `Question`: id, cardId, key and evidence **stay as the rules set them, only the text is written by the LLM**, so “Not needed” and answer storage keep working unchanged'],
  ['Ranking', 'Once Answer/Later/Not-needed records accumulate, a logistic regression on features such as rule type, scene distance and the character’s line count predicts the probability of an answer and orders the questions (human preference data as in InstructGPT, Lecture 4; feature-based classification, Lecture 1)'],
  ['Evaluation', 'Alternate rule wording and LLM wording for the same gaps; compare answer and not-needed rates'],
]));

add(H2('5.3 Conflict check'));
add(figure(FIG('notes-conflicts'), 'Conflict check after the writer answered one question and created a “first train” card: the first two of four conflict groups, each with evidence links and an “intended change” button.', 420));
add(P('**Now.** Four checks (Table 8). The deviation and timeline conflicts come from the script alone; the speech-setting and clock conflicts appear after the writer answers “honorific” and creates a “first train” card — the more the notes are filled, the more can be checked (the return loop at the bottom of Figure 4). Conflicts are grouped by type and can be hidden as an intended change; the script is never edited.'));
add(tbl('The four conflict checks and their real outputs on the demo script.', ['Check', 'Method', 'Output on the demo'], [
  ['Speech level set vs. actual', 'Compare a card’s “speech:B” with the classified level of sentences addressed to B', 'Sujin → Gyeongho: set to honorific, but 3 plain sentences in Scene 2'],
  ['Deviation from usual speech', 'Surprisal below, per-addressee with back-off', 'Clerk “…get out, quick”: usually formal, probability 13% (3.0 bits)'],
  ['Different times for one item', 'Normalize time expressions in blocks that mention a card (or the line answering “what time…?”)', '“First train”: Scene 1 5:30 / Scene 2 5:00'],
  ['Time running backwards', 'Within an act, map scene times onto a stage day starting at 06:00; skip if “the next day” etc. appears', 'Scene 3 (11 p.m.) comes before Scene 2 (4 a.m.)'],
], [2.2, 4, 4]));
add(P('**Speech level and surprisal (FR-AI-01).** After removing parenthetical directions and quotations, each sentence ending is mapped to formal (합쇼체: -ㅂ니다, -ㅂ니까, -ㅂ시다, -시오), polite (해요체: -요, -죠, “네/예”) or plain (반말: common 해체/해라체 endings; -니/-나/-까/-가/-고 only with a question mark, -게/-걸 only after a ㄹ final consonant); other fragments are left unclassified. The surprisal of sentence *s* by character *c* with level ℓ is its self-information (Lecture 2):'));
add(EQ('surprisal(s) = −log₂ P(ℓ | c),     P(ℓ | c) = (n_c,ℓ − 1 + α) / (N_c − 1 + 3α),     α = 1'));
add(P('**Leave-one-out** (the −1 terms) keeps a sentence from judging itself and **Laplace smoothing** keeps unseen levels above zero. A sentence is flagged at ≥ 3 bits (P ≤ 1/8), which needs at least five other sentences at one level. The conflict check uses P(ℓ | c, addressee), with the addressee estimated as the previous different speaker in the scene, and **backs off** to P(ℓ | c) when fewer than five sentences to that addressee exist (FR-CF-02). The per-character view compares each scene with the rest by KL divergence (Lectures 2 and 5) and marks scenes at ≥ 1 bit (both sides ≥ 3 sentences):'));
add(EQ('D_KL(P_scene ‖ P_rest) = Σ_ℓ P_scene(ℓ) · log₂ ( P_scene(ℓ) / P_rest(ℓ) )'));
add(P('**Limit.** Looking at one ending syllable misses plain sentences (recall 74.3% in Section 6.3), the addressee estimate fails in many-character scenes (48 → 68 flags in Section 6.3), and semantic contradictions are caught only when a time expression is present.'));
add(spec('Proposed model — speech-level classifier.', [
  ['Input', 'The sentence, the previous sentence of the same line, the preceding line with its speaker, and the cast of the scene, e.g. `{"sentence":"Shutters down, get out, quick.","prev":{"speaker":"Clerk","text":"You both need to leave."},"cast":["Sujin","Clerk","Gyeongho"]}`'],
  ['Model', '**`klue/roberta-base`** or **`beomi/KcELECTRA-base`** (both Korean pretrained encoders; compared on the same sample, Table 12) fine-tuned with Hugging Face Transformers, with two heads: speech level (formal/polite/plain/none) and addressee (a cast member, soliloquy, audience). Its tokenizer must be loaded as `BertTokenizer`. Exported to ONNX and quantized to 8 bits to run in the browser'],
  ['Training data', 'Section 6.3’s procedure, scaled up: thousands of sentences labelled by the rules and an LLM, a human-labelled subset to fix the definition, then distillation into the small model; public-domain plays and scripts whose writers consent'],
  ['Output', '`{"level":"plain","p":0.94,"addressee":"Sujin","pAddr":0.71}` → fed into the same surprisal formula; only the estimates of ℓ and the addressee change, the statistics stay'],
  ['On screen', 'The same conflict list; when the addressee is uncertain (pAddr < 0.5) the check backs off to the character’s overall distribution'],
  ['Evaluation', 'On the Section 6.3 sample: precision, coverage, plain recall, addressee accuracy, and the number of usual-speech flags on *The Seagull* (48/68 today)'],
]));
add(spec('Proposed model — semantic contradiction (NLI).', [
  ['Input', '(premise = a fact on a card, hypothesis = a line mentioning that card), e.g. (“first train: time 5:30”, “First train’s at five, so an hour left.”)'],
  ['Pre-processing', 'Only blocks that mention the card’s title or an alias are paired, reusing today’s backlinks'],
  ['Model', 'The same **`klue/roberta-base`** fine-tuned on the public **KLUE NLI** dataset (premise, hypothesis, entailment/neutral/contradiction) and run in the browser; only uncertain pairs are re-checked with the **Claude API**'],
  ['Output', '`{"label":"contradiction","p":0.88}` → p ≥ 0.8 becomes the existing `Conflict` (title, detail, evidence)'],
  ['Evaluation', 'Precision and recall on scripts with planted contradictions, like the demo script'],
]));

add(H2('5.4 Connection map'));
add(figure(FIG('notes-graph-acts'), 'Connection map of the two-act sample play: scenes on the horizontal spine, characters above, places and props below.', 500));
add(P('**Now.** Scenes, speaking characters and place/prop cards are nodes; line counts, mentions and exchanges are edges. Scenes are fixed on a horizontal spine in play order (wider gaps between acts); characters are pulled to a band above and cards to a band below. Edges are springs with strength ∝ min(4, 1 + log₂ weight), node pairs repel with inverse-square force, and 320 iterations with cooling and a fixed seed give the same picture for the same script — written without external libraries. The demo gives 7 nodes and 11 edges. Hovering shows only what is connected; clicking goes to the scene or card. **Limit:** names are linked only when they appear verbatim.'));
add(spec('Proposed model — alias and reference resolution.', [
  ['Input', 'The character and card list, and blocks likely to refer to them without the name (“that man”, “miss”, “that thing”)'],
  ['Model', '**Claude API** (`claude-opus-5-5`), on request; once confirmed pairs accumulate, a small `klue/roberta-base` classifier can take over'],
  ['Output', '`{"mention":"that man","block":"b23","target":"char:Gyeongho","confidence":0.82}` → added to the card’s aliases when the writer confirms'],
  ['On screen', 'Backlinks and the map already read aliases, so new edges appear automatically; the map code does not change'],
  ['Evaluation', 'Accuracy against mention–target pairs labelled by a person'],
]));

add(H2('5.5 The model stack and the question prompt'));
add(P('The design uses three public models and one small model built for the project: the **Claude API** (`claude-opus-5-5`) writes, through a small proxy so no key sits in the browser; **`multilingual-e5-small`** finds, in the browser; **`klue/roberta-base`** or **`KcELECTRA-base`**, fine-tuned and run in the browser, judge speech level and contradiction; and a hand-written **logistic regression** ranks questions.'));

add(H3('How the models were chosen'));
add(P('The models were chosen in four steps.'));
add(N('**Task type decides the architecture.** All candidates are Transformers (self-attention). Tasks that must **write** (question wording, fact extraction, references) go to a **decoder LLM**, which generates text; tasks that **find or judge** (retrieval, speech level, contradiction) go to an **encoder**, which reads a sentence in both directions to classify it and is small enough for the browser.', 'num3'));
add(N('**Constraints filter the candidates.** (a) Scripts are unpublished, so retrieval and judging must run in the browser; (b) that limits models to base size or smaller; (c) they must be pretrained on, or cover, Korean well; (d) they must be public. Only writing may use an external LLM — on request, with what is sent shown first.', 'num3'));
add(N('**The remaining candidates are compared** (Table 12).', 'num3'));
add(N('**Validation will decide** (planned; not yet run). On the Section 6.3 sample and the demo script: the speech-level candidate that beats the rule baseline (precision 96.6%, plain recall 74.3%) will be kept; retrieval will be scored by whether the cards a person marks as needed for each of the demo’s 17 questions appear in the top 5; the contradiction threshold (0.8) will be set on a script with planted contradictions.', 'num3'));
add(tbl('Candidates compared for each role (○ yes · △ partly · × no). Quality differences that are not yet measured are left to validation.', ['Role', 'Candidate', 'Korean', 'Runs in browser', 'Fit to task and domain', 'Decision'], [
  ['Write', '**Claude API**', '○', '× (external, on request)', '○ output forced into a JSON schema', '**Chosen:** structured output matches the screen types directly; other commercial LLMs are comparable and stay swappable behind the boundary. Claude also produced the Section 6.3 labels, so its outputs will be judged against human labels'],
  ['', 'Small in-browser LLM', '△', '○', '△', 'Korean generation quality too low'],
  ['Find', '**multilingual-e5-small**', '○ multilingual', '○ small, official ONNX port', '○ contrastively trained for retrieval', '**Chosen** (needs `query:`/`passage:` prefixes)'],
  ['', 'BGE-M3', '○', '△ large-size, heavy', '○', 'A quality candidate, but large for the browser'],
  ['Judge: speech level', '**klue/roberta-base**', '○ Korean pretraining', '○ base', '△ mostly written-style text', '**Compare, then choose**'],
  ['', '**KcELECTRA-base**', '○ Korean pretraining', '○ base', '○ trained on news comments (colloquial, plain speech)', '**Compare, then choose:** may fit dialogue endings better'],
  ['Judge: contradiction', '**klue/roberta-base + KLUE NLI**', '○', '○', '△ general-domain sentences, not dialogue', '**Chosen:** trainable directly on public NLI data; low-confidence pairs re-checked by Claude'],
  ['', 'Claude for every pair', '○', '×', '○', 'Accurate, but many pairs mean high cost and data leaving the machine'],
  ['Rank', '**Logistic regression**', '—', '○', '○ one writer gives only dozens of feedback events', '**Chosen:** small and interpretable; a neural ranker would overfit this little data'],
], [1.4, 2.2, 1.3, 1.6, 2.2, 3.1]));
add(P('In-browser models keep the script on the machine at no per-use cost. The Claude API is called on request, sending only the selected scene and related cards, shown to the writer before sending, so cost scales with the writer’s requests rather than the script (Lecture 7). The question prompt:'));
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
  '[Output] JSON: [{ "id": gap id, "text": question, "evidence": [block ids] }] × 3',
]));
add(H2('5.6 Mapping to the course'));
add(tbl('How the course lectures appear in Makgan.', ['Lecture', 'In Makgan'], [
  ['L1 Hand-crafted features in machine learning', 'Speaker detection, card candidates, question rules, speech-level classification, logistic-regression question ranking'],
  ['L2, L5 Information theory, KL divergence', 'Surprisal −log₂P, KL divergence per scene'],
  ['L4 RAG, in-context learning', 'Question generation: retrieval of cards and blocks + few-shot examples'],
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
add(P('The browser checks cover the main flows — speaker suggestion, IME composition (simulated via the Chrome DevTools Protocol), import, the book view, questions, conflicts, the map and evidence links; what was not verified is listed in Section 7.'));
add(H2('6.2 Behaviour on the demo script'));
add(P('The values in Figure 4 are the results: 30 lines became 3 characters and 25 blocks, and the rules produced 17 questions, 6 card candidates, 2 conflicts (4 after the writer’s answer) and a 7-node map. The demo was written to exercise the features, so it shows that the system works as designed; general behaviour is tested on an external script next.'));
add(H2('6.3 External script: The Seagull'));
add(P('**Data.** A Korean performance translation of Chekhov’s *The Seagull* (trans. Seo Gi-su), extracted from PDF using font and position: 4 acts, 664 speeches, 111 stage directions, no scene divisions. The translation is the translator’s work, so it is not in the repository and **no sentence of it is quoted here**; only aggregates and single prop names are given. Makgan was not tuned on this play.'));
add(H3('The setting notes on an unseen script'));
add(P('The whole play was imported and every setting-note feature was run on it with the same code as the app (Table 15). We also checked the case where all card candidates are accepted without review; in practice the writer reviews each one.'));
add(tbl('The setting notes run on The Seagull. Whether each candidate is a real prop or place was judged by Claude.', ['Feature', 'Result', 'Observation'], [
  ['Import', '12 characters, 778 blocks (4 acts, 111 directions, 663 lines)', 'With no scene divisions, the four acts act as scenes'],
  ['Card candidates', '32 candidates; **26 (81%) are real props or places**', 'The 6 others are a body part, a time word, an event, a gesture and two verbal nouns. Without scene titles, places (the lake, the drawing room, the terrace) are filed as props. The title symbol, the seagull, ranks second with 17 mentions'],
  ['Questions', '129 (speech level 67, relation 39, goal 11, names 9, exit 2, time 1); 141 after accepting all candidates', 'Twelve characters produce many pair questions; acts are so long that each mentions weather somewhere, so no weather question appears'],
  ['Conflicts', '68 usual-speech deviations; +1 clock conflict after accepting all candidates', 'The clock conflict comes from the false candidate “morning” — a wrong candidate leads to a false conflict report'],
  ['Connection map', '16 nodes / 89 edges; 48 / 145 after accepting all candidates', '—'],
  ['Time', '35 ms for candidates, questions, conflicts and map', 'Node on the author’s PC'],
], [1.6, 3.8, 4.6]));
add(P('The main features run end to end on a script they were not written for, and two weaknesses appear in the numbers. **Number of questions:** with a large cast the rules produce many questions, so ordering matters (the ranking model in Section 5.2). **Candidate errors:** one in five candidates is not a prop or place, and an accepted wrong candidate produces a false conflict report (why candidates must be accepted by the writer, and LLM extraction in Section 5.1).'));
add(H3('Accuracy of the rule-based speech-level classifier'));
add(P('200 sentences were sampled with a fixed seed and labelled by Claude (an LLM) under a form-based definition (the sentence ending decides; fragments are *none*). Against these labels the rules reach the precision and coverage in Table 16. Under these labels every error is about *whether* to classify, never one level confused with another: the 5 false positives are fragments whose last syllable matches a plain ending, and most of the 19 misses are plain endings missing from the rule list (contractions, exclamatives). The author independently labelled 41 of the sentences; agreement with the LLM was 30/41 (Cohen’s κ = 0.57), mostly because the author judged by relationship and context rather than form. Against the author’s 41 labels the rules reach **70.6% precision** (24/34) and 88.9% coverage (32/36); 8 of the 10 false positives are sentences with a plain ending that the author labelled polite from context. The sample is small, but it shows that the 96.6% depends on the form-based definition.'));
add(tbl('Rule-based speech-level classifier on The Seagull (n = 200, LLM labels).', ['Metric', 'Value'], [
  ['Precision (correct when a level is given)', '**96.6%** (144/149)'],
  ['Coverage (sentences with a level that receive one)', '**85.7%** (144/168)'],
  ['Recall per level', 'formal 100% (7/7) · polite 94.3% · **plain 74.3%**'],
], [6, 4]));
add(P('**Addressee.** With each character’s overall distribution, 48 sentences reached 3 bits, mostly normal changes by addressee. With per-addressee distributions they **rose to 68**, because “the previous different speaker” is often not the addressee in many-character scenes. The rule baseline is therefore accurate when it commits but misses plain speech and cannot follow speech that changes by addressee — what the classifier in Section 5.3 is meant to fix; which predicts the addressee as well. Per-act KL also flagged three drifts that match events in the play (e.g. Medvedenko in Act 4, now married to Masha).'));
add(P('**Performance.** In Chrome on the author’s PC, the whole play (778 blocks) imported in about 1 s, the book view laid out 152 pages in about 1.2 s and the setting notes opened in about 0.3 s (2026-12-16).'));

// 7 Limitations & future
add(H1('7. Limitations and Future Work'));
add(H2('7.1 Limitations'));
add(B('**Rules.** Questions, candidates and conflicts depend on the words and format of the script: metaphorical weather, “that man” instead of a name and semantic contradictions are missed (19% noisy candidates and 129 questions on *The Seagull*).'));
add(B('**Speech level.** Only sentence endings are used, archaic levels such as 하오체 are not supported, and the addressee estimate holds only in two-person scenes (Section 6.3).'));
add(B('**Evaluation.** Accuracy is measured mainly against LLM labels; against 41 sentences labelled by the author, precision is 70.6% (κ = 0.57 between the two labellers). Whether questions help writers was not measured with users.'));
add(B('**Not verified.** Typing with a real Korean IME by a person (IME handling was verified only by CDP simulation), macOS ⌥ shortcuts, Safari and Firefox. The 60-minute one-act limit and 250 characters per minute are defaults without empirical basis.'));
add(B('**Scope.** No multiple scripts, no .docx/.hwpx export, no collaboration.'));
add(H2('7.2 Future work'));
add(N('**Stage-2 models where the rules fail first.** Build the speech-level classifier (with addressee) using the pipeline of Section 6.3 — rules + LLM labels → human check → distillation — and compare it with the rule baseline on the same sample.', 'num2'));
add(N('**LLM question generation** (Sections 5.2, 5.5) and a **ranker trained on the feedback log**; a user study measuring whether writers resume writing after asking.', 'num2'));
add(N('**“Ask me” as a small agent.** Let an LLM choose tools such as `find gaps`, `search cards`, `list conflicts` and `read scene` to gather evidence before asking — with no write access, so the AI still never writes dialogue.', 'num2'));

// 8 Conclusion
add(H1('8. Conclusion'));
add(P('Makgan starts from a formatting problem — names and dialogue that will not stay aligned in a word processor — and solves it by storing a play as *speaker + dialogue* blocks. Because the script is then data, the same structure supports the setting notes: questions about what is undecided, cards and a connection map, and conflict checks, each tied to evidence lines and each leaving the decision to the writer. The MVP builds this whole loop with rules and statistics in the places where models will go, so the inputs, outputs and screens a model must fit are already fixed and tested. On *The Seagull* the loop ran end to end, and the evaluation showed where models are needed first: plain speech and addressees, noisy card candidates, and the number of questions in a large cast. The next step is to put the speech-level classifier in its place and measure it against the rule baseline with human labels.'));

// 9 Gen AI
add(H1('9. Use of Generative AI'));
add(P('The code, tests, documents and figures were produced with Claude Code (Anthropic’s coding agent), and the 200 evaluation labels in Section 6.3 were assigned by Claude, as stated there. Product direction and the key decisions were made by the author: that the AI asks, organizes and shows instead of writing dialogue; that the setting notes are the main feature; replacing the manuscript-paper view with the book view; and defining the speech-level labels and checking 41 sentences by hand. Dated decisions are kept in `docs/progress.md`.'));

// References
add(H1('References'));
add(P('Sogang University, Data & AI lecture notes (Lectures 1, 2, 4, 5, 7). — Anton Chekhov, *The Seagull* (갈매기), Korean performance translation by Seo Gi-su; used for evaluation only, not quoted.'));

// Appendix
add(H1('Appendix. Functional requirements'));
add(tbl('Status of the functional requirements of the proposal.', ['Area', 'Requirements', 'Status'], [
  ['Block editor, speaker input, block operations, structure', 'FR-ED-01–07, FR-SP-01–05, FR-BO-01–09, FR-ST-01–02', 'Implemented'],
  ['Characters, length, views', 'FR-CH-01–04, FR-LN-01–06, FR-VW-01–04', 'Implemented (character notes FR-CH-05 replaced by setting cards; A4 estimate FR-LN-07 not built; FR-VW-02 replaced by the book view)'],
  ['Per-character view, import, export', 'FR-RV-01–07, FR-IM-01–08, FR-EX-01–02', 'Implemented (file export FR-EX-03 not built)'],
  ['AI assistance; setting notes, questions, conflicts', 'FR-AI-01, FR-NT-01–04, FR-QS-01–03, FR-CF-01–05', 'Implemented with rules and statistics; model versions proposed (Section 5)'],
], [3, 3.5, 4.5], { size: 18 }));

// ═════════════════════════ DOCUMENT ═════════════════════════
const numbered = (ref) => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 300 } } } }] });
const doc = new Document({
  creator: 'Chanwoo Kim', title: 'Makgan — Technical Report', description: 'Data & AI individual project report',
  styles: {
    default: { document: { run: { font: FONT, size: 22, color: INK, language: { value: 'en-US', eastAsia: 'ko-KR' } } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: { ascii: 'Georgia', hAnsi: 'Georgia', eastAsia: 'Pretendard' }, size: 32, bold: true, color: PLUM },
        paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 26, bold: true, color: PLUM },
        paragraph: { spacing: { before: 220, after: 80 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 22, bold: true, italics: true, color: INK },
        paragraph: { spacing: { before: 160, after: 60 }, keepNext: true, keepLines: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } },
      { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 260 } } } }] },
    numbered('num'), numbered('num1'), numbered('num2'), numbered('num3'),
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1300, left: 1440, right: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Makgan — Technical Report · ', size: 16, color: MUTE }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTE })] })] }) },
    children: C,
  }],
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log('wrote', OUT, buf.length, 'bytes'); });
