import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  List,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { CalendarEventItem } from '../types';
import {
  buildMonthCalendarCells,
  getAcademicYearMonths,
  INDONESIAN_MONTHS,
} from '../utils/academic';
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  listGoogleCalendarEvents,
  type GCalendarEvent,
} from '../lib/googleWorkspace';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface CalendarViewProps {
  events: CalendarEventItem[];
  academicYear?: string;
  accessToken: string | null;
  onSaveEvent: (ev: CalendarEventItem) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onReconnectGoogle: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const CATEGORIES: CalendarEventItem['category'][] = [
  'Akademik',
  'Ujian',
  'Tahfiz',
  'Diniyah',
  'Rapat Guru',
  'Libur',
  'Kegiatan',
];

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const CATEGORY_COLORS: Record<CalendarEventItem['category'], string> = {
  Akademik: 'bg-[#E3F2FD] text-[#0D47A1] border-[#90CAF9]',
  Ujian: 'bg-[#FFF3E0] text-[#E65100] border-[#FFCC80]',
  Tahfiz: 'bg-[#E8F5E9] text-[#1B5E20] border-[#A5D6A7]',
  Diniyah: 'bg-[#F3E5F5] text-[#4A148C] border-[#CE93D8]',
  'Rapat Guru': 'bg-[#ECEFF1] text-[#37474F] border-[#CFD8DC]',
  Libur: 'bg-[#FFEBEE] text-[#B71C1C] border-[#EF9A9A]',
  Kegiatan: 'bg-[#E0F2F1] text-[#004D40] border-[#80CBC4]',
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  academicYear = '2026/2027',
  accessToken,
  onSaveEvent,
  onDeleteEvent,
  onReconnectGoogle,
  onNotify,
}) => {
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const yearMonths = useMemo(() => getAcademicYearMonths(academicYear), [academicYear]);

  const initialMonthIdx = useMemo(() => {
    const now = new Date();
    const match = yearMonths.findIndex(
      (m) => m.year === now.getFullYear() && m.monthIndex === now.getMonth(),
    );
    return match >= 0 ? match : 0;
  }, [yearMonths]);

  const [tab, setTab] = useState<'school' | 'google'>('school');
  const [schoolView, setSchoolView] = useState<'grid' | 'list'>('grid');
  const [activeMonthIdx, setActiveMonthIdx] = useState<number>(initialMonthIdx);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CalendarEventItem['category']>('Akademik');
  const [date, setDate] = useState(todayStr);
  const [time, setTime] = useState('08:00');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [gEvents, setGEvents] = useState<GCalendarEvent[]>([]);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [deleteLocalTarget, setDeleteLocalTarget] = useState<CalendarEventItem | null>(null);
  const [syncTarget, setSyncTarget] = useState<CalendarEventItem | null>(null);
  const [deleteGoogleTarget, setDeleteGoogleTarget] = useState<GCalendarEvent | null>(null);

  const activeMonth = yearMonths[activeMonthIdx] ?? yearMonths[0];
  const calendarCells = useMemo(
    () => buildMonthCalendarCells(activeMonth.year, activeMonth.monthIndex, todayStr),
    [activeMonth.year, activeMonth.monthIndex, todayStr],
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    events.forEach((ev) => {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    });
    return map;
  }, [events]);

  const monthPrefix = `${activeMonth.year}-${String(activeMonth.monthIndex + 1).padStart(2, '0')}`;
  const activeMonthEvents = useMemo(
    () =>
      events
        .filter((ev) => ev.date.startsWith(monthPrefix))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events, monthPrefix],
  );

  const selectedDayEvents = useMemo(
    () => (eventsByDate.get(selectedDate) ?? []).sort((a, b) => a.time.localeCompare(b.time)),
    [eventsByDate, selectedDate],
  );

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => a.date.localeCompare(b.date)),
    [events],
  );

  const handleSelectDay = (dateStr: string) => {
    setSelectedDate(dateStr);
    setDate(dateStr);
  };

  const handleJumpToday = () => {
    const now = new Date();
    const match = yearMonths.findIndex(
      (m) => m.year === now.getFullYear() && m.monthIndex === now.getMonth(),
    );
    if (match >= 0) setActiveMonthIdx(match);
    handleSelectDay(todayStr);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSaveEvent({
        id: `cal_${Date.now().toString(36)}`,
        title: title.trim(),
        category,
        date,
        time,
        location: location.trim(),
        description: description.trim(),
        ownerId: '',
      });
      setTitle('');
      setLocation('');
      setDescription('');
      const matchMonth = yearMonths.findIndex((m) => {
        const prefix = `${m.year}-${String(m.monthIndex + 1).padStart(2, '0')}`;
        return date.startsWith(prefix);
      });
      if (matchMonth >= 0) setActiveMonthIdx(matchMonth);
      setSelectedDate(date);
      onNotify('Agenda akademik berhasil ditambahkan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan agenda.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadGoogle = async () => {
    if (!accessToken) {
      onNotify('Hubungkan ulang akun Google untuk membaca Kalender.', 'error');
      return;
    }
    setLoadingGoogle(true);
    try {
      const items = await listGoogleCalendarEvents(accessToken);
      setGEvents(items);
      onNotify(`Berhasil memuat ${items.length} agenda dari Google Calendar.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat Google Calendar.', 'error');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const executeSyncToGoogle = async () => {
    const ev = syncTarget;
    setSyncTarget(null);
    if (!ev || !accessToken) return;
    setLoadingGoogle(true);
    try {
      const created = await createGoogleCalendarEvent(accessToken, ev);
      setGEvents((prev) => [created, ...prev]);
      onNotify(`"${ev.title}" berhasil disinkronkan ke Google Calendar.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyinkronkan ke Calendar.', 'error');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const renderEventRow = (ev: CalendarEventItem) => (
    <div
      key={ev.id}
      className="flex flex-col gap-3 rounded-xl border border-[#CFD8DC] bg-white p-4 sm:flex-row sm:items-start sm:justify-between"
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-[#546E7A]">
            {ev.date} · {ev.time}
          </span>
          <span
            className={`rounded border px-2 py-0.5 text-[11px] font-medium ${CATEGORY_COLORS[ev.category]}`}
          >
            {ev.category}
          </span>
        </div>
        <h4 className="mt-1 text-sm font-semibold text-[#263238]">{ev.title}</h4>
        {ev.location && <p className="text-xs text-[#78909C]">Lokasi: {ev.location}</p>}
        {ev.description && <p className="mt-1 text-xs text-[#546E7A]">{ev.description}</p>}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {accessToken && (
          <button
            type="button"
            onClick={() => setSyncTarget(ev)}
            className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-2.5 py-1.5 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            Kirim ke GCalendar
          </button>
        )}
        <button
          type="button"
          onClick={() => setDeleteLocalTarget(ev)}
          aria-label={`Hapus agenda ${ev.title}`}
          className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  const selectedDateLabel = (() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    if (!y || !m || !d) return selectedDate;
    return `${d} ${INDONESIAN_MONTHS[m - 1] ?? ''} ${y}`;
  })();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Kalender Akademik
          </h2>
          <p className="text-sm text-[#546E7A]">
            Tahun Ajaran <strong className="font-mono">{academicYear}</strong> · tampilan kalender
            bulanan utuh (Senin–Minggu) yang dapat berpindah antar bulan selama periode ajaran.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setTab('school')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'school' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Kalender Sekolah ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('google')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'google' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Google Calendar
          </button>
        </div>
      </div>

      {tab === 'school' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Calendar Grid / List Main Column */}
          <div className="lg:col-span-8 space-y-4">
            {/* Month Switcher & View Toggle */}
            <div className="rounded-xl border border-[#CFD8DC] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Bulan sebelumnya"
                    disabled={activeMonthIdx <= 0}
                    onClick={() => setActiveMonthIdx((i) => Math.max(0, i - 1))}
                    className="rounded-lg border border-[#CFD8DC] p-1.5 text-[#37474F] hover:bg-[#ECEFF1] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    aria-label="Pilih bulan tahun ajaran"
                    value={activeMonthIdx}
                    onChange={(e) => setActiveMonthIdx(Number(e.target.value))}
                    className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-sm font-semibold text-[#263238]"
                  >
                    {yearMonths.map((m, idx) => (
                      <option key={`${m.year}-${m.monthIndex}`} value={idx}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Bulan berikutnya"
                    disabled={activeMonthIdx >= yearMonths.length - 1}
                    onClick={() => setActiveMonthIdx((i) => Math.min(yearMonths.length - 1, i + 1))}
                    className="rounded-lg border border-[#CFD8DC] p-1.5 text-[#37474F] hover:bg-[#ECEFF1] disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleJumpToday}
                    className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-2.5 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                  >
                    Bulan Ini
                  </button>
                </div>

                <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-0.5">
                  <button
                    type="button"
                    onClick={() => setSchoolView('grid')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                      schoolView === 'grid'
                        ? 'bg-white text-[#263238] shadow-sm'
                        : 'text-[#546E7A]'
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    Grid Kalender
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchoolView('list')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                      schoolView === 'list'
                        ? 'bg-white text-[#263238] shadow-sm'
                        : 'text-[#546E7A]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    Daftar Agenda
                  </button>
                </div>
              </div>

              {schoolView === 'grid' ? (
                <div className="space-y-2">
                  {/* Weekday header */}
                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[#546E7A]">
                    {WEEKDAY_HEADERS.map((wd, i) => (
                      <div
                        key={wd}
                        className={`py-1.5 rounded ${i === 6 ? 'text-[#C62828] bg-[#FFEBEE]/50' : ''}`}
                      >
                        {wd}
                      </div>
                    ))}
                  </div>

                  {/* Full month daily cells */}
                  <div className="grid grid-cols-7 gap-1">
                    {calendarCells.map((cell, idx) => {
                      const dayEvents = eventsByDate.get(cell.dateStr) ?? [];
                      const isSelected = cell.dateStr === selectedDate;
                      const isSunday = idx % 7 === 6;
                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => handleSelectDay(cell.dateStr)}
                          className={`min-h-[76px] sm:min-h-[92px] rounded-lg border p-1.5 text-left align-top flex flex-col gap-1 transition-colors ${
                            isSelected
                              ? 'border-[#546E7A] bg-[#ECEFF1]/80 ring-1 ring-[#546E7A]'
                              : cell.inCurrentMonth
                                ? isSunday
                                  ? 'border-[#ECEFF1] bg-[#FFF8F8] hover:border-[#90A4AE]'
                                  : 'border-[#ECEFF1] bg-white hover:border-[#90A4AE]'
                                : 'border-transparent bg-[#F5F7FA]/70 opacity-50 hover:opacity-80'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                                cell.isToday
                                  ? 'bg-[#546E7A] text-white'
                                  : isSunday && cell.inCurrentMonth
                                    ? 'text-[#C62828]'
                                    : cell.inCurrentMonth
                                      ? 'text-[#263238]'
                                      : 'text-[#90A4AE]'
                              }`}
                            >
                              {cell.dayNumber}
                            </span>
                            {dayEvents.length > 0 && (
                              <span className="text-[10px] font-semibold text-[#546E7A] tabular-nums">
                                {dayEvents.length}
                              </span>
                            )}
                          </div>
                          <div className="space-y-0.5 overflow-hidden">
                            {dayEvents.slice(0, 2).map((ev) => (
                              <p
                                key={ev.id}
                                title={`${ev.time} ${ev.title}`}
                                className={`truncate rounded border px-1 py-0.5 text-[10px] leading-tight font-medium ${CATEGORY_COLORS[ev.category]}`}
                              >
                                {ev.title}
                              </p>
                            ))}
                            {dayEvents.length > 2 && (
                              <p className="text-[9px] font-medium text-[#546E7A] pl-0.5">
                                +{dayEvents.length - 2} lainnya
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick legend */}
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#ECEFF1]">
                    {CATEGORIES.map((cat) => (
                      <span
                        key={cat}
                        className={`rounded border px-2 py-0.5 text-[10px] font-medium ${CATEGORY_COLORS[cat]}`}
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {sortedEvents.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#CFD8DC] p-10 text-center">
                      <CalendarDays className="mx-auto h-8 w-8 text-[#90A4AE]" />
                      <p className="mt-2 text-sm text-[#546E7A]">Belum ada agenda terjadwal.</p>
                    </div>
                  ) : (
                    sortedEvents.map(renderEventRow)
                  )}
                </div>
              )}
            </div>

            {/* Selected day events */}
            {schoolView === 'grid' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#263238]">
                    Agenda Tanggal {selectedDateLabel}
                  </h3>
                  <span className="text-xs text-[#78909C]">
                    {activeMonthEvents.length} agenda di bulan {activeMonth.label}
                  </span>
                </div>
                {selectedDayEvents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-6 text-center text-xs text-[#78909C]">
                    Tidak ada agenda pada tanggal <strong>{selectedDateLabel}</strong>. Gunakan
                    formulir di samping untuk menambahkan kegiatan.
                  </div>
                ) : (
                  <div className="space-y-2.5">{selectedDayEvents.map(renderEventRow)}</div>
                )}
              </div>
            )}
          </div>

          {/* Right Form Sidebar */}
          <form
            onSubmit={handleAdd}
            className="lg:col-span-4 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-[#263238]">Tambah Agenda</h3>
            <p className="text-[11px] text-[#78909C]">
              Klik tanggal pada kalender untuk memilih tanggal secara otomatis.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Judul Agenda</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="misal: Rapat Evaluasi Wali Kelas"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarEventItem['category'])}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Tanggal</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs text-[#263238]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Waktu</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs text-[#263238]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Lokasi</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Mushalla / Ruang Guru"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Keterangan</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              Simpan Agenda
            </button>

            {activeMonthEvents.length > 0 && (
              <div className="border-t border-[#ECEFF1] pt-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#546E7A]">
                  Ringkasan {activeMonth.label}
                </p>
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {activeMonthEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => handleSelectDay(ev.date)}
                      className="w-full rounded-lg border border-[#ECEFF1] bg-[#F5F7FA] px-2.5 py-1.5 text-left hover:border-[#90A4AE]"
                    >
                      <p className="text-[10px] font-mono font-semibold text-[#546E7A]">
                        {ev.date} · {ev.category}
                      </p>
                      <p className="text-xs font-medium text-[#263238] truncate">{ev.title}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      ) : (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#263238]">Agenda Google Calendar</h3>
              <p className="text-xs text-[#78909C]">
                Menampilkan agenda mendatang dari kalender utama akun Google Anda.
              </p>
            </div>
            <div className="flex gap-2">
              {!accessToken ? (
                <button
                  type="button"
                  onClick={onReconnectGoogle}
                  className="rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
                >
                  Hubungkan Google Calendar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLoadGoogle}
                  disabled={loadingGoogle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingGoogle ? 'animate-spin' : ''}`} />
                  Sinkronkan Agenda
                </button>
              )}
            </div>
          </div>

          {gEvents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#CFD8DC] p-6 text-center text-xs text-[#78909C]">
              Klik &quot;Sinkronkan Agenda&quot; untuk memuat daftar kegiatan dari Google Calendar.
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFF1]">
              {gEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-[#263238]">{ev.summary}</p>
                    <p className="text-xs font-mono text-[#78909C]">
                      {ev.start?.dateTime
                        ? new Date(ev.start.dateTime).toLocaleString('id-ID')
                        : ev.start?.date || '-'}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {ev.htmlLink && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1565C0] hover:underline"
                      >
                        Buka
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteGoogleTarget(ev)}
                      aria-label={`Hapus agenda Google ${ev.summary}`}
                      className="rounded p-1 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteLocalTarget)}
        title="Hapus Agenda Sekolah"
        description={`Hapus agenda "${deleteLocalTarget?.title ?? ''}" dari kalender sekolah?`}
        confirmLabel="Hapus"
        destructive
        onCancel={() => setDeleteLocalTarget(null)}
        onConfirm={async () => {
          if (!deleteLocalTarget) return;
          try {
            await onDeleteEvent(deleteLocalTarget.id);
            onNotify('Agenda berhasil dihapus.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus agenda.', 'error');
          } finally {
            setDeleteLocalTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(syncTarget)}
        title="Tambahkan ke Google Calendar"
        description={`Agenda "${syncTarget?.title ?? ''}" pada ${syncTarget?.date ?? ''} akan dibuat di kalender utama akun Google Anda.`}
        confirmLabel="Tambahkan"
        onCancel={() => setSyncTarget(null)}
        onConfirm={executeSyncToGoogle}
      />

      <ConfirmDialog
        open={Boolean(deleteGoogleTarget)}
        title="Hapus Agenda dari Google Calendar"
        description={`Agenda "${deleteGoogleTarget?.summary ?? ''}" akan dihapus langsung dari Google Calendar Anda.`}
        confirmLabel="Hapus"
        destructive
        onCancel={() => setDeleteGoogleTarget(null)}
        onConfirm={async () => {
          if (!deleteGoogleTarget || !accessToken) return;
          try {
            await deleteGoogleCalendarEvent(accessToken, deleteGoogleTarget.id);
            setGEvents((prev) => prev.filter((x) => x.id !== deleteGoogleTarget.id));
            onNotify('Agenda dihapus dari Google Calendar.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus.', 'error');
          } finally {
            setDeleteGoogleTarget(null);
          }
        }}
      />
    </div>
  );
};
