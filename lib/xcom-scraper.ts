import { chromium, Browser, Page } from 'playwright';
import { SearchConfig } from './database';
import { loadCookies, Cookie } from './cookies';
import { getAvailableAccount, recordAccountScrape, Account } from './multi-account';

export interface XPost {
  postId: string;
  author: string;
  content: string;
  timestamp: string;
  url: string;
}

export class XComScraper {
  private browser: Browser | null = null;

  async init() {
    if (!this.browser) {
      // Có thể set headless: false để debug (xem browser đang làm gì)
      const headless = process.env.HEADLESS !== 'false';
      this.browser = await chromium.launch({
        headless: headless,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-blink-features=AutomationControlled',
        ],
      });
      console.log(`Browser launched in ${headless ? 'headless' : 'headed'} mode`);
    }
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async searchPosts(keyword: string, limit: number = 10, account?: Account): Promise<XPost[]> {
    if (!this.browser) {
      await this.init();
    }

    // Sử dụng account được cung cấp hoặc tìm account available
    let activeAccount = account;
    if (!activeAccount) {
      activeAccount = getAvailableAccount() ?? undefined;
    }

    // Fallback: sử dụng cookies cũ nếu không có account nào
    let cookies: Cookie[] = [];
    if (activeAccount) {
      cookies = activeAccount.cookies;
      console.log(`Using account: ${activeAccount.name} (${activeAccount.id})`);
    } else {
      // Fallback to old cookie system
      const savedCookies = loadCookies();
      cookies = savedCookies.map(cookie => ({
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain || '.x.com',
        path: cookie.path || '/',
        expires: cookie.expires,
        httpOnly: cookie.httpOnly || false,
        secure: cookie.secure !== false,
        sameSite: cookie.sameSite || 'Lax',
      }));
      if (cookies.length > 0) {
        console.log('Using legacy cookie system (no accounts configured)');
      }
    }

    // Tạo context với user agent, headers và cookies
    const contextOptions: any = {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      },
    };

    const context = await this.browser!.newContext(contextOptions);
    
    // Thêm cookies vào context nếu có
    if (cookies.length > 0) {
      await context.addCookies(cookies);
      console.log(`Loaded ${cookies.length} cookies for authentication`);
    }

    const page = await context.newPage();
    const posts: XPost[] = [];

    try {

      // Navigate to X.com search với timeout dài hơn
      const searchUrl = `https://x.com/search?q=${encodeURIComponent(keyword)}&src=typed_query&f=live`;
      await page.goto(searchUrl, { 
        waitUntil: 'domcontentloaded',
        timeout: 60000, // 60 giây
      });

      // Chờ trang load và kiểm tra xem có yêu cầu đăng nhập không
      await page.waitForTimeout(5000);

      // Debug: Lấy URL và title để kiểm tra
      const currentUrl = page.url();
      const pageTitle = await page.title();
      console.log(`Current URL: ${currentUrl}`);
      console.log(`Page title: ${pageTitle}`);

      // Kiểm tra xem có yêu cầu đăng nhập không - thử nhiều cách
      const loginSelectors = [
        'text=/Sign in|Log in|Đăng nhập/i',
        '[data-testid="login"]',
        'a[href*="/i/flow/login"]',
        'text=/Sign in to X/i',
      ];

      let loginRequired = false;
      for (const selector of loginSelectors) {
        try {
          const element = await page.$(selector);
          if (element) {
            loginRequired = true;
            console.warn(`Found login requirement with selector: ${selector}`);
            break;
          }
        } catch (e) {
          // Continue to next selector
        }
      }

      // Kiểm tra xem có redirect đến login page không
      if (currentUrl.includes('/i/flow/login') || currentUrl.includes('/login')) {
        loginRequired = true;
        console.warn('Redirected to login page');
      }

      if (loginRequired) {
        console.warn('X.com yêu cầu đăng nhập. Cần đăng nhập để scrape dữ liệu.');
        console.warn(`Cookies loaded: ${cookies.length}`);
        return posts; // Trả về mảng rỗng
      }

      // Chờ posts xuất hiện với timeout
      try {
        await page.waitForSelector('[data-testid="tweet"]', { timeout: 30000 });
        console.log('Found tweets on page');
      } catch (e) {
        console.warn('Không tìm thấy tweets với selector [data-testid="tweet"]');
        
        // Debug: Lấy HTML để xem trang có gì
        const bodyText = await page.textContent('body');
        console.log(`Body text length: ${bodyText?.length || 0}`);
        console.log(`Body preview: ${bodyText?.substring(0, 200)}`);
        
        // Thử scroll để trigger load
        await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
        });
        await page.waitForTimeout(5000); // Tăng thời gian chờ
      }

      // Scroll để load thêm posts
      await page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
      });
      await page.waitForTimeout(5000);

      // Extract posts - thử nhiều selectors khác nhau
      let postElements = await page.$$('[data-testid="tweet"]');
      console.log(`Found ${postElements.length} elements with [data-testid="tweet"]`);
      
      // Nếu không tìm thấy, thử selector khác
      if (postElements.length === 0) {
        postElements = await page.$$('article[data-testid="tweet"]');
        console.log(`Found ${postElements.length} elements with article[data-testid="tweet"]`);
      }
      
      if (postElements.length === 0) {
        postElements = await page.$$('div[data-testid="tweet"]');
        console.log(`Found ${postElements.length} elements with div[data-testid="tweet"]`);
      }

      // Thử các selectors khác nếu vẫn không tìm thấy
      if (postElements.length === 0) {
        postElements = await page.$$('article');
        console.log(`Found ${postElements.length} article elements`);
      }

      for (let i = 0; i < Math.min(postElements.length, limit); i++) {
        try {
          const element = postElements[i];
          
          // Extract author - thử nhiều cách
          let author = 'Unknown';
          const authorSelectors = [
            '[data-testid="User-Name"]',
            '[data-testid="User-Names"]',
            'div[dir="ltr"] span',
            'a[role="link"] span',
          ];
          
          for (const selector of authorSelectors) {
            const authorElement = await element.$(selector);
            if (authorElement) {
              const text = await authorElement.textContent();
              if (text && text.trim()) {
                author = text.trim();
                break;
              }
            }
          }

          // Extract content - thử nhiều cách
          let content = '';
          const contentSelectors = [
            '[data-testid="tweetText"]',
            'div[data-testid="tweetText"]',
            'div[lang]',
            'span[lang]',
          ];
          
          for (const selector of contentSelectors) {
            const contentElement = await element.$(selector);
            if (contentElement) {
              const text = await contentElement.textContent();
              if (text && text.trim()) {
                content = text.trim();
                break;
              }
            }
          }

          // Extract timestamp
          let timestamp = new Date().toISOString();
          const timeElement = await element.$('time');
          if (timeElement) {
            const datetime = await timeElement.getAttribute('datetime');
            if (datetime) {
              timestamp = datetime;
            }
          }

          // Extract post URL
          let url = '';
          let postId = `post_${Date.now()}_${i}`;
          
          const linkSelectors = [
            'a[href*="/status/"]',
            'a[href*="/i/status/"]',
          ];
          
          for (const selector of linkSelectors) {
            const linkElement = await element.$(selector);
            if (linkElement) {
              const href = await linkElement.getAttribute('href');
              if (href) {
                url = href.startsWith('http') ? href : `https://x.com${href}`;
                const postIdMatch = href.match(/\/status\/(\d+)/);
                if (postIdMatch) {
                  postId = postIdMatch[1];
                }
                break;
              }
            }
          }

          // Chỉ thêm post nếu có content
          if (content.trim() && content.length > 10) {
            posts.push({
              postId,
              author: author.trim(),
              content: content.trim(),
              timestamp,
              url: url || `https://x.com/i/web/status/${postId}`,
            });
          }
        } catch (error) {
          console.error(`Error extracting post ${i}:`, error);
        }
      }
    } catch (error: any) {
      console.error('Error scraping X.com:', error);
      
      // Kiểm tra xem có phải lỗi timeout không
      if (error.name === 'TimeoutError') {
        throw new Error(
          'Timeout khi truy cập X.com. X.com có thể yêu cầu đăng nhập hoặc có bot protection. ' +
          'Vui lòng thử lại sau hoặc cần đăng nhập vào X.com trước.'
        );
      }
      
      throw error;
    } finally {
      await page.close();
      await context.close();
    }

    if (posts.length === 0) {
      console.warn(`Không tìm thấy bài đăng nào cho từ khóa: ${keyword}`);
      console.warn('Có thể X.com yêu cầu đăng nhập hoặc từ khóa không có kết quả.');
    }

    return posts;
  }

  async scrapeMultipleSearches(configs: SearchConfig[]): Promise<Map<number, XPost[]>> {
    const results = new Map<number, XPost[]>();
    let currentAccount: Account | null = null;

    for (const config of configs) {
      if (!config.enabled || !config.id) continue;

      try {
        // Tìm account available cho mỗi search (có thể chuyển account nếu cần)
        const availableAccount = getAvailableAccount();
        if (availableAccount && availableAccount.id !== currentAccount?.id) {
          currentAccount = availableAccount;
          console.log(`Switched to account: ${currentAccount.name}`);
        }

        if (!currentAccount) {
          console.warn('No available account, skipping scrape');
          results.set(config.id, []);
          continue;
        }

        console.log(`Scraping for keyword: ${config.keyword} with account: ${currentAccount.name}`);
        const posts = await this.searchPosts(config.keyword, 10, currentAccount);
        results.set(config.id, posts);
        
        // Ghi nhận scrape cho account này
        if (currentAccount) {
          const scrapeRecord = recordAccountScrape(currentAccount.id);
          console.log(`Account ${currentAccount.name}: ${scrapeRecord.remaining}/${scrapeRecord.limit} remaining`);
        }
        
        // Delay between searches to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error) {
        console.error(`Error scraping for ${config.keyword}:`, error);
        results.set(config.id, []);
      }
    }

    return results;
  }
}
