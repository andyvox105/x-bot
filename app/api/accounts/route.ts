import { NextRequest, NextResponse } from 'next/server';
import {
  getAllAccounts,
  addAccount,
  updateAccount,
  deleteAccount,
  getAccount,
  getAccountStatus,
  checkDuplicateCookie,
  Account // Import type if needed
} from '@/lib/multi-account';
import { Cookie } from '@/lib/cookies';
import { checkAuth } from '@/lib/auth';

export async function GET() {
  // Auth check
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const accounts = await getAllAccounts();

    // Không trả về cookies vì lý do bảo mật
    const safeAccounts = accounts.map(acc => ({
      id: acc.id,
      name: acc.name,
      enabled: acc.enabled,
      rateLimit: {
        scrapeCount: acc.rateLimit?.scrapeCount || 0,
        dailyLimit: acc.rateLimit?.dailyLimit || 50,
        lastResetDate: acc.rateLimit?.lastResetDate,
      },
      cookieCount: Array.isArray(acc.cookies) ? acc.cookies.length : 0,
      cookieStatus: acc.cookieStatus || 'unknown',
      cookieStatusMessage: acc.cookieStatusMessage,
      createdAt: acc.createdAt,
      lastUsed: acc.lastUsed,
    }));

    return NextResponse.json(safeAccounts);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi lấy danh sách accounts' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  // Auth check
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await request.json();
    const { name, cookies, dailyLimit } = body;

    if (!Array.isArray(cookies) || cookies.length === 0) {
      return NextResponse.json(
        { error: 'Cookies phải là một mảng không rỗng' },
        { status: 400 }
      );
    }

    // Validate cookies format
    const validCookies: Cookie[] = cookies
      .filter((cookie: any) => cookie.name && cookie.value && cookie.domain)
      .map((cookie: any) => {
        // Convert sameSite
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

        // Xử lý domain
        let domain = cookie.domain;
        if (!domain.startsWith('.')) {
          if (domain === 'x.com') {
            domain = '.x.com';
          } else {
            domain = `.${domain}`;
          }
        }

        // Convert expirationDate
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

    const limit = typeof dailyLimit === 'number' && dailyLimit >= 1 && dailyLimit <= 1000
      ? dailyLimit
      : 50;

    // Check for duplicate cookies
    const duplicateCheck = await checkDuplicateCookie(validCookies); // checkDuplicateCookie is likely async now or reads DB
    if (duplicateCheck.isDuplicate && duplicateCheck.existingAccount) {
      return NextResponse.json({
        success: false,
        warning: true,
        message: `Cookie này đã tồn tại trong account "${duplicateCheck.existingAccount.name}". Việc thêm trùng cookie sẽ không tăng được rate limit thực tế.`,
        existingAccountId: duplicateCheck.existingAccount.id,
        existingAccountName: duplicateCheck.existingAccount.name,
      }, { status: 409 });
    }

    const account = await addAccount(name || '', validCookies, limit);

    return NextResponse.json({
      success: true,
      account: {
        id: account.id,
        name: account.name,
        cookieCount: Array.isArray(account.cookies) ? account.cookies.length : 0,
        dailyLimit: account.rateLimit?.dailyLimit || 50,
      },
    }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi thêm account' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  // Auth check
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const body = await request.json();
    const { id, name, enabled, dailyLimit, resetScrapeCount } = body;

    if (!id) {
      return NextResponse.json(
        { error: 'ID account là bắt buộc' },
        { status: 400 }
      );
    }

    const currentAccount = await getAccount(id);
    if (!currentAccount) {
      return NextResponse.json(
        { error: 'Không tìm thấy account' },
        { status: 404 }
      );
    }

    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (enabled !== undefined) updates.enabled = enabled;

    // Handle dailyLimit and resetScrapeCount
    if (dailyLimit !== undefined || resetScrapeCount) {
      const newRateLimit = { ...currentAccount.rateLimit };

      if (dailyLimit !== undefined) {
        if (dailyLimit < 1 || dailyLimit > 1000) {
          return NextResponse.json(
            { error: 'Giới hạn phải từ 1 đến 1000' },
            { status: 400 }
          );
        }
        newRateLimit.dailyLimit = dailyLimit;
      }

      if (resetScrapeCount) {
        newRateLimit.scrapeCount = 0;
      }

      updates.rateLimit = newRateLimit;
    }

    const updated = await updateAccount(id, updates);
    if (!updated) {
      return NextResponse.json(
        { error: 'Không tìm thấy account' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      account: {
        id: updated.id,
        name: updated.name,
        enabled: updated.enabled,
        dailyLimit: updated.rateLimit?.dailyLimit,
        scrapeCount: updated.rateLimit?.scrapeCount,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi cập nhật account' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  // Auth check
  const authError = await checkAuth();
  if (authError) return authError;

  try {
    const searchParams = request.nextUrl.searchParams;
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'ID account là bắt buộc' },
        { status: 400 }
      );
    }

    const success = await deleteAccount(id);
    if (!success) {
      return NextResponse.json(
        { error: 'Không tìm thấy account' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Lỗi khi xóa account' },
      { status: 500 }
    );
  }
}

