
export interface AIAnalysisResult {
    isQuality: boolean;
    reason?: string;
    summaryBullets?: string;
    jpTranslation?: string;
    viTranslation?: string;
    qualityScore?: number;
}

// Helper function to format large numbers
function formatNumber(num: number): string {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

// Helper function to truncate text
function truncateText(text: string, maxLength: number): string {
    if (!text) return "N/A";
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + "...";
}

export async function sendDiscordNotification(webhookUrl: string, post: any, analysis: AIAnalysisResult): Promise<boolean> {
    if (!webhookUrl) {
        console.error("Discord Webhook URL is missing.");
        return false;
    }

    if (!analysis.isQuality) return false;

    // Create fields for embed
    const fields: any[] = [
        {
            name: "👤 Author",
            value: post.author || "Unknown",
            inline: true
        },
        {
            name: "📊 Metrics",
            value: `❤️ ${formatNumber(post.metrics?.likes || 0)} | 🔄 ${formatNumber(post.metrics?.retweets || 0)} | 👁️ ${formatNumber(post.metrics?.views || 0)}`,
            inline: true
        }
    ];

    // Add Quality Score if available
    if (analysis.qualityScore) {
        fields.push({
            name: "⭐ Quality Score",
            value: `${analysis.qualityScore}/100`,
            inline: true
        });
    }

    // Japanese Translation (displayed first)
    if (analysis.jpTranslation) {
        fields.push({
            name: "🇯🇵 日本語",
            value: truncateText(analysis.jpTranslation, 1000)
        });
    }

    // Vietnamese Translation
    if (analysis.viTranslation) {
        fields.push({
            name: "🇻🇳 Tiếng Việt",
            value: truncateText(analysis.viTranslation, 1000)
        });
    }

    // Summary with bullet points (last)
    if (analysis.summaryBullets) {
        fields.push({
            name: "📋 Summary",
            value: truncateText(analysis.summaryBullets, 800)
        });
    }

    const embed = {
        title: "📰 [FEED] AI Industry Trends & Tech Analytics",
        url: post.url,
        color: 5814783, // Blue-ish
        fields,
        footer: {
            text: `JaiBotX System • ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`
        }
    };

    try {
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                embeds: [embed]
                // Removed flags: 4096 to enable normal notifications
            })
        });

        if (!response.ok) {
            console.error(`❌ Discord Error: ${response.status} ${response.statusText}`);
            return false;
        }

        return true;
    } catch (error) {
        console.error("❌ Discord Connection Error:", error);
        return false;
    }
}

/**
 * Gửi thông báo khi Cookie bị lỗi/hết hạn (KHÔNG phải do user tắt)
 */
export async function sendCookieExpiryNotification(webhookUrl: string, accountName: string, reason?: string) {
    if (!webhookUrl) return;

    const reasonText = reason || 'Login required detected - Cookie expired or invalid';

    const embed = {
        title: "🔴 [CRITICAL] Cookie Authentication Error",
        description: `**Account:** \`${accountName}\`\n\n**Error Type:** Cookie Error (NOT disabled by user)\n**Reason:** ${reasonText}\n\n---\n\n**Action Required:** The authentication cookie has expired or become invalid. Please update the cookies in Account Settings to restore scraping functionality.\n\n**Yêu cầu xử lý:** Cookie xác thực của tài khoản **${accountName}** đã hết hạn hoặc lỗi. Vui lòng cập nhật Cookie mới trong phần Cấu hình.`,
        color: 15548997, // Red
        fields: [
            { name: "📊 Status", value: "🔴 Cookie Error", inline: true },
            { name: "⚠️ Impact", value: "Cannot scrape until fixed", inline: true },
        ],
        timestamp: new Date().toISOString(),
        footer: { text: "JaiBotX System Monitoring • Cookie Issue" }
    };

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ embeds: [embed] })
        });
        console.log(`⚠️ Sent Cookie Error Alert to Discord for ${accountName}`);
    } catch (error) {
        console.error("Error sending Discord alert:", error);
    }
}

/**
 * Gửi thông báo khi Cookie sắp hết hạn (warning)
 */
export async function sendCookieWarningNotification(webhookUrl: string, accountName: string, daysRemaining: number) {
    if (!webhookUrl) return;

    const embed = {
        title: "🟡 [WARNING] Cookie Expiry Warning",
        description: `**Account:** \`${accountName}\`\n\n**Status:** Cookie will expire in approximately **${daysRemaining.toFixed(1)} days**.\n\n---\n\n**Recommendation:** Proactively refresh the cookies to avoid service interruption.\n\n**Cảnh báo:** Cookie của tài khoản **${accountName}** sẽ hết hạn trong khoảng **${daysRemaining.toFixed(1)} ngày**. Nên cập nhật cookie mới sớm.`,
        color: 16776960, // Yellow
        fields: [
            { name: "📊 Status", value: "🟡 Expiring Soon", inline: true },
            { name: "⏰ Time Left", value: `${daysRemaining.toFixed(1)} days`, inline: true },
        ],
        timestamp: new Date().toISOString(),
        footer: { text: "JaiBotX System Monitoring • Cookie Warning" }
    };

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ embeds: [embed] })
        });
        console.log(`⚠️ Sent Cookie Warning to Discord for ${accountName}`);
    } catch (error) {
        console.error("Error sending Discord warning:", error);
    }
}

/**
 * Gửi thông báo khi User chủ động disable/enable account
 */
export async function sendAccountDisabledNotification(webhookUrl: string, accountName: string, isDisabled: boolean) {
    if (!webhookUrl) return;

    const embed = {
        title: isDisabled ? "⏸️ [INFO] Account Disabled by User" : "▶️ [INFO] Account Re-enabled",
        description: `**Account:** \`${accountName}\`\n\n**Action:** ${isDisabled ? 'Account has been manually disabled by administrator.' : 'Account has been re-enabled and will resume scraping.'}\n\n---\n\n**Thông tin:** Tài khoản **${accountName}** đã được ${isDisabled ? 'TẮT' : 'BẬT LẠI'} bởi quản trị viên.`,
        color: isDisabled ? 9807270 : 5763719, // Gray for disabled, Green for enabled
        fields: [
            { name: "📊 Status", value: isDisabled ? "⏸️ Disabled by User" : "✅ Active", inline: true },
        ],
        timestamp: new Date().toISOString(),
        footer: { text: "JaiBotX System Monitoring • Manual Action" }
    };

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ embeds: [embed] })
        });
        console.log(`ℹ️ Sent Account ${isDisabled ? 'Disabled' : 'Enabled'} notification for ${accountName}`);
    } catch (error) {
        console.error("Error sending Discord notification:", error);
    }
}
