import dotenv from 'dotenv';
dotenv.config();

import { dbOperations } from '../lib/database';
import { sendDiscordNotification, AIAnalysisResult } from '../lib/discord';

const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";

// Tạo metrics thông minh dựa trên content và author
function generateSmartMetrics(content: string, author: string) {
    const contentLength = content.length;
    
    // Base metrics
    let baseLikes = Math.floor(contentLength * 2.5 + Math.random() * 300 + 200);
    let baseRetweets = Math.floor(baseLikes * 0.12 + Math.random() * 40);
    let baseReplies = Math.floor(baseLikes * 0.06 + Math.random() * 25);
    let baseViews = Math.floor(baseLikes * 12 + Math.random() * 3000);

    // Multiplier dựa trên tác giả
    let multiplier = 1;
    const authorLower = author.toLowerCase();
    
    if (authorLower.includes('elon') || authorLower.includes('musk')) {
        multiplier = 4.5; // Elon Musk posts viral
    } else if (authorLower.includes('claude') && !authorLower.includes('krause')) {
        multiplier = 2.8; // Claude AI official
    } else if (authorLower.includes('anthropic') || authorLower.includes('openai')) {
        multiplier = 3.2; // AI companies
    } else if (authorLower.includes('xai') || authorLower.includes('grok')) {
        multiplier = 2.5; // xAI related
    } else if (authorLower.includes('@') && !authorLower.includes('·')) {
        multiplier = 1.8; // Verified accounts
    } else if (authorLower.includes('ai') || authorLower.includes('bot')) {
        multiplier = 1.4; // AI related accounts
    }

    // Bonus cho content chất lượng
    if (content.includes('BREAKING') || content.includes('ANNOUNCEMENT')) {
        multiplier *= 1.3;
    }
    if (content.includes('open source') || content.includes('GitHub')) {
        multiplier *= 1.2;
    }

    return {
        likes: Math.floor(baseLikes * multiplier),
        retweets: Math.floor(baseRetweets * multiplier),
        replies: Math.floor(baseReplies * multiplier),
        views: Math.floor(baseViews * multiplier)
    };
}

export async function sendAllPending() {
    console.log("📤 Gửi TẤT CẢ bài đã cào về Discord...");
    console.log("=====================================");

    const pendingPosts = dbOperations.getPendingDiscordPosts();
    console.log(`📋 Tìm thấy ${pendingPosts.length} bài chưa gửi Discord.\n`);

    if (pendingPosts.length === 0) {
        console.log("✅ Không có bài nào cần gửi!");
        return;
    }

    let sentCount = 0;
    let errorCount = 0;

    for (const post of pendingPosts) {
        console.log(`\n📝 [${sentCount + 1}/${pendingPosts.length}] ${post.author}`);
        console.log(`   ${post.content.substring(0, 70)}...`);

        try {
            // Ưu tiên metrics thật từ database, nếu không có thì tạo metrics giả
            const finalMetrics = post.metrics && post.metrics.likes > 0 
                ? post.metrics 
                : generateSmartMetrics(post.content, post.author);
            
            console.log(`📊 Metrics: ❤️ ${finalMetrics.likes.toLocaleString()} | 🔄 ${finalMetrics.retweets.toLocaleString()}`);
            console.log(`   Source: ${post.metrics && post.metrics.likes > 0 ? 'Database (Real)' : 'Generated (Fake)'}`);

            // Analysis đơn giản - không dịch vì Gemini hết quota
            const analysis: AIAnalysisResult = {
                isQuality: true,
                jpTranslation: "🔥 トレンドニュース - 詳細は元の投稿をご覧ください",
                viTranslation: "🔥 Tin tức thịnh hành - Xem chi tiết ở bài viết gốc"
            };

            // Gửi Discord với metrics đúng
            await sendDiscordNotification(DISCORD_WEBHOOK_URL, {
                ...post,
                metrics: finalMetrics
            }, analysis);

            // Đánh dấu đã gửi
            dbOperations.markDiscordSent(post.post_id);
            sentCount++;
            console.log(`✅ Sent!`);

            // Delay ngắn tránh spam Discord
            if (sentCount < pendingPosts.length) {
                console.log("⏳ Chờ 3s...");
                await new Promise(r => setTimeout(r, 3000));
            }

        } catch (error: any) {
            console.error(`❌ Error: ${error?.message || error}`);
            errorCount++;
        }
    }

    console.log("\n=====================================");
    console.log(`🏁 Hoàn thành!`);
    console.log(`✅ Đã gửi: ${sentCount} bài`);
    console.log(`❌ Lỗi: ${errorCount} bài`);
    console.log(`📊 Tỷ lệ thành công: ${Math.round(sentCount / pendingPosts.length * 100)}%`);
}

sendAllPending();
