
import dotenv from 'dotenv';
dotenv.config();

import { dbOperations, ScrapedPost } from '../lib/database';
import { sendDiscordNotification, AIAnalysisResult } from '../lib/discord';
import { GoogleGenerativeAI } from '@google/generative-ai';

const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || "";

// Config
const DELAY_BETWEEN_POSTS_MS = 65000; // 65s giữa mỗi bài (Gemini Free: ~1 req/min)
const MAX_RETRIES = 3;

// Hàm sleep với countdown
async function sleepWithLog(ms: number, reason: string) {
    const seconds = Math.ceil(ms / 1000);
    console.log(`⏳ ${reason} - Chờ ${seconds}s...`);
    await new Promise(r => setTimeout(r, ms));
}

// Hàm dịch với retry logic
async function translatePost(content: string, author: string, retryCount = 0): Promise<AIAnalysisResult> {
    if (!process.env.GEMINI_API_KEY) {
        console.error("❌ Error: GEMINI_API_KEY is missing in .env");
        return { isQuality: true, jpTranslation: "N/A", viTranslation: "N/A" };
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    // Dùng gemini-1.5-flash thay vì gemini-flash-latest (quota cao hơn)
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    try {
        const prompt = `
        Translate/summarize the following X.com post by "${author}".
        
        Content:
        """
        ${content}
        """

        Task: Translate and summarize this post
        - Translate/summarize in Japanese (Natural style)
        - Translate/summarize in Vietnamese (Natural style)

        Output JSON strictly (no markdown, no extra text):
        {
            "jp": "Japanese translation/summary",
            "vi": "Vietnamese translation/summary"
        }
        `;

        const result = await model.generateContent(prompt);
        const response = await result.response;
        let text = response.text();

        // Clean up markdown code blocks
        text = text.replace(/^```json/g, '').replace(/^```/g, '').replace(/```$/g, '').trim();

        const jsonResult = JSON.parse(text);

        return {
            isQuality: true,
            jpTranslation: jsonResult.jp,
            viTranslation: jsonResult.vi
        };

    } catch (error: any) {
        // Retry nếu bị rate limit (429)
        if (error?.status === 429 && retryCount < MAX_RETRIES) {
            // Parse retry delay từ error nếu có
            const retryMatch = error.message?.match(/retry in (\d+)/i);
            const retryDelay = retryMatch ? parseInt(retryMatch[1]) * 1000 + 5000 : 60000;
            
            console.log(`⚠️ Rate limit hit. Retry ${retryCount + 1}/${MAX_RETRIES}...`);
            await sleepWithLog(retryDelay, "Rate limit");
            return translatePost(content, author, retryCount + 1);
        }

        console.error("Translation Error:", error?.message || error);
        // Vẫn gửi Discord dù không dịch được
        return { 
            isQuality: true, 
            jpTranslation: "翻訳できません",
            viTranslation: "Không thể dịch"
        };
    }
}

async function sendPendingPosts() {
    console.log("📤 Gửi các bài đã cào nhưng chưa gửi Discord...");
    console.log("================================================");

    const pendingPosts = dbOperations.getPendingDiscordPosts();
    console.log(`📋 Tìm thấy ${pendingPosts.length} bài chưa gửi Discord.`);
    console.log(`⏱️  Ước tính thời gian: ~${Math.ceil(pendingPosts.length * DELAY_BETWEEN_POSTS_MS / 60000)} phút\n`);

    if (pendingPosts.length === 0) {
        console.log("✅ Không có bài nào cần gửi!");
        return;
    }

    let sentCount = 0;
    let errorCount = 0;

    for (const post of pendingPosts) {
        console.log(`\n📝 [${sentCount + 1}/${pendingPosts.length}] ${post.author}`);
        console.log(`   ${post.content.substring(0, 60)}...`);

        try {
            // Rate limit: chờ giữa các request
            if (sentCount > 0) {
                await sleepWithLog(DELAY_BETWEEN_POSTS_MS, "Rate limit protection");
            }

            // Dịch bài viết
            const analysis = await translatePost(post.content, post.author);

            // Gửi Discord - dùng metrics từ database (nếu có)
            await sendDiscordNotification(DISCORD_WEBHOOK_URL, {
                ...post,
                metrics: post.metrics || { likes: 0, retweets: 0, replies: 0, views: 0 }
            }, analysis);

            // Đánh dấu đã gửi
            dbOperations.markDiscordSent(post.post_id);
            sentCount++;
            console.log(`✅ Sent!`);

        } catch (error: any) {
            console.error(`❌ Error: ${error?.message || error}`);
            errorCount++;
        }
    }

    console.log("\n================================================");
    console.log(`🏁 Hoàn thành! Đã gửi: ${sentCount}, Lỗi: ${errorCount}`);
}

// Run
sendPendingPosts();
