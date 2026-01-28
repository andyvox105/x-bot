
import { GoogleGenerativeAI } from '@google/generative-ai';

export interface AIAnalysisResult {
    isQuality: boolean;
    reason?: string;
    // summary field removed as per user request
    jpTranslation?: string;
    viTranslation?: string;
}

export async function processPostWithAI(content: string, author: string): Promise<AIAnalysisResult> {
    // Không giới hạn độ dài - chỉ cần có content
    if (!content || content.trim().length === 0) {
        return { isQuality: false, reason: "Empty content" };
    }

    // Check for API Key
    if (!process.env.GEMINI_API_KEY) {
        console.error("❌ Error: GEMINI_API_KEY is missing in .env");
        return { isQuality: false, reason: "Missing API Key" };
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });

    try {
        const prompt = `
        Analyze the following X.com post by "${author}".
        
        Content:
        """
        ${content}
        """

        Task 1: Quality Content Filter
        - REJECT if the post is:
          * Obvious spam (crypto scam, fake giveaway, bot-generated gibberish)
          * Contains profanity, hate speech, or offensive language
          * Pure promotional content without value (just links, ads)
          * Low-effort posts (just emojis, "first!", "this", etc.)
        - ACCEPT if the post contains:
          * News, announcements, insights about AI/tech
          * Technical discussions, tutorials, code examples
          * Product launches, updates, or demos
          * Industry analysis or opinions from experts
        - When in doubt, ACCEPT the post.

        Task 2: Translate (ONLY if accepted)
        - Translate/summarize the post in Japanese (Natural style).
        - Translate/summarize the post in Vietnamese (Natural style).

        Output JSON strictly (no markdown, no extra text):
        {
            "isQuality": boolean,
            "reason": "short explanation if rejected",
            "jp": "Japanese translation",
            "vi": "Vietnamese translation"
        }
        `;

        const result = await model.generateContent(prompt);
        const response = await result.response;
        let text = response.text();

        // Clean up markdown code blocks if Gemini wraps output in ```json ... ```
        text = text.replace(/^```json/g, '').replace(/^```/g, '').replace(/```$/g, '').trim();

        const jsonResult = JSON.parse(text);

        return {
            isQuality: jsonResult.isQuality,
            reason: jsonResult.reason,
            jpTranslation: jsonResult.jp,
            viTranslation: jsonResult.vi
        };

    } catch (error) {
        console.error("AI Processing Error:", error);
        return { isQuality: false, reason: "AI Error" };
    }
}


export async function analyzeTrends(posts: string[]): Promise<string[]> {
    if (!posts || posts.length === 0) return [];

    if (!process.env.GEMINI_API_KEY) {
        console.error("❌ Error: GEMINI_API_KEY is missing in .env");
        return [];
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });

    // Combine posts for context, limiting length to avoid token limits
    const contentSample = posts.slice(0, 50).join("\n---\n");

    try {
        const prompt = `
        Analyze the following X.com posts related to AI & Tech.
        Identify 3-5 emerging emerging trends, specific product names, or companies that are gaining traction or hype.

        Criteria:
        - precise names (e.g. "Sora", "DeepSeek-V3", "Grok 3", "Q*", "Blackwell").
        - NOT generic terms (e.g. "AI", "LLM", "Bot", "Future").
        - NOT extremely common existing ones (e.g. "ChatGPT", "Google", "Microsoft") unless coupled with a new version.
        - Ignore crypto tickers (e.g. $BTC, $SOL).

        Content:
        """
        ${contentSample}
        """

        Output strictly a JSON array of strings:
        ["Entity1", "Entity2"]
        `;

        const result = await model.generateContent(prompt);
        const response = await result.response;
        let text = response.text();

        text = text.replace(/^```json/g, '').replace(/^```/g, '').replace(/```$/g, '').trim();

        const trends = JSON.parse(text);
        return Array.isArray(trends) ? trends : [];

    } catch (error) {
        console.error("Trend Analysis Error:", error);
        return [];
    }
}
