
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
            value: `❤️ ${formatNumber(post.metrics?.likes || 0)} | 🔄 ${formatNumber(post.metrics?.retweets || 0)}`,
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

export async function sendCookieExpiryNotification(webhookUrl: string, accountName: string) {
    if (!webhookUrl) return;

    const embed = {
        title: "🔴 [CRITICAL] Authentication Session Expired",
        description: `System has detected an authentication failure for account: **${accountName}**.\n\n**Action Required:** Current session is invalid. Please update credentials in the Account Settings dashboard to restore service.\n\n---\n\n**Yêu cầu xử lý:** Phiên đăng nhập của tài khoản **${accountName}** đã hết hạn hoặc không khả dụng. Vui lòng cập nhật Cookie trong mục Cấu hình để khôi phục dịch vụ.`,
        color: 15548997, // Red
        timestamp: new Date().toISOString(),
        footer: { text: "JaiBotX System Monitoring" }
    };

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ embeds: [embed] })
        });
        console.log(`⚠️ Sent Expiry Alert to Discord for ${accountName}`);
    } catch (error) {
        console.error("Error sending Discord alert:", error);
    }
}

export async function sendCookieWarningNotification(webhookUrl: string, accountName: string, daysRemaining: number) {
    if (!webhookUrl) return;

    const embed = {
        title: "🟡 [WARNING] Session Health Advisory",
        description: `Account credentials for **${accountName}** are approaching expiration.\n\n**Status:** Estimated remaining lifespan: **${daysRemaining.toFixed(1)} days**. Proactive renewal is recommended to avoid service interruption.\n\n---\n\n**Cảnh báo:** Trạng thái đăng nhập của tài khoản **${accountName}** sắp hết hạn.\n**Tình trạng:** Thời gian còn lại dự kiến: **${daysRemaining.toFixed(1)} ngày**.`,
        color: 16776960, // Yellow
        timestamp: new Date().toISOString(),
        footer: { text: "JaiBotX System Monitoring" }
    };

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ embeds: [embed] })
        });
        console.log(`⚠️ Sent Expiry Warning to Discord for ${accountName}`);
    } catch (error) {
        console.error("Error sending Discord warning:", error);
    }
}
