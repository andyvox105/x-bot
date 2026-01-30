'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import SearchConfigForm from '@/components/SearchConfigForm';
import SearchConfigList from '@/components/SearchConfigList';
import DashboardLayout from '@/components/DashboardLayout';
import { useTranslation } from '@/contexts/LanguageContext';

export interface SearchConfig {
  id: number;
  keyword: string;
  description?: string;
  enabled?: boolean;
  created_at?: string;
  updated_at?: string;
}



export default function Home() {
  const { t } = useTranslation();
  const [configs, setConfigs] = useState<SearchConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [rateLimit, setRateLimit] = useState<{ remaining: number; limit: number; scrapeCount: number } | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);

  const [stats, setStats] = useState<{
    posts: { scrapedToday: number; sentToDiscordToday: number; total: number; pending: number };
    accounts: { total: number; enabled: number; expired: number };
    rateLimit: { used: number; limit: number; remaining: number };
  } | null>(null);

  const [scrapeConfirmModal, setScrapeConfirmModal] = useState({ show: false, count: 0 });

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



  const fetchStats = async () => {
    try {
      const response = await fetch('/api/stats');
      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  useEffect(() => {
    fetchConfigs();
    fetchRateLimit();
    fetchAccounts();

    fetchStats();

    const interval = setInterval(() => {

      fetchStats();
    }, 30000);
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

  const handleConfigUpdated = () => fetchConfigs();
  const handleConfigDeleted = () => fetchConfigs();

  const handleScrape = () => {
    const enabledConfigs = configs.filter(c => c.enabled);
    if (enabledConfigs.length === 0) {
      alert('Vui lòng bật ít nhất một cấu hình search trước khi scrape!');
      return;
    }
    setScrapeConfirmModal({ show: true, count: enabledConfigs.length });
  };

  const confirmScrape = async () => {
    setScrapeConfirmModal({ show: false, count: 0 });
    setScraping(true);
    try {
      const response = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Lỗi khi scrape');

      const message = `Scrape thành công! Đã lưu ${data.totalPosts} bài đăng từ ${data.totalConfigs} cấu hình.`;
      alert(message);
      fetchAccounts();
      fetchRateLimit();
    } catch (error: any) {
      if (error.message?.includes('giới hạn') || error.message?.includes('limit')) {
        alert('⚠️ ' + error.message);
      } else {
        alert('Lỗi khi scrape: ' + (error.message || 'Có lỗi xảy ra'));
      }
    } finally {
      setScraping(false);
      fetchRateLimit();
      fetchAccounts();
    }
  };

  return (
    <DashboardLayout>
      <header style={{ marginBottom: '40px' }}>
        <h2 style={{ fontSize: '32px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '12px', letterSpacing: '-0.03em' }}>
          {t.dashboard.title}
        </h2>

        {/* Alerts & Status */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '24px' }}>

        </div>
      </header>

      {/* Stats Cards - Redesigned: No Icons, Text Focused, Colorful */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '24px', marginBottom: '24px' }}>
          <StatCard
            label={t.dashboard.scraped_today}
            value={stats.posts.scrapedToday}
            color="#2563eb" // Blue
            bg="#eff6ff"
          />
          <StatCard
            label={t.dashboard.sent_discord}
            value={stats.posts.sentToDiscordToday}
            color="#059669" // Green
            bg="#ecfdf5"
          />
          <StatCard
            label={t.dashboard.pending}
            value={stats.posts.pending}
            color="#d97706" // Amber
            bg="#fffbeb"
          />
          <StatCard
            label={t.dashboard.rate_limit}
            value={`${stats.rateLimit.remaining}/${stats.rateLimit.limit}`}
            color="#7c3aed" // Violet
            bg="#f5f3ff"
            subtext="Requests remaining"
          />
        </div>
      )}

      {/* Accounts Section - New */}
      {accounts.length > 0 && (
        <div style={{ marginBottom: '40px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '16px' }}>{t.dashboard.accounts_active}</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
            {accounts.map((acc) => {
              const remaining = acc.rateLimit.dailyLimit - acc.rateLimit.scrapeCount;
              const percent = (remaining / acc.rateLimit.dailyLimit) * 100;
              let color = 'var(--success)';
              if (percent < 20) color = 'var(--danger)';
              else if (percent < 50) color = 'var(--warning)';

              return (
                <div key={acc.id} style={{
                  padding: '16px 20px',
                  borderRadius: '16px',
                  backgroundColor: 'white',
                  border: '1px solid transparent',
                  boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  minWidth: '240px',
                  transition: 'transform 0.2s',
                }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{ position: 'relative' }}>
                    <div style={{
                      width: '48px', height: '48px',
                      borderRadius: '14px',
                      backgroundColor: acc.enabled ? '#eff6ff' : '#f3f4f6',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '24px'
                    }}>
                      👤
                    </div>
                    <div style={{
                      position: 'absolute', bottom: -2, right: -2,
                      width: '14px', height: '14px',
                      borderRadius: '50%',
                      border: '2px solid white',
                      backgroundColor: acc.enabled ? 'var(--success)' : '#9ca3af'
                    }} />
                  </div>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '15px', color: 'var(--text-main)' }}>{acc.name}</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Limit: <span style={{ fontWeight: 600, color: color }}>{remaining}</span> / {acc.rateLimit.dailyLimit}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Main Action Section - Completely Redesigned */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'end',
          marginBottom: '20px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '20px'
        }}>
          <div>
            <h3 style={{ fontSize: '24px', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '8px' }}>
              Quản lý Từ khóa
            </h3>
            <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
              Danh sách các từ khóa đang được theo dõi và trạng thái hoạt động.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              className="btn"
              onClick={handleScrape}
              disabled={scraping || configs.filter(c => c.enabled).length === 0}
              style={{
                backgroundColor: 'var(--success)',
                color: 'white',
                opacity: scraping ? 0.7 : 1,
                padding: '10px 24px',
                borderRadius: '30px',
                border: 'none',
                fontWeight: 600,
                boxShadow: '0 4px 12px rgba(34, 197, 94, 0.3)'
              }}
            >
              {scraping ? 'Đang chạy...' : '▶ Chạy Scrape Ngay'}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => setShowForm(!showForm)}
              style={{ borderRadius: '30px', padding: '10px 24px' }}
            >
              {showForm ? 'Đóng Form' : '+ Thêm Từ Khóa Mới'}
            </button>
          </div>
        </div>

        {showForm && (
          <div style={{
            marginBottom: '32px',
            padding: '24px',
            backgroundColor: 'white',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
            border: '1px solid var(--border)',
            animation: 'slideDown 0.3s ease-out'
          }}>
            <SearchConfigForm onSuccess={handleConfigAdded} onCancel={() => setShowForm(false)} />
          </div>
        )}

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>Đang tải dữ liệu...</div>
        ) : (
          <SearchConfigList
            configs={configs}
            onUpdate={handleConfigUpdated}
            onDelete={handleConfigDeleted}
          />
        )}
      </div>

      {/* Scrape Confirmation Modal */}
      {scrapeConfirmModal.show && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100,
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div style={{
            backgroundColor: 'white', padding: '24px', borderRadius: '16px',
            width: '90%', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '12px' }}>Xác nhận Scrape</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
              Bạn có chắc muốn scrape <strong>{scrapeConfirmModal.count}</strong> cấu hình đang bật?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setScrapeConfirmModal({ show: false, count: 0 })}
                className="btn btn-secondary"
              >
                Hủy
              </button>
              <button
                onClick={confirmScrape}
                className="btn btn-primary"
                style={{ backgroundColor: 'var(--success)' }}
              >
                🚀 Chạy ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

// Redesigned Text-Only Stat Card
function StatCard({ label, value, color, bg, subtext }: any) {
  return (
    <div style={{
      backgroundColor: 'white',
      borderRadius: '16px',
      padding: '24px',
      border: '1px solid transparent',
      boxShadow: '0 4px 20px -2px rgba(0,0,0,0.05)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      position: 'relative',
      overflow: 'hidden',
      transition: 'transform 0.2s',
      cursor: 'default'
    }}
      onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-4px)'}
      onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
    >
      {/* Decorative colored bar at top */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: '4px',
        backgroundColor: color
      }} />

      <div style={{
        fontSize: '12px',
        fontWeight: '700',
        color: color,
        letterSpacing: '0.1em',
        marginBottom: '12px',
        textTransform: 'uppercase',
        opacity: 0.9
      }}>
        {label}
      </div>

      <div style={{
        fontSize: '42px',
        fontWeight: '800',
        color: 'var(--text-main)',
        lineHeight: 1,
        marginBottom: subtext ? '4px' : '0'
      }}>
        {value}
      </div>

      {subtext && (
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{subtext}</div>
      )}
    </div>
  );
}
