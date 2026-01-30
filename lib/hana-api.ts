// HANA Translation API Client
// Based on EXTERNAL-API-translate.md documentation
// ONLY for translation - not general AI

// Helper to get config (read env dynamically, after dotenv has loaded)
function getHanaConfig() {
    return {
        url: process.env.HANA_API_URL || 'https://hana-api.example.com/api/v1',
        key: process.env.HANA_API_KEY || '',
    };
}

export interface HanaTranslateRequest {
    text: string;
    target_language: string;
    source_language?: string;
    project_id?: string;
    context?: string;
    model?: string;
}

export interface HanaTranslateResponse {
    success: boolean;
    message: string;
    data?: {
        translated_text: string;
        model: string;
    };
}

// Retry with exponential backoff
async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelay: number = 2000
): Promise<T> {
    let lastError: any;
    for (let i = 0; i < maxRetries; i++) {
        try {
            return await fn();
        } catch (error: any) {
            lastError = error;
            if (error?.status === 429) {
                const delay = baseDelay * Math.pow(2, i);
                console.log(`   ⏳ Rate limit! Waiting ${Math.round(delay / 1000)}s then retry (${i + 1}/${maxRetries})...`);
                await new Promise(r => setTimeout(r, delay));
            } else {
                throw error;
            }
        }
    }
    throw lastError;
}

// Translate text to Vietnamese
export async function translateToVietnamese(text: string, context?: string): Promise<string> {
    return translateToLanguage(text, 'vi', context);
}

// Translate text to Japanese
export async function translateToJapanese(text: string, context?: string): Promise<string> {
    return translateToLanguage(text, 'ja', context);
}

// Generic translation function for multiple languages
async function translateToLanguage(text: string, targetLang: string, context?: string): Promise<string> {
    const config = getHanaConfig();

    if (!config.key) {
        console.warn('⚠️ HANA_API_KEY not configured in .env');
        return text;
    }

    const requestBody: HanaTranslateRequest = {
        text: text,
        target_language: targetLang,
        source_language: 'auto',
        project_id: '1', // Global mode
        context: context || 'AI/Tech news translation',
    };

    try {
        const response = await retryWithBackoff(async () => {
            const res = await fetch(`${config.url}/ai/translate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': config.key,
                },
                body: JSON.stringify(requestBody),
            });

            if (!res.ok) {
                const errorBody = await res.text();
                console.error('HANA API Response:', errorBody);
                const error: any = new Error(`HANA API Error: ${res.status} ${res.statusText}`);
                error.status = res.status;
                throw error;
            }

            return res.json() as Promise<HanaTranslateResponse>;
        });

        if (response.success && response.data?.translated_text) {
            return response.data.translated_text;
        }

        console.warn('⚠️ HANA API did not return translation:', response.message);
        return text;
    } catch (error: any) {
        console.error('❌ HANA Translation Error:', error.message);
        return text; // Return original text on error
    }
}

// ============================================
// QUALITY SCORING - Using heuristics, no AI needed
// ============================================

// List of trusted sources
const TRUSTED_SOURCES = [
    'openai', 'google', 'microsoft', 'nvidia', 'meta', 'anthropic',
    'elonmusk', 'sama', 'satyanadella', 'sundarpichai', 'demaborsa',
    'karpathy', 'ylecun', 'ilyasut', 'drfeifei', 'jeffdean'
];

// Quality content keywords
const QUALITY_KEYWORDS = [
    'announced', 'launching', 'released', 'breakthrough', 'introducing',
    'exclusive', 'official', 'confirmed', 'partnership', 'acquisition',
    'open source', 'benchmark', 'state of the art', 'sota', 'new model',
    'gpt-5', 'gpt5', 'gemini', 'claude', 'llama', 'deepseek', 'grok'
];

// Spam/low quality keywords
const SPAM_KEYWORDS = [
    'giveaway', 'airdrop', 'free money', 'dm me', 'link in bio',
    'follow me', 'retweet to win', '$btc', '$eth', '$sol', 'crypto pump'
];

export function calculateQualityScore(content: string, author: string, metrics?: { likes?: number; retweets?: number; replies?: number }): number {
    let score = 50; // Base score

    const contentLower = content.toLowerCase();
    const authorLower = author.toLowerCase();

    // 1. Trusted author (+20 points)
    if (TRUSTED_SOURCES.some(source => authorLower.includes(source))) {
        score += 20;
    }

    // 2. Quality keywords (+15 points)
    const qualityMatches = QUALITY_KEYWORDS.filter(kw => contentLower.includes(kw)).length;
    score += Math.min(qualityMatches * 5, 15);

    // 3. Spam check (-30 points)
    const spamMatches = SPAM_KEYWORDS.filter(kw => contentLower.includes(kw)).length;
    if (spamMatches > 0) {
        score -= 30;
    }

    // 4. Engagement score (+15 points max)
    if (metrics) {
        const likes = metrics.likes || 0;
        const retweets = metrics.retweets || 0;
        if (likes > 10000) score += 10;
        else if (likes > 5000) score += 7;
        else if (likes > 1000) score += 4;

        if (retweets > 2000) score += 5;
        else if (retweets > 500) score += 3;
    }

    // 5. Content length (not too short, not too long)
    if (content.length > 100 && content.length < 1000) {
        score += 5;
    } else if (content.length < 50) {
        score -= 10;
    }

    // Clamp score
    return Math.max(0, Math.min(100, score));
}

// Generate bullet points from content
export function generateSummaryBullets(content: string): string {
    // Split by sentences or line breaks
    const sentences = content.split(/[.!?\n]+/).filter(s => s.trim().length > 20);

    const bullets = sentences.slice(0, 4).map((s, i) => {
        const emojis = ['🔹', '📌', '💡', '✨'];
        return `${emojis[i % emojis.length]} ${s.trim()}`;
    });

    return bullets.join('\n');
}

// ============================================
// MAIN ANALYSIS FUNCTION
// ============================================

export async function analyzePostWithHana(content: string, author: string, metrics?: { likes?: number; retweets?: number; replies?: number }): Promise<{
    isQuality: boolean;
    score: number;
    reason: string;
    translatedContent: string;
    summaryBullets: string;
}> {
    // 1. Calculate quality score with heuristics
    const score = calculateQualityScore(content, author, metrics);
    const isQuality = score >= 60;

    // 2. If quality, translate to Vietnamese
    let translatedContent = content;
    if (isQuality) {
        console.log(`   📝 Translating post (score: ${score})...`);
        translatedContent = await translateToVietnamese(content, `Post by ${author} about AI/Tech`);
    }

    // 3. Generate bullet points
    const summaryBullets = isQuality ? generateSummaryBullets(translatedContent) : '';

    return {
        isQuality,
        score,
        reason: isQuality ? 'Quality content' : `Low score: ${score}/100`,
        translatedContent,
        summaryBullets,
    };
}

// Test HANA API connection
export async function testHanaConnection(): Promise<boolean> {
    const config = getHanaConfig();

    if (!config.key) {
        console.log('❌ HANA_API_KEY not configured');
        return false;
    }

    try {
        const result = await translateToVietnamese('Hello, this is a test message.', 'API connection test');
        console.log('✅ HANA API connection successful!');
        console.log('   Result:', result);
        return true;
    } catch (error: any) {
        console.error('❌ HANA API connection failed:', error.message);
        return false;
    }
}

// ============================================
// OPENAI CLASSIFIER - Classify posts with AI
// ============================================

import OpenAI from 'openai';

let openaiClient: OpenAI | null = null;

function getOpenAIClient(): OpenAI | null {
    if (!process.env.OPENAI_API_KEY) {
        return null;
    }
    if (!openaiClient) {
        openaiClient = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
        });
    }
    return openaiClient;
}

export interface ClassificationResult {
    score: number;           // 0-100
    isQuality: boolean;      // score >= 60
    reason: string;          // Brief reason
    category: string;        // Category (AI News, Product Launch, Research, Opinion, ...)
    viralPotential: string;  // high, medium, low
}

export async function classifyPostWithOpenAI(
    content: string,
    author: string,
    metrics?: { likes?: number; retweets?: number; replies?: number }
): Promise<ClassificationResult | null> {
    const client = getOpenAIClient();

    if (!client) {
        console.log('   ⚠️ OpenAI API key not found, using heuristics...');
        return null; // Fallback to heuristics
    }

    const metricsInfo = metrics
        ? `Likes: ${metrics.likes || 0}, Retweets: ${metrics.retweets || 0}, Replies: ${metrics.replies || 0}`
        : 'No metrics';

    const prompt = `You are an AI/Tech news analysis expert. Evaluate the following post and return JSON.

Author: ${author}
Metrics: ${metricsInfo}
Content: ${content}

Evaluation criteria (total 100 points):
- Exclusive/new AI/Tech news: +30 points
- From a reputable source (OpenAI, Google, Microsoft, Elon Musk, Anthropic...): +25 points
- Deep insights, not advertising/spam: +20 points
- Viral potential (easily shareable, controversial): +15 points
- Appropriate length and writing quality: +10 points

Return only JSON (no further explanation):
{
  "score": <number 0-100>,
  "isQuality": <true if score >= 60>,
  "reason": "<brief evaluation reason, 1 sentence>",
  "category": "<AI News | Product Launch | Research | Opinion | Tutorial | Crypto/Spam | Other>",
  "viralPotential": "<high | medium | low>"
}`;

    try {
        const response = await client.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                { role: 'system', content: 'You are a news analysis AI. Return only JSON, no explanation.' },
                { role: 'user', content: prompt }
            ],
            temperature: 0.3,
            max_tokens: 200,
        });

        const text = response.choices[0]?.message?.content || '';

        // Parse JSON from response
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
                score: parsed.score ?? 0,
                isQuality: parsed.isQuality ?? (parsed.score >= 60),
                reason: parsed.reason ?? 'AI classified',
                category: parsed.category ?? 'Other',
                viralPotential: parsed.viralPotential ?? 'medium',
            };
        }

        console.warn('   ⚠️ OpenAI did not return valid JSON');
        return null;
    } catch (error: any) {
        console.error('   ❌ OpenAI Error:', error.message);
        return null;
    }
}

// Score post - Prefer OpenAI, fallback to heuristics
export async function scorePostWithAI(
    content: string,
    author: string,
    metrics?: { likes?: number; retweets?: number; replies?: number }
): Promise<{ score: number; reason: string; category?: string }> {
    // Try OpenAI first
    const openaiResult = await classifyPostWithOpenAI(content, author, metrics);

    if (openaiResult) {
        console.log(`   🤖 OpenAI: ${openaiResult.score}/100 (${openaiResult.category})`);
        return {
            score: openaiResult.score,
            reason: openaiResult.reason,
            category: openaiResult.category,
        };
    }

    // Fallback to heuristics
    const heuristicScore = calculateQualityScore(content, author, metrics);
    console.log(`   📊 Heuristics: ${heuristicScore}/100`);
    return {
        score: heuristicScore,
        reason: heuristicScore >= 60 ? 'Quality content (heuristics)' : `Low score: ${heuristicScore}/100`,
    };
}
