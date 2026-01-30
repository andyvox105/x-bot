'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useTranslation } from '@/contexts/LanguageContext';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { t, locale, setLocale } = useTranslation();

    const navItems = [
        { href: '/', label: t.nav.dashboard, icon: '📊' },
        { href: '/posts', label: t.nav.posts, icon: '📰' },
        { href: '/settings', label: t.nav.settings, icon: '⚙️' },
    ];

    return (
        <div className="main-layout">
            {/* Sidebar */}
            <aside className="sidebar">
                <div style={{ marginBottom: '32px' }}>
                    <h1 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--primary)', letterSpacing: '-0.5px' }}>
                        JaiBot<span style={{ color: 'var(--text-main)' }}>X</span>
                    </h1>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Automated X.com Scraper</p>
                </div>

                <nav>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {navItems.map((item) => {
                            const isActive = pathname === item.href;
                            return (
                                <li key={item.href} style={{ marginBottom: '8px' }}>
                                    <Link
                                        href={item.href}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '12px',
                                            padding: '12px 16px',
                                            borderRadius: 'var(--radius-md)',
                                            backgroundColor: isActive ? 'var(--primary-light)' : 'transparent',
                                            color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                                            fontWeight: isActive ? 600 : 500,
                                            transition: 'all 0.2s',
                                            textDecoration: 'none',
                                            borderLeft: isActive ? '4px solid var(--primary)' : '4px solid transparent',
                                        }}
                                        className="sidebar-link"
                                    >
                                        <span style={{ fontSize: '20px', minWidth: '24px' }}>{item.icon}</span>
                                        {item.label}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </nav>

                <div style={{ marginTop: 'auto' }}>
                    {/* Language Switcher */}
                    <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', padding: '4px', backgroundColor: '#e5e7eb', borderRadius: '8px' }}>
                        <button
                            onClick={() => setLocale('vi')}
                            style={{
                                flex: 1, padding: '4px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                                backgroundColor: locale === 'vi' ? 'white' : 'transparent',
                                fontWeight: locale === 'vi' ? 600 : 400,
                                boxShadow: locale === 'vi' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                                fontSize: '13px'
                            }}
                        >
                            🇻🇳 VI
                        </button>
                        <button
                            onClick={() => setLocale('ja')}
                            style={{
                                flex: 1, padding: '4px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                                backgroundColor: locale === 'ja' ? 'white' : 'transparent',
                                fontWeight: locale === 'ja' ? 600 : 400,
                                boxShadow: locale === 'ja' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                                fontSize: '13px'
                            }}
                        >
                            🇯🇵 JA
                        </button>
                    </div>

                    <div style={{ padding: '16px', backgroundColor: '#f9fafb', borderRadius: '12px' }}>
                        <p style={{ fontSize: '12px', fontWeight: '600', marginBottom: '8px' }}>System Status</p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--success)' }}></span>
                            Vercel: Online
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', marginTop: '4px' }}>
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--warning)' }}></span>
                            API: Running
                        </div>
                    </div>

                    {/* Logout Button */}
                    <button
                        onClick={async () => {
                            await fetch('/api/auth/logout', { method: 'POST' });
                            window.location.href = '/login';
                        }}
                        style={{
                            marginTop: '16px',
                            width: '100%',
                            padding: '12px',
                            backgroundColor: 'transparent',
                            border: '1px solid #e5e7eb',
                            borderRadius: '10px',
                            color: '#6b7280',
                            fontSize: '14px',
                            fontWeight: '500',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#fef2f2';
                            e.currentTarget.style.borderColor = '#fecaca';
                            e.currentTarget.style.color = '#dc2626';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                            e.currentTarget.style.borderColor = '#e5e7eb';
                            e.currentTarget.style.color = '#6b7280';
                        }}
                    >
                        🚪 Đăng xuất
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="main-content">
                <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
                    {children}
                </div>
            </main>
        </div>
    );
}
