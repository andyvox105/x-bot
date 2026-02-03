
import dotenv from 'dotenv';
dotenv.config();

import { dbOperations, ScrapedPost } from '../lib/database';
import { sendDiscordNotification, AIAnalysisResult } from '../lib/discord';
import { translateToVietnamese } from '../lib/hana-api';

const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";

// Config
const DELAY_BETWEEN_POSTS_MS = 5000; // 5s between posts (HANA API has no strict rate limit)
const MAX_RETRIES = 3;

// Sleep function with countdown
async function sleepWithLog(ms: number, reason: string) {
    const seconds = Math.ceil(ms / 1000);
    console.log(`⏳ ${reason} - Waiting ${seconds}s...`);
    await new Promise(r => setTimeout(r, ms));
}

// Translation function with retry logic using HANA API
async function translatePost(content: string, author: string, retryCount = 0): Promise<AIAnalysisResult> {
    if (!process.env.HANA_API_KEY) {
        console.error("❌ Error: HANA_API_KEY is missing in .env");
        return { isQuality: true, jpTranslation: "N/A", viTranslation: "N/A" };
    }

    try {
        // Translate to Vietnamese using HANA API
        const viTranslation = await translateToVietnamese(content, `X.com post by ${author}`);

        return {
            isQuality: true,
            viTranslation: viTranslation,
            jpTranslation: "N/A" // Only translate to Vietnamese
        };

    } catch (error: any) {
        // Retry on rate limit (429)
        if (error?.status === 429 && retryCount < MAX_RETRIES) {
            const retryDelay = 10000; // 10s

            console.log(`⚠️ Rate limit hit. Retry ${retryCount + 1}/${MAX_RETRIES}...`);
            await sleepWithLog(retryDelay, "Rate limit");
            return translatePost(content, author, retryCount + 1);
        }

        console.error("Translation Error:", error?.message || error);
        // Still send to Discord even without translation
        return {
            isQuality: true,
            jpTranslation: "N/A",
            viTranslation: "Unable to translate"
        };
    }
}

async function sendPendingPosts() {
    console.log("📤 Sending scraped posts not yet sent to Discord...");
    console.log("================================================");

    if (!process.env.HANA_API_KEY) {
        console.error("❌ HANA_API_KEY is missing in .env");
        return;
    }

    const pendingPosts = await dbOperations.getPendingDiscordPosts();
    console.log(`📋 Found ${pendingPosts.length} posts not sent to Discord.`);
    console.log(`⏱️  Estimated time: ~${Math.ceil(pendingPosts.length * DELAY_BETWEEN_POSTS_MS / 60000)} minutes\n`);

    if (pendingPosts.length === 0) {
        console.log("✅ No posts to send!");
        return;
    }

    let sentCount = 0;
    let errorCount = 0;

    for (const post of pendingPosts) {
        console.log(`\n📝 [${sentCount + 1}/${pendingPosts.length}] ${post.author}`);
        console.log(`   ${post.content.substring(0, 60)}...`);

        try {
            // Rate limit: wait between requests
            if (sentCount > 0) {
                await sleepWithLog(DELAY_BETWEEN_POSTS_MS, "Rate limit protection");
            }

            // Translate post
            const analysis = await translatePost(post.content, post.author);

            // Send to Discord - use metrics from database (if any)
            await sendDiscordNotification(DISCORD_WEBHOOK_URL, {
                ...post,
                metrics: post.metrics || { likes: 0, retweets: 0, replies: 0, views: 0 }
            }, analysis);

            // Mark as sent
            await dbOperations.markDiscordSent(post.post_id);
            sentCount++;
            console.log(`✅ Sent!`);

        } catch (error: any) {
            console.error(`❌ Error: ${error?.message || error}`);
            errorCount++;
        }
    }

    console.log("\n================================================");
    console.log(`🏁 Complete! Sent: ${sentCount}, Errors: ${errorCount}`);
}

// Run
sendPendingPosts();
