#!/usr/bin/env python3
"""Trích 'Tài liệu kiến thức' (.docx) thành 2 tệp dữ liệu cho Medi.

Dùng:  python3 -I tools/extract_knowledge.py "<đường dẫn .docx>"
Tạo ra:
  functions/api/_knowledge.js   - toàn văn tài liệu (nạp cho Gemini), bỏ mục NGUỒN THAM KHẢO
  public/faq.js                 - phần 'Câu hỏi thường gặp' (Hỏi/Đáp) cho nút bấm không cần AI
  public/knowledge-page.js      - các phần 1–6 để hiển thị trang 'Kiến thức nhanh'
Chạy lại sau mỗi lần sửa tài liệu kiến thức.
"""
import json, re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
ROOT = Path(__file__).resolve().parent.parent


def text_of(el):
    return ''.join(t.text or '' for t in el.iter(W + 't')).strip()


def lines_from_docx(path):
    root = ET.fromstring(zipfile.ZipFile(path).read('word/document.xml'))
    body = root.find(W + 'body')
    out = []
    for child in body:
        if child.tag == W + 'p':
            t = text_of(child)
            if t:
                out.append(t)
        elif child.tag == W + 'tbl':
            rows = list(child.iter(W + 'tr'))
            for ri, row in enumerate(rows):
                cells = list(row.iter(W + 'tc'))
                texts = [text_of(c) for c in cells]
                if len(cells) == 2 and texts[0].isdigit():
                    out.append(f'Bước {texts[0]}: {texts[1]}')
                elif len(cells) == 2 and ri == 0 and len(rows) > 1 and rows[1].find('.//' + W + 'tc') is not None \
                        and text_of(rows[1].find('.//' + W + 'tc')).isdigit():
                    continue  # dòng tiêu đề của bảng 6 bước
                else:  # khung ghi chú: giữ từng đoạn văn
                    for c in cells:
                        for para in c.iter(W + 'p'):
                            t = text_of(para)
                            if t:
                                out.append(t)
    return out


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    lines = lines_from_docx(sys.argv[1])
    # cắt bỏ mục NGUỒN THAM KHẢO (ngày/số hiệu văn bản cần người kiểm tra trước khi công bố)
    cut = next((i for i, l in enumerate(lines) if l.upper().startswith('NGUỒN THAM KHẢO')), len(lines))
    lines = lines[:cut]
    full = '\n'.join(lines)

    # FAQ
    faq, q = [], None
    for l in lines:
        if l.startswith('Hỏi:'):
            q = l[4:].strip()
        elif l.startswith('Đáp:') and q:
            faq.append({'q': q, 'a': l[4:].strip()})
            q = None

    # các phần cho trang 'Kiến thức nhanh'
    sections, cur = [], None
    for l in lines:
        m = re.match(r'^PHẦN (\d+)\.\s*(.+)$', l)
        if m:
            cur = {'title': m.group(2).capitalize() if m.group(2).isupper() else m.group(2), 'lines': []}
            sections.append(cur)
        elif cur is not None and not l.startswith(('Hỏi:', 'Đáp:')):
            cur['lines'].append(l)
    sections = [s for s in sections if 'CÂU HỎI THƯỜNG GẶP' not in s['title'].upper()]

    (ROOT / 'functions/api').mkdir(parents=True, exist_ok=True)
    (ROOT / 'public').mkdir(parents=True, exist_ok=True)
    (ROOT / 'functions/api/_knowledge.js').write_text(
        '// Tạo tự động bởi tools/extract_knowledge.py - không sửa tay.\n'
        'export const KNOWLEDGE = ' + json.dumps(full, ensure_ascii=False) + ';\n', encoding='utf-8')
    (ROOT / 'public/faq.js').write_text(
        '// Tạo tự động bởi tools/extract_knowledge.py - không sửa tay.\n'
        'window.MEDI_FAQ = ' + json.dumps(faq, ensure_ascii=False, indent=1) + ';\n', encoding='utf-8')
    (ROOT / 'public/knowledge-page.js').write_text(
        '// Tạo tự động bởi tools/extract_knowledge.py - không sửa tay.\n'
        'window.MEDI_KNOWLEDGE = ' + json.dumps(sections, ensure_ascii=False, indent=1) + ';\n', encoding='utf-8')
    print(f'Đã trích {len(lines)} dòng, {len(faq)} câu FAQ, {len(sections)} phần, {len(full)} ký tự.')


if __name__ == '__main__':
    main()
