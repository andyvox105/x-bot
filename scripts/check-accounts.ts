import dotenv from 'dotenv';
dotenv.config();

import { XComScraper } from '../lib/xcom-scraper';
import { getAllAccounts } from '../lib/multi-account';
import { sendCookieExpiryNotification, sendCookieWarningNotification } from '../lib/discord';

const DISCORD_ALERT_WEBHOOK_URL = process.env.DISCORD_ALERT_WEBHOOK_URL || process.env.DISCORD_WEBHOOK_URL || "";

async function checkAccounts() {
    console.log("Checking health of all accounts...");
    const accounts = await getAllAccounts();
    const scraper = new XComScraper();
    await scraper.init();

    for (const acc of accounts) {
        if (!acc.enabled) {
            console.log(`\n⚠️ Account ${acc.name} (${acc.id}) is DISABLED. Skipping.`);
            continue;
        }

        console.log(`\n--------------------------------------------------`);
        console.log(`Testing Account: ${acc.name} (${acc.id})`);
        console.log(`Cookies: ${acc.cookies.length} count`);

        // Check for early expiry warning (3 days)
        try {
            const now = Date.now() / 1000; // seconds
            let minExpiry = Infinity;
            if (Array.isArray(acc.cookies)) {
                for (const c of acc.cookies) {
                    // Only check critical cookies (auth_token) to avoid noise from short-lived cookies like __cf_bm
                    if (c.name !== 'auth_token') continue;

                    // Check 'expires' (standard) or 'expirationDate' (common in exports)
                    const expiry = c.expires || (c as any).expirationDate;

                    if (expiry && expiry > now) { // Only check future dates
                        if (expiry < minExpiry) minExpiry = expiry;
                    }
                }
            }

            if (minExpiry !== Infinity) {
                const daysLeft = (minExpiry - now) / 86400;
                console.log(`📅 Earliest Expiry: ${daysLeft.toFixed(1)} days`);

                if (daysLeft <= 3 && daysLeft > 0) {
                    console.log(`⚠️ WARNING: Cookies expire soon!`);
                    if (DISCORD_ALERT_WEBHOOK_URL) {
                        await sendCookieWarningNotification(DISCORD_ALERT_WEBHOOK_URL, acc.name, daysLeft);
                    }
                }
            }
        } catch (warnErr) {
            console.error("Error checking cookie dates:", warnErr);
        }

        try {
            // Use a very standard, safe query to verify account works
            const posts = await scraper.searchPosts('bitcoin min_faves:100', 5, acc);

            // Re-check account status to see if it was marked expired during scrape
            // Note: getAllAccounts is async, so we use find on the freshly fetched list if we want strictness,
            // or just fetch the specific account if we had getAccount(id)
            const allAccounts = await getAllAccounts();
            const freshAccount = allAccounts.find(a => a.id === acc.id);

            if (freshAccount && freshAccount.cookieStatus === 'expired') {
                throw new Error("Cookie expired detected during scrape (Login required)");
            }

            if (posts.length > 0) {
                console.log(`✅ PASS: Found ${posts.length} posts.`);
                console.log(`Sample: ${posts[0].content.substring(0, 50)}...`);
            } else {
                console.log(`❌ FAIL: Returned 0 posts for simple query.`);
                // Optional: Notify on 0 results? Maybe shadowban?
                // Let's stick to Error-based expiry for now as requested "Cookies hết hạn" usually throws 401.
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            console.log(`❌ ERROR: Scrape failed - ${message}`);

            // Notify checking failure (likely cookie issue)
            if (DISCORD_ALERT_WEBHOOK_URL) {
                console.log("Sending Discord alert...");
                await sendCookieExpiryNotification(DISCORD_ALERT_WEBHOOK_URL, acc.name);
            }
        }
    }

    await scraper.close();
    console.log(`\n--------------------------------------------------`);
    console.log("Health check complete.");
}

checkAccounts();

