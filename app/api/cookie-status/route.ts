import { NextResponse } from 'next/server';
import { getCookieStatusSummary, getExpiredAccounts } from '@/lib/multi-account';

// GET /api/cookie-status - Lấy trạng thái cookie của tất cả accounts
export async function GET() {
    try {
        const summary = getCookieStatusSummary();
        const expiredAccounts = getExpiredAccounts();

        return NextResponse.json({
            ...summary,
            expiredAccounts: expiredAccounts.map(acc => ({
                id: acc.id,
                name: acc.name,
                message: acc.cookieStatusMessage,
                lastChecked: acc.cookieStatusLastChecked,
            })),
            hasAlert: summary.expired > 0,
            alertMessage: summary.expired > 0
                ? `⚠️ ${summary.expired} account(s) có cookie hết hạn: ${summary.expiredNames.join(', ')}`
                : null,
        });
    } catch (error: any) {
        console.error('Error getting cookie status:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
