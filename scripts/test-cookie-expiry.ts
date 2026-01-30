// Script để test cookie expiry alert trên dashboard
// Chạy: npx tsx scripts/test-cookie-expiry.ts

import { markCookieExpired, markCookieValid, getCookieStatusSummary } from '../lib/multi-account';

const TEST_ACCOUNT_ID = 'acc_1769682791459_496xkxrnv';

console.log('🧪 Testing Cookie Expiry Alert\n');

// 1. Xem trạng thái hiện tại
const before = getCookieStatusSummary();
console.log(`📊 Before: Valid=${before.valid}, Expired=${before.expired}`);

// 2. Giả lập cookie hết hạn
console.log('\n⚠️ Simulating cookie expiry...');
markCookieExpired(TEST_ACCOUNT_ID, 'TEST: Cookie expired for testing');

// 3. Xem trạng thái sau khi expired
const after = getCookieStatusSummary();
console.log(`📊 After: Valid=${after.valid}, Expired=${after.expired}`);
console.log(`🔴 Expired: ${after.expiredNames.join(', ')}`);

console.log('\n🌐 Open http://localhost:3000 to see the alert!');
console.log('⏳ Auto-reset in 30 seconds...');

setTimeout(() => {
    markCookieValid(TEST_ACCOUNT_ID);
    const final = getCookieStatusSummary();
    console.log(`\n✅ Reset! Valid=${final.valid}, Expired=${final.expired}`);
    process.exit(0);
}, 30000);
