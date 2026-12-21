import React, { useState } from 'react';
import { Contact, Mail, Phone, RefreshCw, Search } from 'lucide-react';
import type { Student, Teacher } from '../types';
import { listGoogleContacts, type GContact } from '../lib/googleWorkspace';

interface ContactsViewProps {
  teachers: Teacher[];
  students: Student[];
  accessToken: string | null;
  onReconnectGoogle: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  teachers,
  students,
  accessToken,
  onReconnectGoogle,
  onNotify,
}) => {
  const [tab, setTab] = useState<'school' | 'google'>('school');
  const [search, setSearch] = useState('');
  const [gContacts, setGContacts] = useState<GContact[]>([]);
  const [loading, setLoading] = useState(false);

  const q = search.trim().toLowerCase();
  const filteredTeachers = teachers.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.position.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q),
  );
  const filteredParents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.fatherName.toLowerCase().includes(q) ||
      s.motherName.toLowerCase().includes(q) ||
      s.parentPhone.toLowerCase().includes(q),
  );

  const handleLoadGoogleContacts = async () => {
    if (!accessToken) {
      onNotify('Hubungkan ulang akun Google untuk membaca Google Contacts.', 'error');
      return;
    }
    setLoading(true);
    try {
      const list = await listGoogleContacts(accessToken);
      setGContacts(list);
      onNotify(`Berhasil memuat ${list.length} kontak dari Google Contacts.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat Google Contacts.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Direktori Kontak
          </h2>
          <p className="text-sm text-[#546E7A]">
            Daftar kontak guru, orang tua/wali murid, serta integrasi baca-saja Google Contacts.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('school')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'school' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Kontak Sekolah
          </button>
          <button
            type="button"
            onClick={() => setTab('google')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'google' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Google Contacts
          </button>
        </div>
      </div>

      {tab === 'school' ? (
        <div className="space-y-5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#78909C]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama guru, siswa, wali, atau email..."
              className="w-full rounded-lg border border-[#CFD8DC] bg-white py-2 pl-9 pr-3 text-sm text-[#263238]"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#263238] mb-3">
                Guru &amp; Tenaga Kependidikan ({filteredTeachers.length})
              </h3>
              {filteredTeachers.length === 0 ? (
                <p className="text-xs text-[#78909C]">Tidak ada data guru yang sesuai.</p>
              ) : (
                <div className="divide-y divide-[#ECEFF1]">
                  {filteredTeachers.map((t) => (
                    <div key={t.id} className="py-3 space-y-1">
                      <p className="text-sm font-medium text-[#263238]">{t.name}</p>
                      <p className="text-xs text-[#78909C]">{t.position}</p>
                      <div className="flex flex-wrap gap-4 text-xs text-[#546E7A] pt-1">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="h-3 w-3" /> {t.phone || '-'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" /> {t.email || '-'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#263238] mb-3">
                Orang Tua / Wali Murid ({filteredParents.length})
              </h3>
              {filteredParents.length === 0 ? (
                <p className="text-xs text-[#78909C]">Tidak ada kontak wali yang sesuai.</p>
              ) : (
                <div className="divide-y divide-[#ECEFF1]">
                  {filteredParents.map((s) => (
                    <div key={s.id} className="py-3 space-y-1">
                      <p className="text-sm font-medium text-[#263238]">
                        Wali dari {s.name}{' '}
                        <span className="text-xs font-normal text-[#78909C]">({s.className})</span>
                      </p>
                      <p className="text-xs text-[#78909C]">
                        Ayah: {s.fatherName || '-'} · Ibu: {s.motherName || '-'}
                      </p>
                      <div className="flex flex-wrap gap-4 text-xs text-[#546E7A] pt-1">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="h-3 w-3" /> {s.parentPhone || '-'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" /> {s.parentEmail || '-'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#263238]">Google Contacts</h3>
              <p className="text-xs text-[#78909C]">
                Akses baca-saja ke kontak Google Workspace Anda.
              </p>
            </div>
            {!accessToken ? (
              <button
                type="button"
                onClick={onReconnectGoogle}
                className="rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
              >
                Hubungkan Google Contacts
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLoadGoogleContacts}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Muat Kontak
              </button>
            )}
          </div>

          {gContacts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CFD8DC] p-8 text-center">
              <Contact className="mx-auto h-8 w-8 text-[#90A4AE]" />
              <p className="mt-2 text-xs text-[#78909C]">
                Klik &quot;Muat Kontak&quot; untuk menampilkan daftar kontak dari akun Google Anda.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#CFD8DC] text-[#546E7A]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Nama</th>
                    <th className="py-2 pr-3 font-semibold">Organisasi</th>
                    <th className="py-2 pr-3 font-semibold">Telepon</th>
                    <th className="py-2 font-semibold">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF1] text-[#263238]">
                  {gContacts.map((c) => (
                    <tr key={c.resourceName}>
                      <td className="py-2.5 pr-3 font-medium">
                        {c.names?.[0]?.displayName || '(Tanpa Nama)'}
                      </td>
                      <td className="py-2.5 pr-3 text-[#546E7A]">
                        {c.organizations?.[0]?.name || '-'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        {c.phoneNumbers?.[0]?.value || '-'}
                      </td>
                      <td className="py-2.5">{c.emailAddresses?.[0]?.value || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
