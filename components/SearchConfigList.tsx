'use client';

import { useState } from 'react';
import SearchConfigForm from './SearchConfigForm';

interface SearchConfig {
  id?: number;
  keyword: string;
  description?: string;
  enabled?: boolean;
  created_at?: string;
  updated_at?: string;
}

interface SearchConfigListProps {
  configs: SearchConfig[];
  onUpdate: () => void;
  onDelete: () => void;
}

export default function SearchConfigList({ configs, onUpdate, onDelete }: SearchConfigListProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = async (id: number) => {
    if (!confirm('Bạn có chắc chắn muốn xóa cấu hình này?')) {
      return;
    }

    setDeletingId(id);
    try {
      const response = await fetch(`/api/search-configs/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Không thể xóa cấu hình');
      }

      onDelete();
    } catch (error) {
      alert('Có lỗi xảy ra khi xóa cấu hình');
      console.error(error);
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleEnabled = async (id: number, currentEnabled: boolean) => {
    try {
      const response = await fetch(`/api/search-configs/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          enabled: !currentEnabled,
        }),
      });

      if (!response.ok) {
        throw new Error('Không thể cập nhật trạng thái');
      }

      onUpdate();
    } catch (error) {
      alert('Có lỗi xảy ra khi cập nhật trạng thái');
      console.error(error);
    }
  };

  if (configs.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
        <p>Chưa có cấu hình search nào. Hãy thêm một cấu hình mới!</p>
      </div>
    );
  }

  return (
    <div>
      <table className="table">
        <thead>
          <tr>
            <th>Từ khóa</th>
            <th>Mô tả</th>
            <th>Trạng thái</th>
            <th>Ngày tạo</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {configs.map((config) => (
            <tr key={config.id}>
              {editingId === config.id ? (
                <td colSpan={5}>
                  <SearchConfigForm
                    initialData={config}
                    onSuccess={() => {
                      setEditingId(null);
                      onUpdate();
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                </td>
              ) : (
                <>
                  <td>
                    <strong>{config.keyword}</strong>
                  </td>
                  <td>{config.description || '-'}</td>
                  <td>
                    <span
                      className={`badge ${config.enabled ? 'badge-success' : 'badge-danger'}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => config.id && handleToggleEnabled(config.id, config.enabled || false)}
                    >
                      {config.enabled ? 'Đang bật' : 'Đang tắt'}
                    </span>
                  </td>
                  <td>
                    {config.created_at
                      ? new Date(config.created_at).toLocaleDateString('vi-VN')
                      : '-'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => config.id && setEditingId(config.id)}
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        Sửa
                      </button>
                      <button
                        className="btn btn-danger"
                        onClick={() => config.id && handleDelete(config.id)}
                        disabled={deletingId === config.id}
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        {deletingId === config.id ? 'Đang xóa...' : 'Xóa'}
                      </button>
                    </div>
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
