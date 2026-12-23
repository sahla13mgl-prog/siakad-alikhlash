import React, { useEffect, useState } from 'react';
import {
  CheckCheck,
  Clock,
  ExternalLink,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import type { SchoolMessage, SchoolSettings, Student, UserRole } from '../types';
import { ROLE_LABELS } from '../types';
import { isWithinCommunicationHours } from '../utils/academic';
import type { TeacherMessageTarget } from '../utils/schoolUtils';
import {
  listGoogleChatMessages,
  listGoogleChatSpaces,
  sendGoogleChatMessage,
  type GChatMessage,
  type GChatSpace,
} from '../lib/googleWorkspace';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface CommunicationViewProps {
  messages: SchoolMessage[];
  students: Student[];
  groupTargets?: TeacherMessageTarget[];
  settings: SchoolSettings;
  actorName: string;
  activeRole: UserRole;
  accessToken: string | null;
  onSaveMessage: (msg: SchoolMessage) => Promise<void>;
  onDeleteMessage: (id: string) => Promise<void>;
  onReconnectGoogle: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const CATEGORIES: SchoolMessage['category'][] = [
  'Informasi Sekolah',
  'Akademik',
  'Tahfiz',
  'Metode Ummi',
  'Diniyah',
  'Kehadiran',
  'Perilaku',
  'Konsultasi',
  'Lainnya',
];

function getDefaultCategoryForRole(role: UserRole): SchoolMessage['category'] {
  if (role === 'administrator' || role === 'kepala_sekolah') return 'Informasi Sekolah';
  if (role === 'guru_tahfiz' || role === 'koordinator_tahfiz') return 'Tahfiz';
  if (role === 'guru_ummi' || role === 'koordinator_ummi') return 'Metode Ummi';
  if (role === 'guru_diniyah' || role === 'koordinator_diniyah') return 'Diniyah';
  if (role === 'orang_tua') return 'Konsultasi';
  return 'Akademik';
}

const CHAT_CONSOLE_URL =
  'https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=gen-lang-client-0510310798';

export const CommunicationView: React.FC<CommunicationViewProps> = ({
  messages,
  students,
  groupTargets = [],
  settings,
  actorName,
  activeRole,
  accessToken,
  onSaveMessage,
  onDeleteMessage,
  onReconnectGoogle,
  onNotify,
}) => {
  const canBroadcastSchoolInfo = activeRole === 'administrator' || activeRole === 'kepala_sekolah';
  const composeCategories = canBroadcastSchoolInfo
    ? CATEGORIES
    : CATEGORIES.filter((c) => c !== 'Informasi Sekolah');

  const defaultTargetValue = canBroadcastSchoolInfo
    ? 'Seluruh Sekolah'
    : groupTargets[0]?.value ?? students[0]?.name ?? 'Umum';

  const [tab, setTab] = useState<'internal' | 'google_chat'>('internal');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [studentName, setStudentName] = useState(defaultTargetValue);
  const [category, setCategory] = useState<SchoolMessage['category']>(
    getDefaultCategoryForRole(activeRole),
  );
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SchoolMessage | null>(null);

  useEffect(() => {
    if (category === 'Informasi Sekolah' && canBroadcastSchoolInfo) {
      setStudentName('Seluruh Sekolah');
      return;
    }
    const isGroupTarget = groupTargets.some((g) => g.value === studentName);
    const isStudentTarget = students.some((s) => s.name === studentName);
    if (
      studentName !== 'Umum' &&
      studentName !== 'Seluruh Sekolah' &&
      !isGroupTarget &&
      !isStudentTarget
    ) {
      setStudentName(groupTargets[0]?.value ?? students[0]?.name ?? 'Umum');
    }
  }, [students, groupTargets, studentName, category, canBroadcastSchoolInfo]);

  // Google Chat live state
  const [spaces, setSpaces] = useState<GChatSpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<GChatSpace | null>(null);
  const [chatMessages, setChatMessages] = useState<GChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatNotConfigured, setChatNotConfigured] = useState(false);
  const [confirmSendChat, setConfirmSendChat] = useState(false);

  const now = new Date();
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const inOfficeHours = isWithinCommunicationHours(
    currentHHMM,
    settings.commHoursStart,
    settings.commHoursEnd,
  );

  const filteredMessages = messages
    .filter((m) => (filterCategory === 'ALL' ? true : m.category === filterCategory))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const handleSendInternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      const isBroadcast = category === 'Informasi Sekolah' && canBroadcastSchoolInfo;
      const matchedGroup = !isBroadcast
        ? groupTargets.find((g) => g.value === studentName)
        : undefined;
      const effectiveTarget = isBroadcast ? 'Seluruh Sekolah' : (studentName || 'Umum');
      const matchedStudent =
        !isBroadcast && !matchedGroup ? students.find((s) => s.name === effectiveTarget) : undefined;
      const payload: SchoolMessage = {
        id: `msg_${Date.now().toString(36)}`,
        threadId: isBroadcast
          ? 'thr_informasi_sekolah'
          : matchedGroup
            ? `thr_grp_${effectiveTarget.slice(0, 14).replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`
            : `thr_${effectiveTarget.slice(0, 8).replace(/\s+/g, '_').toLowerCase() || 'umum'}`,
        studentName: effectiveTarget,
        category,
        isSchoolWide: isBroadcast,
        ...(matchedGroup?.targetClass
          ? { targetClass: matchedGroup.targetClass }
          : matchedStudent?.className
            ? { targetClass: matchedStudent.className }
            : {}),
        ...(matchedGroup?.targetGroup ? { targetGroup: matchedGroup.targetGroup } : {}),
        ...(matchedGroup?.targetProgram ? { targetProgram: matchedGroup.targetProgram } : {}),
        senderName: actorName,
        senderRole: ROLE_LABELS[activeRole],
        body: body.trim(),
        read: false,
        createdAt: new Date().toISOString(),
        ownerId: '',
      };
      await onSaveMessage(payload);
      setBody('');
      onNotify(
        isBroadcast
          ? 'Informasi Sekolah berhasil dikirim ke seluruh pengguna.'
          : matchedGroup
            ? `Pesan berhasil dikirim ke ${matchedGroup.label}.`
            : 'Pesan internal berhasil dikirim.',
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengirim pesan.', 'error');
    } finally {
      setSending(false);
    }
  };

  const loadSpaces = async () => {
    if (!accessToken) {
      setChatError('Token Google Workspace belum aktif. Silakan hubungkan ulang akun Google.');
      return;
    }
    setChatLoading(true);
    setChatError(null);
    setChatNotConfigured(false);
    try {
      const list = await listGoogleChatSpaces(accessToken);
      setSpaces(list);
      if (list.length > 0) {
        setSelectedSpace(list[0]);
        const msgs = await listGoogleChatMessages(accessToken, list[0].name);
        setChatMessages(msgs);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat Google Chat.';
      if (msg.includes('CHAT_APP_NOT_CONFIGURED')) {
        setChatNotConfigured(true);
      }
      setChatError(msg.replace('CHAT_APP_NOT_CONFIGURED: ', ''));
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'google_chat' && accessToken && spaces.length === 0 && !chatError) {
      void loadSpaces();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, accessToken]);

  const selectSpace = async (space: GChatSpace) => {
    setSelectedSpace(space);
    if (!accessToken) return;
    setChatLoading(true);
    try {
      const msgs = await listGoogleChatMessages(accessToken, space.name);
      setChatMessages(msgs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat pesan ruang.', 'error');
    } finally {
      setChatLoading(false);
    }
  };

  const executeSendGoogleChat = async () => {
    setConfirmSendChat(false);
    if (!selectedSpace || !chatDraft.trim() || !accessToken) return;
    setChatLoading(true);
    try {
      await sendGoogleChatMessage(accessToken, selectedSpace.name, chatDraft.trim());
      setChatDraft('');
      const msgs = await listGoogleChatMessages(accessToken, selectedSpace.name);
      setChatMessages(msgs);
      onNotify('Pesan terkirim ke ruang Google Chat.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengirim ke Google Chat.', 'error');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Komunikasi Internal &amp; Google Chat
          </h2>
          <p className="text-sm text-[#546E7A]">
            Koordinasi terstruktur guru, wali kelas, dan orang tua beserta integrasi ruang Google Chat.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('internal')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'internal' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Pesan Sekolah ({messages.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('google_chat')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'google_chat'
                ? 'bg-[#546E7A] text-white'
                : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Google Chat
          </button>
        </div>
      </div>

      {/* Working hours notice */}
      <div
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
          inOfficeHours
            ? 'border-[#CFD8DC] bg-white text-[#546E7A]'
            : 'border-[#FFB74D]/60 bg-[#FFF8E1] text-[#6D4C41]'
        }`}
      >
        <Clock className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Jam layanan komunikasi aktif sekolah:{' '}
          <strong className="font-mono">
            {settings.commHoursStart} – {settings.commHoursEnd}
          </strong>
          .{' '}
          {inOfficeHours
            ? 'Saat ini berada di dalam jam layanan respons guru.'
            : 'Di luar jam layanan — pesan tetap tersimpan dan akan ditinjau guru pada hari kerja berikutnya.'}
        </p>
      </div>

      {tab === 'internal' ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Compose Form */}
          <form
            onSubmit={handleSendInternal}
            className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-[#263238]">Tulis Pesan Baru</h3>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as SchoolMessage['category'];
                  setCategory(nextCat);
                  if (nextCat === 'Informasi Sekolah' && canBroadcastSchoolInfo) {
                    setStudentName('Seluruh Sekolah');
                  } else if (studentName === 'Seluruh Sekolah') {
                    setStudentName(groupTargets[0]?.value ?? students[0]?.name ?? 'Umum');
                  }
                }}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              >
                {composeCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {category === 'Informasi Sekolah' && canBroadcastSchoolInfo && (
                <p className="mt-1 text-[11px] text-[#1565C0]">
                  Pengumuman ini akan tampil untuk seluruh guru, koordinator, kepala sekolah, dan orang tua.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">
                Tujuan / Terkait Siswa
              </label>
              {category === 'Informasi Sekolah' && canBroadcastSchoolInfo ? (
                <input
                  readOnly
                  value="Seluruh Pengguna Sekolah"
                  className="w-full rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-sm text-[#546E7A]"
                />
              ) : (
                <select
                  aria-label="Tujuan pesan"
                  value={studentName}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setStudentName(nextVal);
                    const grp = groupTargets.find((g) => g.value === nextVal);
                    if (grp) setCategory(grp.category);
                  }}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                >
                  {groupTargets.length > 0 && (
                    <optgroup label="Kirim Massal ke Seluruh Siswa Binaan">
                      {groupTargets.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label={groupTargets.length > 0 ? 'Siswa Tertentu' : 'Daftar Tujuan'}>
                    {activeRole !== 'orang_tua' && groupTargets.length === 0 && (
                      <option value="Umum">Umum (Sesuai Lingkup Tugas)</option>
                    )}
                    {students.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name} ({s.className})
                      </option>
                    ))}
                  </optgroup>
                </select>
              )}
              {groupTargets.some((g) => g.value === studentName) && (
                <p className="mt-1 text-[11px] text-[#00695C]">
                  Pesan akan diterima langsung oleh seluruh siswa/orang tua dalam kelompok ini.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Isi Pesan</label>
              <textarea
                rows={4}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Assalamu'alaikum..."
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Mengirim...' : 'Kirim Pesan'}
            </button>
          </form>

          {/* Message List */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#CFD8DC] bg-white p-2.5">
              <button
                type="button"
                onClick={() => setFilterCategory('ALL')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  filterCategory === 'ALL'
                    ? 'bg-[#546E7A] text-white'
                    : 'text-[#546E7A] hover:bg-[#ECEFF1]'
                }`}
              >
                Semua
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilterCategory(c)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    filterCategory === c
                      ? 'bg-[#546E7A] text-white'
                      : 'text-[#546E7A] hover:bg-[#ECEFF1]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {filteredMessages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center">
                <MessageSquare className="mx-auto h-8 w-8 text-[#90A4AE]" />
                <p className="mt-2 text-sm text-[#546E7A]">Belum ada pesan pada kategori ini.</p>
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const isAnnouncement = msg.isSchoolWide || msg.category === 'Informasi Sekolah';
                return (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    isAnnouncement
                      ? 'border-[#FFB74D] bg-[#FFF8E1]/50'
                      : msg.read
                        ? 'border-[#CFD8DC] bg-white'
                        : 'border-[#64B5F6] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isAnnouncement && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#FFB74D]/25 px-2 py-0.5 text-[10px] font-semibold text-[#E65100]">
                            <Megaphone className="h-3 w-3" />
                            Informasi Sekolah
                          </span>
                        )}
                        {!isAnnouncement && msg.targetProgram && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#E0F2F1] px-2 py-0.5 text-[10px] font-semibold text-[#00695C]">
                            <Megaphone className="h-3 w-3" />
                            {msg.targetGroup || msg.studentName}
                          </span>
                        )}
                        <p className="text-sm font-semibold text-[#263238]">
                          {msg.senderName}{' '}
                          <span className="font-normal text-xs text-[#78909C]">
                            · {msg.senderRole}
                          </span>
                        </p>
                      </div>
                      <p className="text-xs text-[#546E7A] mt-0.5">
                        {isAnnouncement
                          ? 'Pengumuman untuk seluruh pengguna sekolah'
                          : msg.targetProgram
                            ? `Tujuan: ${msg.studentName} · Kategori: ${msg.category}`
                            : `Siswa: ${msg.studentName} · Kategori: ${msg.category}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {!msg.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await onSaveMessage({ ...msg, read: true });
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status pesan.', 'error');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] px-2 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                        >
                          <CheckCheck className="h-3.5 w-3.5 text-[#66BB6A]" />
                          Tandai Dibaca
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(msg)}
                        aria-label="Hapus pesan"
                        className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#37474F] leading-relaxed whitespace-pre-wrap">
                    {msg.body}
                  </p>
                  <p className="text-[11px] font-mono text-[#90A4AE]">
                    {msg.createdAt ? new Date(msg.createdAt).toLocaleString('id-ID') : ''}
                  </p>
                </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#263238]">
                Ruang Google Chat Terhubung
              </h3>
              <p className="text-xs text-[#78909C]">
                Membaca ruang dan mengirim pesan langsung menggunakan akun Google Workspace Anda.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!accessToken && (
                <button
                  type="button"
                  onClick={onReconnectGoogle}
                  className="rounded-lg bg-[#546E7A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#37474F]"
                >
                  Hubungkan Ulang Google
                </button>
              )}
              <button
                type="button"
                onClick={loadSpaces}
                disabled={chatLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${chatLoading ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            </div>
          </div>

          {chatNotConfigured && (
            <div className="rounded-lg border border-[#FFB74D] bg-[#FFF8E1] p-4 text-xs text-[#4E342E] space-y-2">
              <p className="font-semibold">Konfigurasi Google Chat Diperlukan</p>
              <p className="leading-relaxed">
                Google Chat API membutuhkan akun Google Workspace (Business/Enterprise) dan
                pengaturan awal aplikasi Chat satu kali pada Google Cloud Console.
              </p>
              <a
                href={CHAT_CONSOLE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#1565C0] underline"
              >
                Buka Pengaturan Google Chat di Cloud Console
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {chatError && !chatNotConfigured && (
            <div className="rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 p-3 text-xs text-[#B71C1C]">
              {chatError}
            </div>
          )}

          {!chatError && spaces.length === 0 && !chatLoading && (
            <div className="rounded-lg border border-dashed border-[#CFD8DC] p-8 text-center text-xs text-[#78909C]">
              Belum ada ruang Google Chat yang ditemukan pada akun Anda.
            </div>
          )}

          {spaces.length > 0 && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5 border-r border-[#ECEFF1] pr-3">
                {spaces.map((sp) => (
                  <button
                    key={sp.name}
                    type="button"
                    onClick={() => selectSpace(sp)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs font-medium ${
                      selectedSpace?.name === sp.name
                        ? 'bg-[#546E7A] text-white'
                        : 'bg-[#F5F7FA] text-[#37474F] hover:bg-[#ECEFF1]'
                    }`}
                  >
                    <p className="truncate">{sp.displayName || sp.name}</p>
                    <p className="text-[10px] opacity-75">{sp.spaceType || sp.type || 'SPACE'}</p>
                  </button>
                ))}
              </div>
              <div className="md:col-span-2 space-y-3">
                <div className="max-h-72 overflow-y-auto space-y-2 rounded-lg bg-[#F5F7FA] p-3">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-[#78909C]">Belum ada pesan di ruang ini.</p>
                  ) : (
                    chatMessages.map((cm) => (
                      <div key={cm.name} className="rounded-lg bg-white p-2.5 border border-[#ECEFF1]">
                        <p className="text-[11px] font-semibold text-[#37474F]">
                          {cm.sender?.displayName || 'Pengguna Workspace'}
                        </p>
                        <p className="mt-0.5 text-xs text-[#263238]">{cm.text || '(tanpa teks)'}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Tulis pesan ke ruang Google Chat..."
                    className="flex-1 rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
                  />
                  <button
                    type="button"
                    disabled={!selectedSpace || !chatDraft.trim() || chatLoading}
                    onClick={() => setConfirmSendChat(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Kirim
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pesan"
        description="Yakin ingin menghapus pesan internal ini dari riwayat komunikasi sekolah?"
        confirmLabel="Hapus"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await onDeleteMessage(deleteTarget.id);
            onNotify('Pesan berhasil dihapus.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus pesan.', 'error');
          } finally {
            setDeleteTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={confirmSendChat}
        title="Kirim Pesan ke Google Chat"
        description={`Pesan ini akan dikirim secara langsung ke ruang "${selectedSpace?.displayName || selectedSpace?.name || ''}" atas nama akun Google Anda.`}
        confirmLabel="Kirim Sekarang"
        onCancel={() => setConfirmSendChat(false)}
        onConfirm={executeSendGoogleChat}
      />
    </div>
  );
};
