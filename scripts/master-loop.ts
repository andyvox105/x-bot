
import dotenv from 'dotenv';
dotenv.config();

import { XComScraper } from '../lib/xcom-scraper';
import { dbOperations } from '../lib/database';
import { selectTopQualityPosts } from '../lib/ai-processor';
import { sendDiscordNotification } from '../lib/discord';

// ============ CONFIGURATION ============
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";
const TOP_POSTS_COUNT = 3;           // Number of top quality posts to send to Discord daily
const MIN_POSTS_REQUIRED = 5;        // Minimum posts required before posting (so AI has enough choices)
const DAILY_POST_HOUR = 8;           // Hour to post (8:30)
const DAILY_POST_MINUTE = 30;        // Minute to post

// Daily scraping schedule (ensures we always have content)
const SCRAPE_SCHEDULE_HOURS = [6, 7, 8]; // Scrape at 6:00, 7:00, 8:00
// ========================================

async function scrapePosts(): Promise<number> {
    console.log("🔍 Scraping posts from configured keywords...");

    const scraper = new XComScraper();
    await scraper.init();

    try {
        const allConfigs = await dbOperations.getAllSearchConfigs();
        const configs = allConfigs.filter(c => c.enabled);
        console.log(`📋 Processing ${configs.length} search configurations.`);

        const results = await scraper.scrapeMultipleSearches(configs);
        let totalNewPosts = 0;

        for (const [configId, posts] of results.entries()) {
            console.log(`🔍 Config ID ${configId}: Found ${posts.length} posts.`);

            for (const post of posts) {
                await dbOperations.saveScrapedPost({
                    search_config_id: configId,
                    post_id: post.postId,
                    author: post.author,
                    content: post.content,
                    timestamp: post.timestamp,
                    url: post.url,
                    metrics: post.metrics, // This matches optional metrics in interface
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

async function selectAndSendTopPosts(): Promise<void> {
    console.log("🤖 Selecting top quality posts with AI...");

    // Get today's eligible posts (not sent today)
    const eligiblePosts = await dbOperations.getTodayEligiblePosts();
    console.log(`📋 Found ${eligiblePosts.length} eligible posts for today.`);

    if (eligiblePosts.length === 0) {
        console.log("✅ No eligible posts! All posts were already sent today.");
        return;
    }

    // AI scores and filters top N posts
    const topPosts = await selectTopQualityPosts(eligiblePosts, TOP_POSTS_COUNT);

    if (topPosts.length === 0) {
        console.log("❌ No quality posts found after AI filtering.");
        return;
    }

    // Send top posts to Discord
    console.log(`\n📤 Sending top ${topPosts.length} posts to Discord...\n`);

    let sentCount = 0;
    for (const { post, score, analysis } of topPosts) {
        console.log(`🏆 [${sentCount + 1}/${topPosts.length}] Score: ${score}/100 - ${post.author}`);

        if (analysis) {
            await sendDiscordNotification(DISCORD_WEBHOOK_URL, post, analysis);
            await dbOperations.markDiscordSent(post.post_id);
            sentCount++;
            console.log(`   ✅ Sent to Discord!`);
        }

        // Delay between posts
        if (sentCount < topPosts.length) {
            await new Promise(r => setTimeout(r, 2000));
        }
    }

    console.log(`\n📊 Results: Sent ${sentCount}/${TOP_POSTS_COUNT} top quality posts to Discord.`);
}

// Calculate milliseconds until target time (VN timezone)
function getMillisecondsUntil(targetHour: number, targetMinute: number): number {
    const now = new Date();
    // Convert to VN timezone (UTC+7)
    const vnNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));

    const target = new Date(vnNow);
    target.setHours(targetHour, targetMinute, 0, 0);

    // If past target time today, move to tomorrow
    if (vnNow >= target) {
        target.setDate(target.getDate() + 1);
    }

    return target.getTime() - vnNow.getTime();
}

function formatTime(ms: number): string {
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
}

// Get current hour in VN timezone
function getCurrentVNHour(): number {
    const vnNow = new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
    return new Date(vnNow).getHours();
}

// Find next scheduled scrape hour
function getNextScrapeHour(): number | null {
    const currentHour = getCurrentVNHour();
    // Find next scrape hour not yet passed
    for (const hour of SCRAPE_SCHEDULE_HOURS) {
        if (hour > currentHour) return hour;
    }
    // If all passed, return first hour of tomorrow
    return SCRAPE_SCHEDULE_HOURS[0];
}

// Check if it's posting time
function isPostTime(): boolean {
    const vnNow = new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
    const now = new Date(vnNow);
    return now.getHours() === DAILY_POST_HOUR && now.getMinutes() >= DAILY_POST_MINUTE;
}

// Check if posting time has passed today
function isPastPostTime(): boolean {
    const vnNow = new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
    const now = new Date(vnNow);
    if (now.getHours() > DAILY_POST_HOUR) return true;
    if (now.getHours() === DAILY_POST_HOUR && now.getMinutes() > DAILY_POST_MINUTE) return true;
    return false;
}

async function startMasterLoop() {
    console.log("♾️  STARTING DAILY NEWS BOT");
    console.log("=====================================");
    console.log("📋 Daily Schedule:");
    console.log(`   🔍 Scrape at: ${SCRAPE_SCHEDULE_HOURS.map(h => h + ':00').join(', ')}`);
    console.log(`   🕣 Post to Discord at: ${DAILY_POST_HOUR}:${String(DAILY_POST_MINUTE).padStart(2, '0')}`);
    console.log(`   📊 Posts per day: ${TOP_POSTS_COUNT} top quality`);
    console.log(`   🎯 Minimum required: ${MIN_POSTS_REQUIRED} eligible posts`);
    console.log("=====================================");

    if (!DISCORD_WEBHOOK_URL) {
        console.error("❌ DISCORD_WEBHOOK_URL is missing in .env");
        return;
    }

    if (!process.env.HANA_API_KEY) {
        console.error("❌ HANA_API_KEY is missing in .env");
        return;
    }

    let postedToday = false;
    let lastPostDate = '';

    // Infinite Loop
    while (true) {
        const vnNow = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
        const today = new Date().toISOString().split('T')[0];

        // Reset flag if new day
        if (lastPostDate !== today) {
            postedToday = false;
            lastPostDate = today;

            // Clean up old posts at start of day (> 3 days, not sent to Discord)
            console.log("\n🧹 Cleaning up old posts...");
            const cleanup = await dbOperations.cleanupOldPosts(3);
            if (cleanup.deleted === 0) {
                console.log("   ✅ No old posts to clean.");
            }
            const stats = await dbOperations.getStats();
            console.log(`📈 Stats: ${stats.total} total | ${stats.sent} sent | ${stats.pending} pending | ${stats.oldUnsent} expired`);
        }

        console.log(`\n🕒 Current time: ${vnNow}`);

        // Count eligible posts for today
        const eligibleCount = await dbOperations.countTodayEligiblePosts();
        console.log(`📊 Eligible posts for today: ${eligibleCount}`);

        // PHASE 1: Scrape according to schedule (if not enough posts or scrape time)
        const currentHour = getCurrentVNHour();
        const shouldScrape = SCRAPE_SCHEDULE_HOURS.includes(currentHour) || eligibleCount < MIN_POSTS_REQUIRED;

        if (shouldScrape && !postedToday) {
            console.log("\n🔍 PHASE 1: Scraping posts...");
            console.log(`📅 ${vnNow}`);
            await scrapePosts();

            // Update eligible count
            const newEligibleCount = await dbOperations.countTodayEligiblePosts();
            console.log(`📊 Eligible posts after scraping: ${newEligibleCount}`);
        }

        // PHASE 2: Post at scheduled time (translate + send only, NO additional scraping)
        if (!postedToday && (isPostTime() || isPastPostTime())) {
            const finalEligibleCount = await dbOperations.countTodayEligiblePosts();

            if (finalEligibleCount >= TOP_POSTS_COUNT) {
                console.log("\n📤 PHASE 2: AI selecting & sending to Discord...");
                console.log(`🕒 ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`);
                await selectAndSendTopPosts();
                postedToday = true;
                console.log("\n✅ Daily posting complete!");
            } else if (finalEligibleCount > 0) {
                // Have posts but less than required -> send what we have
                console.log(`\n⚠️ Only ${finalEligibleCount}/${TOP_POSTS_COUNT} posts. Sending available posts...`);
                await selectAndSendTopPosts();
                postedToday = true;
                console.log("\n✅ Daily posting complete (with available posts)!");
            } else {
                console.log(`\n❌ No eligible posts. Waiting for tomorrow.`);
                postedToday = true; // Mark to prevent continuous retry
            }
        }

        // Calculate wait time until next event
        let waitMs: number;
        if (postedToday) {
            // Done posting, wait until 6:00 tomorrow
            waitMs = getMillisecondsUntil(SCRAPE_SCHEDULE_HOURS[0], 0);
            console.log(`\n😴 Daily tasks complete. Waiting ${formatTime(waitMs)} until tomorrow...`);
        } else {
            // Not posted yet, calculate time to next event
            const nextScrapeHour = getNextScrapeHour();
            if (nextScrapeHour && !isPastPostTime()) {
                // Wait until next scrape or post time (whichever comes first)
                const msUntilScrape = getMillisecondsUntil(nextScrapeHour, 0);
                const msUntilPost = getMillisecondsUntil(DAILY_POST_HOUR, DAILY_POST_MINUTE);
                waitMs = Math.min(msUntilScrape, msUntilPost);
                console.log(`\n💤 Waiting ${formatTime(waitMs)} until next event...`);
            } else {
                // Past post time but couldn't post, retry in 30 minutes
                waitMs = 30 * 60 * 1000;
                console.log(`\n💤 Retrying in 30 minutes...`);
            }
        }

        await new Promise(r => setTimeout(r, waitMs));
    }
}

// Start
startMasterLoop();
