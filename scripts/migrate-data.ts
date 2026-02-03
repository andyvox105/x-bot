import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

// Paths to existing JSON files
const DATA_DIR = path.join(process.cwd(), 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SEARCH_CONFIGS_FILE = path.join(DATA_DIR, 'search-configs.json');
const POSTS_FILE = path.join(DATA_DIR, 'scraped-posts.json');

async function main() {
    console.log('🚀 Starting migration from JSON to PostgreSQL...');

    // 1. Migrate Accounts
    if (fs.existsSync(ACCOUNTS_FILE)) {
        console.log('\n📦 Migrating Accounts...');
        const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf-8'));

        for (const acc of accounts) {
            // Skip if already exists
            const existing = await prisma.account.findFirst({ where: { id: acc.id } });
            if (existing) {
                console.log(`   ⏭️  Account "${acc.name}" already exists. Skipping.`);
                continue;
            }

            await prisma.account.create({
                data: {
                    id: acc.id,
                    name: acc.name,
                    cookies: acc.cookies, // Prisma handles JSON automatically
                    enabled: acc.enabled !== false,
                    cookieStatus: acc.cookieStatus || 'unknown',
                    cookieStatusMessage: acc.cookieStatusMessage,
                    scrapeCount: acc.rateLimit?.scrapeCount || 0,
                    dailyLimit: acc.rateLimit?.dailyLimit || 50,
                    lastResetDate: acc.rateLimit?.lastResetDate,
                    createdAt: acc.createdAt ? new Date(acc.createdAt) : new Date(),
                    lastUsed: acc.lastUsed ? new Date(acc.lastUsed) : null,
                }
            });
            console.log(`   ✅ Migrated account: ${acc.name}`);
        }
    }

    // 2. Migrate Search Configs
    if (fs.existsSync(SEARCH_CONFIGS_FILE)) {
        console.log('\n📦 Migrating Search Configs...');
        const configs = JSON.parse(fs.readFileSync(SEARCH_CONFIGS_FILE, 'utf-8'));

        for (const cfg of configs) {
            // Prisma requires ID to be String, but JSON might have numbers
            const strId = String(cfg.id);

            const existing = await prisma.searchConfig.findFirst({ where: { id: strId } });
            if (existing) {
                console.log(`   ⏭️  Config "${cfg.keyword}" already exists. Skipping.`);
                continue;
            }

            await prisma.searchConfig.create({
                data: {
                    id: strId,
                    keyword: cfg.keyword,
                    maxPosts: cfg.maxPosts || 10,
                    minFaves: cfg.minFaves || 0,
                    minRetweets: cfg.minRetweets || 0,
                    minEngagement: cfg.minEngagement || 0,
                    enabled: cfg.enabled !== false,
                    createdAt: cfg.createdAt ? new Date(cfg.createdAt) : new Date(),
                }
            });
            console.log(`   ✅ Migrated config: ${cfg.keyword}`);
        }
    }

    // 3. Migrate Scraped Posts
    if (fs.existsSync(POSTS_FILE)) {
        console.log('\n📦 Migrating Scraped Posts (this may take a while)...');
        const posts = JSON.parse(fs.readFileSync(POSTS_FILE, 'utf-8'));
        let count = 0;

        for (const post of posts) {
            // Check duplicate
            const existing = await prisma.scrapedPost.findUnique({ where: { postId: post.post_id } });
            if (existing) continue;

            try {
                await prisma.scrapedPost.create({
                    data: {
                        postId: post.post_id,
                        url: post.url || `https://x.com/i/web/status/${post.post_id}`,
                        content: post.content || '',
                        author: post.author || 'unknown',
                        postedAt: post.posted_at ? new Date(post.posted_at) : null,
                        scrapedAt: post.scraped_at ? new Date(post.scraped_at) : new Date(),
                        translatedText: post.translated_text,
                        aiAnalysis: post.ai_analysis,
                        qualityScore: post.quality_score, // Map snake_case to camelCase
                        metrics: post.metrics || undefined, // Map metrics if valid
                        discordSent: post.discord_sent || false,
                        discordSentDate: post.discord_sent_date ? new Date(post.discord_sent_date) : null,
                        searchConfigId: post.search_config_id ? String(post.search_config_id) : null, // Convert to String
                    }
                });
                count++;
                if (count % 50 === 0) process.stdout.write('.');
            } catch (e) {
                console.error(`\n   ❌ Failed to migrate post ${post.post_id}:`, e);
            }
        }
        console.log(`\n   ✅ Migrated ${count} posts.`);
    }

    console.log('\n🎉 Migration completed successfully!');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
