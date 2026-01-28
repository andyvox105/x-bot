import fs from 'fs';
import path from 'path';

const dataDir = path.join(process.cwd(), 'data');
const configsPath = path.join(dataDir, 'search-configs.json');
const postsPath = path.join(dataDir, 'scraped-posts.json');

// Đảm bảo thư mục data tồn tại
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Khởi tạo file nếu chưa tồn tại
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
  discord_sent?: boolean;  // Đánh dấu đã gửi Discord chưa
  metrics?: {              // Thêm metrics
    likes: number;
    retweets: number;
    replies: number;
    views: number;
  };
}

// Helper functions để đọc/ghi file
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

  // Lấy các bài chưa gửi Discord
  getPendingDiscordPosts: (): ScrapedPost[] => {
    const posts = readPosts();
    return posts.filter(p => !p.discord_sent);
  },

  // Đánh dấu bài đã gửi Discord
  markDiscordSent: (postId: string) => {
    const posts = readPosts();
    const index = posts.findIndex(p => p.post_id === postId);
    if (index !== -1) {
      posts[index].discord_sent = true;
      writePosts(posts);
    }
  },

  // Set trạng thái đã gửi Discord (dùng để resend/reset)
  setDiscordSent: (postId: string, sent: boolean) => {
    const posts = readPosts();
    const index = posts.findIndex(p => p.post_id === postId);
    if (index !== -1) {
      posts[index].discord_sent = sent;
      writePosts(posts);
    }
  },
};
