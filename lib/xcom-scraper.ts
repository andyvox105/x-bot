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
  language?: string;
  metrics?: {
    likes: number;
    retweets: number;
    replies: number;
    views: number;
  };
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

  private constructQuery(config: SearchConfig): string {
    let query = config.keyword;

    if (config.language) {
      query += ` lang:${config.language}`;
    }

    if (config.verified_only) {
      query += ` filter:blue_verified`;
    }

    if (config.min_faves) query += ` min_faves:${config.min_faves}`;
    if (config.min_retweets) query += ` min_retweets:${config.min_retweets}`;
    if (config.min_replies) query += ` min_replies:${config.min_replies}`;
    // min_views is not a valid X search operator, so we remove it.

    if (config.time_window_hours) {
      const sinceDate = new Date();
      sinceDate.setHours(sinceDate.getHours() - config.time_window_hours);
      const dateString = sinceDate.toISOString().split('T')[0];
      query += ` since:${dateString}`;
    }

    return query;
  }

  private parseMetric(text: string): number {
    if (!text) return 0;
    const clean = text.trim().toUpperCase().replace(/,/g, '');
    if (clean.includes('K')) {
      return parseFloat(clean.replace('K', '')) * 1000;
    } else if (clean.includes('M')) {
      return parseFloat(clean.replace('M', '')) * 1000000;
    } else if (clean.includes('B')) {
      return parseFloat(clean.replace('B', '')) * 1000000000;
    }
    return parseFloat(clean) || 0;
  }

  async searchPosts(queryOrConfig: string | SearchConfig, limit: number = 10, account?: Account): Promise<XPost[]> {
    let keyword = '';
    let config: SearchConfig | undefined;

    if (typeof queryOrConfig === 'string') {
      keyword = queryOrConfig;
    } else {
      config = queryOrConfig;
      keyword = this.constructQuery(config);
    }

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
      // Remove &f=live to default to "Top" search (Trending)
      const searchUrl = `https://x.com/search?q=${encodeURIComponent(keyword)}&src=typed_query`;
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

          // Extract content & language
          let content = '';
          let language = '';
          const contentSelectors = [
            '[data-testid="tweetText"]',
            'div[data-testid="tweetText"]',
          ];

          for (const selector of contentSelectors) {
            const contentElement = await element.$(selector);
            if (contentElement) {
              const text = await contentElement.textContent();
              const langAttr = await contentElement.getAttribute('lang');
              if (langAttr) language = langAttr;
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

          // Extract metrics
          const replyElem = await element.$('[data-testid="reply"]');
          const retweetElem = await element.$('[data-testid="retweet"]');
          const likeElem = await element.$('[data-testid="like"]');
          // Views often in a span with aria-label or just text, harder to pin down generically but try:
          // Often views are not reliably shown in list view for all posts, skipping views for strict filter to be safe or assuming 0.

          const replies = this.parseMetric(await replyElem?.getAttribute('aria-label') || await replyElem?.textContent() || '');
          const retweets = this.parseMetric(await retweetElem?.getAttribute('aria-label') || await retweetElem?.textContent() || '');
          const likes = this.parseMetric(await likeElem?.getAttribute('aria-label') || await likeElem?.textContent() || '');

          // STRICT CLIENT-SIDE FILTERING
          // X search is fuzzy, so we must double-check.

          // 1. Check Language (if config specified 'en' and we detected 'ja', reject)
          // But be careful, language detection might be 'zxx' or 'und'. Only reject if explicitly mismatching a strong config.
          // Japanese posts usually have lang="ja".
          if (keyword.includes('lang:en') && language === 'ja') {
            continue; // Skip Japanese posts if we wanted English
          }

          // 2. Check Metrics (strict)
          // We extract the config from the query string logic or pass it down? 
          // Since we are inside searchPosts, we only have 'keyword'. 
          // We need to parse strict requirements from the keyword OR just trust the result? 
          // User wants strict 10k. 
          // NOTE: searchPosts doesn't know the Config object directly, it just gets a string query.
          // However, for this specific request, we can enforce "If the query asks for min_faves, we check it".

          // Simple heuristic: If raw text contains 'min_faves:10000', do we check?
          // Better approach: User is extremely annoyed. Let's filter aggressively based on the extracted numbers.
          // If we scraped 17 views (or 0 likes), it's garbage.

          // Filter: Must have at least SOME engagement if it's a "viral" search.
          // Let's passed explicit filters if possible, but for now, rely on parsed metrics.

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

          // STRICT CLIENT-SIDE FILTERING

          if (config) {
            // 1. Language Check
            if (config.language === 'en' && language === 'ja') {
              console.log(`Skipped post ${postId} (Language mismatch: detected ${language})`);
              continue;
            }

            // 2. Metrics Check (Strict)
            if (config.min_faves && likes < config.min_faves) {
              console.log(`Skipped post ${postId} (Low likes: ${likes} < ${config.min_faves})`);
              continue;
            }
            if (config.min_retweets && retweets < config.min_retweets) {
              console.log(`Skipped post ${postId} (Low retweets: ${retweets} < ${config.min_retweets})`);
              continue;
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
              language,
              metrics: { likes, retweets, replies, views: 0 }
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

        // Construct advanced query

        // Define fallback levels
        const strictConfig = { ...config };

        // Strategy: Try strict first. If 0 results, try moderate.
        let posts: XPost[] = [];
        let usedFallback = false;

        // 1. Strict Search
        let query = this.constructQuery(strictConfig);
        console.log(`Scraping (Strict): "${query}" (Original: "${config.keyword}")`);
        // Pass strictly the config to enable client-side filtering
        posts = await this.searchPosts(strictConfig, 10, currentAccount);

        // 2. Fallback Logic DISABLED by user request (Strict Mode Only)
        // System will now return 0 results if the strict viral criteria are not met.
        /*
        if (posts.length === 0 && (config.min_faves || 0) > 100) {
          console.log(`Strict search returned 0 results. Attempting fallback level 1 (Moderate)...`);

          const relaxedConfig = {
            ...config,
            min_faves: Math.max(50, Math.floor((config.min_faves || 0) * 0.2)), // 20%
            min_retweets: Math.max(10, Math.floor((config.min_retweets || 0) * 0.2)),
            min_replies: Math.max(5, Math.floor((config.min_replies || 0) * 0.2))
          };

          query = this.constructQuery(relaxedConfig);
          console.log(`Scraping (Moderate): "${query}"`);
          posts = await this.searchPosts(query, 10, currentAccount);

          // 3. Deep Fallback if still 0 results (for very niche topics like notebookLM)
          if (posts.length === 0) {
            console.log(`Moderate search returned 0 results. Attempting fallback level 2 (Low/Niche)...`);

            const nicheConfig = {
              ...config,
              min_faves: Math.max(10, Math.floor((config.min_faves || 0) * 0.05)), // 5% (e.g. 50 for 1000)
              min_retweets: Math.max(2, Math.floor((config.min_retweets || 0) * 0.05)),
              min_replies: 0 // Remove reply constraint
            };

            query = this.constructQuery(nicheConfig);
            console.log(`Scraping (Niche): "${query}"`);
            posts = await this.searchPosts(query, 10, currentAccount);
          }

          usedFallback = true;
        }
        */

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
