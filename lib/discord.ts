
export interface AIAnalysisResult {
    isQuality: boolean;
    reason?: string;
    summary?: string;
    jpTranslation?: string;
    viTranslation?: string;
}

export async function sendDiscordNotification(webhookUrl: string, post: any, analysis: AIAnalysisResult) {
    if (!webhookUrl) {
        console.error("Discord Webhook URL is missing.");
        return;
    }

    if (!analysis.isQuality) return;

    const embed = {
        title: "🔥 High Quality Trending News",
        url: post.url,
        color: 5814783, // Blue-ish
        fields: [
            {
                name: "Author",
                value: post.author || "Unknown",
                inline: true
            },
            {
                name: "Metrics",
                value: `❤️ ${post.metrics?.likes || 0} | 🔄 ${post.metrics?.retweets || 0}`,
                inline: true
            },
            {
                name: "Original Content",
                value: post.content.length > 200 ? post.content.substring(0, 200) + "..." : post.content
            },
            {
                name: "🇯🇵 Japanese Summary",
                value: analysis.jpTranslation || "N/A"
            },
            {
                name: "🇻🇳 Vietnamese Summary",
                value: analysis.viTranslation || "N/A"
            }
        ],
        footer: {
            text: "CraperBot AI • " + new Date().toISOString().split('T')[0]
        }
    };

    try {
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                embeds: [embed]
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
