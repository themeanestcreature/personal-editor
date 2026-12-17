# Personal Editor

Web dựng video TikTok riêng cho Hiền. Hiền thả clip (thường quay bằng Photo Booth trên MacBook), chọn preset, Gemini xem clip và lập kế hoạch dựng, Remotion dựng và xuất video ngay trong trình duyệt.

Đọc file này trước mỗi lần làm tiếp. Kế hoạch đầy đủ nằm trong doc "Kế hoạch xây Personal Editor (bản 1)".

## Cách làm việc

- Giao diện viết tiếng Việt, gu Y2K hồng, dễ thương, có mèo. Font giao diện Baloo 2.
- Mỗi bước làm trên một nhánh riêng. Chỉ lên `main` (và Vercel đăng web) khi Hiền đồng ý.
- Hiền nói thẳng, không cần giải thích kiểu dạy trẻ con.

## Bảo mật (không bao giờ phá)

- `GEMINI_API_KEY` và `APP_PASSWORD` chỉ nằm trong Environment Variables của Vercel và chỉ được đọc trong hàm `/api/*` (server). Không bao giờ để key trong code trang web, không đặt tên biến bắt đầu bằng `VITE_`, không ghi key vào repo. Repo này công khai.
- Mọi hàm `/api` gọi Gemini phải kiểm `isSignedIn` (file `server/auth.ts`) trước.
- Không bật thanh toán trên project Google giữ key.

## Luật cứng (code chặn, AI chỉ chọn trong menu)

- **Khổ:** Hiền chọn khổ (9:16, 4:5, 1:1, 16:9). Không chọn thì giữ khổ clip gốc. Khi đổi khổ, cắt theo vị trí mặt.
- **Caption:** tối đa 10 chữ, luôn 1 dòng (dài thì thu nhỏ chữ, không xuống dòng), nằm phần dưới khung, trên vùng nút TikTok. Tiếng Việt, hài, cà khịa, dễ hiểu.
- **Chữ:** font không chân dễ thương: Baloo 2 mặc định, Mali hoặc Quicksand. Trắng hoặc vàng pastel, viền hồng mềm; một chữ nhấn có thể hồng kèm ✦.
- **Tiếng gốc:** clip có lời thì bỏ khoảng lặng dài hơn khoảng 0,4 giây và tiếng "ừm", "à". Clip chỉ có hình (tiếng gốc là tiếng ồn) thì tắt hẳn tiếng gốc, cắt theo hình và beat nhạc, Gemini viết caption theo hình.
- **Nhịp:** cắt khoảng mỗi 3 giây, theo beat nhạc nền.
- **Chuyển cảnh:** chỉ trong 5 giây đầu.
- **Sticker:** kho sticker của Hiền, mỗi cái có nghĩa Hiền gắn; Gemini thả theo nghĩa. Tổng thời gian có sticker dưới 20% video, không che mặt.
- **Zoom:** mọi kiểu phóng cả khung (punch-in, đẩy chậm).
- **Hiệu ứng uốn, giật, cắt lát:** được dùng, nhưng giữ nguyên vùng mặt. Không bao giờ làm méo, kéo hay cắt mặt.
- **Màu:** look màu làm từ ảnh mẫu (đo pixel + Gemini gọi tên texture, màu KV, nền, caption). Bộ lọc làm sáng da áp cho cả khung, chạy sau look.

## Cấu trúc

- `src/` trang web (Vite + React). `src/remotion/` các composition Remotion. `src/lib/` hàm thuần:
  - `analyze.ts` lấy khung hình nhỏ + tiếng mono 16 kHz trong trình duyệt, tìm khoảng lặng.
  - `beats.ts` tìm tempo và beat của nhạc nền.
  - `plan.ts` chuẩn hoá kế hoạch Gemini trả về và giữ luật cứng (10 chữ, 1 dòng, cắt ≤ 3 giây, cắt đúng beat khi tắt tiếng gốc, zoom cả khung quanh mặt).
- Gemini chỉ chọn đoạn, điểm mặt, caption. Mọi luật cứng nằm trong code, không tin AI tự giữ.
- `/api/plan` nhận khung hình + tiếng (gói dưới 4 MB vì Vercel giới hạn 4,5 MB), gọi Gemini bằng REST (`server/gemini.ts`), lời dặn ở `server/prompt.ts`. Model: biến `GEMINI_MODEL` nếu có, không thì tự chọn bản Flash mới nhất, hết lượt thì thử Flash-Lite.
- Import giữa các file server phải có đuôi `.js` (Vercel chạy /api dạng ESM không gói).
- `api/` hàm Vercel, export `GET`/`POST` nhận `Request`, trả `Response`.
- `server/` code dùng chung cho hàm Vercel (`auth.ts`) và cầu nối chạy hàm khi `npm run dev` (`dev-api.ts`).
- Các gói `remotion` và `@remotion/*` phải cùng một phiên bản, ghi đúng số, không có `^`.
- Video trong composition dùng `<Video>` từ `@remotion/media` (chạy được khi xuất trong trình duyệt).

## Chạy thử

```
npm install
echo "APP_PASSWORD=mat-khau-thu" > .env.local
echo "GEMINI_API_KEY=..." >> .env.local
npm run dev
npm run build
```
