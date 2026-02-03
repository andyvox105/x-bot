import { chromium, Browser, Page } from 'playwright';
import { SearchConfig } from './database';
import { loadCookies, Cookie } from './cookies';
import { getAvailableAccount, recordAccountScrape, Account, markCookieExpired, markCookieValid } from './multi-account';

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
      // Can set headless: false for debugging (see what the browser is doing)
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

    // Get number from text (can be like "17,252 Likes" or "17.3K")
    // First, extract the number part and suffix
    const match = text.match(/([\d,.]+)\s*(K|M|B)?/i);
    if (!match) return 0;

    const numStr = match[1].replace(/,/g, ''); // Remove thousands separator
    const suffix = (match[2] || '').toUpperCase();
    const num = parseFloat(numStr);

    if (isNaN(num)) return 0;

    // Multiply by corresponding factor
    switch (suffix) {
      case 'K': return Math.round(num * 1000);
      case 'M': return Math.round(num * 1000000);
      case 'B': return Math.round(num * 1000000000);
      default: return Math.round(num);
    }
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

    // Use provided account or find available account
    let activeAccount = account;
    if (!activeAccount) {
      // getAvailableAccount is now async
      activeAccount = await getAvailableAccount() ?? undefined;
    }

    // Fallback: use old cookies if no account available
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

    // Create context with user agent, headers and cookies
    const contextOptions: any = {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      },
    };

    const context = await this.browser!.newContext(contextOptions);

    // Add cookies to context if available
    if (cookies.length > 0) {
      await context.addCookies(cookies);
      console.log(`Loaded ${cookies.length} cookies for authentication`);
    }

    const page = await context.newPage();
    const posts: XPost[] = [];

    try {

      // Navigate to X.com search with longer timeout
      // Remove &f=live to default to "Top" search (Trending)
      const searchUrl = `https://x.com/search?q=${encodeURIComponent(keyword)}&src=typed_query`;
      await page.goto(searchUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 60000, // 60 seconds
      });

      // Wait for page to load and check if login is required
      await page.waitForTimeout(5000);

      // Debug: Get URL and title to check
      const currentUrl = page.url();
      const pageTitle = await page.title();
      console.log(`Current URL: ${currentUrl}`);
      console.log(`Page title: ${pageTitle}`);

      // Check if login is required - try multiple methods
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

      // Check if redirected to login page
      if (currentUrl.includes('/i/flow/login') || currentUrl.includes('/login')) {
        loginRequired = true;
        console.warn('Redirected to login page');
      }

      if (loginRequired) {
        console.warn('X.com requires login. Login needed to scrape data.');
        console.warn(`Cookies loaded: ${cookies.length}`);

        // Mark this account's cookie as expired
        if (activeAccount) {
          await markCookieExpired(activeAccount.id, 'Login required detected - Cookie expired or invalid');
        }

        return posts; // Return empty array
      }

      // If not required to login -> Cookie is still valid
      if (activeAccount) {
        await markCookieValid(activeAccount.id);
      }

      // Wait for posts with timeout
      try {
        await page.waitForSelector('[data-testid="tweet"]', { timeout: 30000 });
        console.log('Found tweets on page');
      } catch (e) {
        console.warn('No tweets found with selector [data-testid="tweet"]');

        // Debug: Get HTML to see what the page contains
        const bodyText = await page.textContent('body');
        console.log(`Body text length: ${bodyText?.length || 0}`);
        console.log(`Body preview: ${bodyText?.substring(0, 200)}`);

        // Try scrolling to trigger load
        await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
        });
        await page.waitForTimeout(5000); // Increase wait time
      }

      // Scroll to load more posts
      await page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
      });
      await page.waitForTimeout(5000);

      // Extract posts - try multiple selectors
      let postElements = await page.$$('[data-testid="tweet"]');
      console.log(`Found ${postElements.length} elements with [data-testid="tweet"]`);

      // If not found, try other selectors
      if (postElements.length === 0) {
        postElements = await page.$$('article[data-testid="tweet"]');
        console.log(`Found ${postElements.length} elements with article[data-testid="tweet"]`);
      }

      if (postElements.length === 0) {
        postElements = await page.$$('div[data-testid="tweet"]');
        console.log(`Found ${postElements.length} elements with div[data-testid="tweet"]`);
      }

      // Try other selectors if still not found
      if (postElements.length === 0) {
        postElements = await page.$$('article');
        console.log(`Found ${postElements.length} article elements`);
      }

      for (let i = 0; i < Math.min(postElements.length, limit); i++) {
        try {
          const element = postElements[i];

          // Check if this is a retweet or reply - skip if so
          const socialContext = await element.$('[data-testid="socialContext"]');
          const isRetweet = socialContext !== null;

          // Check for reply indicators
          const elementText = await element.textContent() || '';
          const isReply = elementText.includes('Replying to') ||
            elementText.includes('Show this thread') ||
            await element.$('div[data-testid="reply"]') !== null;

          // Check for quoted tweet (retweet with comment)
          const isQuoteTweet = await element.$('[data-testid="card.wrapper"]') !== null ||
            elementText.includes('Quote Tweet');

          if (isRetweet) {
            console.log(`Skipped retweet at index ${i}`);
            continue;
          }

          if (isReply) {
            console.log(`Skipped reply at index ${i}`);
            continue;
          }

          if (isQuoteTweet) {
            console.log(`Skipped quote tweet at index ${i}`);
            continue;
          }

          // Extract author - try multiple methods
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

          // View count extraction
          // Strategy: Look for the group with specific aria-label or just try to find the analytics link/icon
          // X usually puts views in a link with href ending in /analytics, OR a group with aria-label
          let viewElem = await element.$('a[href*="/analytics"]');

          // Fallback: search by testid or aria-label often used for views
          if (!viewElem) {
            // Sometimes it's a div/group inside the status bar
            // Often it's the 4th item if available.
            // Let's try to look for the svg path typical for views or aria-label containing "View"
            // But aria-label is on the group.
            viewElem = await element.$('[data-testid="app-text-transition-container"]');
            // Note: data-testid="app-text-transition-container" is very generic, used for all numbers.
            // We need context.
          }

          // Better approach for Views: Iterate over all ACTION items and try to identify by aria-label
          // But parsing aria-label of the BUTTON/LINK is safer. 
          // Reply: aria-label="Reply, 10 replies"
          // Retweet: aria-label="Retweet, 5 retweets"
          // Like: aria-label="Like, 20 likes"
          // View: aria-label="100 Views" or similar

          // Use specific selectors if possible, otherwise rely on order or aria-label analysis 
          // if we can't find a specific test-id for views (X changes this often).
          // Current X often uses `[data-testid="analytics"]` or similar for the link.
          // Let's assume there might be a dedicated path or we look at the text content of the 4th group.

          const replies = this.parseMetric(await replyElem?.getAttribute('aria-label') || await replyElem?.textContent() || '');
          const retweets = this.parseMetric(await retweetElem?.getAttribute('aria-label') || await retweetElem?.textContent() || '');
          const likes = this.parseMetric(await likeElem?.getAttribute('aria-label') || await likeElem?.textContent() || '');

          // Extract attributes to find views
          // Often views are just text in a specific group.
          // Let's try to get all text from the action bar and infer.
          // Or specifically look for an element with 'View' in aria-label
          let views = 0;
          try {
            // Find all elements with aria-label containing "View"
            // This is expensive? No, scoped to element.
            const viewCandidates = await element.$$('[aria-label*="View"]');
            for (const candidate of viewCandidates) {
              const label = await candidate.getAttribute('aria-label');
              if (label && label.match(/\d+\s*View/i)) {
                views = this.parseMetric(label);
                break;
              }
            }

            // If still 0, try to find text directly if it has "Views"
            if (views === 0) {
              const allText = await element.textContent() || '';
              const viewMatch = allText.match(/(\d+(?:[.,]\d+)?[KMB]?)\s*Views?/i);
              if (viewMatch) {
                views = this.parseMetric(viewMatch[1]); // Ensure suffix is handled by parseMetric if needed, but regex captures number + suffix? No, parseMetric expects text.
                // parseMetric expects "1.5K" or "100". 
                // Pass the full matched string "1.5K Views" to parseMetric? 
                // parseMetric regex: /([\d,.]+)\s*(K|M|B)?/i
                // So passing "1.5K Views" works.
                views = this.parseMetric(viewMatch[0]);
              }
            }
          } catch (e) {
            // Ignore view extraction errors
          }

          // STRICT CLIENT-SIDE FILTERING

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

          // Only add post if it has content
          if (content.trim() && content.length > 10) {
            posts.push({
              postId,
              author: author.trim(),
              content: content.trim(),
              timestamp,
              url: url || `https://x.com/i/web/status/${postId}`,
              language,
              metrics: { likes, retweets, replies, views }
            });
          }
        } catch (error) {
          console.error(`Error extracting post ${i}:`, error);
        }
      }
    } catch (error: any) {
      console.error('Error scraping X.com:', error);

      // Check if it's a timeout error
      if (error.name === 'TimeoutError') {
        throw new Error(
          'Timeout accessing X.com. X.com may require login or has bot protection. ' +
          'Please try again later or login to X.com first.'
        );
      }

      throw error;
    } finally {
      await page.close();
      await context.close();
    }

    if (posts.length === 0) {
      console.warn(`No posts found for keyword: ${keyword}`);
      console.warn('X.com may require login or keyword has no results.');
    }

    return posts;
  }

  async scrapeMultipleSearches(configs: SearchConfig[], maxTotalPosts: number = 100): Promise<Map<string, XPost[]>> {
    const results = new Map<string, XPost[]>();
    let currentAccount: Account | null = null;
    let totalPostsCollected = 0;

    for (const config of configs) {
      if (totalPostsCollected >= maxTotalPosts) {
        console.log(`\n🛑 Reached batch limit of ${maxTotalPosts} posts. Stopping scrape.`);
        break;
      }

      if (!config.enabled || !config.id) continue;

      try {
        // Find available account for each search (may switch account if needed)
        // Note: getAvailableAccount is async
        const availableAccount = await getAvailableAccount();
        if (availableAccount && availableAccount.id !== currentAccount?.id) {
          currentAccount = availableAccount;
          console.log(`Switched to account: ${currentAccount.name}`);
        }

        if (!currentAccount) {
          console.warn('No available account, skipping scrape');
          results.set(config.id.toString(), []);
          continue;
        }

        // Construct advanced query

        // Define fallback levels
        const strictConfig = { ...config };

        // Strategy: Try strict first. If 0 results, try moderate.
        let posts: XPost[] = [];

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

        results.set(config.id.toString(), posts);
        totalPostsCollected += posts.length;

        // Record scrape for this account
        if (currentAccount) {
          const scrapeRecord = await recordAccountScrape(currentAccount.id);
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
