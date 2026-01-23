import fs from 'fs';
import path from 'path';
import { Cookie } from './cookies';
import { RateLimitData } from './rate-limiter';

const accountsPath = path.join(process.cwd(), 'data', 'accounts.json');
const dataDir = path.dirname(accountsPath);

export interface Account {
  id: string;
  name: string; // Tên account (tùy chọn, để dễ nhận biết)
  cookies: Cookie[];
  rateLimit: RateLimitData;
  enabled: boolean;
  createdAt: string;
  lastUsed?: string;
}

// Đảm bảo thư mục data tồn tại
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

export function addAccount(name: string, cookies: Cookie[], dailyLimit: number = 50): Account {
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

export function updateAccount(id: string, updates: Partial<Account>): Account | null {
  const accounts = loadAccounts();
  const index = accounts.findIndex(acc => acc.id === id);
  
  if (index === -1) {
    return null;
  }

  accounts[index] = {
    ...accounts[index],
    ...updates,
    id, // Đảm bảo không thay đổi ID
  };

  saveAccounts(accounts);
  return accounts[index];
}

export function deleteAccount(id: string): boolean {
  const accounts = loadAccounts();
  const filtered = accounts.filter(acc => acc.id !== id);
  
  if (filtered.length === accounts.length) {
    return false; // Account không tồn tại
  }

  saveAccounts(filtered);
  return true;
}

export function getAvailableAccount(): Account | null {
  const accounts = loadAccounts().filter(acc => acc.enabled);
  
  if (accounts.length === 0) {
    return null;
  }

  // Tìm account có rate limit còn lại
  const today = new Date().toISOString().split('T')[0];
  
  const availableAccounts = accounts.filter(acc => {
    // Reset nếu đã qua ngày mới
    if (acc.rateLimit.lastResetDate !== today) {
      acc.rateLimit.scrapeCount = 0;
      acc.rateLimit.lastResetDate = today;
    }
    
    return acc.rateLimit.scrapeCount < acc.rateLimit.dailyLimit;
  });

  if (availableAccounts.length === 0) {
    return null; // Tất cả accounts đều hết limit
  }

  // Chọn account có nhiều limit còn lại nhất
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
  
  // Reset nếu đã qua ngày mới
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
  
  // Reset nếu đã qua ngày mới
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
