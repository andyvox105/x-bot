'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import SearchConfigForm from '@/components/SearchConfigForm';
import SearchConfigList from '@/components/SearchConfigList';

export interface SearchConfig {
  id?: number;
  keyword: string;
  description?: string;
  enabled?: boolean;
  created_at?: string;
  updated_at?: string;
}

interface CookieStatus {
  hasAlert: boolean;
  alertMessage: string | null;
  expired: number;
  expiredNames: string[];
  expiredAccounts: Array<{ id: string; name: string; message: string; lastChecked: string }>;
}

export default function Home() {
  const [configs, setConfigs] = useState<SearchConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [rateLimit, setRateLimit] = useState<{ remaining: number; limit: number; scrapeCount: number } | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [cookieStatus, setCookieStatus] = useState<CookieStatus | null>(null);

  const fetchConfigs = async () => {
    try {
      const response = await fetch('/api/search-configs');
      const data = await response.json();
      setConfigs(data);
    } catch (error) {
      console.error('Error fetching configs:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCookieStatus = async () => {
    try {
      const response = await fetch('/api/cookie-status');
      const data = await response.json();
      setCookieStatus(data);
    } catch (error) {
      console.error('Error fetching cookie status:', error);
    }
  };

  useEffect(() => {
    fetchConfigs();
    fetchRateLimit();
    fetchAccounts();
    fetchCookieStatus();

    // Auto-refresh cookie status mỗi 30 giây
    const interval = setInterval(fetchCookieStatus, 30000);
    return () => clearInterval(interval);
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
    } catch (error) {
      console.error('Error fetching rate limit:', error);
    }
  };

  const handleConfigAdded = () => {
    fetchConfigs();
    setShowForm(false);
  };

  const handleConfigUpdated = () => {
    fetchConfigs();
  };

  const handleConfigDeleted = () => {
    fetchConfigs();
  };

  const handleScrape = async () => {
    const enabledConfigs = configs.filter(c => c.enabled);
    if (enabledConfigs.length === 0) {
      alert('Vui lòng bật ít nhất một cấu hình search trước khi scrape!');
      return;
    }

    if (!confirm(`Bạn có chắc muốn scrape ${enabledConfigs.length} cấu hình đang bật?`)) {
      return;
    }

    setScraping(true);
    try {
      const response = await fetch('/api/scrape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}), // Gửi body rỗng để tránh lỗi parse
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Lỗi khi scrape');
      }

      const message = `Scrape thành công! Đã lưu ${data.totalPosts} bài đăng từ ${data.totalConfigs} cấu hình.`;
      let accountMsg = '';
      if (data.account) {
        accountMsg = `\n\nAccount sử dụng: ${data.account.name}`;
      }
      if (data.nextAvailableAccount) {
        accountMsg += `\n\nAccount tiếp theo: ${data.nextAvailableAccount.name} (${data.nextAvailableAccount.remaining} còn lại)`;
      }
      alert(message + accountMsg);

      // Refresh accounts và rate limit
      fetchAccounts();
      fetchRateLimit();
    } catch (error: any) {
      if (error.message?.includes('giới hạn') || error.message?.includes('limit')) {
        alert('⚠️ ' + error.message);
      } else {
        alert('Lỗi khi scrape: ' + (error.message || 'Có lỗi xảy ra'));
      }
      console.error('Scrape error:', error);
    } finally {
      setScraping(false);
      fetchRateLimit();
      fetchAccounts();
    }
  };

  return (
    <div className="container">
      <header style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '32px', fontWeight: 'bold', color: '#111827', marginBottom: '8px' }}>
          NewsBot - X.com Scraper
        </h1>
        <p style={{ color: '#6b7280', fontSize: '16px' }}>
          Quản lý các trường search để lấy dữ liệu từ X.com
        </p>
        {/* Multi-Account Status */}
        {accounts.length > 0 ? (
          <div style={{ marginTop: '12px' }}>
            <div style={{
              padding: '12px',
              backgroundColor: '#dbeafe',
              borderRadius: '6px',
              marginBottom: '8px'
            }}>
              <strong style={{ color: '#111827' }}>
                👥 Multi-Account Mode: {accounts.length} accounts
              </strong>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {accounts.map((acc) => {
                const remaining = acc.rateLimit.dailyLimit - acc.rateLimit.scrapeCount;
                return (
                  <div
                    key={acc.id}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: acc.enabled
                        ? (remaining > 10 ? '#d1fae5' : remaining > 0 ? '#fef3c7' : '#fee2e2')
                        : '#f3f4f6',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  >
                    <strong>{acc.name}:</strong> {remaining}/{acc.rateLimit.dailyLimit}
                    {!acc.enabled && <span style={{ color: '#6b7280' }}> (Tắt)</span>}
                  </div>
                );
              })}
            </div>
          </div>
        ) : rateLimit && (
          <div style={{
            marginTop: '12px',
            padding: '12px',
            backgroundColor: rateLimit.remaining > 10 ? '#d1fae5' : rateLimit.remaining > 0 ? '#fef3c7' : '#fee2e2',
            borderRadius: '6px',
            display: 'inline-block'
          }}>
            <strong style={{ color: '#111827' }}>
              📊 Rate Limit: {rateLimit.remaining}/{rateLimit.limit} lần còn lại hôm nay
            </strong>
            {rateLimit.remaining === 0 && (
              <p style={{ marginTop: '4px', fontSize: '12px', color: '#991b1b' }}>
                ⚠️ Đã đạt giới hạn! Vui lòng đợi đến ngày mai hoặc thêm accounts trong Settings.
              </p>
            )}
          </div>
        )}
      </header>

      <div style={{ marginBottom: '20px', display: 'flex', gap: '12px' }}>
        <Link href="/posts" className="btn btn-secondary">
          📰 Xem Bài Đăng Đã Scrape
        </Link>
        <Link href="/settings" className="btn btn-secondary">
          ⚙️ Cài đặt Cookies
        </Link>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827' }}>
            Cấu hình Search
          </h2>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              className="btn btn-primary"
              onClick={handleScrape}
              disabled={scraping || configs.filter(c => c.enabled).length === 0}
              style={{ backgroundColor: scraping ? '#6b7280' : undefined }}
            >
              {scraping ? 'Đang scrape...' : '🚀 Scrape Ngay'}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => setShowForm(!showForm)}
            >
              {showForm ? 'Hủy' : '+ Thêm Search Mới'}
            </button>
          </div>
        </div>

        {showForm && (
          <SearchConfigForm
            onSuccess={handleConfigAdded}
            onCancel={() => setShowForm(false)}
          />
        )}

        {loading ? (
          <p style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
            Đang tải...
          </p>
        ) : (
          <SearchConfigList
            configs={configs}
            onUpdate={handleConfigUpdated}
            onDelete={handleConfigDeleted}
          />
        )}
      </div>
    </div>
  );
}
