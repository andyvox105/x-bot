import { prisma } from './prisma';
import { Prisma } from '@prisma/client';

export interface SearchConfig {
  id: string; // Changed from number to string for UUID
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
  maxPosts?: number;     // Added from schema
  minEngagement?: number; // Added from schema
}

export interface ScrapedPost {
  id?: string;           // Changed from number to string for UUID
  search_config_id: string | null; // Changed from number to string | null
  post_id: string;
  author: string;
  content: string;
  timestamp: string;
  url: string;
  scraped_at?: string;
  discord_sent?: boolean;      // Flag: sent to Discord
  discord_sent_date?: string;  // Date sent to Discord (YYYY-MM-DD) to avoid duplicates
  translated_text?: string;    // Added for translation
  aiAnalysis?: any;            // Added for AI analysis result (JSON)
  quality_score?: number;      // Added for AI score
  metrics?: {                  // Added metrics
    likes?: number;
    retweets?: number;
    replies?: number;
    views?: number;
  };
}

export const dbOperations = {
  // Search Configs
  getAllSearchConfigs: async (): Promise<SearchConfig[]> => {
    const configs = await prisma.searchConfig.findMany({
      orderBy: { createdAt: 'desc' }
    });

    return configs.map(c => ({
      id: c.id,
      keyword: c.keyword,
      enabled: c.enabled,
      maxPosts: c.maxPosts,
      min_faves: c.minFaves,
      min_retweets: c.minRetweets,
      minEngagement: c.minEngagement,
      created_at: c.createdAt.toISOString(),
    }));
  },

  getSearchConfig: async (id: string): Promise<SearchConfig | null> => {
    const config = await prisma.searchConfig.findUnique({
      where: { id }
    });

    if (!config) return null;

    return {
      id: config.id,
      keyword: config.keyword,
      enabled: config.enabled,
      maxPosts: config.maxPosts,
      min_faves: config.minFaves,
      min_retweets: config.minRetweets,
      minEngagement: config.minEngagement,
      created_at: config.createdAt.toISOString(),
    };
  },

  createSearchConfig: async (config: Omit<SearchConfig, 'id' | 'created_at' | 'updated_at'>): Promise<string> => {
    // Deduplication check: case-insensitive keyword match
    const existing = await prisma.searchConfig.findFirst({
      where: {
        keyword: {
          equals: config.keyword,
          mode: 'insensitive'
        }
      }
    });

    if (existing) {
      console.log(`⚠️ Config for "${config.keyword}" already exists (ID: ${existing.id}). Skipping creation.`);
      return existing.id;
    }

    const newConfig = await prisma.searchConfig.create({
      data: {
        keyword: config.keyword,
        enabled: config.enabled !== false,
        minFaves: config.min_faves || 1000,
        minRetweets: config.min_retweets || 200,
        minEngagement: config.minEngagement || 0,
        maxPosts: config.maxPosts || 10,
      }
    });

    return newConfig.id;
  },

  updateSearchConfig: async (id: string, config: Partial<SearchConfig>) => {
    const data: Prisma.SearchConfigUpdateInput = {};

    if (config.keyword) data.keyword = config.keyword;
    if (config.enabled !== undefined) data.enabled = config.enabled;
    if (config.min_faves !== undefined) data.minFaves = config.min_faves;
    if (config.min_retweets !== undefined) data.minRetweets = config.min_retweets;
    if (config.minEngagement !== undefined) data.minEngagement = config.minEngagement;
    if (config.maxPosts !== undefined) data.maxPosts = config.maxPosts;

    const updated = await prisma.searchConfig.update({
      where: { id },
      data
    });

    return updated;
  },

  deleteSearchConfig: async (id: string) => {
    await prisma.searchConfig.delete({
      where: { id }
    });
  },

  // Scraped Posts
  saveScrapedPost: async (post: Omit<ScrapedPost, 'id' | 'scraped_at'>) => {
    // Check if post already exists
    const exists = await prisma.scrapedPost.findUnique({
      where: { postId: post.post_id }
    });

    // If exists, update metrics only? Or skip?
    // Let's update metrics if exists, as engagement might increase
    if (exists) {
      if (post.metrics) {
        await prisma.scrapedPost.update({
          where: { postId: post.post_id },
          data: { metrics: post.metrics as any }
        });
      }
      return;
    }

    await prisma.scrapedPost.create({
      data: {
        postId: post.post_id,
        url: post.url,
        content: post.content,
        author: post.author,
        postedAt: post.timestamp ? new Date(post.timestamp) : null,
        scrapedAt: new Date(),
        searchConfigId: post.search_config_id,
        discordSent: post.discord_sent || false,
        discordSentDate: post.discord_sent_date ? new Date(post.discord_sent_date) : null,
        translatedText: post.translated_text,
        aiAnalysis: post.aiAnalysis,
        qualityScore: post.quality_score,
        metrics: post.metrics as any,
      }
    });
  },

  getScrapedPosts: async (searchConfigId?: string, limit: number = 50): Promise<ScrapedPost[]> => {
    const where: Prisma.ScrapedPostWhereInput = {};
    if (searchConfigId) {
      where.searchConfigId = searchConfigId;
    }

    const posts = await prisma.scrapedPost.findMany({
      where,
      orderBy: { scrapedAt: 'desc' },
      take: limit
    });

    return posts.map(p => ({
      id: p.id,
      post_id: p.postId,
      url: p.url,
      content: p.content,
      author: p.author,
      timestamp: p.postedAt?.toISOString() || '',
      scraped_at: p.scrapedAt.toISOString(),
      search_config_id: p.searchConfigId,
      discord_sent: p.discordSent,
      discord_sent_date: p.discordSentDate?.toISOString().split('T')[0],
      translated_text: p.translatedText || undefined,
      aiAnalysis: p.aiAnalysis || undefined,
      quality_score: p.qualityScore || 0,
      metrics: (p.metrics as any) || undefined,
    }));
  },

  getPendingDiscordPosts: async (): Promise<ScrapedPost[]> => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const posts = await prisma.scrapedPost.findMany({
      where: {
        OR: [
          { discordSent: false },
          { discordSentDate: { lt: today } }
        ]
      }
    });

    return posts.map(p => ({
      id: p.id,
      post_id: p.postId,
      url: p.url,
      content: p.content,
      author: p.author,
      timestamp: p.postedAt?.toISOString() || '',
      scraped_at: p.scrapedAt.toISOString(),
      search_config_id: p.searchConfigId,
      discord_sent: p.discordSent,
      discord_sent_date: p.discordSentDate?.toISOString().split('T')[0],
      translated_text: p.translatedText || undefined,
      aiAnalysis: p.aiAnalysis || undefined,
      quality_score: p.qualityScore || 0,
      metrics: (p.metrics as any) || undefined,
    }));
  },

  getTodayEligiblePosts: async (): Promise<ScrapedPost[]> => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get posts NOT sent today (sentDate is null or < today)
    const posts = await prisma.scrapedPost.findMany({
      where: {
        OR: [
          { discordSentDate: null },
          { discordSentDate: { lt: today } }
        ]
      }
    });

    return posts.map(p => ({
      id: p.id,
      post_id: p.postId,
      url: p.url,
      content: p.content,
      author: p.author,
      timestamp: p.postedAt?.toISOString() || '',
      scraped_at: p.scrapedAt.toISOString(),
      search_config_id: p.searchConfigId,
      discord_sent: p.discordSent,
      discord_sent_date: p.discordSentDate?.toISOString().split('T')[0],
      translated_text: p.translatedText || undefined,
      aiAnalysis: p.aiAnalysis || undefined,
      quality_score: p.qualityScore || 0,
      metrics: (p.metrics as any) || undefined,
    }));
  },

  markDiscordSent: async (postId: string) => {
    // Check if post exists first
    const post = await prisma.scrapedPost.findUnique({ where: { postId } });
    if (!post) return;

    await prisma.scrapedPost.update({
      where: { postId },
      data: {
        discordSent: true,
        discordSentDate: new Date()
      }
    });
  },

  setDiscordSent: async (postId: string, sent: boolean) => {
    const post = await prisma.scrapedPost.findUnique({ where: { postId } });
    if (!post) return;

    await prisma.scrapedPost.update({
      where: { postId },
      data: {
        discordSent: sent,
        discordSentDate: sent ? new Date() : null
      }
    });
  },

  countTodayEligiblePosts: async (): Promise<number> => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const count = await prisma.scrapedPost.count({
      where: {
        OR: [
          { discordSentDate: null },
          { discordSentDate: { lt: today } }
        ]
      }
    });
    return count;
  },

  cleanupOldPosts: async (maxAgeDays: number = 3): Promise<{ deleted: number; remaining: number }> => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - maxAgeDays);

    // Delete posts derived from logic:
    // NOT sent to Discord AND older than cutoff
    const deleteResult = await prisma.scrapedPost.deleteMany({
      where: {
        discordSent: false,
        scrapedAt: {
          lt: cutoffDate
        }
      }
    });

    const remaining = await prisma.scrapedPost.count();

    if (deleteResult.count > 0) {
      console.log(`🧹 Cleaned up ${deleteResult.count} old posts (> ${maxAgeDays} days, not sent to Discord).`);
    }

    return { deleted: deleteResult.count, remaining };
  },

  getStats: async (): Promise<{ total: number; sent: number; pending: number; oldUnsent: number }> => {
    const total = await prisma.scrapedPost.count();
    const sent = await prisma.scrapedPost.count({ where: { discordSent: true } });
    const pending = await prisma.scrapedPost.count({ where: { discordSent: false } });

    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

    const oldUnsent = await prisma.scrapedPost.count({
      where: {
        discordSent: false,
        scrapedAt: { lt: threeDaysAgo }
      }
    });

    return { total, sent, pending, oldUnsent };
  },
};

