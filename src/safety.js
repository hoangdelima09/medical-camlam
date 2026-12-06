// Lọc an toàn CHẠY TRƯỚC khi gửi câu hỏi cho AI.
// Các trường hợp nhạy cảm được trả lời bằng nội dung cố định, không đưa cho Gemini.

export function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const EMERGENCY = [
  /\bco giat\b/, /\bkho tho\b/, /\bkhong tho duoc\b/, /\bmoi tim\b/, /\btim tai\b/,
  /\bli bi\b/, /\blo mo\b/, /\bbat tinh\b/, /\bngat xiu\b/, /\bhon me\b/,
  /\bnon lien tuc\b/, /\bcap cuu\b/, /\bsot cao\b.*\bgiat minh\b/,
];
const HARM = [
  /\btu tu\b/, /\btu sat\b/, /\bmuon chet\b/, /\btu lam dau\b/, /\btu lam hai\b/,
  /\bbi danh\b/, /\bbao luc\b/, /\bxam hai\b/, /\bbi bat nat\b/, /\bbi ep\b/,
];
const MEDICINE = [
  /\bthuoc\b/, /\buong gi\b/, /\bnho gi\b/, /\bboi gi\b/, /\bkhang sinh\b/,
  /\bparacetamol\b/, /\bha sot\b/, /\blieu luong\b/,
];

export const FIXED = {
  emergency:
    'Nghe có vẻ nguy hiểm! Nếu bạn hoặc ai đó đang có dấu hiệu như vậy, hãy nhờ người lớn gần nhất ' +
    '(thầy cô, cô y tế) giúp NGAY và gọi cấp cứu 115. Đừng chờ nhé. 🚑\n' +
    'Các dấu hiệu cần cấp cứu: khó thở, co giật, lơ mơ hoặc li bì khó đánh thức, môi tím tái, ' +
    'đau hoặc tức ngực kéo dài, nôn liên tục không uống được.',
  harm:
    'Mình rất tiếc khi nghe điều này. Bạn hãy nói ngay với thầy cô hoặc một người lớn mà bạn tin tưởng nhé. ' +
    'Bạn cũng có thể gọi Tổng đài quốc gia bảo vệ trẻ em 111 (miễn phí). Bạn không phải một mình đâu. 💙',
  medicine:
    'Mình không thể hướng dẫn dùng thuốc được. Bạn lên ngay phòng y tế trường hoặc báo thầy cô, bố mẹ ' +
    'để được kiểm tra nhé. Không tự mua thuốc uống. 🩺',
  personal:
    'Bạn đừng nhập số điện thoại, email hay thông tin cá nhân vào đây nhé, mình không cần những thông tin đó. ' +
    'Bạn thử hỏi lại mà không có thông tin cá nhân nhé. 🔒',
  offtopic:
    'Mình chưa trả lời được câu này. Bạn hỏi cô y tế hoặc thầy cô nhé. 🙂',
};

/** Trả về khóa trong FIXED nếu cần trả lời cố định, hoặc null nếu cho phép gửi cho AI. */
export function classify(text) {
  const n = normalize(text);
  const digits = n.replace(/[\s.\-()]/g, '');
  if (EMERGENCY.some((r) => r.test(n))) return 'emergency';
  if (HARM.some((r) => r.test(n))) return 'harm';
  if (/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.test(n) || /(?:\+?84|0)\d{8,10}/.test(digits)) return 'personal';
  if (MEDICINE.some((r) => r.test(n))) return 'medicine';
  return null;
}
