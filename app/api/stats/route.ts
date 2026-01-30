import { NextResponse } from 'next/server';
import { dbOperations, ScrapedPost } from '@/lib/database';
import { getAllAccounts } from '@/lib/multi-account';
import { checkAuth } from '@/lib/auth';

export async function GET() {
    // Auth check
    const authError = await checkAuth();
    if (authError) return authError;

    try {
        const today = new Date().toISOString().split('T')[0];
        const allPosts = dbOperations.getScrapedPosts(undefined, 10000);
        const accounts = getAllAccounts();

        // Count posts scraped today
        const postsToday = allPosts.filter((post: ScrapedPost) => {
            const scraped = post.scraped_at?.split('T')[0];
            return scraped === today;
        }).length;

        // Count posts sent to Discord today
        const discordSentToday = allPosts.filter((post: ScrapedPost) => {
            if (!post.discord_sent || !post.discord_sent_date) return false;
            const posted = post.discord_sent_date.split('T')[0];
            return posted === today;
        }).length;

        // Calculate total rate limit usage
        const totalScrapeCount = accounts.reduce((sum, acc) => sum + acc.rateLimit.scrapeCount, 0);
        const totalDailyLimit = accounts.reduce((sum, acc) => sum + acc.rateLimit.dailyLimit, 0);
        const totalRemaining = totalDailyLimit - totalScrapeCount;

        // Account stats
        const enabledAccounts = accounts.filter(acc => acc.enabled).length;
        const expiredAccounts = accounts.filter(acc => acc.cookieStatus === 'expired').length;

        return NextResponse.json({
            today,
            posts: {
                scrapedToday: postsToday,
                sentToDiscordToday: discordSentToday,
                total: allPosts.length,
                pending: allPosts.filter((p: ScrapedPost) => !p.discord_sent).length,
            },
            accounts: {
                total: accounts.length,
                enabled: enabledAccounts,
                expired: expiredAccounts,
            },
            rateLimit: {
                used: totalScrapeCount,
                limit: totalDailyLimit,
                remaining: totalRemaining,
            },
        });
    } catch (error: any) {
        console.error('Error getting stats:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
