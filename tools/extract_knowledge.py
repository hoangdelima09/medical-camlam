#!/usr/bin/env python3
"""Trích 'Tài liệu kiến thức' (.docx) thành 2 tệp dữ liệu cho Medi.

Dùng:  python3 -I tools/extract_knowledge.py "<Tài liệu kiến thức .docx>" ["<Thư viện kiến thức .docx>"]
Tham số thứ 2 (tùy chọn): lấy mục COVID-19 từ "Thư viện kiến thức sức khỏe học đường" và thêm vào tài liệu.
Tạo ra:
  src/knowledge.js   - toàn văn tài liệu (nạp cho Gemini), bỏ mục NGUỒN THAM KHẢO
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

FIELDS = [
    ('Khái quát:', 'khai_quat'),
    ('Đường lây truyền / yếu tố liên quan:', 'lay'),
    ('Dấu hiệu thường gặp:', 'dau_hieu'),
    ('Cách phòng bệnh:', 'phong'),
    ('Khi cần đi khám / dấu hiệu cảnh báo:', 'canh_bao'),
]

# Hỏi–đáp về COVID-19, viết CHỈ từ nội dung mục COVID-19 trong Thư viện kiến thức.
# Điều gì thư viện chưa có (vắc xin, điều trị, thời gian nghỉ học...) thì trả lời "chưa có thông tin".
COVID_FAQ = [
    ('COVID-19 là bệnh gì?',
     'COVID-19 là bệnh do virus SARS-CoV-2 gây ra, thường ảnh hưởng đến đường hô hấp.'),
    ('COVID-19 lây như thế nào?',
     'Bệnh lây chủ yếu qua các hạt dịch tiết nhỏ, kể cả hạt khí dung, do người bệnh phát ra khi thở, nói, ho hoặc hắt hơi. '
     'Ở nơi kín, thông khí kém thì dễ lây hơn.'),
    ('Dấu hiệu của COVID-19 là gì?',
     'Có thể gồm sốt, ho, đau họng, nghẹt hoặc sổ mũi, mệt mỏi, đau đầu. Mỗi người biểu hiện khác nhau và các dấu hiệu này '
     'giống nhiều bệnh hô hấp khác, nên bạn đừng tự đoán. Hãy báo thầy cô và cô y tế nhé.'),
    ('Em bị sốt, ho, đau họng thì có phải COVID-19 không?',
     'Mình không thể biết bạn bị bệnh gì được, vì các dấu hiệu này rất giống nhau ở nhiều bệnh. Bạn lên ngay phòng y tế trường '
     'hoặc báo thầy cô, bố mẹ để được kiểm tra nhé. Khi đang có triệu chứng, bạn nên hạn chế tiếp xúc gần với các bạn khác.'),
    ('Làm sao để phòng COVID-19?',
     'Bạn ở nơi thông thoáng, che miệng khi ho, rửa tay, hạn chế tiếp xúc gần khi đang có triệu chứng, và dùng khẩu trang '
     'khi phù hợp với sức khỏe của bạn và theo khuyến cáo của y tế.'),
    ('Rửa tay có giúp phòng COVID-19 không?',
     'Có. Rửa tay là một trong những cách phòng bệnh, cùng với ở nơi thông thoáng, che miệng khi ho và hạn chế tiếp xúc gần '
     'khi đang có triệu chứng. Bạn rửa tay bằng xà phòng đủ 6 bước, ít nhất 30 giây nhé.'),
    ('Bạn cùng lớp bị COVID-19 thì em có bị lây không?',
     'Có thể, nhất là khi ở gần nhau trong phòng kín, thông khí kém. Bạn hãy mở cửa cho lớp thông thoáng, rửa tay, che miệng '
     'khi ho và báo thầy cô, cô y tế. Người đang có triệu chứng cần hạn chế tiếp xúc gần với người khác.'),
    ('Khi nào COVID-19 nguy hiểm, cần cấp cứu?',
     'Khi có khó thở, đau hoặc tức ngực kéo dài, lú lẫn hoặc khó đánh thức. Đây là dấu hiệu cần được hỗ trợ y tế khẩn cấp. '
     'Bạn hãy nhờ người lớn gọi cấp cứu 115 ngay.'),
    ('Khi nào nên đeo khẩu trang để phòng COVID-19?',
     'Bạn dùng khẩu trang khi phù hợp với tình trạng sức khỏe của bạn và theo khuyến cáo của y tế. Ở nơi kín, thông khí kém '
     'thì nguy cơ lây cao hơn, nên cần mở cửa cho thoáng.'),
    ('Có vắc xin hay thuốc chữa COVID-19 không?',
     'Mình chưa có thông tin về vắc xin hay cách điều trị COVID-19, và mình không hướng dẫn dùng thuốc. '
     'Bạn hỏi cô y tế hoặc bố mẹ nhé.'),
]


def covid_entry(library_path):
    """Lấy 5 trường của mục COVID-19 từ Thư viện kiến thức (nguyên văn)."""
    lines = lines_from_docx(library_path)
    start = next((i for i, l in enumerate(lines) if re.match(r'^\d+\.\s*COVID-19\s*$', l)), None)
    if start is None:
        sys.exit('Không tìm thấy mục "COVID-19" trong Thư viện kiến thức.')
    got = {}
    for l in lines[start + 1:]:
        if re.match(r'^\d+\.\s', l) or l.isupper():
            break
        for prefix, key in FIELDS:
            if l.startswith(prefix):
                got[key] = l[len(prefix):].strip()
    missing = [k for _, k in FIELDS if k not in got]
    if missing:
        sys.exit(f'Mục COVID-19 thiếu trường: {missing}')
    return got


def bullets(text):
    items = [t.strip().rstrip('.') for t in text.split(';') if t.strip()]
    return ['– ' + t[0].upper() + t[1:] + '.' for t in items]


def covid_block(n, e):
    """Phần 'Bệnh COVID-19' cùng định dạng các bệnh khác."""
    return [
        f'PHẦN {n}. Bệnh COVID-19',
        f'{n}.1. COVID-19 là gì?',
        e['khai_quat'],
        f'{n}.2. Bệnh lây như thế nào?',
        e['lay'],
        f'{n}.3. Dấu hiệu thường gặp',
        e['dau_hieu'],
        'Các dấu hiệu này rất giống các bệnh hô hấp khác, nên chỉ nhân viên y tế mới xác định được có phải COVID-19 hay không.',
        f'{n}.4. Cách phòng bệnh',
        *bullets(e['phong']),
        f'{n}.5. Khi có dấu hiệu bệnh',
        'Khi bị sốt, ho, đau họng, nghẹt hoặc sổ mũi, mệt mỏi, đau đầu: báo ngay thầy cô, nhân viên y tế trường và bố mẹ.',
        'Dấu hiệu cảnh báo: ' + e['canh_bao'],
        'Nhờ người lớn gọi cấp cứu 115 ngay khi có các dấu hiệu cảnh báo này.',
    ]


def add_covid(lines, library_path):
    """Chèn phần COVID-19 trước phần 'Khi nào phải báo ngay cho người lớn', rồi đánh số lại các PHẦN."""
    at = next((i for i, l in enumerate(lines) if re.match(r'^PHẦN \d+\.\s*KHI NÀO PHẢI BÁO', l.upper())), None)
    if at is None:
        sys.exit('Không tìm thấy phần "Khi nào phải báo ngay cho người lớn" để chèn COVID-19.')
    n = sum(1 for l in lines[:at] if re.match(r'^PHẦN \d+\.', l)) + 1
    lines = lines[:at] + covid_block(n, covid_entry(library_path)) + lines[at:]
    k = 0
    for i, l in enumerate(lines):
        m = re.match(r'^PHẦN \d+\.(.*)$', l)
        if m:
            k += 1
            lines[i] = f'PHẦN {k}.{m.group(1)}'
    for q, a in COVID_FAQ:
        lines += [f'Hỏi: {q}', f'Đáp: {a}']
    return lines


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    lines = lines_from_docx(sys.argv[1])
    # cắt bỏ mục NGUỒN THAM KHẢO (ngày/số hiệu văn bản cần người kiểm tra trước khi công bố)
    cut = next((i for i, l in enumerate(lines) if l.upper().startswith('NGUỒN THAM KHẢO')), len(lines))
    lines = lines[:cut]
    if len(sys.argv) == 3:
        lines = add_covid(lines, sys.argv[2])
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

    (ROOT / 'src').mkdir(parents=True, exist_ok=True)
    (ROOT / 'public').mkdir(parents=True, exist_ok=True)
    (ROOT / 'src/knowledge.js').write_text(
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
