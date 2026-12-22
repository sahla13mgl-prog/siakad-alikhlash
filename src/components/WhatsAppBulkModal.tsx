import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, Search, X } from 'lucide-react';
import {
  buildWhatsAppCredentialsMessage,
  buildWhatsAppDirectUrl,
  loadPreferredWhatsAppMode,
  normalizeIndonesianPhone,
  savePreferredWhatsAppMode,
  type WhatsAppOpenMode,
} from '../utils/schoolUtils';

export interface WhatsAppRecipient {
  id: string;
  name: string;
  subtitle: string;
  group?: string;
  phone: string;
  username: string;
  password: string;
}

interface WhatsAppBulkModalProps {
  open: boolean;
  title: string;
  schoolName: string;
  roleLabel: string;
  recipients: WhatsAppRecipient[];
  initialSelectedIds?: string[];
  onClose: () => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const WhatsAppBulkModal: React.FC<WhatsAppBulkModalProps> = ({
  open,
  title,
  schoolName,
  roleLabel,
  recipients,
  initialSelectedIds,
  onClose,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialSelectedIds ?? recipients.map((r) => r.id),
  );
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [copiedAll, setCopiedAll] = useState(false);
  const [waMode, setWaMode] = useState<WhatsAppOpenMode>(() => loadPreferredWhatsAppMode());

  const handleChangeWaMode = (nextMode: WhatsAppOpenMode) => {
    setWaMode(nextMode);
    savePreferredWhatsAppMode(nextMode);
  };

  const groups = useMemo(
    () => Array.from(new Set(recipients.map((r) => r.group).filter((g): g is string => Boolean(g)))),
    [recipients],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipients.filter((r) => {
      if (groupFilter !== 'ALL' && r.group !== groupFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [recipients, search, groupFilter]);

  if (!open) return null;

  const selectedSet = new Set(selectedIds);
  const selectedRecipients = recipients.filter((r) => selectedSet.has(r.id));
  const preview = selectedRecipients[0] ?? filtered[0] ?? recipients[0];

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllFiltered = () => {
    const ids = filtered.map((r) => r.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const markSent = (id: string) => {
    setSentIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleCopyAll = async () => {
    const text = selectedRecipients
      .map((r) => {
        const wa = normalizeIndonesianPhone(r.phone) || '(nomor belum diisi)';
        return `[${r.name} | WA: ${wa}]\n${buildWhatsAppCredentialsMessage({
          recipientName: r.name,
          username: r.username,
          password: r.password,
          schoolName,
          roleLabel,
        })}`;
      })
      .join('\n\n────────────────\n\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      onNotify?.(`${selectedRecipients.length} pesan kredensial disalin ke clipboard.`, 'success');
      setTimeout(() => setCopiedAll(false), 2500);
    } catch {
      onNotify?.('Gagal menyalin otomatis. Silakan salin dari daftar di bawah.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#CFD8DC] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#ECEFF1] px-5 py-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#263238]">
              <MessageCircle className="h-4 w-4 text-[#2E7D32]" />
              {title}
            </h3>
            <p className="text-xs text-[#78909C]">
              Pilih satu atau banyak penerima untuk mengirim username &amp; password lewat WhatsApp
              secara berurutan atau salin sekaligus.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal WhatsApp"
            className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#ECEFF1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Filters */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78909C]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, username, atau nomor WA..."
                className="w-full rounded-lg border border-[#CFD8DC] py-1.5 pl-8 pr-3 text-xs text-[#263238]"
              />
            </div>
            {groups.length > 0 && (
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
              >
                <option value="ALL">Semua Kelas/Grup</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={selectAllFiltered}
                className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-2.5 py-1.5 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                Pilih Semua ({filtered.length})
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#78909C] hover:bg-[#F5F7FA]"
              >
                Kosongkan
              </button>
            </div>
          </div>

          {/* Direct WhatsApp Web / App selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C8E6C9] bg-[#E8F5E9]/45 px-3 py-2 text-[11px] text-[#2E7D32]">
            <span>
              <strong>Koneksi Langsung:</strong> langsung terhubung ke WhatsApp Web atau Aplikasi
              WhatsApp yang sudah terbuka tanpa halaman perantara.
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'auto', label: 'Otomatis' },
                  { id: 'web', label: 'WhatsApp Web' },
                  { id: 'app', label: 'Aplikasi WA' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeWaMode(opt.id)}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                    waMode === opt.id
                      ? 'bg-[#2E7D32] text-white'
                      : 'border border-[#A5D6A7] bg-white text-[#2E7D32] hover:bg-[#E8F5E9]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Recipient Checklist & Direct WA links */}
          <div className="rounded-xl border border-[#CFD8DC] overflow-hidden">
            <div className="max-h-64 overflow-y-auto divide-y divide-[#ECEFF1]">
              {filtered.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#78909C]">
                  Tidak ada penerima yang sesuai pencarian.
                </p>
              ) : (
                filtered.map((r) => {
                  const checked = selectedSet.has(r.id);
                  const sent = sentIds.includes(r.id);
                  const message = buildWhatsAppCredentialsMessage({
                    recipientName: r.name,
                    username: r.username,
                    password: r.password,
                    schoolName,
                    roleLabel,
                  });
                  const waHref = buildWhatsAppDirectUrl(r.phone, message, waMode);
                  const isAppProtocol = waHref.startsWith('whatsapp://');
                  const hasPhone = Boolean(normalizeIndonesianPhone(r.phone));

                  return (
                    <div
                      key={r.id}
                      className={`flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                        sent ? 'bg-[#E8F5E9]/50' : checked ? 'bg-[#F5F7FA]' : 'bg-white'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleId(r.id)}
                          className="mt-1 accent-[#2E7D32]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#263238] truncate">
                            {r.name}
                            {sent && (
                              <span className="ml-2 inline-flex items-center gap-0.5 rounded bg-[#66BB6A]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#1B5E20]">
                                <Check className="h-2.5 w-2.5" /> Dibuka
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#546E7A]">
                            {r.subtitle} · User:{' '}
                            <strong className="font-mono text-[#263238]">{r.username}</strong> · Pass:{' '}
                            <strong className="font-mono text-[#263238]">{r.password}</strong>
                          </p>
                          <p className="font-mono text-[10px] text-[#78909C]">
                            WA: {hasPhone ? normalizeIndonesianPhone(r.phone) : 'Nomor belum diisi (pilih kontak di WA)'}
                          </p>
                        </div>
                      </label>
                      <a
                        href={waHref}
                        {...(isAppProtocol
                          ? {}
                          : { target: '_blank', rel: 'noopener noreferrer' })}
                        onClick={() => markSent(r.id)}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#2E7D32] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1B5E20] whitespace-nowrap"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Kirim WA
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Preview Message */}
          {preview && (
            <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3.5 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#37474F]">
                Pratinjau Pesan ({preview.name}):
              </p>
              <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#546E7A] leading-relaxed">
                {buildWhatsAppCredentialsMessage({
                  recipientName: preview.name,
                  username: preview.username,
                  password: preview.password,
                  schoolName,
                  roleLabel,
                })}
              </pre>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEFF1] bg-[#F5F7FA] px-5 py-3">
          <p className="text-xs text-[#546E7A]">
            <strong>{selectedRecipients.length}</strong> dipilih · <strong>{sentIds.length}</strong>{' '}
            tautan WA sudah dibuka
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedRecipients.length === 0}
              onClick={() => void handleCopyAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#546E7A] bg-white px-3.5 py-2 text-xs font-semibold text-[#263238] hover:bg-[#ECEFF1] disabled:opacity-50"
            >
              {copiedAll ? <Check className="h-3.5 w-3.5 text-[#2E7D32]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedAll ? 'Tersalin' : 'Salin Semua Pesan Terpilih'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
