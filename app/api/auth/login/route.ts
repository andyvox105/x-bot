import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';

// Simple in-memory rate limiting (per IP)
const loginAttempts = new Map<string, { count: number; resetTime: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 phút

function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const record = loginAttempts.get(ip);

    if (!record || now > record.resetTime) {
        loginAttempts.set(ip, { count: 1, resetTime: now + WINDOW_MS });
        return true;
    }

    if (record.count >= MAX_ATTEMPTS) {
        return false;
    }

    record.count++;
    return true;
}

export async function POST(request: NextRequest) {
    try {
        // Rate limiting
        const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
        if (!checkRateLimit(ip)) {
            return NextResponse.json(
                { success: false, message: 'Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau 15 phút.' },
                { status: 429 }
            );
        }

        const { username, password } = await request.json();

        // Validate environment variables are set
        const adminUsername = process.env.ADMIN_USERNAME;
        const adminPassword = process.env.ADMIN_PASSWORD;

        if (!adminUsername || !adminPassword) {
            console.error('ADMIN_USERNAME or ADMIN_PASSWORD not configured in .env');
            return NextResponse.json(
                { success: false, message: 'Cấu hình hệ thống chưa hoàn tất!' },
                { status: 500 }
            );
        }

        if (username === adminUsername && password === adminPassword) {
            // Sử dụng crypto.randomUUID() - an toàn hơn Math.random()
            const sessionToken = randomUUID();

            const response = NextResponse.json({ success: true, message: 'Đăng nhập thành công!' });

            // Set cookie với thời hạn 7 ngày
            response.cookies.set('auth_session', sessionToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: 60 * 60 * 24 * 7, // 7 ngày
                path: '/',
            });

            return response;
        } else {
            return NextResponse.json(
                { success: false, message: 'Email hoặc mật khẩu không đúng!' },
                { status: 401 }
            );
        }
    } catch (error) {
        return NextResponse.json(
            { success: false, message: 'Có lỗi xảy ra!' },
            { status: 500 }
        );
    }
}
