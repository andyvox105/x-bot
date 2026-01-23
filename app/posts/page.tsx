'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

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
    <div className="container">
      <header style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '32px', fontWeight: 'bold', color: '#111827', marginBottom: '8px' }}>
              Bài đăng đã Scrape
            </h1>
            <p style={{ color: '#6b7280', fontSize: '16px' }}>
              Xem các bài đăng đã được lấy từ X.com
            </p>
          </div>
          <Link href="/" className="btn btn-secondary">
            ← Về Dashboard
          </Link>
        </div>
      </header>

      <div className="card">
        <div style={{ marginBottom: '20px' }}>
          <label className="label">Lọc theo Search Config:</label>
          <select
            className="input"
            value={selectedConfigId}
            onChange={(e) => setSelectedConfigId(e.target.value)}
            style={{ maxWidth: '300px' }}
          >
            <option value="">Tất cả</option>
            {Array.from(configs.values()).map((config) => (
              <option key={config.id} value={config.id}>
                {config.keyword}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
            Đang tải...
          </p>
        ) : posts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
            <p>Chưa có bài đăng nào. Hãy scrape dữ liệu từ dashboard!</p>
            <Link href="/" className="btn btn-primary" style={{ marginTop: '16px', display: 'inline-block' }}>
              Về Dashboard
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {posts.map((post) => (
              <div
                key={post.id}
                style={{
                  padding: '16px',
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  backgroundColor: '#f9fafb',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div>
                    <strong style={{ color: '#111827' }}>{post.author}</strong>
                    <span style={{ color: '#6b7280', marginLeft: '8px', fontSize: '14px' }}>
                      {new Date(post.timestamp).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <span
                    className="badge badge-success"
                    style={{ fontSize: '12px' }}
                  >
                    {getConfigKeyword(post.search_config_id)}
                  </span>
                </div>
                <p style={{ color: '#374151', marginBottom: '12px', lineHeight: '1.6' }}>
                  {post.content}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#1d9bf0', fontSize: '14px' }}
                  >
                    Xem trên X.com →
                  </a>
                  <span style={{ color: '#9ca3af', fontSize: '12px' }}>
                    Scraped: {new Date(post.scraped_at || '').toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
