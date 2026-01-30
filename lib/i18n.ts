export type Locale = 'vi' | 'ja';

export const translations = {
    vi: {
        common: {
            loading: 'Đang tải...',
            error: 'Có lỗi xảy ra',
            success: 'Thành công',
            cancel: 'Hủy',
            delete: 'Xóa',
            save: 'Lưu',
            add: 'Thêm',
            confirm: 'Xác nhận'
        },
        nav: {
            dashboard: 'Dashboard',
            posts: 'Bài Đăng',
            settings: 'Cài Đặt',
            logs: 'Logs'
        },
        dashboard: {
            title: 'Tổng Quan',
            scraped_today: 'SCRAPED HÔM NAY',
            sent_discord: 'ĐÃ GỬI DISCORD',
            pending: 'CHỜ GỬI',
            rate_limit: 'RATE LIMIT',
            accounts_active: 'Accounts hoạt động',
            keyword_manager: 'Quản lý Từ khóa',
            keyword_subtitle: 'Danh sách các từ khóa đang được theo dõi.',
            scrape_now: 'Scrape Ngay',
            add_keyword: 'Thêm từ khóa'
        },
        posts: {
            title: 'Bài Đăng Đã Scrape',
            subtitle: 'Kho lưu trữ bài viết đã thu thập từ X.com. (100 bài mới nhất)',
            filter_label: 'Lọc theo từ khóa',
            all_keywords: 'Tất cả Từ khóa',
            found_posts: 'Tìm thấy',
            posts_count: 'bài viết',
            no_data: 'Chưa có dữ liệu bài đăng nào.',
            no_data_sub: 'Hãy chạy scrape từ Dashboard để thu thập dữ liệu mới.',
            open_x: 'Mở trên X ↗',
            copy: 'Copy Text 📋',
            copied: 'Đã copy nội dung!'
        },
        settings: {
            title: 'Quản lý Accounts',
            subtitle: 'Quản lý tài khoản scraping và cấu hình rate limit.',
            accounts_list: 'Danh sách Accounts',
            accounts_subtitle: 'Hệ thống tự động chuyển đổi khi hết limit.',
            add_new: 'Thêm Account Mới',
            name_label: 'Tên Account',
            limit_label: 'Limit Hàng Ngày',
            cookies_label: 'Cookies JSON',
            cookies_hint: '(Copy mảng JSON từ extension cookie-editor)',
            add_btn: 'Thêm Account',
            empty_list: 'Chưa có account nào.'
        }
    },
    ja: {
        common: {
            loading: '読み込み中...',
            error: 'エラーが発生しました',
            success: '成功',
            cancel: 'キャンセル',
            delete: '削除',
            save: '保存',
            add: '追加',
            confirm: '確認'
        },
        nav: {
            dashboard: 'ダッシュボード',
            posts: '投稿一覧',
            settings: '設定',
            logs: 'ログ'
        },
        dashboard: {
            title: '概要',
            scraped_today: '本日の取得数',
            sent_discord: 'Discord送信数',
            pending: '送信待ち',
            rate_limit: 'レート制限',
            accounts_active: 'アクティブなアカウント',
            keyword_manager: 'キーワード管理',
            keyword_subtitle: '監視中のキーワードリスト。',
            scrape_now: '今すぐ取得',
            add_keyword: 'キーワード追加'
        },
        posts: {
            title: '取得した投稿',
            subtitle: 'X.comから収集した投稿アーカイブ (最新100件)',
            filter_label: 'キーワードでフィルタ',
            all_keywords: '全キーワード',
            found_posts: '検索結果:',
            posts_count: '件',
            no_data: '投稿データがありません。',
            no_data_sub: 'ダッシュボードからスクレイピングを実行してください。',
            open_x: 'Xで開く ↗',
            copy: 'コピー 📋',
            copied: 'コピーしました！'
        },
        settings: {
            title: 'アカウント管理',
            subtitle: 'スクレイピングアカウントとレート制限の管理。',
            accounts_list: 'アカウント一覧',
            accounts_subtitle: '制限に達すると自動的に切り替わります。',
            add_new: 'アカウント追加',
            name_label: 'アカウント名',
            limit_label: '日次制限',
            cookies_label: 'クッキー JSON',
            cookies_hint: '(Cookie-Editor拡張機能からJSON配列をコピー)',
            add_btn: '追加',
            empty_list: 'アカウントがありません。'
        }
    }
};
