import fs from 'fs';
import path from 'path';

const cookiesPath = path.join(process.cwd(), 'data', 'xcom-cookies.json');
const dataDir = path.dirname(cookiesPath);

export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
}

// Đảm bảo thư mục data tồn tại
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export function loadCookies(): Cookie[] {
  try {
    if (!fs.existsSync(cookiesPath)) {
      return [];
    }
    const data = fs.readFileSync(cookiesPath, 'utf-8');
    const cookies = JSON.parse(data);
    return Array.isArray(cookies) ? cookies : [];
  } catch (error) {
    console.error('Error loading cookies:', error);
    return [];
  }
}

export function saveCookies(cookies: Cookie[]): void {
  try {
    // Validate cookies format
    const validCookies = cookies.filter(cookie => 
      cookie.name && 
      cookie.value && 
      cookie.domain
    );
    
    fs.writeFileSync(cookiesPath, JSON.stringify(validCookies, null, 2));
    console.log(`Saved ${validCookies.length} cookies`);
  } catch (error) {
    console.error('Error saving cookies:', error);
    throw error;
  }
}

export function hasCookies(): boolean {
  return fs.existsSync(cookiesPath) && loadCookies().length > 0;
}
