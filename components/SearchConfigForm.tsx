'use client';

import { useState } from 'react';

interface SearchConfigFormProps {
  onSuccess: () => void;
  onCancel: () => void;
  initialData?: {
    id: number;
    keyword: string;
    description?: string;
    enabled?: boolean;
  };
}

export default function SearchConfigForm({ onSuccess, onCancel, initialData }: SearchConfigFormProps) {
  const [keyword, setKeyword] = useState(initialData?.keyword || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [enabled, setEnabled] = useState(initialData?.enabled !== false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const url = initialData 
        ? `/api/search-configs/${initialData.id}`
        : '/api/search-configs';
      
      const method = initialData ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          keyword,
          description,
          enabled,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Có lỗi xảy ra');
      }

      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra khi lưu cấu hình');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: '20px', padding: '20px', backgroundColor: '#f9fafb', borderRadius: '8px' }}>
      {error && (
        <div style={{ 
          padding: '12px', 
          backgroundColor: '#fee2e2', 
          color: '#dc2626', 
          borderRadius: '6px', 
          marginBottom: '16px' 
        }}>
          {error}
        </div>
      )}

      <div className="form-group">
        <label className="label">Từ khóa tìm kiếm *</label>
        <input
          type="text"
          className="input"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Ví dụ: tin tức công nghệ, bitcoin, AI..."
          required
        />
      </div>

      <div className="form-group">
        <label className="label">Mô tả (tùy chọn)</label>
        <textarea
          className="input"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả về mục đích của search này..."
          rows={3}
          style={{ resize: 'vertical' }}
        />
      </div>

      <div className="form-group">
        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            style={{ marginRight: '8px', width: '18px', height: '18px', cursor: 'pointer' }}
          />
          <span>Kích hoạt search này</span>
        </label>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading || !keyword.trim()}
        >
          {loading ? 'Đang lưu...' : initialData ? 'Cập nhật' : 'Thêm mới'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onCancel}
          disabled={loading}
        >
          Hủy
        </button>
      </div>
    </form>
  );
}
