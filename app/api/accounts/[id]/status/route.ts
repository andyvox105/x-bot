import { NextRequest, NextResponse } from 'next/server';
import { getAccountStatus } from '@/lib/multi-account';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const status = getAccountStatus(params.id);
    return NextResponse.json(status);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lấy trạng thái account' },
      { status: 500 }
    );
  }
}
