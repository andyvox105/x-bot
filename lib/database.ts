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
    const newId = configs.length > 0 
      ? Math.max(...configs.map(c => c.id || 0)) + 1 
      : 1;
    
    const newConfig: SearchConfig = {
      ...config,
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
};
