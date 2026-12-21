import React from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import type { NotificationItem } from '../types';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onMarkRead: (item: NotificationItem) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onMarkRead,
  onDelete,
  onNotify,
}) => {
  const sorted = [...notifications].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || ''),
  );
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Pusat Notifikasi
          </h2>
          <p className="text-sm text-[#546E7A]">
            {unreadCount > 0
              ? `${unreadCount} pemberitahuan belum dibaca.`
              : 'Seluruh pemberitahuan sudah dibaca.'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={async () => {
              try {
                const unread = notifications.filter((n) => !n.read);
                for (const n of unread) await onMarkRead(n);
                onNotify('Semua notifikasi ditandai sudah dibaca.', 'success');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Gagal memperbarui notifikasi.', 'error');
              }
            }}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[#66BB6A]" />
            Tandai Semua Dibaca
          </button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center">
          <Bell className="mx-auto h-8 w-8 text-[#90A4AE]" />
          <p className="mt-2 text-sm text-[#546E7A]">Belum ada notifikasi baru.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sorted.map((item) => (
            <div
              key={item.id}
              className={`flex items-start justify-between gap-3 rounded-xl border bg-white p-4 ${
                item.read ? 'border-[#CFD8DC]' : 'border-[#64B5F6]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-[#263238]">{item.title}</p>
                  <span className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] font-medium text-[#546E7A]">
                    {item.category}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#546E7A]">{item.body}</p>
                <p className="mt-1 text-[11px] font-mono text-[#90A4AE]">
                  {item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!item.read && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await onMarkRead(item);
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Gagal menandai notifikasi.', 'error');
                      }
                    }}
                    className="rounded-lg border border-[#CFD8DC] px-2.5 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                  >
                    Dibaca
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onDelete(item.id);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Gagal menghapus notifikasi.', 'error');
                    }
                  }}
                  aria-label="Hapus notifikasi"
                  className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
