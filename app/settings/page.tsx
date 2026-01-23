'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'accounts' | 'cookies' | 'rateLimit'>('accounts');
  const [cookiesJson, setCookiesJson] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cookieStatus, setCookieStatus] = useState<{ hasCookies: boolean; count: number } | null>(null);
  const [rateLimit, setRateLimit] = useState<{ remaining: number; limit: number; scrapeCount: number } | null>(null);
  const [dailyLimit, setDailyLimit] = useState(50);
  const [updatingLimit, setUpdatingLimit] = useState(false);
  
  // Multi-account state
  const [accounts, setAccounts] = useState<any[]>([]);
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountCookies, setNewAccountCookies] = useState('');
  const [newAccountLimit, setNewAccountLimit] = useState(50);

  useEffect(() => {
    fetchCookieStatus();
    fetchRateLimit();
    fetchAccounts();
  }, []);

  const fetchAccounts = async () => {
    try {
      const response = await fetch('/api/accounts');
      const data = await response.json();
      setAccounts(data);
    } catch (error) {
      console.error('Error fetching accounts:', error);
    }
  };

  const fetchRateLimit = async () => {
    try {
      const response = await fetch('/api/rate-limit');
      const data = await response.json();
      setRateLimit({
        remaining: data.remaining,
        limit: data.dailyLimit,
        scrapeCount: data.scrapeCount,
      });
      setDailyLimit(data.dailyLimit);
    } catch (error) {
      console.error('Error fetching rate limit:', error);
    }
  };

  const handleUpdateLimit = async () => {
    if (dailyLimit < 1 || dailyLimit > 1000) {
      setMessage({ type: 'error', text: 'Giới hạn phải từ 1 đến 1000' });
      return;
    }

    setUpdatingLimit(true);
    try {
      const response = await fetch('/api/rate-limit', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dailyLimit }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Lỗi khi cập nhật giới hạn');
      }

      setMessage({ type: 'success', text: data.message || 'Đã cập nhật giới hạn thành công!' });
      fetchRateLimit();
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Có lỗi xảy ra' });
    } finally {
      setUpdatingLimit(false);
    }
  };

  const fetchCookieStatus = async () => {
    try {
      const response = await fetch('/api/cookies');
      const data = await response.json();
      setCookieStatus({
        hasCookies: data.hasCookies,
        count: data.count || 0,
      });
    } catch (error) {
      console.error('Error fetching cookie status:', error);
    }
  };

  const handleSaveCookies = async () => {
    if (!cookiesJson.trim()) {
      setMessage({ type: 'error', text: 'Vui lòng nhập cookies JSON' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      let cookies;
      try {
        cookies = JSON.parse(cookiesJson);
      } catch (e) {
        throw new Error('JSON không hợp lệ. Vui lòng kiểm tra lại format.');
      }

      if (!Array.isArray(cookies)) {
        throw new Error('Cookies phải là một mảng (array)');
      }

      const response = await fetch('/api/cookies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ cookies }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Lỗi khi lưu cookies');
      }

      setMessage({ type: 'success', text: data.message || 'Đã lưu cookies thành công!' });
      setCookiesJson('');
      fetchCookieStatus();
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Có lỗi xảy ra' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCookies = async () => {
    if (!confirm('Bạn có chắc muốn xóa tất cả cookies?')) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/cookies', {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Lỗi khi xóa cookies');
      }

      setMessage({ type: 'success', text: 'Đã xóa cookies thành công' });
      fetchCookieStatus();
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Có lỗi xảy ra' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container">
      <header style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '32px', fontWeight: 'bold', color: '#111827', marginBottom: '8px' }}>
              Cài đặt Cookies
            </h1>
            <p style={{ color: '#6b7280', fontSize: '16px' }}>
              Thêm cookies từ X.com để đăng nhập và scrape dữ liệu
            </p>
          </div>
          <Link href="/" className="btn btn-secondary">
            ← Về Dashboard
          </Link>
        </div>
      </header>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '2px solid #e5e7eb' }}>
        <button
          onClick={() => setActiveTab('accounts')}
          style={{
            padding: '12px 20px',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'accounts' ? '2px solid #1d9bf0' : '2px solid transparent',
            color: activeTab === 'accounts' ? '#1d9bf0' : '#6b7280',
            fontWeight: activeTab === 'accounts' ? '600' : '400',
          }}
        >
          👥 Quản lý Accounts
        </button>
        <button
          onClick={() => setActiveTab('cookies')}
          style={{
            padding: '12px 20px',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'cookies' ? '2px solid #1d9bf0' : '2px solid transparent',
            color: activeTab === 'cookies' ? '#1d9bf0' : '#6b7280',
            fontWeight: activeTab === 'cookies' ? '600' : '400',
          }}
        >
          🍪 Cookies (Legacy)
        </button>
        <button
          onClick={() => setActiveTab('rateLimit')}
          style={{
            padding: '12px 20px',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'rateLimit' ? '2px solid #1d9bf0' : '2px solid transparent',
            color: activeTab === 'rateLimit' ? '#1d9bf0' : '#6b7280',
            fontWeight: activeTab === 'rateLimit' ? '600' : '400',
          }}
        >
          ⚙️ Rate Limit
        </button>
      </div>

      {/* Accounts Tab */}
      {activeTab === 'accounts' && (
        <div className="card">
          <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827', marginBottom: '20px' }}>
            👥 Quản lý Multiple Accounts
          </h2>
          <p style={{ color: '#6b7280', marginBottom: '20px' }}>
            Thêm nhiều accounts để tự động chuyển đổi khi một account hết limit. 
            Hệ thống sẽ tự động chọn account có limit còn lại nhiều nhất.
          </p>

          {message && (
            <div style={{
              padding: '12px',
              backgroundColor: message.type === 'success' ? '#d1fae5' : '#fee2e2',
              color: message.type === 'success' ? '#065f46' : '#991b1b',
              borderRadius: '6px',
              marginBottom: '20px'
            }}>
              {message.text}
            </div>
          )}

          {/* Add New Account Form */}
          <div style={{ 
            padding: '20px', 
            backgroundColor: '#f9fafb', 
            borderRadius: '8px', 
            marginBottom: '20px' 
          }}>
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '16px' }}>
              ➕ Thêm Account Mới
            </h3>
            
            <div className="form-group">
              <label className="label">Tên Account (tùy chọn)</label>
              <input
                type="text"
                className="input"
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                placeholder="Ví dụ: Account 1, Main Account..."
                style={{ maxWidth: '300px' }}
              />
            </div>

            <div className="form-group">
              <label className="label">Cookies JSON</label>
              <textarea
                className="input"
                value={newAccountCookies}
                onChange={(e) => setNewAccountCookies(e.target.value)}
                placeholder='[{"name": "auth_token", "value": "...", "domain": ".x.com", ...}]'
                rows={6}
                style={{ fontFamily: 'monospace', fontSize: '12px' }}
              />
            </div>

            <div className="form-group">
              <label className="label">Giới hạn mỗi ngày cho account này</label>
              <input
                type="number"
                className="input"
                value={newAccountLimit}
                onChange={(e) => setNewAccountLimit(parseInt(e.target.value) || 50)}
                min={1}
                max={1000}
                style={{ maxWidth: '200px' }}
              />
            </div>

            <button
              className="btn btn-primary"
              onClick={async () => {
                if (!newAccountCookies.trim()) {
                  setMessage({ type: 'error', text: 'Vui lòng nhập cookies JSON' });
                  return;
                }

                setLoading(true);
                try {
                  let cookies;
                  try {
                    cookies = JSON.parse(newAccountCookies);
                  } catch (e) {
                    throw new Error('JSON không hợp lệ');
                  }

                  const response = await fetch('/api/accounts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: newAccountName || undefined,
                      cookies,
                      dailyLimit: newAccountLimit,
                    }),
                  });

                  const data = await response.json();
                  if (!response.ok) {
                    throw new Error(data.error || 'Lỗi khi thêm account');
                  }

                  setMessage({ type: 'success', text: `Đã thêm account "${data.account.name}" thành công!` });
                  setNewAccountName('');
                  setNewAccountCookies('');
                  setNewAccountLimit(50);
                  fetchAccounts();
                } catch (error: any) {
                  setMessage({ type: 'error', text: error.message || 'Có lỗi xảy ra' });
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
            >
              {loading ? 'Đang thêm...' : '➕ Thêm Account'}
            </button>
          </div>

          {/* Accounts List */}
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '16px' }}>
              📋 Danh sách Accounts ({accounts.length})
            </h3>

            {accounts.length === 0 ? (
              <p style={{ color: '#6b7280', textAlign: 'center', padding: '40px' }}>
                Chưa có account nào. Hãy thêm account đầu tiên!
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {accounts.map((account) => {
                  const remaining = account.rateLimit.dailyLimit - account.rateLimit.scrapeCount;
                  return (
                    <div
                      key={account.id}
                      style={{
                        padding: '16px',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        backgroundColor: account.enabled ? '#ffffff' : '#f9fafb',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                            <strong style={{ fontSize: '16px' }}>{account.name}</strong>
                            <span
                              className={`badge ${account.enabled ? 'badge-success' : 'badge-danger'}`}
                              style={{ fontSize: '11px' }}
                            >
                              {account.enabled ? 'Đang bật' : 'Đã tắt'}
                            </span>
                          </div>
                          <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>
                            ID: {account.id} • {account.cookieCount} cookies
                          </p>
                          <div style={{ fontSize: '14px', color: '#374151' }}>
                            <span style={{ color: remaining > 10 ? '#10b981' : remaining > 0 ? '#f59e0b' : '#ef4444' }}>
                              📊 {remaining}/{account.rateLimit.dailyLimit} còn lại
                            </span>
                            {' • '}
                            <span>Đã dùng: {account.rateLimit.scrapeCount}</span>
                            {account.lastUsed && (
                              <>
                                {' • '}
                                <span style={{ fontSize: '12px', color: '#6b7280' }}>
                                  Dùng lần cuối: {new Date(account.lastUsed).toLocaleString('vi-VN')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            className="btn btn-secondary"
                            onClick={async () => {
                              const response = await fetch('/api/accounts', {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  id: account.id,
                                  enabled: !account.enabled,
                                }),
                              });
                              if (response.ok) {
                                fetchAccounts();
                                setMessage({ type: 'success', text: `Đã ${account.enabled ? 'tắt' : 'bật'} account` });
                              }
                            }}
                            style={{ padding: '6px 12px', fontSize: '12px' }}
                          >
                            {account.enabled ? 'Tắt' : 'Bật'}
                          </button>
                          <button
                            className="btn btn-danger"
                            onClick={async () => {
                              if (!confirm(`Xóa account "${account.name}"?`)) return;
                              const response = await fetch(`/api/accounts?id=${account.id}`, {
                                method: 'DELETE',
                              });
                              if (response.ok) {
                                fetchAccounts();
                                setMessage({ type: 'success', text: 'Đã xóa account' });
                              }
                            }}
                            style={{ padding: '6px 12px', fontSize: '12px' }}
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cookies Tab (Legacy) */}
      {activeTab === 'cookies' && (
        <>
          <div className="card">
            <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827', marginBottom: '20px' }}>
              🍪 Cookies (Legacy - Không khuyên dùng)
            </h2>
            <p style={{ color: '#6b7280', marginBottom: '20px' }}>
              ⚠️ Tính năng này chỉ dùng cho 1 account. Khuyên dùng "Quản lý Accounts" ở trên để quản lý nhiều accounts.
            </p>

            {rateLimit && (
              <div style={{ 
                padding: '16px', 
                backgroundColor: '#f3f4f6',
                borderRadius: '8px',
                marginBottom: '20px'
              }}>
                <p style={{ fontWeight: '500', color: '#111827', marginBottom: '8px' }}>
                  📊 Thống kê hôm nay:
                </p>
                <ul style={{ marginLeft: '20px', color: '#374151', lineHeight: '1.8' }}>
                  <li>Đã scrape: <strong>{rateLimit.scrapeCount}</strong> lần</li>
                  <li>Còn lại: <strong>{rateLimit.remaining}</strong> lần</li>
                  <li>Giới hạn: <strong>{rateLimit.limit}</strong> lần/ngày</li>
                </ul>
              </div>
            )}

            <div className="form-group">
              <label className="label">Giới hạn scrape mỗi ngày (1-1000)</label>
              <input
                type="number"
                className="input"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(parseInt(e.target.value) || 50)}
                min={1}
                max={1000}
                style={{ maxWidth: '200px' }}
              />
              <p style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px' }}>
                ⚠️ Khuyến nghị: 20-50 lần/ngày để tránh bị X.com phát hiện và ban account.
                Nếu scrape quá nhiều, X.com có thể tạm thời hoặc vĩnh viễn khóa tài khoản của bạn.
              </p>
            </div>

            <button
              className="btn btn-primary"
              onClick={handleUpdateLimit}
              disabled={updatingLimit}
            >
              {updatingLimit ? 'Đang cập nhật...' : '💾 Cập nhật Giới hạn'}
            </button>
          </div>

          <div className="card" style={{ marginTop: '20px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827', marginBottom: '20px' }}>
              Trạng thái Cookies
            </h2>
          
            {cookieStatus && (
              <div style={{ 
                padding: '16px', 
                backgroundColor: cookieStatus.hasCookies ? '#d1fae5' : '#fee2e2',
                borderRadius: '8px',
                marginBottom: '20px'
              }}>
                <p style={{ fontWeight: '500', color: '#111827' }}>
                  {cookieStatus.hasCookies 
                    ? `✅ Đã có ${cookieStatus.count} cookies được lưu`
                    : '❌ Chưa có cookies nào được lưu'}
                </p>
              </div>
            )}

            {message && (
              <div style={{
                padding: '12px',
                backgroundColor: message.type === 'success' ? '#d1fae5' : '#fee2e2',
                color: message.type === 'success' ? '#065f46' : '#991b1b',
                borderRadius: '6px',
                marginBottom: '20px'
              }}>
                {message.text}
              </div>
            )}

            <div className="form-group">
              <label className="label">
                Cookies JSON (từ browser extension hoặc export)
              </label>
              <textarea
                className="input"
                value={cookiesJson}
                onChange={(e) => setCookiesJson(e.target.value)}
                placeholder='[{"name": "auth_token", "value": "...", "domain": ".x.com", "path": "/"}, ...]'
                rows={10}
                style={{ fontFamily: 'monospace', fontSize: '12px' }}
              />
              <p style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px' }}>
                Format: Mảng JSON chứa các object cookies với các trường: name, value, domain, path
              </p>
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
              <button
                className="btn btn-primary"
                onClick={handleSaveCookies}
                disabled={loading}
              >
                {loading ? 'Đang lưu...' : '💾 Lưu Cookies'}
              </button>
              
              {cookieStatus?.hasCookies && (
                <button
                  className="btn btn-danger"
                  onClick={handleDeleteCookies}
                  disabled={loading}
                >
                  {loading ? 'Đang xóa...' : '🗑️ Xóa Cookies'}
                </button>
              )}
            </div>
          </div>

          <div className="card" style={{ marginTop: '20px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827', marginBottom: '16px' }}>
              📖 Hướng dẫn lấy Cookies từ Browser
            </h2>
            
            <div style={{ lineHeight: '1.8', color: '#374151' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '600', marginTop: '16px', marginBottom: '8px' }}>
                Cách 1: Sử dụng Browser Extension (Khuyên dùng)
              </h3>
              <ol style={{ paddingLeft: '20px', marginBottom: '16px' }}>
                <li>Cài đặt extension "Cookie-Editor" hoặc "EditThisCookie" trên Chrome/Edge</li>
                <li>Đăng nhập vào X.com trong browser</li>
                <li>Mở extension và chọn "Export" cookies</li>
                <li>Chọn format JSON và copy toàn bộ</li>
                <li>Paste vào ô trên và click "Lưu Cookies"</li>
              </ol>

              <h3 style={{ fontSize: '16px', fontWeight: '600', marginTop: '16px', marginBottom: '8px' }}>
                Cách 2: Sử dụng DevTools (Nâng cao)
              </h3>
              <ol style={{ paddingLeft: '20px', marginBottom: '16px' }}>
                <li>Đăng nhập vào X.com</li>
                <li>Mở DevTools (F12) → Tab Application/Storage → Cookies</li>
                <li>Copy các cookies quan trọng: <code>auth_token</code>, <code>ct0</code>, <code>twid</code></li>
                <li>Tạo JSON array với format:
                  <pre style={{ 
                    backgroundColor: '#f3f4f6', 
                    padding: '12px', 
                    borderRadius: '6px', 
                    marginTop: '8px',
                    fontSize: '12px',
                    overflow: 'auto'
                  }}>
{`[
  {
    "name": "auth_token",
    "value": "your_token_here",
    "domain": ".x.com",
    "path": "/"
  },
  {
    "name": "ct0",
    "value": "your_csrf_token",
    "domain": ".x.com",
    "path": "/"
  }
]`}
                  </pre>
                </li>
              </ol>

              <div style={{ 
                padding: '12px', 
                backgroundColor: '#fef3c7', 
                borderRadius: '6px', 
                marginTop: '16px' 
              }}>
                <strong>⚠️ Lưu ý bảo mật:</strong> Cookies chứa thông tin đăng nhập của bạn. 
                Không chia sẻ file cookies với người khác và đảm bảo file được lưu an toàn.
              </div>
            </div>
          </div>
        </>
      )}

      {/* Rate Limit Tab */}
      {activeTab === 'rateLimit' && (
        <div className="card">
          <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827', marginBottom: '20px' }}>
            ⚙️ Cài đặt Rate Limit (Legacy)
          </h2>
          <p style={{ color: '#6b7280', marginBottom: '20px' }}>
            ⚠️ Tính năng này chỉ áp dụng cho hệ thống cookies cũ. 
            Với Multi-Account, mỗi account có rate limit riêng.
          </p>

          {rateLimit && (
            <div style={{ 
              padding: '16px', 
              backgroundColor: '#f3f4f6',
              borderRadius: '8px',
              marginBottom: '20px'
            }}>
              <p style={{ fontWeight: '500', color: '#111827', marginBottom: '8px' }}>
                📊 Thống kê hôm nay:
              </p>
              <ul style={{ marginLeft: '20px', color: '#374151', lineHeight: '1.8' }}>
                <li>Đã scrape: <strong>{rateLimit.scrapeCount}</strong> lần</li>
                <li>Còn lại: <strong>{rateLimit.remaining}</strong> lần</li>
                <li>Giới hạn: <strong>{rateLimit.limit}</strong> lần/ngày</li>
              </ul>
            </div>
          )}

          <div className="form-group">
            <label className="label">Giới hạn scrape mỗi ngày (1-1000)</label>
            <input
              type="number"
              className="input"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(parseInt(e.target.value) || 50)}
              min={1}
              max={1000}
              style={{ maxWidth: '200px' }}
            />
            <p style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px' }}>
              ⚠️ Khuyến nghị: 20-50 lần/ngày để tránh bị X.com phát hiện và ban account.
              Nếu scrape quá nhiều, X.com có thể tạm thời hoặc vĩnh viễn khóa tài khoản của bạn.
            </p>
          </div>

          <button
            className="btn btn-primary"
            onClick={handleUpdateLimit}
            disabled={updatingLimit}
          >
            {updatingLimit ? 'Đang cập nhật...' : '💾 Cập nhật Giới hạn'}
          </button>
        </div>
      )}
    </div>
  );
}
