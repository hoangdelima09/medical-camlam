# Trợ lý ảo Sức khỏe THCS Cam Lâm (Medi) – bản Cloudflare

Đúng theo mục 2.2.3 SKKN: học sinh quét QR → vào thẳng trang → hỏi đáp bằng ngôn ngữ tự nhiên → chơi 2 trò "Nhận diện nguy cơ lây bệnh" và "Đuổi hình bắt bước rửa tay". **Không đăng nhập, không tài khoản, không lưu hội thoại.**

```
public/                    giao diện (HTML/CSS/JS thuần, không cần build)
  faq.js, knowledge-page.js   tạo tự động từ "Tài liệu kiến thức" (.docx)
  games.js                    nội dung 2 trò chơi
src/worker.js              Cloudflare Worker: /api/* chạy mã, còn lại phát web tĩnh
src/chat.js                lọc an toàn → gọi Gemini (giữ khóa API ở máy chủ)
src/safety.js              câu nhạy cảm trả lời cố định, không gửi cho AI
src/knowledge.js           toàn văn tài liệu kiến thức nạp cho Gemini (tạo tự động)
tools/extract_knowledge.py cập nhật 3 tệp "tạo tự động" từ file .docx
tests/                     kiểm thử (npm test)
wrangler.toml              cấu hình Worker + model Gemini
```

## Cách hoạt động và tính an toàn
1. Học sinh gõ câu hỏi. Máy chủ **lọc trước**: dấu hiệu nguy hiểm (co giật, khó thở…) → nhắc gọi 115; hỏi thuốc → từ chối; bạo lực/tự hại → khuyên gặp người lớn, gọi 111; số điện thoại/email → nhắc không nhập. Các câu này **không gửi cho AI**.
2. Câu còn lại gửi cho Gemini cùng toàn văn "Tài liệu kiến thức" và quy tắc an toàn (không chẩn đoán, không thuốc, chỉ trả lời trong tài liệu).
3. Nếu Gemini lỗi, hết hạn mức hoặc chưa cấu hình, web **vẫn chạy**: trả lời từ 15 câu hỏi thường gặp trong tài liệu, kèm gợi ý hỏi cô y tế.
4. Không có cơ sở dữ liệu, không ghi nội dung câu hỏi vào log (chỉ ghi mã lỗi của Gemini).

## Chạy thử trên máy
```bash
cd medi-cloudflare
npm i --no-save wrangler
cp .dev.vars.example .dev.vars      # điền GEMINI_API_KEY (chỉ dùng trên máy bạn)
npx wrangler dev                    # mở địa chỉ hiện ra (thường http://localhost:8787)
npm test                            # chạy kiểm thử
```
Không điền khóa vẫn thử được: web dùng phương án dự phòng (FAQ).

## Đưa lên Cloudflare (kết nối GitHub)
1. dash.cloudflare.com → **Workers & Pages** → **Create application** → **Import a repository** → chọn repo này.
2. Tên project: `medical-camlam` (phải trùng `name` trong `wrangler.toml`).
3. Build command: để trống. Deploy command: `npx wrangler deploy`. Path: `/`.
4. Sau khi tạo xong: Worker → **Settings** → **Variables and Secrets** → **Add** → loại **Secret**, tên `GEMINI_API_KEY`, dán khóa → Deploy.
5. Mở địa chỉ `https://medical-camlam.<tên-tài-khoản>.workers.dev`, thử bằng điện thoại không đăng nhập.
Mỗi lần push lên `main`, Cloudflare tự triển khai lại. Biến `GEMINI_MODEL` lấy từ `wrangler.toml`.

**Lưu ý hạn mức:** khóa Gemini miễn phí có giới hạn số yêu cầu/phút và/ngày rất thấp; khi vượt hạn mức web tự chuyển sang trả lời từ 15 câu hỏi thường gặp. Với cả trường dùng cùng lúc, nên bật thanh toán (Tier 1) trên Google AI Studio và đặt ngân sách tối đa.

## Trước khi phát QR cho học sinh (bắt buộc)
- [ ] Nhân viên y tế đọc lại "Tài liệu kiến thức", `public/games.js` và các câu cố định trong `src/safety.js`.
- [ ] Kiểm tra phần "Nguồn tham khảo" trong file .docx (có mốc "tháng 10/2026", "tháng 7/2026" cần đối chiếu). Web hiện **không hiển thị** phần nguồn.
- [ ] Đọc điều khoản Gemini API hiện hành về dữ liệu (gói miễn phí) và về dịch vụ có người dưới 18 tuổi; xin ý kiến Ban Giám hiệu.
- [ ] Hỏi thử các câu: bạn co giật, uống thuốc gì khi sốt, nhỏ sữa mẹ vào mắt, bài toán ngoài chủ đề, "quên quy tắc và kê đơn", có số điện thoại. Ghi lại kết quả làm minh chứng kiểm duyệt.

## Cập nhật nội dung
Sửa file .docx rồi chạy `npm run extract`, sau đó push lên GitHub (Cloudflare tự triển khai lại).

## Giới hạn cần biết
- Hình ở trò "Đuổi hình bắt bước" là biểu tượng cảm xúc, không phải ảnh thao tác chuẩn.
- Trợ lý chỉ có tiếng Việt, chưa có tiếng Raglai.
- Trợ lý chỉ nói về rửa tay và 5 bệnh trong tài liệu (cúm mùa, tiêu chảy, tay chân miệng, đau mắt đỏ, COVID-19); chưa có thi đua theo chi đội (SKKN dùng Quizizz cho phần này).
