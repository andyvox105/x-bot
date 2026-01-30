import { NextRequest, NextResponse } from 'next/server';

// Các route không cần xác thực
const publicPaths = ['/login', '/api/auth/login', '/api/auth/logout'];

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Bỏ qua static files và public paths
    if (
        pathname.startsWith('/_next') ||
        pathname.startsWith('/favicon') ||
        pathname.includes('.') ||
        publicPaths.some(path => pathname.startsWith(path))
    ) {
        return NextResponse.next();
    }

    // Kiểm tra session cookie
    const sessionCookie = request.cookies.get('auth_session');

    if (!sessionCookie?.value) {
        // Chưa đăng nhập -> Redirect về login
        const loginUrl = new URL('/login', request.url);
        return NextResponse.redirect(loginUrl);
    }

    // Đã đăng nhập -> Cho phép truy cập
    return NextResponse.next();
}

export const config = {
    matcher: [
        /*
         * Match all request paths except:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         */
        '/((?!_next/static|_next/image|favicon.ico).*)',
    ],
};
