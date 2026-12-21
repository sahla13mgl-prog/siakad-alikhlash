import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Eye,
  EyeOff,
  FolderOpen,
  HelpCircle,
  Lock,
  MessageSquare,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { UserRole } from '../types';
import { DEMO_ACCOUNTS } from '../utils/demoAuth';
import schoolCampusHero from '../assets/images/school_campus_hero_1797677319446.jpg';
import schoolCrestLogo from '../assets/images/school_crest_logo_1797677320044.jpg';

interface SignedOutScreenProps {
  onLogin: (username: string, password: string, selectedRole: UserRole) => void;
  isSigningIn: boolean;
  errorNotice: string | null;
  schoolName?: string;
  schoolLogoUrl?: string;
  academicYearLabel?: string;
  demoModeEnabled?: boolean;
}

export const SignedOutScreen: React.FC<SignedOutScreenProps> = ({
  onLogin,
  isSigningIn,
  errorNotice,
  schoolName = "SD Islam Tahfizhul Qur'an Al Ikhlash",
  schoolLogoUrl,
  academicYearLabel = 'Tahun Ajaran 2026/2027 · Semester Ganjil',
  demoModeEnabled = true,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(DEMO_ACCOUNTS[0].id);
  const [username, setUsername] = useState<string>(demoModeEnabled ? DEMO_ACCOUNTS[0].username : '');
  const [password, setPassword] = useState<string>(demoModeEnabled ? DEMO_ACCOUNTS[0].password : '');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [resetEmail, setResetEmail] = useState<string>('');
  const [resetSubmitted, setResetSubmitted] = useState<boolean>(false);

  const effectiveLogo = schoolLogoUrl || schoolCrestLogo;

  const selectedAccount =
    DEMO_ACCOUNTS.find((a) => a.id === selectedAccountId) ?? DEMO_ACCOUNTS[0];

  const isTeacherIntegratedPortal =
    selectedAccount.defaultRole === 'guru_piket' ||
    selectedAccount.defaultRole.startsWith('koordinator_');

  const handleSelectPortal = (accountId: string) => {
    const acc = DEMO_ACCOUNTS.find((a) => a.id === accountId);
    if (!acc) return;
    setSelectedAccountId(acc.id);
    // Guru Piket & Koordinator always require entering the assigned teacher's username & password
    if (acc.defaultRole === 'guru_piket' || acc.defaultRole.startsWith('koordinator_')) {
      setUsername('');
      setPassword('');
      return;
    }
    if (demoModeEnabled) {
      setUsername(acc.username);
      setPassword(acc.password);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin(username, password, selectedAccount.defaultRole);
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col lg:flex-row">
      {/* Left Architectural Visual Panel */}
      <div className="relative lg:w-[50%] bg-[#37474F] text-white overflow-hidden flex flex-col justify-between min-h-[190px] lg:min-h-screen">
        <img
          src={schoolCampusHero}
          alt="Kampus SD Islam Tahfizhul Qur'an Al Ikhlash"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1f292e]/95 via-[#2c3a41]/72 to-[#263238]/50" />

        <div className="relative z-10 p-5 sm:p-10 flex items-center gap-3.5">
          <img
            src={effectiveLogo}
            alt={`Logo ${schoolName}`}
            referrerPolicy="no-referrer"
            className="h-11 w-11 sm:h-12 sm:w-12 rounded-xl object-cover bg-white p-0.5 shadow-sm"
          />
          <div>
            <p className="text-sm font-semibold text-white">{schoolName}</p>
            <p className="text-xs text-[#CFD8DC]">{academicYearLabel}</p>
          </div>
        </div>

        <div className="relative z-10 p-5 sm:p-10 max-w-xl">
          <h1 className="text-2xl sm:text-4xl font-semibold text-white leading-tight [text-wrap:balance]">
            Al Ikhlash Academic System
          </h1>
          <p className="mt-2 sm:mt-3 text-xs sm:text-base text-[#ECEFF1] leading-relaxed">
            Sistem manajemen sekolah dan informasi akademik terpadu untuk pengelolaan Al-Qur'an
            Tahfiz, Metode Ummi, diniyah, akademik umum, absensi QR, serta komunikasi wali murid.
          </p>

          <div className="hidden sm:grid mt-6 grid-cols-2 gap-3 text-xs text-[#ECEFF1] border-t border-white/20 pt-5">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-[#64B5F6] shrink-0" />
              <span>Arsip Dokumen &amp; Drive</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#64B5F6] shrink-0" />
              <span>Kalender Akademik</span>
            </div>
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#64B5F6] shrink-0" />
              <span>Komunikasi Guru &amp; Wali</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#64B5F6] shrink-0" />
              <span>13 Peran Multi-Akses</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Username & Password Login Panel */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-md">
          <div className="mb-4">
            <p className="text-xs font-medium text-[#546E7A]">
              {demoModeEnabled ? 'Portal Terintegrasi · Mode Demo' : 'Portal Terintegrasi'}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-[#263238]">Masuk ke Aplikasi</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#546E7A]">
              Pilih jenis pengguna lalu masuk menggunakan username dan password.
            </p>
          </div>

          {/* Role portal selector */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-[#37474F] mb-1.5">
              Jenis Pengguna
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((item) => {
                const active = selectedAccountId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPortal(item.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#546E7A] bg-[#ECEFF1] text-[#263238]'
                        : 'border-[#CFD8DC] bg-white text-[#546E7A] hover:border-[#90A4AE]'
                    }`}
                  >
                    <p className="text-xs font-semibold truncate">{item.portalLabel}</p>
                    <p className="text-[11px] text-[#78909C] truncate mt-0.5">{item.portalDesc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {errorNotice && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 px-3.5 py-2.5 text-xs text-[#B71C1C]"
            >
              {errorNotice}
            </div>
          )}

          {selectedAccount.defaultRole === 'guru_piket' && (
            <div className="mb-3 rounded-lg border border-[#90CAF9] bg-[#E3F2FD] px-3.5 py-2.5 text-xs text-[#0D47A1]">
              Masuk menggunakan <strong>username &amp; password akun guru</strong> yang terdaftar
              pada <strong>Jadwal Piket</strong> (otomatis terintegrasi dari Data Guru &amp;
              Penugasan).
            </div>
          )}

          {selectedAccount.defaultRole.startsWith('koordinator_') && (
            <div className="mb-3 rounded-lg border border-[#90CAF9] bg-[#E3F2FD] px-3.5 py-2.5 text-xs text-[#0D47A1]">
              Masuk menggunakan <strong>username &amp; password akun guru</strong> yang terdaftar
              pada <strong>Penugasan Koordinator</strong> (otomatis terintegrasi dari Data Guru
              &amp; Penugasan).
            </div>
          )}

          {/* Username & Password Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                Username
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#78909C]" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    selectedAccount.defaultRole === 'guru_piket'
                      ? 'Username akun guru piket (misal: guru / diniyah)'
                      : isTeacherIntegratedPortal
                        ? 'Username akun guru koordinator (misal: koordinator)'
                        : 'misal: admin, guru, diniyah, orangtua'
                  }
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white py-2 pl-9 pr-3 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#78909C]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white py-2 pl-9 pr-10 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-2 rounded p-1 text-[#78909C] hover:bg-[#ECEFF1] hover:text-[#263238]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSigningIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#37474F] disabled:opacity-60"
            >
              <span>{isSigningIn ? 'Memeriksa akses...' : 'Masuk ke Aplikasi'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Demo accounts quick reference */}
          {demoModeEnabled && (
            <div className="mt-4 rounded-lg border border-[#CFD8DC] bg-white p-3 text-xs text-[#546E7A]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <p className="font-semibold text-[#263238]">Akun Demo Aplikasi</p>
                <span className="font-mono text-[11px] text-[#37474F]">Password: 123</span>
              </div>
              <p className="leading-relaxed text-[11px]">
                Klik salah satu kartu <strong>Jenis Pengguna</strong> di atas untuk mengisi otomatis,
                atau ketik username:{' '}
                <span className="font-mono text-[#263238]">
                  admin, guru, diniyah, mapel, koordinator, siswa, kepsek, piket, orangtua
                </span>
                . Akun tambahan dari Admin di <strong>Pengaturan → Manajemen Pengguna</strong> juga
                langsung bisa dipakai login.
              </p>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-[#CFD8DC] pt-3 text-xs">
            <button
              type="button"
              onClick={() => {
                setResetSubmitted(false);
                setResetEmail('');
                setShowHelpModal(true);
              }}
              className="inline-flex items-center gap-1.5 font-medium text-[#546E7A] hover:text-[#263238]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Lupa Akses / Bantuan Login
            </button>
            <span className="inline-flex items-center gap-1 text-[#78909C]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#546E7A]" />
              RBAC Aktif
            </span>
          </div>
        </div>
      </div>

      {/* Password reset / login help modal */}
      {showHelpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 id="help-modal-title" className="text-base font-semibold text-[#263238]">
                Bantuan Login &amp; Permintaan Reset Akses
              </h3>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                aria-label="Tutup bantuan login"
                className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[#546E7A] leading-relaxed">
              {demoModeEnabled ? (
                <>
                  Untuk mode demo, seluruh akun menggunakan password{' '}
                  <span className="font-mono font-semibold text-[#263238]">123</span>. Jika Anda
                  memerlukan reset akun sekolah atau penambahan peran, kirim permintaan verifikasi
                  kepada Administrator.
                </>
              ) : (
                <>
                  Jika Anda lupa password atau memerlukan reset akses akun guru/siswa, kirim
                  permintaan verifikasi kepada Administrator sekolah.
                </>
              )}
            </p>
            {resetSubmitted ? (
              <div className="mt-4 rounded-lg border border-[#66BB6A]/50 bg-[#66BB6A]/10 p-4 text-sm text-[#1B5E20]">
                Permintaan bantuan akses untuk <strong>{resetEmail}</strong> telah dicatat. Silakan
                hubungi Administrator SD Islam Tahfizhul Qur'an Al Ikhlash di{' '}
                <span className="font-mono text-xs">admin@sditalikhlash.sch.id</span>.
              </div>
            ) : (
              <form onSubmit={handleResetSubmit} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="reset-email-input"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Username atau Email Terdaftar
                  </label>
                  <input
                    id="reset-email-input"
                    type="text"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="contoh: guru atau guru@sditalikhlash.sch.id"
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
                >
                  Kirim Permintaan Verifikasi
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
