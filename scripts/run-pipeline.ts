
import dotenv from 'dotenv';
dotenv.config(); // Ensure env vars are loaded

import { XComScraper } from '../lib/xcom-scraper';
import { dbOperations } from '../lib/database';
import { processPostWithAI } from '../lib/ai-processor';
import { sendDiscordNotification } from '../lib/discord';

// Hardcoded Webhook for verification (User provided)
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";

function parseEnvInt(name: string, defaultValue: number) {
    const raw = process.env[name];
    if (!raw) return defaultValue;
    const value = parseInt(raw, 10);
    return Number.isFinite(value) ? value : defaultValue;
}

export async function runPipeline() {
    console.log("🚀 Starting News Pipeline: Scrape -> AI -> Discord");
    console.log("--------------------------------------------------");

    if (!DISCORD_WEBHOOK_URL) {
        console.error("❌ DISCORD_WEBHOOK_URL is missing in .env");
        return;
    }

    const AI_DELAY_MS = parseEnvInt('PIPELINE_AI_DELAY_MS', 3000);

    const scraper = new XComScraper();
    await scraper.init();

    try {
        // 1. Scrape Configs (Enabled only)
        const configs = dbOperations.getAllSearchConfigs().filter(c => c.enabled);

        // For testing, just pick one config (Gemini or AI) to save tokens/time
        // const targetConfigs = configs.filter(c => c.keyword.toLowerCase().includes('gemini') || c.keyword.toLowerCase().includes('ai')).slice(0, 1);
        const targetConfigs = configs; // Run all enabled for real test

        console.log(`📋 Processing ${targetConfigs.length} search configurations.`);

        const results = await scraper.scrapeMultipleSearches(targetConfigs);

        let totalNewPosts = 0;
        for (const [configId, posts] of results.entries()) {
            console.log(`\n🔍 Config ID ${configId}: Found ${posts.length} posts.`);

            for (const post of posts) {
                dbOperations.saveScrapedPost({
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

        // 2. Process pending posts with AI and send to Discord (no long wait)
        console.log("\n📤 Processing and sending pending posts to Discord...");

        const pendingPosts = dbOperations.getPendingDiscordPosts();
        console.log(`📋 Found ${pendingPosts.length} posts to process with AI.`);

        if (pendingPosts.length === 0) {
            console.log("✅ No pending posts to process!");
            return;
        }

        let sentCount = 0;
        let skippedCount = 0;
        let errorCount = 0;

        for (const post of pendingPosts) {
            console.log(`\n🤖 [${sentCount + skippedCount + 1}/${pendingPosts.length}] Processing: ${post.author}`);
            console.log(`   ${post.content.substring(0, 70)}...`);

            try {
                const analysis = await processPostWithAI(post.content, post.author);

                if (analysis.isQuality) {
                    console.log(`✅ Quality Content! Sending to Discord...`);
                    await sendDiscordNotification(DISCORD_WEBHOOK_URL, post, analysis);
                    dbOperations.markDiscordSent(post.post_id);
                    sentCount++;
                    console.log(`📤 Sent with AI translation!`);
                } else {
                    console.log(`🚫 Skipped: ${analysis.reason}`);

                    if (analysis.reason === 'Missing API Key' || analysis.reason === 'AI Error' || analysis.reason === 'AI Processing Error') {
                        console.log('⚠️  Giữ trạng thái pending để chạy lại khi AI sẵn sàng.');
                        errorCount++;
                    } else {
                        dbOperations.markDiscordSent(post.post_id);
                        skippedCount++;
                    }
                }

                if (sentCount + skippedCount < pendingPosts.length) {
                    await new Promise(r => setTimeout(r, AI_DELAY_MS));
                }
            } catch (error: any) {
                console.error(`❌ AI Processing Error: ${error?.message || error}`);
                errorCount++;
            }
        }

        console.log(`\n📊 Results: Sent: ${sentCount}, Skipped: ${skippedCount}, Errors: ${errorCount}`);

    } catch (error) {
        console.error("❌ Pipeline Error:", error);
    } finally {
        await scraper.close();
        console.log("\n--------------------------------------------------");
        console.log("🏁 Pipeline Finished.");
    }
}

// Check for API Key
if (!process.env.GEMINI_API_KEY) {
    console.error("⚠️  MISSING GEMINI_API_KEY in .env file! AI features will fail.");
}

if (import.meta.url === `file://${process.argv[1]}`) {
    runPipeline();
}
