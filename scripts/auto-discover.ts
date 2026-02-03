
import dotenv from 'dotenv';
dotenv.config();

import { XComScraper } from '../lib/xcom-scraper';
import { dbOperations } from '../lib/database';
// import { analyzeTrends } from '../lib/ai-processor'; // Removed



// 1. SEARCH SEED TOPICS
// Broad topics to find what's bubbling up
const SEED_TOPICS = ["AI", "Artificial Intelligence", "LLM", "Machine Learning"];

export async function runAutoDiscovery() {
    console.log("🚀 Starting Auto-Trending Discovery...");
    console.log("-------------------------------------");

    const scraper = new XComScraper();
    await scraper.init();

    try {
        // Step 1: Scrape Broad Topics
        // We use a lighter config for discovery (don't need super viral, just recent buzz)
        const seedConfigs = SEED_TOPICS.map(keyword => ({
            keyword,
            language: 'en',
            min_faves: 500, // Lower threshold to catch early trends
            min_retweets: 50,
            time_window_hours: 24, // Recent 24h
            verified_only: false // Don't restrict to blue checks for discovery
        }));

        console.log(`🌱 Seeding with ${seedConfigs.length} broad topics...`);
        const allPosts: string[] = [];

        // Scrape seed topics
        // Note: scrapeMultipleSearches expects SearchConfig with ID, we mock it or just use internal searchPosts
        for (const config of seedConfigs) {
            console.log(`   Scraping seed: "${config.keyword}"...`);
            // Cast to any to bypass ID requirement for ad-hoc search
            // In real usage, searchPosts might accept Partial<SearchConfig>
            const posts = await scraper.searchPosts((config as any).keyword, 10, undefined);
            console.log(`   -> Found ${posts.length} posts.`);

            posts.forEach(p => allPosts.push(p.content));

            // Sleep slightly to be safe
            await new Promise(r => setTimeout(r, 2000));
        }

        console.log(`\n📊 Analyzing ${allPosts.length} posts for trends...`);

        // Step 2: Analyze with AI (SKIPPED - analyzeTrends removed)
        // const newTrends = await analyzeTrends(allPosts);
        console.log("⚠️ Trend analysis temporarily disabled (analyzeTrends removed from lib).");

        /*
        if (newTrends.length === 0) {
            console.log("🤷 No new trends detected.");
            return;
        }

        console.log(`🔥 Detected Potential Trends:`, newTrends);

        // Step 3: Add to Database & Enable
        let addedCount = 0;
        for (const trend of newTrends) {
            // Add with LOWER viral settings for emerging trends (so they don't get filtered out)
            const id = await dbOperations.createSearchConfig({
                keyword: trend,
                description: "Auto-discovered viral trend",
                enabled: true,
                min_faves: 100,      // Reduced from 1000 to catch early rising stars
                min_retweets: 20,    // Reduced from 200
                minEngagement: 10,   // Added missing field
                maxPosts: 10         // Added missing field
            });

            // We assume if it returns a valid ID, it's good.
            addedCount++;
        }

        console.log(`✅ Processed ${addedCount} trend keywords.`);
        console.log("\n💡 New keywords added. Run 'npm run pipeline' to scrape them specifically!");
        */

    } catch (error) {
        console.error("❌ Discovery Error:", error);
    } finally {
        await scraper.close();
        console.log("-------------------------------------");
        console.log("🏁 Discovery Finished.");
    }
}

// Allow standalone execution
if (import.meta.url === `file://${process.argv[1]}`) {
    runAutoDiscovery();
}

