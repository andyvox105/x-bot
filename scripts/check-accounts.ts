
import { XComScraper } from '../lib/xcom-scraper';
import { getAllAccounts } from '../lib/multi-account';

async function checkAccounts() {
    console.log("Checking health of all accounts...");
    const accounts = getAllAccounts();
    const scraper = new XComScraper();
    await scraper.init();

    for (const acc of accounts) {
        if (!acc.enabled) {
            console.log(`\n⚠️ Account ${acc.name} (${acc.id}) is DISABLED. Skipping.`);
            continue;
        }

        console.log(`\n--------------------------------------------------`);
        console.log(`Testing Account: ${acc.name} (${acc.id})`);
        console.log(`Cookies: ${acc.cookies.length}`);

        try {
            // Use a very standard, safe query to verify account works
            const posts = await scraper.searchPosts('bitcoin min_faves:100', 5, acc);

            if (posts.length > 0) {
                console.log(`✅ PASS: Found ${posts.length} posts.`);
                console.log(`Sample: ${posts[0].content.substring(0, 50)}...`);
            } else {
                console.log(`❌ FAIL: Returned 0 posts for simple query.`);
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            console.log(`❌ ERROR: Scrape failed - ${message}`);
        }
    }

    await scraper.close();
    console.log(`\n--------------------------------------------------`);
    console.log("Health check complete.");
}

checkAccounts();
