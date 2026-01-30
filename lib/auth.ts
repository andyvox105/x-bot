import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

/**
 * Kiểm tra xác thực session cho API routes.
 * Trả về null nếu đã xác thực, hoặc NextResponse với lỗi 401 nếu chưa.
 */
export async function checkAuth(): Promise<NextResponse | null> {
    const cookieStore = await cookies();
    const session = cookieStore.get('auth_session');

    if (!session?.value) {
        return NextResponse.json(
            { error: 'Unauthorized - Vui lòng đăng nhập' },
            { status: 401 }
        );
    }

    return null; // Authenticated
}
