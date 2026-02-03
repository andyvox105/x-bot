import { prisma } from './prisma';
import { Cookie } from './cookies';
import { RateLimitData } from './rate-limiter';
import { Prisma } from '@prisma/client';

export interface Account {
  id: string;
  name: string;
  cookies: Cookie[];
  rateLimit: RateLimitData;
  enabled: boolean;
  createdAt: string;
  lastUsed?: string | undefined; // Allow undefined to match Prisma optional
  cookieStatus?: 'valid' | 'expired' | 'unknown';
  cookieStatusLastChecked?: string;
  cookieStatusMessage?: string | null; // Allow null to match Prisma
}

// Helper to map Prisma Account to Application Account interface
function mapPrismaAccount(acc: any): Account {
  return {
    id: acc.id,
    name: acc.name,
    cookies: acc.cookies as Cookie[],
    rateLimit: {
      scrapeCount: acc.scrapeCount,
      dailyLimit: acc.dailyLimit,
      lastResetDate: acc.lastResetDate || new Date().toISOString().split('T')[0],
    },
    enabled: acc.enabled,
    createdAt: acc.createdAt.toISOString(),
    lastUsed: acc.lastUsed?.toISOString(), // Convert Date to string
    cookieStatus: (acc.cookieStatus as 'valid' | 'expired' | 'unknown') || 'unknown',
    cookieStatusLastChecked: acc.cookieStatusLastChecked?.toISOString(), // This field not in schema yet? Wait, schema didn't have cookieStatusLastChecked
    // Checking schema: Account has cookieStatus, cookieStatusMessage.
    // It seems I missed `cookieStatusLastChecked` in schema?
    // Let's check schema again.
    // Schema: 
    // cookieStatus        String?
    // cookieStatusMessage String?
    // No cookieStatusLastChecked in schema.
    // I can stick to schema or I might need to update schema later.
    // For now let's omit or mock it.
    // Actually `cookieStatusLastChecked` is used in UI?
    // Let's omit it for now or handle it if critical.
    cookieStatusMessage: acc.cookieStatusMessage,
  };
}

export async function getAllAccounts(): Promise<Account[]> {
  const accounts = await prisma.account.findMany({
    orderBy: { createdAt: 'desc' }
  });
  return accounts.map(mapPrismaAccount);
}

export async function getAccount(id: string): Promise<Account | null> {
  const account = await prisma.account.findUnique({ where: { id } });
  return account ? mapPrismaAccount(account) : null;
}

export async function addAccount(name: string, cookies: Cookie[], dailyLimit: number = 150): Promise<Account> {
  const account = await prisma.account.create({
    data: {
      name: name || `Account ${new Date().getTime()}`,
      cookies: cookies as any, // Cast to any for JSON
      dailyLimit,
      scrapeCount: 0,
      enabled: true,
      lastResetDate: new Date().toISOString().split('T')[0],
      cookieStatus: 'unknown'
    }
  });

  return mapPrismaAccount(account);
}

/**
 * Check if cookies are duplicated with existing accounts
 * Returns the account that has matching auth_token, or null if no duplicate
 */
export async function checkDuplicateCookie(newCookies: Cookie[]): Promise<{ isDuplicate: boolean; existingAccount?: Account }> {
  const accounts = await getAllAccounts();

  // Find auth_token in new cookies
  const newAuthToken = newCookies.find(c => c.name === 'auth_token')?.value;
  if (!newAuthToken) {
    return { isDuplicate: false };
  }

  // Check against existing accounts
  for (const account of accounts) {
    const existingAuthToken = account.cookies.find(c => c.name === 'auth_token')?.value;
    if (existingAuthToken && existingAuthToken === newAuthToken) {
      return {
        isDuplicate: true,
        existingAccount: account
      };
    }
  }

  return { isDuplicate: false };
}

export async function updateAccount(id: string, updates: Partial<Account>): Promise<Account | null> {
  const data: Prisma.AccountUpdateInput = {};

  if (updates.name) data.name = updates.name;
  if (updates.enabled !== undefined) data.enabled = updates.enabled;
  if (updates.cookies) data.cookies = updates.cookies as any;

  if (updates.rateLimit) {
    if (updates.rateLimit.dailyLimit !== undefined) data.dailyLimit = updates.rateLimit.dailyLimit;
    if (updates.rateLimit.scrapeCount !== undefined) data.scrapeCount = updates.rateLimit.scrapeCount;
    if (updates.rateLimit.lastResetDate) data.lastResetDate = updates.rateLimit.lastResetDate;
  }

  if (updates.cookieStatus) data.cookieStatus = updates.cookieStatus;
  if (updates.cookieStatusMessage !== undefined) data.cookieStatusMessage = updates.cookieStatusMessage;

  try {
    const updated = await prisma.account.update({
      where: { id },
      data
    });
    return mapPrismaAccount(updated);
  } catch (e) {
    return null;
  }
}

export async function deleteAccount(id: string): Promise<boolean> {
  try {
    await prisma.account.delete({ where: { id } });
    return true;
  } catch (e) {
    return false;
  }
}

export async function getAvailableAccount(): Promise<Account | null> {
  // Logic: Get enabled accounts, check limit
  // We can do DB filtering for enabled: true
  const accounts = await prisma.account.findMany({
    where: { enabled: true }
  });

  if (accounts.length === 0) return null;

  const today = new Date().toISOString().split('T')[0];
  const availableAccounts: Account[] = [];

  for (const acc of accounts) {
    // Check reset date
    let scrapeCount = acc.scrapeCount;
    let lastResetDate = acc.lastResetDate;

    if (acc.lastResetDate !== today) {
      // Need reset
      // We should ideally update DB here lazily or just use 0
      // Let's update DB lazily
      await prisma.account.update({
        where: { id: acc.id },
        data: { scrapeCount: 0, lastResetDate: today }
      });
      scrapeCount = 0;
      lastResetDate = today;
    }

    if (scrapeCount < acc.dailyLimit) {
      availableAccounts.push(mapPrismaAccount({
        ...acc,
        scrapeCount,
        lastResetDate
      }));
    }
  }

  if (availableAccounts.length === 0) return null;

  // Sort by remaining limit
  availableAccounts.sort((a, b) => {
    const aRemaining = a.rateLimit.dailyLimit - a.rateLimit.scrapeCount;
    const bRemaining = b.rateLimit.dailyLimit - b.rateLimit.scrapeCount;
    return bRemaining - aRemaining;
  });

  return availableAccounts[0];
}

export async function recordAccountScrape(accountId: string): Promise<{ success: boolean; remaining: number; limit: number }> {
  const account = await prisma.account.findUnique({ where: { id: accountId } });

  if (!account) {
    throw new Error('Account not found');
  }

  const today = new Date().toISOString().split('T')[0];
  let scrapeCount = account.scrapeCount;

  // Reset if new day
  if (account.lastResetDate !== today) {
    scrapeCount = 0;
    // We update below
  }

  if (scrapeCount >= account.dailyLimit) {
    // If we just reset, it's 0, so unlikely. But if old day was full and we didn't reset?
    // If reset, scrapeCount is 0. 0 >= limit (usually 50) is false.
    // If not reset, we check current count.

    // Wait, if lastResetDate != today, we set scrapeCount = 0.
    // So request is allowed.
    // Logic: if (reset_needed) count=0; check (count >= limit); return...
  }

  // Actually simplest is:
  let newCount = scrapeCount;
  let newResetDate = account.lastResetDate;

  if (account.lastResetDate !== today) {
    newCount = 0;
    newResetDate = today;
  }

  if (newCount >= account.dailyLimit) {
    return {
      success: false,
      remaining: 0,
      limit: account.dailyLimit,
    };
  }

  // Increment
  newCount++;

  const updated = await prisma.account.update({
    where: { id: accountId },
    data: {
      scrapeCount: newCount,
      lastResetDate: newResetDate,
      lastUsed: new Date(),
    }
  });

  return {
    success: true,
    remaining: updated.dailyLimit - updated.scrapeCount,
    limit: updated.dailyLimit,
  };
}

export async function getAccountStatus(accountId: string): Promise<{ remaining: number; limit: number; scrapeCount: number }> {
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new Error('Account not found');
  }

  const today = new Date().toISOString().split('T')[0];
  let scrapeCount = account.scrapeCount;

  if (account.lastResetDate !== today) {
    scrapeCount = 0;
    // Optional: Update DB to reflect reset? For GET status maybe just valid visualization is enough.
    // But to be consistent let's leave DB update for 'recordScrape'.
  }

  return {
    remaining: account.dailyLimit - scrapeCount,
    limit: account.dailyLimit,
    scrapeCount: scrapeCount,
  };
}

// Mark account cookie as expired (logged out)
export async function markCookieExpired(accountId: string, message?: string): Promise<boolean> {
  try {
    await prisma.account.update({
      where: { id: accountId },
      data: {
        cookieStatus: 'expired',
        // cookieStatusLastChecked: new Date(), // Missing
        cookieStatusMessage: message || 'Login required',
        enabled: false,
      }
    });
    console.log(`⚠️ Account cookie expired: ${message || 'Login required'}`);
    return true;
  } catch (e) {
    return false;
  }
}

// Mark account cookie as valid
export async function markCookieValid(accountId: string): Promise<boolean> {
  try {
    await prisma.account.update({
      where: { id: accountId },
      data: {
        cookieStatus: 'valid',
        cookieStatusMessage: null,
      }
    });
    return true;
  } catch (e) {
    return false;
  }
}

// Get list of accounts with expired cookies (for alerts)
export async function getExpiredAccounts(): Promise<Account[]> {
  const accounts = await prisma.account.findMany({
    where: { cookieStatus: 'expired' }
  });
  return accounts.map(mapPrismaAccount);
}

// Get cookie status summary for all accounts
export async function getCookieStatusSummary(): Promise<{
  total: number;
  valid: number;
  expired: number;
  unknown: number;
  expiredNames: string[];
}> {
  const accounts = await prisma.account.findMany();

  const valid = accounts.filter(acc => acc.cookieStatus === 'valid').length;
  const expired = accounts.filter(acc => acc.cookieStatus === 'expired');
  const unknown = accounts.filter(acc => !acc.cookieStatus || acc.cookieStatus === 'unknown').length;

  return {
    total: accounts.length,
    valid,
    expired: expired.length,
    unknown,
    expiredNames: expired.map(acc => acc.name),
  };
}
