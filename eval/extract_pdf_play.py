"""
PDF 희곡 대본에서 (막, 인물, 대사)를 복원한다. 말투 점검 평가용.

대상 레이아웃(WeasyPrint로 만든 『갈매기』 공연용 번역본):
  - 왼쪽 여백(x < 60)에 줄 번호, 페이지 아래 "- n -" 쪽 번호
  - 막 제목: Heavy 글꼴 ("제1막")
  - 대사 첫 줄: 굵은 글꼴 인물명이 x≈73, 본문이 x≈128
  - 대사가 넘어간 줄: 본문이 x≈128에서 시작 (인물명 없음) → 앞 대사에 이어 붙인다
  - 독립 지문: 보통 글꼴로 x≈73에서 시작
  - "— 막 —" 은 막의 끝. 막마다 끝에 붙은 "주(註)" 각주는 다음 막 제목까지 건너뛴다
  - 첫 막 제목("제1막") 앞의 표지·등장인물 목록은 버린다

쓰기: python -I eval/extract_pdf_play.py 입력.pdf 출력.json [makgan가져오기용.txt]
출력 JSON: [{"act": "제1막", "speaker": "마샤", "text": "..."}, ...]  (지문 제외, 대사만)
"""
import json
import re
import sys

import fitz  # PyMuPDF

NAME_X = 60     # 이보다 오른쪽부터 본문 (줄 번호 열 제외)
TEXT_X = 110    # 이보다 오른쪽에서 시작하는 줄은 대사 본문 칸
SUPERSCRIPT = re.compile(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+")


def lines_of(doc):
    """페이지마다 (x0, [spans]) 줄을 위에서 아래로 돌려준다. 줄 번호·쪽 번호는 뺀다."""
    for page in doc:
        rows = []
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                spans = [s for s in l["spans"] if s["bbox"][0] >= NAME_X and s["text"].strip()]
                if spans:
                    rows.append((round(l["bbox"][1], 1), spans))
        # 같은 높이의 줄(인물명 칸과 본문 칸이 따로 잡힌 경우)을 합친다
        rows.sort(key=lambda r: r[0])
        merged = []
        for y, spans in rows:
            if merged and abs(merged[-1][0] - y) < 2:
                merged[-1][1].extend(spans)
            else:
                merged.append((y, list(spans)))
        for _, spans in merged:
            spans.sort(key=lambda s: s["bbox"][0])
            text = "".join(s["text"] for s in spans).strip()
            if re.fullmatch(r"-\s*\d+\s*-", text):
                continue
            yield spans, text


def extract(path):
    doc = fitz.open(path)
    act = ""
    speeches = []   # {"act","speaker","text"}
    blocks = []     # 가져오기용: ("act"|"dir"|"line", speaker, text)
    cur = None      # 지금 이어 붙이는 대사
    skipping = True  # 표지·등장인물 목록, 그리고 각주 구간
    for spans, text in lines_of(doc):
        first = spans[0]
        font = first["font"]
        x = first["bbox"][0]
        if "Heavy" in font and re.fullmatch(r"제\s*\d+\s*막", text):
            act = text
            cur = None
            skipping = False
            blocks.append(("act", None, text))
            continue
        if text.startswith("주(註)"):
            skipping = True
            cur = None
        if skipping:
            continue
        if re.fullmatch(r"—\s*막\s*—", text):
            cur = None
            continue
        if "Bold" in font and x < TEXT_X:
            speaker = first["text"].strip()
            body = "".join(s["text"] for s in spans[1:]).strip()
            cur = {"act": act, "speaker": speaker, "text": body}
            speeches.append(cur)
            blocks.append(("line", speaker, cur))
            continue
        if x >= TEXT_X and speeches:
            # 넘어간 줄: 마지막 대사에 이어 붙인다(지문으로 끊긴 뒤 이어지는 대사도 같은 인물)
            if cur is None:
                cur = {"act": act, "speaker": speeches[-1]["speaker"], "text": ""}
                speeches.append(cur)
                blocks.append(("line", cur["speaker"], cur))
            sep = "" if cur["text"].endswith(("-", "—")) or not cur["text"] else " "
            cur["text"] = (cur["text"] + sep + text).strip()
            continue
        # 독립 지문
        cur = None
        if blocks and blocks[-1][0] == "dir" and not blocks[-1][2].endswith((".", "!", "?", "…")):
            blocks[-1] = ("dir", None, blocks[-1][2] + " " + text)
        else:
            blocks.append(("dir", None, text))
    for s in speeches:
        s["text"] = SUPERSCRIPT.sub("", s["text"])
    return speeches, blocks


def main():
    src, out_json = sys.argv[1], sys.argv[2]
    speeches, blocks = extract(src)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(speeches, f, ensure_ascii=False, indent=1)
    if len(sys.argv) > 3:
        with open(sys.argv[3], "w", encoding="utf-8") as f:
            for kind, speaker, payload in blocks:
                if kind == "act":
                    f.write(f"\n【{payload}】\n")
                elif kind == "dir":
                    f.write(f"({SUPERSCRIPT.sub('', payload)})\n")
                else:
                    f.write(f"{speaker}: {payload['text']}\n")
    acts = sorted({s["act"] for s in speeches})
    by = {}
    for s in speeches:
        by[s["speaker"]] = by.get(s["speaker"], 0) + 1
    print(f"대사 {len(speeches)}개, 막 {acts}")
    print("인물별 대사 수:", dict(sorted(by.items(), key=lambda kv: -kv[1])))


if __name__ == "__main__":
    main()
