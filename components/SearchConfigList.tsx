'use client';

import { useState } from 'react';
import SearchConfigForm from './SearchConfigForm';

interface SearchConfig {
  id: number;
  keyword: string;
  description?: string;
  enabled?: boolean;
}

interface SearchConfigListProps {
  configs: SearchConfig[];
  onUpdate: () => void;
  onDelete: () => void;
}

export default function SearchConfigList({ configs, onUpdate, onDelete }: SearchConfigListProps) {
  const [editingConfig, setEditingConfig] = useState<SearchConfig | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ show: boolean; id: number | null; keyword: string | null }>({
    show: false, id: null, keyword: null
  });
  const [isDeleting, setDeleting] = useState(false);

  const handleDeleteClick = (config: SearchConfig) => {
    if (config.id) {
      setDeleteModal({ show: true, id: config.id, keyword: config.keyword });
    }
  };

  const confirmDelete = async () => {
    if (!deleteModal.id) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/search-configs/${deleteModal.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to delete');
      setDeleteModal({ show: false, id: null, keyword: null });
      onDelete();
    } catch (error) {
      console.error(error);
      alert('Lỗi khi xóa cấu hình');
    } finally {
      setDeleting(false);
    }
  };

  const toggleEnabled = async (config: SearchConfig) => {
    if (!config.id) return;
    try {
      const response = await fetch(`/api/search-configs/${config.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !config.enabled }),
      });

      if (!response.ok) {
        throw new Error('Failed to update status');
      }

      onUpdate();
    } catch (error) {
      console.error('Toggle error:', error);
      alert('Không thể cập nhật trạng thái từ khóa');
    }
  };

  if (editingConfig) {
    return (
      <div style={{ backgroundColor: '#f9fafb', padding: '24px', borderRadius: '12px', border: '1px solid #e5e7eb' }}>
        <h3 style={{ marginBottom: '16px', fontSize: '18px', fontWeight: '600' }}>Edit Keyword</h3>
        <SearchConfigForm
          initialData={editingConfig}
          onSuccess={() => { setEditingConfig(null); onUpdate(); }}
          onCancel={() => setEditingConfig(null)}
        />
      </div>
    );
  }

  return (
    <div>
      {/* Header Row */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(200px, 2fr) 3fr 120px 140px',
        gap: '16px',
        padding: '0 24px 12px',
        borderBottom: '1px solid var(--border)',
        color: 'var(--text-secondary)',
        fontSize: '12px',
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: '0.05em'
      }}>
        <div>Keyword</div>
        <div>Description</div>
        <div>Status</div>
        <div style={{ textAlign: 'right' }}>Actions</div>
      </div>

      {/* List Items */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
        {configs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            No keywords found. Add one to get started.
          </div>
        ) : configs.map((config) => (
          <div
            key={config.id}
            className="config-item"
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(200px, 2fr) 3fr 120px 140px',
              gap: '16px',
              alignItems: 'center',
              padding: '20px 24px',
              backgroundColor: 'white',
              borderRadius: '12px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
              border: '1px solid transparent',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(0,0,0,0.1)';
              e.currentTarget.style.borderColor = 'var(--border)';
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
              e.currentTarget.style.borderColor = 'transparent';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            {/* Keyword */}
            <div style={{ fontWeight: '600', color: 'var(--text-main)', fontSize: '15px' }}>
              {config.keyword}
            </div>

            {/* Description */}
            <div style={{ color: 'var(--text-secondary)', fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {config.description || '-'}
            </div>

            {/* Status Switch */}
            <div>
              <button
                onClick={() => toggleEnabled(config)}
                style={{
                  position: 'relative',
                  width: '40px',
                  height: '22px',
                  borderRadius: '11px',
                  backgroundColor: config.enabled ? 'var(--success)' : '#e5e7eb',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'background-color 0.2s'
                }}
              >
                <span style={{
                  position: 'absolute',
                  top: '2px',
                  left: config.enabled ? '20px' : '2px',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: 'white',
                  transition: 'left 0.2s',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
                }} />
              </button>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setEditingConfig(config)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #e5e7eb',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                  fontSize: '13px',
                  fontWeight: 500
                }}
                className="hover:bg-gray-50 hover:text-blue-600"
              >
                Edit
              </button>
              <button
                onClick={() => handleDeleteClick(config)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #e5e7eb',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  color: '#ef4444',
                  fontSize: '13px',
                  fontWeight: 500
                }}
                className="hover:bg-red-50 hover:border-red-100"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Delete Modal */}
      {deleteModal.show && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100,
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div style={{
            backgroundColor: 'white', padding: '24px', borderRadius: '16px',
            width: '90%', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '12px' }}>Delete Keyword?</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
              Are you sure you want to delete <strong>{deleteModal.keyword}</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                onClick={() => setDeleteModal({ show: false, id: null, keyword: null })}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="btn btn-danger"
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
