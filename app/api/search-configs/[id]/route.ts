import { NextRequest, NextResponse } from 'next/server';
import { dbOperations } from '@/lib/database';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json(
        { error: 'ID không hợp lệ' },
        { status: 400 }
      );
    }

    const config = dbOperations.getSearchConfig(id);
    if (!config) {
      return NextResponse.json(
        { error: 'Không tìm thấy cấu hình' },
        { status: 404 }
      );
    }

    return NextResponse.json(config);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lấy cấu hình' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json(
        { error: 'ID không hợp lệ' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { keyword, description, enabled } = body;

    const existingConfig = dbOperations.getSearchConfig(id);
    if (!existingConfig) {
      return NextResponse.json(
        { error: 'Không tìm thấy cấu hình' },
        { status: 404 }
      );
    }

    const updates: any = {};
    if (keyword !== undefined) updates.keyword = keyword.trim();
    if (description !== undefined) updates.description = description.trim();
    if (enabled !== undefined) updates.enabled = enabled;

    dbOperations.updateSearchConfig(id, updates);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi cập nhật cấu hình' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = parseInt(params.id);
    if (isNaN(id)) {
      return NextResponse.json(
        { error: 'ID không hợp lệ' },
        { status: 400 }
      );
    }

    const existingConfig = dbOperations.getSearchConfig(id);
    if (!existingConfig) {
      return NextResponse.json(
        { error: 'Không tìm thấy cấu hình' },
        { status: 404 }
      );
    }

    dbOperations.deleteSearchConfig(id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi xóa cấu hình' },
      { status: 500 }
    );
  }
}
