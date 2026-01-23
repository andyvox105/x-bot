# NewsBot - Browser Agent cho X.com

Dự án Browser Agent sử dụng Playwright để lấy dữ liệu bài đăng từ X.com (Twitter).

## Tính năng

- ✅ Dashboard đơn giản để quản lý các trường search
- ✅ Tự động scrape dữ liệu từ X.com
- ✅ Lưu trữ cấu hình search và posts đã scrape
- ✅ Xem danh sách bài đăng đã scrape
- 🔜 Kết nối Discord để gửi dữ liệu (sắp tới)

## Cài đặt

```bash
# Cài đặt dependencies
npm install

# Cài đặt Playwright browsers (tự động chạy sau npm install)
# Lưu ý: Có thể bỏ qua bước này nếu chỉ muốn test, Playwright sẽ tự động tải khi cần
npx playwright install chromium
```

## Chạy dự án

```bash
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) để xem dashboard.

## Hướng dẫn sử dụng

1. **Thêm Cookies (Bắt buộc để scrape)**: 
   - Vào trang "Cài đặt Cookies" 
   - Đăng nhập vào X.com trong browser
   - Export cookies từ browser extension (Cookie-Editor) hoặc DevTools
   - Paste cookies JSON và lưu
   
2. **Thêm Search Config**: Click "Thêm Search Mới" và nhập từ khóa cần tìm kiếm
3. **Bật/Tắt Search**: Click vào badge trạng thái để bật/tắt search
4. **Scrape Dữ liệu**: Click "Scrape Ngay" để bắt đầu lấy dữ liệu từ X.com
5. **Xem Posts**: Click "Xem Bài Đăng Đã Scrape" để xem các bài đăng đã lấy được

## Cấu trúc dự án

- `/app` - Next.js App Router
  - `/app/page.tsx` - Dashboard chính
  - `/app/posts` - Trang xem posts đã scrape
  - `/app/api` - API routes
- `/lib` - Utilities và database
  - `database.ts` - SQLite database operations
  - `xcom-scraper.ts` - X.com scraping logic
- `/components` - React components
  - `SearchConfigForm.tsx` - Form thêm/sửa search config
  - `SearchConfigList.tsx` - Danh sách search configs

## Database

Dự án sử dụng JSON files để lưu trữ (không cần build tools):
- `data/search-configs.json` - Các cấu hình search
- `data/scraped-posts.json` - Các bài đăng đã scrape

## Lưu ý

- **X.com yêu cầu đăng nhập**: X.com thường yêu cầu đăng nhập để xem nội dung. Nếu scrape không trả về kết quả, có thể cần:
  - Đăng nhập vào X.com trong browser
  - Sử dụng cookies/session để authenticate
  - Hoặc sử dụng X.com API (nếu có quyền truy cập)
  
- X.com có thể có rate limiting, nên scrape với tần suất hợp lý
- Có thể cần điều chỉnh selectors trong `xcom-scraper.ts` nếu X.com thay đổi cấu trúc HTML
- Để sử dụng RightWay thay vì Playwright, chỉ cần thay thế logic trong `xcom-scraper.ts`

## Troubleshooting

**Lỗi "Timeout" hoặc "Không có bài viết nào":**
- X.com có thể đang chặn bot hoặc yêu cầu đăng nhập
- Thử tăng timeout trong `xcom-scraper.ts`
- Kiểm tra xem có thể truy cập X.com search từ browser thông thường không
# CraperBot
