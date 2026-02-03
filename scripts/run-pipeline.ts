
import dotenv from 'dotenv';
dotenv.config();

import { XComScraper } from '../lib/xcom-scraper';
import { dbOperations } from '../lib/database';
import { selectTopQualityPosts } from '../lib/ai-processor';
import { sendDiscordNotification, sendCookieExpiryNotification } from '../lib/discord';
import { getAllAccounts } from '../lib/multi-account';

const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";
const DISCORD_ALERT_WEBHOOK_URL = process.env.DISCORD_ALERT_WEBHOOK_URL || DISCORD_WEBHOOK_URL;
const TOP_POSTS_COUNT = 3; // Number of top quality posts to send to Discord

export async function runPipeline() {
    console.log("🚀 Starting Daily News Pipeline");
    console.log("================================");
    console.log("📋 Process:");
    console.log("   1. Scrape posts from all keywords");
    console.log("   2. AI scores and filters top 3 quality posts");
    console.log("   3. Translate in detail with bullet points");
    console.log("   4. Send to Discord");
    console.log("================================\n");

    if (!DISCORD_WEBHOOK_URL) {
        console.error("❌ DISCORD_WEBHOOK_URL is missing in .env");
        return;
    }

    if (!process.env.HANA_API_KEY) {
        console.error("❌ HANA_API_KEY is missing in .env");
        return;
    }

    const scraper = new XComScraper();
    await scraper.init();

    const MAX_TOTAL_POSTS_PER_RUN = 20;

    // Helper to shuffle array
    function shuffleArray<T>(array: T[]): T[] {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    try {
        // PHASE 0: Cleanup old posts (> 3 days, not sent to Discord)
        const cleanup = await dbOperations.cleanupOldPosts(3);
        if (cleanup.deleted > 0) {
            console.log(`🧹 Deleted ${cleanup.deleted} old posts (> 3 days). Remaining: ${cleanup.remaining} posts.\n`);
        }

        // PHASE 1: Scrape all configs
        console.log("📡 PHASE 1: Scraping posts from all keywords...");
        console.log(`⚠️  Batch Limit: ${MAX_TOTAL_POSTS_PER_RUN} posts per run to save AI costs.\n`);

        const allConfigs = await dbOperations.getAllSearchConfigs();
        let configs = allConfigs.filter((c: any) => c.enabled);

        // Shuffle configs to ensure fairness (so we don't always scrape the same keywords if we hit the limit)
        configs = shuffleArray(configs);

        console.log(`📋 Processing ${configs.length} search configurations (Shuffled).`);

        const results = await scraper.scrapeMultipleSearches(configs, MAX_TOTAL_POSTS_PER_RUN);


        // ★ CHECK FOR EXPIRED ACCOUNTS AFTER SCRAPING ★
        const accounts = await getAllAccounts();
        const expiredAccounts = accounts.filter(acc => acc.cookieStatus === 'expired');
        const alertedAccounts = new Set<string>(); // Track đã gửi alert cho account nào

        if (expiredAccounts.length > 0) {
            console.log(`\n🔴 ALERT: ${expiredAccounts.length} account(s) have expired cookies!`);

            for (const acc of expiredAccounts) {
                console.log(`   - ${acc.name}: Cookie expired`);

                // Gửi thông báo Discord Alert (chỉ gửi 1 lần mỗi session, tránh duplicate)
                if (DISCORD_ALERT_WEBHOOK_URL && !alertedAccounts.has(acc.id)) {
                    await sendCookieExpiryNotification(DISCORD_ALERT_WEBHOOK_URL, acc.name);
                    alertedAccounts.add(acc.id);
                }
            }
        }

        let totalNewPosts = 0;
        const allScrapedPosts: any[] = [];

        for (const [configId, posts] of results.entries()) {
            console.log(`🔍 Config ID ${configId}: Found ${posts.length} posts.`);

            for (const post of posts) {
                // Save to database
                await dbOperations.saveScrapedPost({
                    search_config_id: configId,
                    post_id: post.postId,
                    author: post.author,
                    content: post.content,
                    timestamp: post.timestamp,
                    url: post.url,
                    metrics: post.metrics,
                });
                totalNewPosts++;
            }
        }

        console.log(`\n✅ Scraping complete! Found ${totalNewPosts} new posts.`);

        // Nếu TẤT CẢ account đều expired và không scrape được gì, dừng lại
        if (expiredAccounts.length === accounts.length && totalNewPosts === 0) {
            console.log("\n⛔ All accounts are expired! Cannot proceed with pipeline.");
            console.log("   Please update cookies in the Settings page.");
            return;
        }

        // PHASE 2: Get today's eligible posts (not sent today)
        console.log("\n🤖 PHASE 2: AI selecting top quality posts...\n");

        const eligiblePosts = await dbOperations.getTodayEligiblePosts();
        console.log(`📋 Found ${eligiblePosts.length} eligible posts for today (not sent today).`);

        if (eligiblePosts.length === 0) {
            console.log("✅ No eligible posts to process! All posts were already sent today.");
            return;
        }

        // AI scores and filters top N posts
        const topPosts = await selectTopQualityPosts(eligiblePosts, TOP_POSTS_COUNT);

        if (topPosts.length === 0) {
            console.log("❌ No quality posts found after AI filtering.");
            return;
        }

        // PHASE 3: Send top posts to Discord
        console.log(`\n📤 PHASE 3: Sending top ${topPosts.length} posts to Discord...\n`);

        let sentCount = 0;
        let failedCount = 0;

        for (const { post, score, analysis } of topPosts) {
            console.log(`\n🏆 [${sentCount + failedCount + 1}/${topPosts.length}] Score: ${score}/100`);
            console.log(`   Author: ${post.author}`);
            console.log(`   Content: ${post.content.substring(0, 80)}...`);

            if (analysis) {
                const success = await sendDiscordNotification(DISCORD_WEBHOOK_URL, post, analysis);

                if (success) {
                    await dbOperations.markDiscordSent(post.post_id);
                    sentCount++;
                    console.log(`   ✅ Sent to Discord!`);
                } else {
                    failedCount++;
                    console.log(`   ❌ Failed to send to Discord!`);
                }
            }

            // Delay between posts
            if (sentCount + failedCount < topPosts.length) {
                await new Promise(r => setTimeout(r, 2000));
            }
        }

        console.log(`\n📊 Results: Sent ${sentCount}/${topPosts.length} posts to Discord.`);
        if (failedCount > 0) {
            console.log(`⚠️ ${failedCount} post(s) failed to send. Check Discord webhook URL.`);
        }

    } catch (error) {
        console.error("❌ Pipeline Error:", error);
    } finally {
        await scraper.close();
        console.log("\n================================");
        console.log("🏁 Pipeline Finished.");
    }
}

if (import.meta.url === `file://${process.argv[1]}`) {
    runPipeline();
}
