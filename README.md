# JaiBotX - Automated News Scraper & Discord Bot

Hệ thống tự động scrape tin tức trending từ X.com (Twitter), dịch nội dung, và gửi lên Discord.

![Dashboard](https://img.shields.io/badge/Dashboard-Next.js-black?logo=next.js)
![Scraper](https://img.shields.io/badge/Scraper-Playwright-green?logo=playwright)
![Discord](https://img.shields.io/badge/Notifications-Discord-5865F2?logo=discord)

## ✨ Tính năng chính

- 🔐 **Dashboard với Authentication** - Bảo mật bằng đăng nhập
- 📊 **Multi-Account Support** - Quản lý nhiều tài khoản X.com với rate limiting
- 🔄 **Auto Scraping** - Tự động scrape theo lịch với Master Loop
- 🤖 **AI Quality Filter** - Lọc bài viết chất lượng cao bằng AI (OpenAI/Gemini)
- 📱 **Discord Notifications** - Gửi bài viết và cảnh báo tới Discord
- 🌐 **Translation** - Dịch nội dung sang tiếng Việt (HANA API)
- ⚠️ **Smart Alerts** - Phân biệt Cookie Error vs User Disabled

## 🚀 Cài đặt nhanh

### 1. Clone & Install

```bash
git clone https://github.com/nguyetvta23/x-bot.git
cd x-bot

# Cài đặt dependencies
npm install

# Cài đặt Playwright browser
npx playwright install chromium
```

### 2. Cấu hình Environment

Copy file `.env.example` thành `.env` và điền các giá trị:

```bash
cp .env.example .env
```

```env
# Dashboard Login (BẮT BUỘC)
ADMIN_USERNAME=admin@example.com
ADMIN_PASSWORD=your_secure_password

# Discord Webhooks
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
DISCORD_ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/...

# AI API (chọn 1)
OPENAI_API_KEY=sk-proj-...
# hoặc
GOOGLE_API_KEY=AIza...

# Translation (HANA API)
HANA_API_URL=https://hana.jv-it.com.vn/api/v1
HANA_API_KEY=hana_...
```

### 3. Chạy ứng dụng

```bash
# Development mode
npm run dev

# Production build
npm run build
npm start
```

Mở [http://localhost:3000](http://localhost:3000) → Đăng nhập với credentials đã cấu hình.

## 📖 Hướng dẫn sử dụng

### Bước 1: Đăng nhập Dashboard

1. Truy cập `http://localhost:3000`
2. Nhập **Email** và **Password** đã cấu hình trong `.env`
3. Click **Đăng nhập**

### Bước 2: Thêm Account X.com

1. Vào trang **Settings** (⚙️)
2. Export cookies từ X.com:
   - Đăng nhập X.com trong browser
   - Dùng extension [Cookie-Editor](https://cookie-editor.cgagnier.ca/) → Export as JSON
3. Paste JSON cookies vào form và click **Thêm Account**

### Bước 3: Thêm Search Keywords

1. Quay lại **Dashboard** (📊)
2. Click **+ Thêm Search Mới**
3. Nhập từ khóa và các tham số:
   - **Keyword**: Ví dụ `AI news`, `crypto`, `OpenAI`
   - **Max Posts**: Số bài tối đa mỗi lần scrape (10-50)
   - **Min Engagement**: Lọc theo engagement (likes + retweets)

### Bước 4: Chạy Scraping

**Manual:**
```bash
npm run pipeline
```

**Auto (Master Loop):**
```bash
npm run master-loop
```

Master Loop sẽ tự động chạy pipeline theo chu kỳ và gửi kết quả tới Discord.

## 🔔 Trạng thái Account

Dashboard hiển thị 3 trạng thái khác nhau:

| Badge | Ý nghĩa |
|-------|---------|
| ✅ **Active** | Account hoạt động bình thường |
| ⏸️ **Disabled** | User chủ động tắt account |
| 🔴 **Cookie Error** | Cookie hết hạn hoặc lỗi xác thực |

**Discord Alerts:**
- 🔴 **Cookie Error** → `[CRITICAL] Cookie Authentication Error`
- 🟡 **Expiring Soon** → `[WARNING] Cookie Expiry Warning`
- ⏸️ **Disabled** → `[INFO] Account Disabled by User`

## 📁 Cấu trúc dự án

```
├── app/                    # Next.js App Router
│   ├── api/               # API Routes
│   │   ├── accounts/      # Account management
│   │   ├── auth/          # Authentication
│   │   ├── search-configs/# Search config CRUD
│   │   └── stats/         # Dashboard statistics
│   ├── login/             # Login page
│   ├── posts/             # Posts listing
│   └── settings/          # Account settings
├── components/            # React components
├── contexts/              # React contexts (i18n)
├── lib/                   # Core libraries
│   ├── auth.ts           # Auth helper
│   ├── database.ts       # JSON database
│   ├── discord.ts        # Discord notifications
│   ├── multi-account.ts  # Account management
│   └── xcom-scraper.ts   # X.com scraper
├── scripts/               # CLI scripts
│   ├── run-pipeline.ts   # Main pipeline
│   ├── master-loop.ts    # Auto-run loop
│   └── check-accounts.ts # Health check
├── data/                  # JSON data storage
│   ├── accounts.json     # Accounts (gitignored)
│   └── search-configs.json
└── middleware.ts          # Route protection
```

## 🛠️ Scripts

| Script | Mô tả |
|--------|-------|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run pipeline` | Chạy scrape + AI filter + Discord |
| `npm run master-loop` | Auto-run pipeline theo chu kỳ |
| `npm run check-accounts` | Kiểm tra health tất cả accounts |

## ⚠️ Lưu ý quan trọng

1. **Rate Limiting**: X.com có rate limit, mỗi account nên giới hạn ~50 request/ngày
2. **Cookie Expiry**: Cookies X.com thường hết hạn sau 7-30 ngày
3. **Multi-Account**: Thêm nhiều account để tăng quota scraping
4. **Security**: 
   - Không commit file `.env` và `data/accounts.json`
   - Sử dụng strong password cho dashboard
   - Rate limiting đăng nhập: 5 lần/15 phút

## 🔧 Troubleshooting

### Lỗi "Cookie Error" sau một thời gian
→ Cookie đã hết hạn. Vào Settings, xóa account cũ và thêm cookies mới.

### Không gửi được Discord
→ Kiểm tra `DISCORD_WEBHOOK_URL` trong `.env` có đúng không.

### Login bị rate limit
→ Đợi 15 phút hoặc restart server để reset.

### Scrape trả về 0 posts
→ Kiểm tra từ khóa có hợp lệ không, X.com có thể block IP.

## 📄 License

MIT License - Xem file [LICENSE](LICENSE) để biết thêm chi tiết.

---

Made with ❤️ by JV-IT Team
