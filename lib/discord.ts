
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

export async function sendDiscordNotification(webhookUrl: string, post: any, analysis: AIAnalysisResult) {
    if (!webhookUrl) {
        console.error("Discord Webhook URL is missing.");
        return;
    }

    if (!analysis.isQuality) return;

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
        title: "🔥 AI News Daily Digest",
        url: post.url,
        color: 5814783, // Blue-ish
        fields,
        footer: {
            text: `CraperBot AI • ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`
        }
    };

    try {
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                embeds: [embed],
                flags: 4096 // SUPPRESS_NOTIFICATIONS flag - send without notification
            })
        });

        if (!response.ok) {
            console.error(`Failed to send Discord notification: ${response.status} ${response.statusText}`);
        } else {
            console.log("✅ Discord Notification Sent!");
        }
    } catch (error) {
        console.error("Error sending Discord webhook:", error);
    }
}
