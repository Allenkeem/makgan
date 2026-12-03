/**
 * .docx 본문 추출 (FR-IM-01). 프로토타입은 CDN에서 mammoth.js를 불러왔지만,
 * 오프라인 우선 원칙에 맞게 npm 패키지를 번들하고 필요할 때만 동적으로 불러온다.
 */
interface MammothLike {
  extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }>;
}

let mammothP: Promise<MammothLike> | null = null;

const loadMammoth = () =>
  (mammothP ||= import('mammoth/mammoth.browser.js')
    .then((m) => ((m as { default?: MammothLike }).default ?? m) as MammothLike)
    .catch((e) => {
      mammothP = null;
      throw e;
    }));

export async function extractDocxText(buf: ArrayBuffer): Promise<string> {
  const m = await loadMammoth();
  return (await m.extractRawText({ arrayBuffer: buf })).value;
}
