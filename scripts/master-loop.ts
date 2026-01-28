
import dotenv from 'dotenv';
dotenv.config();

import { XComScraper } from '../lib/xcom-scraper';
import { dbOperations } from '../lib/database';

async function scrapePosts() {
    console.log("🔍 Scraping posts from configured keywords...");
    
    const scraper = new XComScraper();
    await scraper.init();

    try {
        // Lấy tất cả configs đã enable
        const configs = dbOperations.getAllSearchConfigs().filter(c => c.enabled);
        console.log(`📋 Processing ${configs.length} search configurations.`);

        const results = await scraper.scrapeMultipleSearches(configs);
        let totalNewPosts = 0;

        for (const [configId, posts] of results.entries()) {
            console.log(`🔍 Config ID ${configId}: Found ${posts.length} posts.`);
            
            for (const post of posts) {
                // Lưu vào database (tự động skip duplicate)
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

        console.log(`✅ Scraping complete! Found ${totalNewPosts} new posts.`);
        return totalNewPosts;

    } catch (error) {
        console.error("❌ Scraping Error:", error);
        return 0;
    } finally {
        await scraper.close();
    }
}

async function sendPendingToDiscord() {
    console.log("📤 Processing and sending pending posts to Discord...");
    
    const pendingPosts = dbOperations.getPendingDiscordPosts();
    console.log(`📋 Found ${pendingPosts.length} posts to process with AI.`);

    if (pendingPosts.length === 0) {
        console.log("✅ No pending posts to process!");
        return;
    }

    // Import AI processor và Discord sender
    const { processPostWithAI } = await import('../lib/ai-processor');
    const { sendDiscordNotification } = await import('../lib/discord');
    const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";

    let sentCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    for (const post of pendingPosts) {
        console.log(`\n🤖 [${sentCount + skippedCount + 1}/${pendingPosts.length}] Processing: ${post.author}`);
        console.log(`   ${post.content.substring(0, 70)}...`);

        try {
            // AI Processing: Filter + Translate
            const analysis = await processPostWithAI(post.content, post.author);

            if (analysis.isQuality) {
                console.log(`✅ Quality Content! Sending to Discord...`);
                
                // Gửi Discord với AI translation
                await sendDiscordNotification(DISCORD_WEBHOOK_URL, post, analysis);
                
                // Đánh dấu đã gửi
                dbOperations.markDiscordSent(post.post_id);
                sentCount++;
                console.log(`📤 Sent with AI translation!`);
            } else {
                console.log(`🚫 Skipped: ${analysis.reason}`);
                // Nếu lỗi do thiếu API key / lỗi AI thì giữ pending để chạy lại sau
                if (analysis.reason === 'Missing API Key' || analysis.reason === 'AI Processing Error') {
                    console.log('⚠️  Giữ trạng thái pending để chạy lại khi AI sẵn sàng.');
                    errorCount++;
                } else {
                    // Skip thật sự (low quality) thì đánh dấu để không lặp lại
                    dbOperations.markDiscordSent(post.post_id);
                    skippedCount++;
                }
            }

            // Delay để tránh rate limit
            if (sentCount + skippedCount < pendingPosts.length) {
                console.log("⏳ Chờ 3s...");
                await new Promise(r => setTimeout(r, 3000));
            }

        } catch (error: any) {
            console.error(`❌ AI Processing Error: ${error?.message || error}`);
            errorCount++;
        }
    }

    console.log(`\n📊 Results: Sent: ${sentCount}, Skipped: ${skippedCount}, Errors: ${errorCount}`);
}

async function startMasterLoop() {
    console.log("♾️  STARTING OPTIMIZED NEWS LOOP");
    console.log("=====================================");
    console.log("📋 Quy trình:");
    console.log("   1. Cào tin từ keywords đã config");
    console.log("   2. Chờ 10 phút");
    console.log("   3. Gửi tin chất lượng vào Discord");
    console.log("   4. Lặp lại sau 20 phút");
    console.log("=====================================");

    // Config
    const SCRAPE_INTERVAL_MINUTES = 20; // Cào mỗi 20 phút
    const DISCORD_DELAY_MINUTES = 3;   // Chờ 3 phút sau khi cào xong

    // Infinite Loop
    while (true) {
        const cycleStart = new Date();
        console.log(`\n🕒 Cycle Start: ${cycleStart.toLocaleString()}`);

        try {
            // Phase 1: Scraping (không auto-discovery)
            console.log("\n📡 PHASE 1: Scraping posts...");
            const newPostsCount = await scrapePosts();

            if (newPostsCount > 0) {
                // Phase 2: Wait 10 minutes
                console.log(`\n⏳ PHASE 2: Waiting ${DISCORD_DELAY_MINUTES} minutes before sending to Discord...`);
                console.log(`💡 Lý do chờ: Để bài viết có thời gian tích lũy engagement tự nhiên`);
                await new Promise(r => setTimeout(r, DISCORD_DELAY_MINUTES * 60 * 1000));

                // Phase 3: Send to Discord
                console.log("\n📤 PHASE 3: Sending quality posts to Discord...");
                await sendPendingToDiscord();
            } else {
                console.log("ℹ️  No new posts found, skipping Discord phase.");
            }

        } catch (error) {
            console.error("❌ CRITICAL LOOP ERROR:", error);
        }

        const cycleEnd = new Date();
        const cycleDuration = Math.round((cycleEnd.getTime() - cycleStart.getTime()) / 1000 / 60);
        console.log(`\n✅ Cycle Complete (took ${cycleDuration} minutes).`);
        console.log(`💤 Sleeping for ${SCRAPE_INTERVAL_MINUTES} minutes...`);

        // Wait before next cycle
        await new Promise(r => setTimeout(r, SCRAPE_INTERVAL_MINUTES * 60 * 1000));
    }
}

// Start
startMasterLoop();
