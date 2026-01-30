import fs from 'fs';
import path from 'path';
import { Cookie } from './cookies';
import { RateLimitData } from './rate-limiter';

const accountsPath = path.join(process.cwd(), 'data', 'accounts.json');
const dataDir = path.dirname(accountsPath);

export interface Account {
  id: string;
  name: string; // Account name (optional, for identification)
  cookies: Cookie[];
  rateLimit: RateLimitData;
  enabled: boolean;
  createdAt: string;
  lastUsed?: string;
  // Cookie status: valid = working, expired = logged out, unknown = not checked
  cookieStatus?: 'valid' | 'expired' | 'unknown';
  cookieStatusLastChecked?: string; // Last check time
  cookieStatusMessage?: string; // Error message (if any)
}

// Ensure data directory exists
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function loadAccounts(): Account[] {
  try {
    if (!fs.existsSync(accountsPath)) {
      return [];
    }
    const data = fs.readFileSync(accountsPath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error loading accounts:', error);
    return [];
  }
}

function saveAccounts(accounts: Account[]): void {
  try {
    fs.writeFileSync(accountsPath, JSON.stringify(accounts, null, 2));
  } catch (error) {
    console.error('Error saving accounts:', error);
    throw error;
  }
}

export function getAllAccounts(): Account[] {
  return loadAccounts();
}

export function getAccount(id: string): Account | undefined {
  const accounts = loadAccounts();
  return accounts.find(acc => acc.id === id);
}

export function addAccount(name: string, cookies: Cookie[], dailyLimit: number = 150): Account {
  const accounts = loadAccounts();
  const id = `acc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const account: Account = {
    id,
    name: name || `Account ${accounts.length + 1}`,
    cookies,
    rateLimit: {
      lastResetDate: new Date().toISOString().split('T')[0],
      scrapeCount: 0,
      dailyLimit,
    },
    enabled: true,
    createdAt: new Date().toISOString(),
  };

  accounts.push(account);
  saveAccounts(accounts);
  return account;
}

/**
 * Check if cookies are duplicated with existing accounts
 * Returns the account that has matching auth_token, or null if no duplicate
 */
export function checkDuplicateCookie(newCookies: Cookie[]): { isDuplicate: boolean; existingAccount?: Account } {
  const accounts = loadAccounts();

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

export function updateAccount(id: string, updates: Partial<Account>): Account | null {
  const accounts = loadAccounts();
  const index = accounts.findIndex(acc => acc.id === id);

  if (index === -1) {
    return null;
  }

  accounts[index] = {
    ...accounts[index],
    ...updates,
    id, // Ensure ID doesn't change
  };

  saveAccounts(accounts);
  return accounts[index];
}

export function deleteAccount(id: string): boolean {
  const accounts = loadAccounts();
  const filtered = accounts.filter(acc => acc.id !== id);

  if (filtered.length === accounts.length) {
    return false; // Account doesn't exist
  }

  saveAccounts(filtered);
  return true;
}

export function getAvailableAccount(): Account | null {
  const accounts = loadAccounts().filter(acc => acc.enabled);

  if (accounts.length === 0) {
    return null;
  }

  // Find account with remaining rate limit
  const today = new Date().toISOString().split('T')[0];

  const availableAccounts = accounts.filter(acc => {
    // Reset if new day
    if (acc.rateLimit.lastResetDate !== today) {
      acc.rateLimit.scrapeCount = 0;
      acc.rateLimit.lastResetDate = today;
    }

    return acc.rateLimit.scrapeCount < acc.rateLimit.dailyLimit;
  });

  if (availableAccounts.length === 0) {
    return null; // All accounts have reached limit
  }

  // Select account with most remaining limit
  availableAccounts.sort((a, b) => {
    const aRemaining = a.rateLimit.dailyLimit - a.rateLimit.scrapeCount;
    const bRemaining = b.rateLimit.dailyLimit - b.rateLimit.scrapeCount;
    return bRemaining - aRemaining;
  });

  return availableAccounts[0];
}

export function recordAccountScrape(accountId: string): { success: boolean; remaining: number; limit: number } {
  const accounts = loadAccounts();
  const account = accounts.find(acc => acc.id === accountId);

  if (!account) {
    throw new Error('Account not found');
  }

  const today = new Date().toISOString().split('T')[0];

  // Reset if new day
  if (account.rateLimit.lastResetDate !== today) {
    account.rateLimit.scrapeCount = 0;
    account.rateLimit.lastResetDate = today;
  }

  if (account.rateLimit.scrapeCount >= account.rateLimit.dailyLimit) {
    return {
      success: false,
      remaining: 0,
      limit: account.rateLimit.dailyLimit,
    };
  }

  account.rateLimit.scrapeCount += 1;
  account.lastUsed = new Date().toISOString();
  saveAccounts(accounts);

  return {
    success: true,
    remaining: account.rateLimit.dailyLimit - account.rateLimit.scrapeCount,
    limit: account.rateLimit.dailyLimit,
  };
}

export function getAccountStatus(accountId: string): { remaining: number; limit: number; scrapeCount: number } {
  const account = getAccount(accountId);
  if (!account) {
    throw new Error('Account not found');
  }

  const today = new Date().toISOString().split('T')[0];

  // Reset if new day
  if (account.rateLimit.lastResetDate !== today) {
    account.rateLimit.scrapeCount = 0;
    account.rateLimit.lastResetDate = today;
  }

  return {
    remaining: account.rateLimit.dailyLimit - account.rateLimit.scrapeCount,
    limit: account.rateLimit.dailyLimit,
    scrapeCount: account.rateLimit.scrapeCount,
  };
}

// Mark account cookie as expired (logged out)
export function markCookieExpired(accountId: string, message?: string): boolean {
  const accounts = loadAccounts();
  const account = accounts.find(acc => acc.id === accountId);

  if (!account) {
    return false;
  }

  account.cookieStatus = 'expired';
  account.cookieStatusLastChecked = new Date().toISOString();
  account.cookieStatusMessage = message || 'Login required';
  account.enabled = false; // Auto-disable problematic account

  saveAccounts(accounts);
  console.log(`⚠️ Account "${account.name}" cookie expired: ${message || 'Login required'}`);
  return true;
}

// Mark account cookie as valid
export function markCookieValid(accountId: string): boolean {
  const accounts = loadAccounts();
  const account = accounts.find(acc => acc.id === accountId);

  if (!account) {
    return false;
  }

  account.cookieStatus = 'valid';
  account.cookieStatusLastChecked = new Date().toISOString();
  account.cookieStatusMessage = undefined;

  saveAccounts(accounts);
  return true;
}

// Get list of accounts with expired cookies (for alerts)
export function getExpiredAccounts(): Account[] {
  const accounts = loadAccounts();
  return accounts.filter(acc => acc.cookieStatus === 'expired');
}

// Get cookie status summary for all accounts
export function getCookieStatusSummary(): {
  total: number;
  valid: number;
  expired: number;
  unknown: number;
  expiredNames: string[];
} {
  const accounts = loadAccounts();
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
