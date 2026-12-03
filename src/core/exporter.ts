import { charById, type Block, type Script } from './model';

/** 탭 구분 텍스트 내보내기 (FR-EX-01). */
export function exportText(s: Script): string {
  const out = [s.title || '제목 없음', ''];
  for (const b of s.blocks) {
    if (b.type === 'act') out.push('', `【${b.text}】`);
    else if (b.type === 'scene') out.push('', `# ${b.text}`, '');
    else if (b.type === 'dir') out.push(`(${b.text.replace(/\n/g, ' ')})`);
    else {
      const c = charById(s, b.charId);
      out.push(`${c ? c.name : '?'}\t${b.text.replace(/\n/g, '\n\t')}`);
    }
  }
  return out.join('\n');
}

export type RoleItem =
  | { k: 'line'; b: Block; cue: Block | null; h: string }
  | { k: 'dir'; b: Block; h: string };

export interface RoleOptions {
  /** 앞 대사(큐) 표시 (FR-RV-04) */
  cue: boolean;
  /** 이름이 나오는 지문 포함 (FR-RV-05) */
  dir: boolean;
}

/**
 * 인물별 보기 항목 (FR-RV-02~05).
 * h는 "막 · 장" 머리글. cue는 바로 앞 대사가 다른 인물일 때만 채운다.
 */
export function roleItems(s: Script, charId: string, opt: Pick<RoleOptions, 'dir'>): RoleItem[] {
  const c = charById(s, charId);
  if (!c) return [];
  const out: RoleItem[] = [];
  let act = '';
  let scene = '';
  let prev: Block | null = null;
  const head = () => [act, scene].filter(Boolean).join(' · ');
  for (const b of s.blocks) {
    if (b.type === 'act') {
      act = b.text;
      scene = '';
    } else if (b.type === 'scene') scene = b.text;
    else if (b.type === 'line') {
      if (b.charId === c.id) out.push({ k: 'line', b, cue: prev && prev.charId !== c.id ? prev : null, h: head() });
      prev = b;
    } else if (b.type === 'dir' && opt.dir && b.text.includes(c.name)) out.push({ k: 'dir', b, h: head() });
  }
  return out;
}

/** 배역 대본 텍스트 (FR-RV-07). */
export function roleText(s: Script, charId: string, opt: RoleOptions): string {
  const c = charById(s, charId);
  if (!c) return '';
  const out = [`${s.title || '제목 없음'} — ${c.name} 배역 대본`, ''];
  let last: string | null = null;
  for (const x of roleItems(s, charId, opt)) {
    if (x.h !== last) {
      out.push('', `# ${x.h || '장 구분 없음'}`);
      last = x.h;
    }
    if (x.k === 'dir') out.push(`(${x.b.text})`);
    else {
      if (opt.cue && x.cue) out.push(`  ${charById(s, x.cue.charId)?.name || '?'}\t${x.cue.text.replace(/\n/g, ' ')}`);
      out.push(`▶ ${c.name}\t${x.b.text.replace(/\n/g, '\n\t')}`);
    }
  }
  return out.join('\n');
}
