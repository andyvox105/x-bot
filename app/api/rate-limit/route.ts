import { NextRequest, NextResponse } from 'next/server';
import { getRateLimitStatus, setDailyLimit, resetDailyCount } from '@/lib/rate-limiter';

export async function GET() {
  try {
    const status = getRateLimitStatus();
    return NextResponse.json({
      ...status,
      remaining: Math.max(0, status.dailyLimit - status.scrapeCount),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lấy thông tin rate limit' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { dailyLimit } = body;

    if (typeof dailyLimit !== 'number' || dailyLimit < 1 || dailyLimit > 1000) {
      return NextResponse.json(
        { error: 'Giới hạn phải là số từ 1 đến 1000' },
        { status: 400 }
      );
    }

    setDailyLimit(dailyLimit);
    const status = getRateLimitStatus();

    return NextResponse.json({
      success: true,
      ...status,
      remaining: Math.max(0, status.dailyLimit - status.scrapeCount),
      message: `Đã cập nhật giới hạn thành ${dailyLimit} lần/ngày`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi cập nhật rate limit' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'reset') {
      resetDailyCount();
      const status = getRateLimitStatus();
      return NextResponse.json({
        success: true,
        ...status,
        remaining: status.dailyLimit,
        message: 'Đã reset số lần scrape hôm nay',
      });
    }

    return NextResponse.json(
      { error: 'Action không hợp lệ' },
      { status: 400 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi reset rate limit' },
      { status: 500 }
    );
  }
}
