'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import { useTranslation } from '@/contexts/LanguageContext';

export default function SettingsPage() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Multi-account state
  const [accounts, setAccounts] = useState<any[]>([]);
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountCookies, setNewAccountCookies] = useState('');
  const [newAccountLimit, setNewAccountLimit] = useState(50);

  // Delete modal state
  const [deleteModal, setDeleteModal] = useState<{
    show: boolean;
    type: 'account' | 'reset';
    id?: string;
    name?: string;
  }>({ show: false, type: 'account' });

  useEffect(() => {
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

  return (
    <DashboardLayout>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '28px', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '8px' }}>
          {t.settings.title}
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
          {t.settings.subtitle}
        </p>
      </header>

      <div className="card">
        <div style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '4px' }}>{t.settings.accounts_list}</h3>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
              {t.settings.accounts_subtitle}
            </p>
          </div>
          {message && (
            <span className={`badge ${message.type === 'success' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '14px', padding: '6px 16px' }}>
              {message.text}
            </span>
          )}
        </div>

        {/* Add Account Form */}
        <div style={{ padding: '24px', backgroundColor: '#f9fafb', borderRadius: '16px', border: '1px solid var(--border)', marginBottom: '32px' }}>
          <h4 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ backgroundColor: 'var(--primary-light)', padding: '6px', borderRadius: '8px', color: 'var(--primary)' }}>➕</span>
            {t.settings.add_new}
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) 150px', gap: '20px', marginBottom: '20px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="label" style={{ fontWeight: 600 }}>{t.settings.name_label}</label>
              <input
                className="input"
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                placeholder="Ví dụ: Main Account"
                style={{ height: '42px' }}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="label" style={{ fontWeight: 600 }}>{t.settings.limit_label}</label>
              <input
                type="number"
                className="input"
                value={newAccountLimit}
                onChange={(e) => setNewAccountLimit(parseInt(e.target.value) || 50)}
                min={1} max={1000}
                style={{ height: '42px' }}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label className="label" style={{ fontWeight: 600 }}>
              {t.settings.cookies_label}
              <span style={{ fontWeight: 400, color: 'var(--text-secondary)', marginLeft: '8px', fontSize: '13px' }}>
                {t.settings.cookies_hint}
              </span>
            </label>
            <textarea
              className="input"
              value={newAccountCookies}
              onChange={(e) => setNewAccountCookies(e.target.value)}
              placeholder='[ { "name": "auth_token", ... } ]'
              rows={3}
              style={{ resize: 'vertical', minHeight: '80px', fontFamily: 'monospace', fontSize: '13px' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '16px' }}>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)', flex: 1 }}>
              * Đảm bảo paste đầy đủ mảng JSON (bắt đầu bằng [ và kết thúc bằng ]).
            </p>
            <button
              className="btn btn-primary"
              disabled={loading}
              style={{ padding: '10px 32px', borderRadius: '30px', fontWeight: 600 }}
              onClick={async () => {
                if (!newAccountCookies.trim()) { setMessage({ type: 'error', text: 'Thiếu Cookies' }); return; }
                setLoading(true);
                try {
                  let cookies;
                  try {
                    cookies = JSON.parse(newAccountCookies);
                  } catch (e) {
                    throw new Error('JSON cookies không hợp lệ');
                  }
                  const response = await fetch('/api/accounts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: newAccountName, cookies, dailyLimit: newAccountLimit }),
                  });
                  const data = await response.json();
                  if (response.status === 409) { setMessage({ type: 'error', text: data.message }); return; }
                  if (!response.ok) throw new Error(data.error);
                  setMessage({ type: 'success', text: 'Thêm tài khoản thành công! 🎉' });
                  setNewAccountName(''); setNewAccountCookies(''); fetchAccounts();
                } catch (e: any) { setMessage({ type: 'error', text: e.message }); }
                finally { setLoading(false); }
              }}
            >
              {loading ? t.common.loading : t.settings.add_btn}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {accounts.map((acc) => (
            <AccountRow
              key={acc.id}
              account={acc}
              onToggle={async () => {
                await fetch('/api/accounts', { method: 'PUT', body: JSON.stringify({ id: acc.id, enabled: !acc.enabled }) });
                fetchAccounts();
              }}
              onDelete={() => setDeleteModal({ show: true, type: 'account', id: acc.id, name: acc.name })}
              onReset={() => setDeleteModal({ show: true, type: 'reset', id: acc.id, name: acc.name })}
            />
          ))}
          {accounts.length === 0 && (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)', backgroundColor: '#f9fafb', borderRadius: '12px', border: '1px dashed var(--border)' }}>
              <div style={{ fontSize: '32px', marginBottom: '12px' }}>📭</div>
              <p style={{ margin: 0, fontSize: '15px' }}>{t.settings.empty_list}</p>
            </div>
          )}
        </div>
      </div>

      {/* Delete/Reset Modal */}
      {deleteModal.show && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: 'var(--radius-lg)', maxWidth: '400px', width: '90%', boxShadow: 'var(--shadow-lg)' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '18px' }}>
              {deleteModal.type === 'reset' ? '🔄 Reset Rate Limit' : '⚠️ Xác nhận xóa'}
            </h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
              {deleteModal.type === 'reset' ? `Reset số lần scrape của "${deleteModal.name}" về 0?` : `Xóa account "${deleteModal.name}"?`}
            </p>
            <div style={{ display: 'flex', justifyContent: 'end', gap: '12px' }}>
              <button className="btn btn-secondary" onClick={() => setDeleteModal({ show: false, type: 'account' })}>Hủy</button>
              <button
                className={`btn ${deleteModal.type === 'reset' ? 'btn-primary' : 'btn-danger'}`}
                onClick={async () => {
                  if (deleteModal.type === 'reset') {
                    await fetch('/api/accounts', { method: 'PUT', body: JSON.stringify({ id: deleteModal.id, resetScrapeCount: true }) });
                    fetchAccounts(); setMessage({ type: 'success', text: 'Reset thành công' });
                  } else {
                    await fetch(`/api/accounts?id=${deleteModal.id}`, { method: 'DELETE' });
                    fetchAccounts(); setMessage({ type: 'success', text: 'Đã xóa account' });
                  }
                  setDeleteModal({ show: false, type: 'account' });
                }}
              >
                {deleteModal.type === 'reset' ? 'Reset' : 'Xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

function AccountRow({ account, onToggle, onDelete, onReset }: any) {
  const remaining = account.rateLimit.dailyLimit - account.rateLimit.scrapeCount;

  // Determine status badge
  const getStatusBadge = () => {
    // Cookie Error takes priority
    if (account.cookieStatus === 'expired') {
      return (
        <span className="badge badge-danger" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          🔴 Cookie Error
        </span>
      );
    }

    // User disabled
    if (!account.enabled) {
      return (
        <span className="badge" style={{ fontSize: '11px', backgroundColor: '#9ca3af', color: 'white', display: 'flex', alignItems: 'center', gap: '4px' }}>
          ⏸️ Disabled
        </span>
      );
    }

    // Active & working
    return (
      <span className="badge badge-success" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
        ✅ Active
      </span>
    );
  };

  return (
    <div style={{
      padding: '16px',
      border: account.cookieStatus === 'expired' ? '2px solid var(--danger)' : '1px solid var(--border)',
      borderRadius: 'var(--radius-md)',
      backgroundColor: account.cookieStatus === 'expired' ? '#fef2f2' : (account.enabled ? 'white' : '#f9fafb'),
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center'
    }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '4px' }}>
          <strong style={{ fontSize: '15px', color: account.enabled && account.cookieStatus !== 'expired' ? 'var(--text-main)' : 'var(--text-muted)' }}>
            {account.name}
          </strong>
          {getStatusBadge()}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{account.cookieCount} cookies</span>
          <span>•</span>
          <span style={{ color: remaining > 0 ? 'var(--success)' : 'var(--danger)', fontWeight: 500 }}>
            {remaining} left
          </span>
          <span>(Used: {account.rateLimit.scrapeCount})</span>
          <button onClick={onReset} style={{ border: 'none', background: 'none', color: 'var(--primary)', cursor: 'pointer', textDecoration: 'underline', padding: 0, fontSize: '12px' }}>
            (Reset)
          </button>
        </div>
        {account.cookieStatus === 'expired' && account.cookieStatusMessage && (
          <div style={{ fontSize: '12px', color: 'var(--danger)', marginTop: '6px', fontStyle: 'italic' }}>
            ⚠️ {account.cookieStatusMessage}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={onToggle}
          style={{
            position: 'relative',
            width: '44px',
            height: '24px',
            borderRadius: '12px',
            backgroundColor: account.enabled ? 'var(--success)' : '#e5e7eb',
            border: 'none',
            cursor: 'pointer',
            transition: 'background-color 0.2s',
            padding: 0,
            flexShrink: 0
          }}
          title={account.enabled ? 'Click to Disable' : 'Click to Enable'}
        >
          <span style={{
            position: 'absolute',
            top: '2px',
            left: account.enabled ? '22px' : '2px',
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            backgroundColor: 'white',
            transition: 'left 0.2s',
            boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
          }} />
        </button>
        <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: '13px' }} onClick={onDelete}>
          Delete
        </button>
      </div>
    </div>
  );
}

