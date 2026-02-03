// Script to test AI processor quickly (no scraping)
import dotenv from 'dotenv';
dotenv.config();

import { dbOperations } from '../lib/database';
import { selectTopQualityPosts } from '../lib/ai-processor';
import { sendDiscordNotification } from '../lib/discord';

const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";

async function testAI() {
    console.log("🧪 TEST AI PROCESSOR");
    console.log("===================\n");

    if (!process.env.HANA_API_KEY) {
        console.error("❌ HANA_API_KEY is missing in .env");
        return;
    }

    console.log("✅ HANA_API_KEY found:", process.env.HANA_API_KEY.substring(0, 10) + "...");

    // Get eligible posts from DB (previously scraped)
    const eligiblePosts = await dbOperations.getTodayEligiblePosts();
    console.log(`📋 Found ${eligiblePosts.length} eligible posts in database.\n`);

    if (eligiblePosts.length === 0) {
        console.log("❌ No posts to test. Please run scrape first.");
        return;
    }

    // Only test with first 5 posts
    const testPosts = eligiblePosts.slice(0, 5);
    console.log("🔍 Testing AI analysis with first 5 posts...\n");

    try {
        const topPosts = await selectTopQualityPosts(testPosts, 3);

        if (topPosts.length === 0) {
            console.log("❌ AI could not select any posts.");
            return;
        }

        console.log(`\n🏆 AI selected ${topPosts.length} top posts:`);
        for (const { post, score, analysis } of topPosts) {
            console.log(`\n  📝 Score: ${score}/100`);
            console.log(`  👤 Author: ${post.author}`);
            console.log(`  📄 Content: ${post.content.substring(0, 100)}...`);
            if (analysis?.summaryBullets) {
                console.log(`  📌 Summary:\n${analysis.summaryBullets}`);
            }
        }

        // Ask if user wants to send to Discord
        console.log("\n✅ AI test completed successfully!");
        console.log("To send to Discord, run: npm run send-pending");

    } catch (error) {
        console.error("❌ AI Error:", error);
    }
}

testAI();

