import { NextRequest, NextResponse } from 'next/server';
import { dbOperations } from '@/lib/database';
import { XComScraper } from '@/lib/xcom-scraper';
import { getAvailableAccount } from '@/lib/multi-account';

export async function POST(request: NextRequest) {
  // Kiểm tra xem có account available không
  const availableAccount = await getAvailableAccount();
  if (!availableAccount) {
    return NextResponse.json(
      {
        error: 'Không có account nào còn limit. Tất cả accounts đã đạt giới hạn hôm nay.',
        accountsStatus: 'all_limited'
      },
      { status: 429 } // Too Many Requests
    );
  }

  const scraper = new XComScraper();

  try {
    // Xử lý body có thể rỗng
    let body = {};
    try {
      const text = await request.text();
      if (text) {
        body = JSON.parse(text);
      }
    } catch (e) {
      // Body rỗng hoặc không phải JSON, sử dụng giá trị mặc định
      body = {};
    }

    // searchConfigId should be string (UUID)
    const { searchConfigId } = body as { searchConfigId?: string };

    // Lấy tất cả các config đang bật hoặc một config cụ thể
    let configs;
    if (searchConfigId) {
      const config = await dbOperations.getSearchConfig(searchConfigId);
      if (!config) {
        return NextResponse.json(
          { error: 'Không tìm thấy cấu hình' },
          { status: 404 }
        );
      }
      configs = [config];
    } else {
      const allConfigs = await dbOperations.getAllSearchConfigs();
      configs = allConfigs.filter(c => c.enabled);
    }

    if (configs.length === 0) {
      return NextResponse.json(
        { error: 'Không có cấu hình nào để scrape' },
        { status: 400 }
      );
    }

    await scraper.init();
    const results = await scraper.scrapeMultipleSearches(configs);

    // Lưu các posts vào database
    let totalSaved = 0;
    for (const [configId, posts] of results.entries()) {
      for (const post of posts) {
        try {
          await dbOperations.saveScrapedPost({
            search_config_id: configId,
            post_id: post.postId,
            author: post.author,
            content: post.content,
            timestamp: post.timestamp,
            url: post.url,
            metrics: post.metrics, // Add metrics
          });
          totalSaved++;
        } catch (error) {
          console.error(`Error saving post ${post.postId}:`, error);
        }
      }
    }

    // Lấy thông tin account đã sử dụng
    // Re-check available accounts logic if needed, or simply return status
    const usedAccount = await getAvailableAccount();
    const nextAvailableAccount = await getAvailableAccount();

    return NextResponse.json({
      success: true,
      totalConfigs: configs.length,
      totalPosts: totalSaved,
      results: Object.fromEntries(
        Array.from(results.entries()).map(([id, posts]) => [
          id,
          posts.length,
        ])
      ),
      account: availableAccount ? {
        name: availableAccount.name,
        id: availableAccount.id,
      } : null,
      nextAvailableAccount: nextAvailableAccount ? {
        name: nextAvailableAccount.name,
        remaining: (nextAvailableAccount.rateLimit?.dailyLimit || 50) - (nextAvailableAccount.rateLimit?.scrapeCount || 0),
      } : null,
    });
  } catch (error: any) {
    console.error('Scraping error:', error);
    return NextResponse.json(
      { error: error.message || 'Lỗi khi scrape dữ liệu' },
      { status: 500 }
    );
  } finally {
    await scraper.close();
  }
}
