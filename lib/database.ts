import fs from 'fs';
import path from 'path';

const dataDir = path.join(process.cwd(), 'data');
const configsPath = path.join(dataDir, 'search-configs.json');
const postsPath = path.join(dataDir, 'scraped-posts.json');

// Ensure data directory exists
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Initialize files if they don't exist
if (!fs.existsSync(configsPath)) {
  fs.writeFileSync(configsPath, JSON.stringify([], null, 2));
}

if (!fs.existsSync(postsPath)) {
  fs.writeFileSync(postsPath, JSON.stringify([], null, 2));
}

export interface SearchConfig {
  id?: number;
  keyword: string;
  description?: string;
  enabled?: boolean;
  language?: string;    // e.g. "en"
  min_faves?: number;   // e.g. 100
  min_retweets?: number;// e.g. 50
  min_replies?: number; // e.g. 10
  verified_only?: boolean; // Filter for verified accounts
  time_window_hours?: number; // e.g. 24 for last 24h
  created_at?: string;
  updated_at?: string;
}

export interface ScrapedPost {
  id?: number;
  search_config_id: number;
  post_id: string;
  author: string;
  content: string;
  timestamp: string;
  url: string;
  scraped_at?: string;
  discord_sent?: boolean;      // Flag: sent to Discord
  discord_sent_date?: string;  // Date sent to Discord (YYYY-MM-DD) to avoid duplicates
  metrics?: {
    likes: number;
    retweets: number;
    replies: number;
    views: number;
  };
}

// Helper functions to read/write files
function readConfigs(): SearchConfig[] {
  try {
    const data = fs.readFileSync(configsPath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

function writeConfigs(configs: SearchConfig[]) {
  fs.writeFileSync(configsPath, JSON.stringify(configs, null, 2));
}

function readPosts(): ScrapedPost[] {
  try {
    const data = fs.readFileSync(postsPath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

function writePosts(posts: ScrapedPost[]) {
  fs.writeFileSync(postsPath, JSON.stringify(posts, null, 2));
}

export const dbOperations = {
  // Search Configs
  getAllSearchConfigs: (): SearchConfig[] => {
    const configs = readConfigs();
    return configs.sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });
  },

  getSearchConfig: (id: number): SearchConfig | undefined => {
    const configs = readConfigs();
    return configs.find(c => c.id === id);
  },

  createSearchConfig: (config: Omit<SearchConfig, 'id' | 'created_at' | 'updated_at'>): number => {
    const configs = readConfigs();

    // Deduplication check: case-insensitive keyword match
    const existing = configs.find(c => c.keyword.toLowerCase() === config.keyword.toLowerCase());
    if (existing && existing.id) {
      console.log(`⚠️ Config for "${config.keyword}" already exists (ID: ${existing.id}). Skipping creation.`);
      return existing.id;
    }

    const newId = configs.length > 0
      ? Math.max(...configs.map(c => c.id || 0)) + 1
      : 1;

    const newConfig: SearchConfig = {
      // Default values for "Viral" scraping (User Request)
      language: 'en',
      verified_only: true,
      time_window_hours: 168, // 7 days
      min_faves: 1000,
      min_retweets: 200,
      min_replies: 100,
      ...config, // Override defaults if provided
      id: newId,
      enabled: config.enabled !== false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    configs.push(newConfig);
    writeConfigs(configs);
    return newId;
  },

  updateSearchConfig: (id: number, config: Partial<SearchConfig>) => {
    const configs = readConfigs();
    const index = configs.findIndex(c => c.id === id);

    if (index === -1) {
      throw new Error('Config not found');
    }

    const updatedConfig = {
      ...configs[index],
      ...config,
      id,
      updated_at: new Date().toISOString(),
    };

    // Convert enabled boolean to proper format
    if (config.enabled !== undefined) {
      updatedConfig.enabled = config.enabled;
    }

    configs[index] = updatedConfig;
    writeConfigs(configs);
    return updatedConfig;
  },

  deleteSearchConfig: (id: number) => {
    const configs = readConfigs();
    const filtered = configs.filter(c => c.id !== id);
    writeConfigs(filtered);

    // Also delete related posts
    const posts = readPosts();
    const filteredPosts = posts.filter(p => p.search_config_id !== id);
    writePosts(filteredPosts);
  },

  // Scraped Posts
  saveScrapedPost: (post: Omit<ScrapedPost, 'id' | 'scraped_at'>) => {
    const posts = readPosts();

    // Check if post already exists
    const exists = posts.some(p => p.post_id === post.post_id);
    if (exists) {
      return; // Skip duplicate
    }

    const newId = posts.length > 0
      ? Math.max(...posts.map(p => p.id || 0)) + 1
      : 1;

    const newPost: ScrapedPost = {
      ...post,
      id: newId,
      scraped_at: new Date().toISOString(),
    };

    posts.push(newPost);
    writePosts(posts);
  },

  getScrapedPosts: (searchConfigId?: number, limit: number = 50): ScrapedPost[] => {
    let posts = readPosts();

    if (searchConfigId) {
      posts = posts.filter(p => p.search_config_id === searchConfigId);
    }

    // Sort by scraped_at descending
    posts.sort((a, b) => {
      const dateA = new Date(a.scraped_at || 0).getTime();
      const dateB = new Date(b.scraped_at || 0).getTime();
      return dateB - dateA;
    });

    return posts.slice(0, limit);
  },

  // Get posts not sent to Discord today
  getPendingDiscordPosts: (): ScrapedPost[] => {
    const posts = readPosts();
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    // Only get posts not sent today
    return posts.filter(p => !p.discord_sent || p.discord_sent_date !== today);
  },

  // Get posts eligible to send today (not sent today)
  getTodayEligiblePosts: (): ScrapedPost[] => {
    const posts = readPosts();
    const today = new Date().toISOString().split('T')[0];
    // Get posts not yet sent today
    return posts.filter(p => p.discord_sent_date !== today);
  },

  // Mark post as sent to Discord with date
  markDiscordSent: (postId: string) => {
    const posts = readPosts();
    const index = posts.findIndex(p => p.post_id === postId);
    if (index !== -1) {
      const today = new Date().toISOString().split('T')[0];
      posts[index].discord_sent = true;
      posts[index].discord_sent_date = today;
      writePosts(posts);
    }
  },

  // Set Discord sent status (for resend/reset)
  setDiscordSent: (postId: string, sent: boolean) => {
    const posts = readPosts();
    const index = posts.findIndex(p => p.post_id === postId);
    if (index !== -1) {
      posts[index].discord_sent = sent;
      if (!sent) {
        posts[index].discord_sent_date = undefined;
      }
      writePosts(posts);
    }
  },

  // Count today's eligible posts
  countTodayEligiblePosts: (): number => {
    const posts = readPosts();
    const today = new Date().toISOString().split('T')[0];
    return posts.filter(p => p.discord_sent_date !== today).length;
  },

  // Cleanup old posts not sent to Discord (older than X days)
  // Helps free up eligible pool and ensures new posts are prioritized
  cleanupOldPosts: (maxAgeDays: number = 3): { deleted: number; remaining: number } => {
    const posts = readPosts();
    const now = new Date();
    const cutoffTime = now.getTime() - (maxAgeDays * 24 * 60 * 60 * 1000);

    // Keep posts that:
    // 1. Were sent to Discord (keep history)
    // 2. OR are still new (within maxAgeDays)
    const postsToKeep = posts.filter(p => {
      // If sent to Discord, keep (history)
      if (p.discord_sent) return true;

      // If not sent, check age
      const scrapedAt = new Date(p.scraped_at || p.timestamp).getTime();
      return scrapedAt >= cutoffTime;
    });

    const deletedCount = posts.length - postsToKeep.length;

    if (deletedCount > 0) {
      writePosts(postsToKeep);
      console.log(`🧹 Cleaned up ${deletedCount} old posts (> ${maxAgeDays} days, not sent to Discord).`);
    }

    return { deleted: deletedCount, remaining: postsToKeep.length };
  },

  // Get overview statistics
  getStats: (): { total: number; sent: number; pending: number; oldUnsent: number } => {
    const posts = readPosts();
    const today = new Date().toISOString().split('T')[0];
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

    const sent = posts.filter(p => p.discord_sent).length;
    const pending = posts.filter(p => !p.discord_sent).length;
    const oldUnsent = posts.filter(p => {
      if (p.discord_sent) return false;
      const scrapedAt = new Date(p.scraped_at || p.timestamp);
      return scrapedAt < threeDaysAgo;
    }).length;

    return { total: posts.length, sent, pending, oldUnsent };
  },
};
