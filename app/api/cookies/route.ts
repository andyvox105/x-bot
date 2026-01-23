import { NextRequest, NextResponse } from 'next/server';
import { saveCookies, loadCookies, Cookie } from '@/lib/cookies';

export async function GET() {
  try {
    const cookies = loadCookies();
    // Không trả về giá trị cookies vì lý do bảo mật
    return NextResponse.json({
      hasCookies: cookies.length > 0,
      count: cookies.length,
      domains: [...new Set(cookies.map(c => c.domain))],
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi đọc cookies' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { cookies } = body;

    if (!Array.isArray(cookies)) {
      return NextResponse.json(
        { error: 'Cookies phải là một mảng' },
        { status: 400 }
      );
    }

    // Validate và convert cookies format từ extension sang Playwright format
    const validCookies: Cookie[] = cookies
      .filter((cookie: any) => cookie.name && cookie.value && cookie.domain)
      .map((cookie: any) => {
        // Convert sameSite từ extension format sang Playwright format
        let sameSite: 'Strict' | 'Lax' | 'None' = 'Lax';
        if (cookie.sameSite) {
          const ss = cookie.sameSite.toLowerCase();
          if (ss === 'no_restriction' || ss === 'none') {
            sameSite = 'None';
          } else if (ss === 'strict') {
            sameSite = 'Strict';
          } else if (ss === 'lax') {
            sameSite = 'Lax';
          }
        }

        // Xử lý domain - đảm bảo có dấu chấm ở đầu cho subdomain
        let domain = cookie.domain;
        if (!domain.startsWith('.')) {
          // Nếu domain là "x.com" thì giữ nguyên, nếu là ".x.com" thì giữ nguyên
          // Playwright cần domain có dấu chấm cho subdomain cookies
          if (domain === 'x.com') {
            domain = '.x.com';
          } else {
            domain = `.${domain}`;
          }
        }

        // Convert expirationDate (seconds) sang expires (seconds) - Playwright dùng seconds
        let expires: number | undefined = undefined;
        if (cookie.expirationDate) {
          expires = Math.floor(cookie.expirationDate);
        } else if (cookie.expires) {
          expires = typeof cookie.expires === 'number' 
            ? Math.floor(cookie.expires) 
            : undefined;
        }

        return {
          name: cookie.name,
          value: cookie.value,
          domain: domain,
          path: cookie.path || '/',
          expires: expires,
          httpOnly: cookie.httpOnly !== false,
          secure: cookie.secure !== false,
          sameSite: sameSite,
        };
      });

    if (validCookies.length === 0) {
      return NextResponse.json(
        { error: 'Không có cookies hợp lệ' },
        { status: 400 }
      );
    }

    saveCookies(validCookies);

    return NextResponse.json({
      success: true,
      count: validCookies.length,
      message: `Đã lưu ${validCookies.length} cookies`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lưu cookies' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const fs = require('fs');
    const path = require('path');
    const cookiesPath = path.join(process.cwd(), 'data', 'xcom-cookies.json');
    
    if (fs.existsSync(cookiesPath)) {
      fs.unlinkSync(cookiesPath);
    }

    return NextResponse.json({ success: true, message: 'Đã xóa cookies' });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi xóa cookies' },
      { status: 500 }
    );
  }
}
