import fs from 'fs';
import path from 'path';

const rateLimitPath = path.join(process.cwd(), 'data', 'rate-limit.json');
const dataDir = path.dirname(rateLimitPath);

export interface RateLimitData {
  lastResetDate: string; // YYYY-MM-DD
  scrapeCount: number;
  dailyLimit: number;
  lastScrapeTime?: string;
}

// Đảm bảo thư mục data tồn tại
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const DEFAULT_DAILY_LIMIT = 50; // Giới hạn mặc định: 50 lần scrape/ngày

function getTodayDate(): string {
  return new Date().toISOString().split('T')[0]; // YYYY-MM-DD
}

function loadRateLimitData(): RateLimitData {
  try {
    if (!fs.existsSync(rateLimitPath)) {
      return {
        lastResetDate: getTodayDate(),
        scrapeCount: 0,
        dailyLimit: DEFAULT_DAILY_LIMIT,
      };
    }
    const data = fs.readFileSync(rateLimitPath, 'utf-8');
    const parsed = JSON.parse(data);
    
    // Reset nếu đã qua ngày mới
    const today = getTodayDate();
    if (parsed.lastResetDate !== today) {
      return {
        lastResetDate: today,
        scrapeCount: 0,
        dailyLimit: parsed.dailyLimit || DEFAULT_DAILY_LIMIT,
      };
    }
    
    return {
      lastResetDate: parsed.lastResetDate || today,
      scrapeCount: parsed.scrapeCount || 0,
      dailyLimit: parsed.dailyLimit || DEFAULT_DAILY_LIMIT,
      lastScrapeTime: parsed.lastScrapeTime,
    };
  } catch (error) {
    console.error('Error loading rate limit data:', error);
    return {
      lastResetDate: getTodayDate(),
      scrapeCount: 0,
      dailyLimit: DEFAULT_DAILY_LIMIT,
    };
  }
}

function saveRateLimitData(data: RateLimitData): void {
  try {
    fs.writeFileSync(rateLimitPath, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error saving rate limit data:', error);
  }
}

export function canScrape(): { allowed: boolean; remaining: number; limit: number; message?: string } {
  const data = loadRateLimitData();
  const remaining = Math.max(0, data.dailyLimit - data.scrapeCount);
  
  if (data.scrapeCount >= data.dailyLimit) {
    return {
      allowed: false,
      remaining: 0,
      limit: data.dailyLimit,
      message: `Đã đạt giới hạn ${data.dailyLimit} lần scrape hôm nay. Vui lòng đợi đến ngày mai hoặc tăng giới hạn trong Settings.`,
    };
  }
  
  return {
    allowed: true,
    remaining,
    limit: data.dailyLimit,
  };
}

export function recordScrape(): { success: boolean; remaining: number; limit: number; message?: string } {
  const data = loadRateLimitData();
  
  if (data.scrapeCount >= data.dailyLimit) {
    return {
      success: false,
      remaining: 0,
      limit: data.dailyLimit,
      message: `Đã đạt giới hạn ${data.dailyLimit} lần scrape hôm nay.`,
    };
  }
  
  data.scrapeCount += 1;
  data.lastScrapeTime = new Date().toISOString();
  saveRateLimitData(data);
  
  return {
    success: true,
    remaining: data.dailyLimit - data.scrapeCount,
    limit: data.dailyLimit,
  };
}

export function getRateLimitStatus(): RateLimitData {
  return loadRateLimitData();
}

export function setDailyLimit(limit: number): void {
  if (limit < 1 || limit > 1000) {
    throw new Error('Giới hạn phải từ 1 đến 1000');
  }
  
  const data = loadRateLimitData();
  data.dailyLimit = limit;
  saveRateLimitData(data);
}

export function resetDailyCount(): void {
  const data = loadRateLimitData();
  data.scrapeCount = 0;
  data.lastResetDate = getTodayDate();
  saveRateLimitData(data);
}
