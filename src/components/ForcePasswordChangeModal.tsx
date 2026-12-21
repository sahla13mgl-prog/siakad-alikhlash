import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { validateNewPassword } from '../utils/academic';

interface ForcePasswordChangeModalProps {
  displayName: string;
  username: string;
  currentPassword?: string;
  onSubmitNewPassword: (newPassword: string) => Promise<void>;
  onLogout: () => void;
}

export const ForcePasswordChangeModal: React.FC<ForcePasswordChangeModalProps> = ({
  displayName,
  username,
  currentPassword,
  onSubmitNewPassword,
  onLogout,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateNewPassword(newPassword, confirmPassword, currentPassword);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSubmitNewPassword(newPassword.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#263238]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-password-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#CFD8DC] bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#546E7A] text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 id="force-password-title" className="text-base font-semibold text-[#263238]">
              Wajib Ubah Password Awal
            </h2>
            <p className="mt-1 text-xs text-[#546E7A] leading-relaxed">
              Halo <strong>{displayName}</strong> (<span className="font-mono">@{username}</span>).
              Demi keamanan akun, silakan buat password baru sebelum menggunakan aplikasi.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 px-3 py-2 text-xs text-[#B71C1C]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="new-pw-input"
              className="block text-xs font-medium text-[#37474F] mb-1"
            >
              Password Baru (min. 6 karakter)
            </label>
            <div className="relative">
              <input
                id="new-pw-input"
                type={showNew ? 'text' : 'password'}
                required
                autoFocus
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Masukkan password baru"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 pr-10 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Sembunyikan password baru' : 'Tampilkan password baru'}
                className="absolute right-2.5 top-2 rounded p-1 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-pw-input"
              className="block text-xs font-medium text-[#37474F] mb-1"
            >
              Ulangi Password Baru
            </label>
            <div className="relative">
              <input
                id="confirm-pw-input"
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang password baru"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 pr-10 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Sembunyikan konfirmasi' : 'Tampilkan konfirmasi'}
                className="absolute right-2.5 top-2 rounded p-1 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-[11px] text-[#546E7A]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#546E7A]" />
            <span>
              Gunakan password yang mudah Anda ingat namun berbeda dari password awal. Administrator
              dapat membantu reset password bila suatu saat lupa.
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] px-3.5 py-2 text-xs font-medium text-[#546E7A] hover:bg-[#F5F7FA]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#37474F] disabled:opacity-60"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Password & Masuk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
