import { NextRequest, NextResponse } from 'next/server';
import { dbOperations } from '@/lib/database';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const searchConfigId = searchParams.get('searchConfigId');
    const limit = parseInt(searchParams.get('limit') || '50');

    const posts = await dbOperations.getScrapedPosts(
      searchConfigId || undefined, // Pass string directly
      limit
    );

    return NextResponse.json(posts);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lấy danh sách posts' },
      { status: 500 }
    );
  }
}

