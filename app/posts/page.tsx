'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import { useTranslation } from '@/contexts/LanguageContext';

interface ScrapedPost {
  id?: number;
  search_config_id: number;
  post_id: string;
  author: string;
  content: string;
  timestamp: string;
  url: string;
  scraped_at?: string;
}

interface SearchConfig {
  id?: number;
  keyword: string;
}

export default function PostsPage() {
  const { t } = useTranslation();
  const [posts, setPosts] = useState<ScrapedPost[]>([]);
  const [configs, setConfigs] = useState<Map<number, SearchConfig>>(new Map());
  const [loading, setLoading] = useState(true);
  const [selectedConfigId, setSelectedConfigId] = useState<string>('');

  useEffect(() => {
    fetchConfigs();
    fetchPosts();
  }, []);

  useEffect(() => {
    fetchPosts();
  }, [selectedConfigId]);

  const fetchConfigs = async () => {
    try {
      const response = await fetch('/api/search-configs');
      const data = await response.json();
      const configMap = new Map<number, SearchConfig>();
      data.forEach((config: SearchConfig) => {
        if (config.id) {
          configMap.set(config.id, config);
        }
      });
      setConfigs(configMap);
    } catch (error) {
      console.error('Error fetching configs:', error);
    }
  };

  const fetchPosts = async () => {
    setLoading(true);
    try {
      const url = selectedConfigId
        ? `/api/posts?searchConfigId=${selectedConfigId}&limit=100`
        : '/api/posts?limit=100';
      const response = await fetch(url);
      const data = await response.json();
      setPosts(data);
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setLoading(false);
    }
  };

  const getConfigKeyword = (configId: number) => {
    return configs.get(configId)?.keyword || `Config #${configId}`;
  };

  return (
    <DashboardLayout>
      <header style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '28px', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '8px' }}>
          {t.posts.title}
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
          {t.posts.subtitle}
        </p>
      </header>

      <div style={{ marginBottom: '32px', display: 'flex', alignItems: 'center', gap: '16px', backgroundColor: 'white', padding: '16px', borderRadius: '16px', boxShadow: 'var(--shadow-sm)', border: '1px solid var(--border)' }}>
        <label className="label" style={{ marginBottom: 0, minWidth: 'fit-content', fontWeight: 600 }}>🔍 {t.posts.filter_label}:</label>
        <select
          className="input"
          value={selectedConfigId}
          onChange={(e) => setSelectedConfigId(e.target.value)}
          style={{ maxWidth: '300px', marginBottom: 0 }}
        >
          <option value="">{t.posts.all_keywords}</option>
          {Array.from(configs.values()).map((config) => (
            <option key={config.id} value={config.id}>
              {config.keyword}
            </option>
          ))}
        </select>
        <div style={{ marginLeft: 'auto', fontSize: '14px', color: 'var(--text-secondary)' }}>
          {t.posts.found_posts} <strong>{posts.length}</strong> {t.posts.posts_count}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '80px', color: 'var(--text-secondary)' }}>
          <div style={{ fontSize: '24px', marginBottom: '16px' }}>⏳</div>
          {t.common.loading}
        </div>
      ) : posts.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px', color: 'var(--text-secondary)', backgroundColor: '#f9fafb', borderRadius: '24px', border: '2px dashed var(--border)' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>📭</div>
          <p style={{ fontSize: '16px', fontWeight: 500 }}>{t.posts.no_data}</p>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{t.posts.no_data_sub}</p>
          <Link href="/" className="btn btn-primary" style={{ marginTop: '24px', padding: '10px 24px', borderRadius: '30px' }}>
            🚀 {t.nav.dashboard}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {posts.map((post) => (
            <div
              key={post.id}
              style={{
                borderRadius: '16px',
                border: '1px solid var(--border)',
                backgroundColor: 'white',
                display: 'flex',
                flexDirection: 'row',
                transition: 'all 0.2s',
                boxShadow: 'var(--shadow-sm)',
                overflow: 'hidden',
                alignItems: 'stretch',
                height: '180px' // Fixed height for uniformity
              }}
              className="hover:shadow-md"
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = 'var(--shadow-md)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
              }}
            >
              {/* Removed Color Stripe as requested */}

              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '16px', minWidth: 0 }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '12px',
                      backgroundColor: `hsl(${Math.abs(post.search_config_id * 50) % 360}, 70%, 90%)`,
                      color: `hsl(${Math.abs(post.search_config_id * 50) % 360}, 70%, 40%)`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '16px', fontWeight: 'bold', flexShrink: 0
                    }}>
                      {post.author[0]?.toUpperCase() || '?'}
                    </div>
                    <div>
                      <div style={{ fontWeight: '700', color: 'var(--text-main)', fontSize: '15px' }}>{post.author}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {new Date(post.timestamp).toLocaleDateString('vi-VN')} • {new Date(post.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                  <div className="badge" style={{
                    backgroundColor: `hsl(${Math.abs(post.search_config_id * 50) % 360}, 70%, 95%)`,
                    color: `hsl(${Math.abs(post.search_config_id * 50) % 360}, 70%, 40%)`,
                    fontSize: '11px',
                    fontWeight: 600,
                    whiteSpace: 'nowrap'
                  }}>
                    {getConfigKeyword(post.search_config_id)}
                  </div>
                </div>

                {/* Content - Truncated */}
                <p style={{
                  color: 'var(--text-main)',
                  lineHeight: '1.5',
                  fontSize: '15px',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  margin: '0 0 8px 0',
                  flex: 1,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {post.content}
                </p>

                {/* Footer Info */}
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Scraped: {new Date(post.scraped_at || '').toLocaleTimeString('vi-VN')}
                </div>
              </div>

              {/* Actions Column (Right) */}
              <div style={{
                width: '140px',
                backgroundColor: '#f9fafb',
                borderLeft: '1px solid #f3f4f6',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                padding: '16px',
                gap: '8px',
                flexShrink: 0
              }}>
                <a
                  href={post.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                  style={{
                    width: '100%', backgroundColor: 'white', border: '1px solid var(--border)',
                    color: 'var(--text-secondary)', fontSize: '13px', justifyContent: 'center', padding: '8px'
                  }}
                >
                  {t.posts.open_x}
                </a>
                <button
                  className="btn"
                  onClick={() => {
                    navigator.clipboard.writeText(post.content);
                    alert(t.posts.copied);
                  }}
                  style={{
                    width: '100%', backgroundColor: 'var(--primary-light)', color: 'var(--primary)',
                    border: 'none', fontSize: '13px', fontWeight: 600, justifyContent: 'center', padding: '8px'
                  }}
                >
                  {t.posts.copy}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
