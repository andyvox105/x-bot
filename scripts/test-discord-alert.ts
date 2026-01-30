import dotenv from 'dotenv';
dotenv.config();

import { sendCookieExpiryNotification } from '../lib/discord';

async function test() {
    console.log("🚀 Starting Discord Alert Test...");

    const alertWebhook = process.env.DISCORD_ALERT_WEBHOOK_URL;
    const mainWebhook = process.env.DISCORD_WEBHOOK_URL;

    console.log(`📋 Configuration Check:`);
    console.log(`- Main Webhook: ${mainWebhook ? "✅ Configured" : "❌ Missing"}`);
    console.log(`- Alert Webhook: ${alertWebhook ? "✅ Configured (Separate Channel)" : "⚠️ Missing (Will use Main)"}`);

    const effectiveWebhook = alertWebhook || mainWebhook;

    if (!effectiveWebhook) {
        console.error("❌ CRTICAL: No webhook URL found in .env. Please set DISCORD_ALERT_WEBHOOK_URL.");
        return;
    }

    console.log(`\n📤 Sending test alert to: ${alertWebhook ? "ALERT CHANNEL" : "MAIN CHANNEL"}...`);
    console.log(`Target URL: ${effectiveWebhook.substring(0, 50)}...`);

    await sendCookieExpiryNotification(effectiveWebhook, "TEST_SEPARATE_CHANNEL_ALERT");

    console.log("\n✅ Test Complete! Check your Discord channel.");
}

test();
