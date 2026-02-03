
import { analyzePostWithHana } from './hana-api';

export interface AIAnalysisResult {
    isQuality: boolean;
    reason?: string;
    // Long summary with bullet points for key ideas
    summaryBullets?: string;
    jpTranslation?: string;
    viTranslation?: string;
    // Quality score for ranking (0-100)
    qualityScore?: number;
}

export interface PostWithScore {
    post: any;
    score: number;
    analysis?: AIAnalysisResult;
}

export async function processPostWithAI(
    content: string,
    author: string,
    metrics?: { likes?: number; retweets?: number; replies?: number }
): Promise<AIAnalysisResult> {
    // No length limit - just need content
    if (!content || content.trim().length === 0) {
        return { isQuality: false, reason: "Empty content" };
    }

    console.log(`   🤖 Analyzing with heuristics + HANA translation...`);

    try {
        // analyzePostWithHana uses heuristics for scoring, HANA for translation
        const result = await analyzePostWithHana(content, author, metrics);
        return {
            isQuality: result.isQuality,
            reason: result.reason,
            summaryBullets: result.summaryBullets,
            viTranslation: result.translatedContent,
            qualityScore: result.score,
        };
    } catch (error: any) {
        console.error(`❌ Analysis Error: ${error.message}`);
        return { isQuality: false, reason: `Analysis Error: ${error.message}` };
    }
}


// Filter and select top N highest quality posts from list
// Strategy: Score ALL posts with AI (OpenAI), then only translate top N
export async function selectTopQualityPosts(posts: any[], topN: number = 3): Promise<PostWithScore[]> {
    if (!posts || posts.length === 0) return [];

    const hasOpenAI = !!process.env.OPENAI_API_KEY;
    console.log(`🔍 Evaluating ${posts.length} posts with ${hasOpenAI ? 'OpenAI' : 'heuristics'}...`);

    // PHASE 1: Score all posts
    const { scorePostWithAI } = await import('./hana-api');

    const allScored: { post: any; score: number; reason?: string; category?: string }[] = [];

    for (let i = 0; i < posts.length; i++) {
        const post = posts[i];
        const result = await scorePostWithAI(post.content, post.author, post.metrics, post.timestamp);
        allScored.push({
            post,
            score: result.score,
            reason: result.reason,
            category: result.category
        });

        // Small delay between API calls (if using OpenAI)
        if (hasOpenAI && i < posts.length - 1) {
            await new Promise(r => setTimeout(r, 200));
        }
    }

    // Sort by score descending
    allScored.sort((a, b) => b.score - a.score);

    console.log(`📊 Score distribution:`);
    console.log(`   - Highest: ${allScored[0]?.score || 0}`);
    console.log(`   - Lowest: ${allScored[allScored.length - 1]?.score || 0}`);
    console.log(`   - Average: ${Math.round(allScored.reduce((sum, p) => sum + p.score, 0) / allScored.length)}`);

    // Filter out low-quality candidates (trend/authority focused)
    const MIN_TREND_SCORE = 70;
    const strongCandidates = allScored.filter(p => p.score >= MIN_TREND_SCORE);

    // Get top N highest scoring posts
    const topCandidates = strongCandidates.length > 0
        ? strongCandidates.slice(0, topN)
        : allScored.slice(0, topN);

    // Simple diversity: avoid same author if possible
    const diversified: typeof topCandidates = [];
    const seenAuthors = new Set<string>();
    for (const item of topCandidates) {
        const authorKey = (item.post.author || '').toLowerCase().trim();
        if (authorKey && seenAuthors.has(authorKey)) continue;
        diversified.push(item);
        if (authorKey) seenAuthors.add(authorKey);
        if (diversified.length >= topN) break;
    }
    const finalCandidates = diversified.length > 0 ? diversified : topCandidates;

    console.log(`\n🏆 Top ${finalCandidates.length} posts selected:`);
    finalCandidates.forEach((p, i) => {
        console.log(`   ${i + 1}. Score: ${p.score} - ${p.post.author?.substring(0, 40)}${p.category ? ` (${p.category})` : ''}`);
    });

    // PHASE 2: Only translate top N posts (saves API calls)
    console.log(`\n📝 Translating ${finalCandidates.length} posts to Japanese & Vietnamese...`);

    const { translateToVietnamese, translateToJapanese, generateSummaryBullets } = await import('./hana-api');
    const scoredPosts: PostWithScore[] = [];

    for (let i = 0; i < finalCandidates.length; i++) {
        const { post, score } = finalCandidates[i];
        console.log(`   [${i + 1}/${finalCandidates.length}] Translating: ${post.author?.substring(0, 30)}...`);

        try {
            // Translate content to both languages (parallel)
            const [viTranslation, jpTranslation] = await Promise.all([
                translateToVietnamese(post.content, `Post by ${post.author}`),
                translateToJapanese(post.content, `Post by ${post.author}`)
            ]);
            const summaryBullets = generateSummaryBullets(viTranslation);

            scoredPosts.push({
                post,
                score,
                analysis: {
                    isQuality: true,
                    qualityScore: score,
                    viTranslation,
                    jpTranslation,
                    summaryBullets,
                    reason: 'Top quality post'
                }
            });
            console.log(`   ✅ Translated! (VI + JP)`);

            // Small delay between API calls
            if (i < finalCandidates.length - 1) {
                await new Promise(r => setTimeout(r, 1000));
            }
        } catch (error) {
            console.error(`   ❌ Translation error: ${error}`);
            // Still add with original text
            scoredPosts.push({
                post,
                score,
                analysis: {
                    isQuality: true,
                    qualityScore: score,
                    viTranslation: post.content,
                    jpTranslation: post.content,
                    summaryBullets: generateSummaryBullets(post.content),
                    reason: 'Top quality post (translation failed)'
                }
            });
        }
    }

    return scoredPosts;
}

// analyzeTrends has been removed - only using HANA API
// If trend analysis is needed, can be implemented separately with HANA API
