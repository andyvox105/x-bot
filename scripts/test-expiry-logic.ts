
const userCookies = [
    {
        "domain": ".x.com",
        "expirationDate": 1804312830.855571, // 2027-03-04
        "hostOnly": false,
        "httpOnly": true,
        "name": "auth_token",
        "path": "/",
        "sameSite": "no_restriction",
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "b340d8496f83aaec25e639e59f74c9f763f6d42f"
    },
    {
        "domain": ".x.com",
        "expirationDate": 1804312831.146088,
        "hostOnly": false,
        "httpOnly": false,
        "name": "guest_id",
        "path": "/",
        "sameSite": "no_restriction",
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "v1%3A176975283098701987"
    },
    {
        "domain": ".x.com",
        "expirationDate": 1769759209.556506, // This one looks closer? ~2026-01-30 (Today?)
        "hostOnly": false,
        "httpOnly": true,
        "name": "__cf_bm",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "0ZzCMMUxdIgBOaS5juRIwW1z1vWKmyzQ8eQqio8mrxE-1769757409.3489652-1.0.1.1-7MMooBjrbqhnTxhQ5PL2DE_67EeRz3Ul2iYFC5Yh5YNLIjjVkuE1NP2_2l6s.BVtIj3j7qliwxHX67MQ0ufwNBtbObIKgxRZpQFzvzXsmPieoxt0R3I2Hhxm05DGXA4C"
    }
];

function checkExpiry(cookies: any[]) {
    console.log("🔍 Checking cookies...");
    const now = Date.now() / 1000;

    let minExpiry = Infinity;
    let minCookieName = "";

    for (const c of cookies) {
        // Support both formats
        const expiry = c.expires || c.expirationDate;

        if (expiry) {
            const date = new Date(expiry * 1000);
            const daysLeft = (expiry - now) / 86400;

            console.log(`- Cookie [${c.name}]: Expires ${date.toLocaleString()} (${daysLeft.toFixed(2)} days left)`);

            if (expiry > now && expiry < minExpiry) {
                minExpiry = expiry;
                minCookieName = c.name;
            }
        }
    }

    if (minExpiry !== Infinity) {
        const daysLeft = (minExpiry - now) / 86400;
        console.log(`\n✅ Valid Cookies Found.`);
        console.log(`📉 Earliest Expiry: ${minCookieName} in ${daysLeft.toFixed(1)} days.`);

        if (daysLeft <= 3) {
            console.log("⚠️ WARNING TRIGGER: Yes (<= 3 days)");
        } else {
            console.log("result: OK (> 3 days). No warning.");
        }
    } else {
        console.log("\n❌ All cookies expired or no expiry found.");
    }
}

checkExpiry(userCookies);
