import { NextRequest, NextResponse } from 'next/server';
import { dbOperations } from '@/lib/database';

export async function GET() {
  try {
    const configs = await dbOperations.getAllSearchConfigs();
    return NextResponse.json(configs);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lấy danh sách cấu hình' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { keyword, description, enabled } = body;

    if (!keyword || !keyword.trim()) {
      return NextResponse.json(
        { error: 'Từ khóa là bắt buộc' },
        { status: 400 }
      );
    }

    const id = await dbOperations.createSearchConfig({
      keyword: keyword.trim(),
      description: description?.trim() || '',
      enabled: enabled !== false,
    });

    return NextResponse.json({ id, success: true }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi tạo cấu hình' },
      { status: 500 }
    );
  }
}

