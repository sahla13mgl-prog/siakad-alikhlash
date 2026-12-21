export interface QuranSurah {
  number: number;
  name: string;
  totalAyat: number;
  juzStart: number;
  juzEnd: number;
}

export const QURAN_SURAHS: QuranSurah[] = [
  { number: 1, name: 'Al-Fatihah', totalAyat: 7, juzStart: 1, juzEnd: 1 },
  { number: 2, name: 'Al-Baqarah', totalAyat: 286, juzStart: 1, juzEnd: 3 },
  { number: 3, name: "Ali 'Imran", totalAyat: 200, juzStart: 3, juzEnd: 4 },
  { number: 4, name: "An-Nisa'", totalAyat: 176, juzStart: 4, juzEnd: 6 },
  { number: 5, name: "Al-Ma'idah", totalAyat: 120, juzStart: 6, juzEnd: 7 },
  { number: 6, name: "Al-An'am", totalAyat: 165, juzStart: 7, juzEnd: 8 },
  { number: 7, name: "Al-A'raf", totalAyat: 206, juzStart: 8, juzEnd: 9 },
  { number: 8, name: 'Al-Anfal', totalAyat: 75, juzStart: 9, juzEnd: 10 },
  { number: 9, name: 'At-Taubah', totalAyat: 129, juzStart: 10, juzEnd: 11 },
  { number: 10, name: 'Yunus', totalAyat: 109, juzStart: 11, juzEnd: 11 },
  { number: 11, name: 'Hud', totalAyat: 123, juzStart: 11, juzEnd: 12 },
  { number: 12, name: 'Yusuf', totalAyat: 111, juzStart: 12, juzEnd: 13 },
  { number: 13, name: "Ar-Ra'd", totalAyat: 43, juzStart: 13, juzEnd: 13 },
  { number: 14, name: 'Ibrahim', totalAyat: 52, juzStart: 13, juzEnd: 13 },
  { number: 15, name: 'Al-Hijr', totalAyat: 99, juzStart: 14, juzEnd: 14 },
  { number: 16, name: 'An-Nahl', totalAyat: 128, juzStart: 14, juzEnd: 14 },
  { number: 17, name: "Al-Isra'", totalAyat: 111, juzStart: 15, juzEnd: 15 },
  { number: 18, name: 'Al-Kahf', totalAyat: 110, juzStart: 15, juzEnd: 16 },
  { number: 19, name: 'Maryam', totalAyat: 98, juzStart: 16, juzEnd: 16 },
  { number: 20, name: 'Taha', totalAyat: 135, juzStart: 16, juzEnd: 16 },
  { number: 21, name: "Al-Anbiya'", totalAyat: 112, juzStart: 17, juzEnd: 17 },
  { number: 22, name: 'Al-Hajj', totalAyat: 78, juzStart: 17, juzEnd: 17 },
  { number: 23, name: "Al-Mu'minun", totalAyat: 118, juzStart: 18, juzEnd: 18 },
  { number: 24, name: 'An-Nur', totalAyat: 64, juzStart: 18, juzEnd: 18 },
  { number: 25, name: 'Al-Furqan', totalAyat: 77, juzStart: 18, juzEnd: 19 },
  { number: 26, name: "Asy-Syu'ara'", totalAyat: 227, juzStart: 19, juzEnd: 19 },
  { number: 27, name: 'An-Naml', totalAyat: 93, juzStart: 19, juzEnd: 20 },
  { number: 28, name: 'Al-Qasas', totalAyat: 88, juzStart: 20, juzEnd: 20 },
  { number: 29, name: "Al-'Ankabut", totalAyat: 69, juzStart: 20, juzEnd: 21 },
  { number: 30, name: 'Ar-Rum', totalAyat: 60, juzStart: 21, juzEnd: 21 },
  { number: 31, name: 'Luqman', totalAyat: 34, juzStart: 21, juzEnd: 21 },
  { number: 32, name: 'As-Sajdah', totalAyat: 30, juzStart: 21, juzEnd: 21 },
  { number: 33, name: 'Al-Ahzab', totalAyat: 73, juzStart: 21, juzEnd: 22 },
  { number: 34, name: "Saba'", totalAyat: 54, juzStart: 22, juzEnd: 22 },
  { number: 35, name: 'Fatir', totalAyat: 45, juzStart: 22, juzEnd: 22 },
  { number: 36, name: 'Yasin', totalAyat: 83, juzStart: 22, juzEnd: 23 },
  { number: 37, name: 'As-Saffat', totalAyat: 182, juzStart: 23, juzEnd: 23 },
  { number: 38, name: 'Sad', totalAyat: 88, juzStart: 23, juzEnd: 23 },
  { number: 39, name: 'Az-Zumar', totalAyat: 75, juzStart: 23, juzEnd: 24 },
  { number: 40, name: 'Ghafir', totalAyat: 85, juzStart: 24, juzEnd: 24 },
  { number: 41, name: 'Fussilat', totalAyat: 54, juzStart: 24, juzEnd: 25 },
  { number: 42, name: 'Asy-Syura', totalAyat: 53, juzStart: 25, juzEnd: 25 },
  { number: 43, name: 'Az-Zukhruf', totalAyat: 89, juzStart: 25, juzEnd: 25 },
  { number: 44, name: 'Ad-Dukhan', totalAyat: 59, juzStart: 25, juzEnd: 25 },
  { number: 45, name: 'Al-Jasiyah', totalAyat: 37, juzStart: 25, juzEnd: 25 },
  { number: 46, name: 'Al-Ahqaf', totalAyat: 35, juzStart: 26, juzEnd: 26 },
  { number: 47, name: 'Muhammad', totalAyat: 38, juzStart: 26, juzEnd: 26 },
  { number: 48, name: 'Al-Fath', totalAyat: 29, juzStart: 26, juzEnd: 26 },
  { number: 49, name: 'Al-Hujurat', totalAyat: 18, juzStart: 26, juzEnd: 26 },
  { number: 50, name: 'Qaf', totalAyat: 45, juzStart: 26, juzEnd: 26 },
  { number: 51, name: 'Az-Zariyat', totalAyat: 60, juzStart: 26, juzEnd: 27 },
  { number: 52, name: 'At-Tur', totalAyat: 49, juzStart: 27, juzEnd: 27 },
  { number: 53, name: 'An-Najm', totalAyat: 62, juzStart: 27, juzEnd: 27 },
  { number: 54, name: 'Al-Qamar', totalAyat: 55, juzStart: 27, juzEnd: 27 },
  { number: 55, name: 'Ar-Rahman', totalAyat: 78, juzStart: 27, juzEnd: 27 },
  { number: 56, name: "Al-Waqi'ah", totalAyat: 96, juzStart: 27, juzEnd: 27 },
  { number: 57, name: 'Al-Hadid', totalAyat: 29, juzStart: 27, juzEnd: 27 },
  { number: 58, name: 'Al-Mujadilah', totalAyat: 22, juzStart: 28, juzEnd: 28 },
  { number: 59, name: 'Al-Hasyr', totalAyat: 24, juzStart: 28, juzEnd: 28 },
  { number: 60, name: 'Al-Mumtahanah', totalAyat: 13, juzStart: 28, juzEnd: 28 },
  { number: 61, name: 'As-Saff', totalAyat: 14, juzStart: 28, juzEnd: 28 },
  { number: 62, name: "Al-Jumu'ah", totalAyat: 11, juzStart: 28, juzEnd: 28 },
  { number: 63, name: 'Al-Munafiqun', totalAyat: 11, juzStart: 28, juzEnd: 28 },
  { number: 64, name: 'At-Tagabun', totalAyat: 18, juzStart: 28, juzEnd: 28 },
  { number: 65, name: 'At-Talaq', totalAyat: 12, juzStart: 28, juzEnd: 28 },
  { number: 66, name: 'At-Tahrim', totalAyat: 12, juzStart: 28, juzEnd: 28 },
  { number: 67, name: 'Al-Mulk', totalAyat: 30, juzStart: 29, juzEnd: 29 },
  { number: 68, name: 'Al-Qalam', totalAyat: 52, juzStart: 29, juzEnd: 29 },
  { number: 69, name: 'Al-Haqqah', totalAyat: 52, juzStart: 29, juzEnd: 29 },
  { number: 70, name: "Al-Ma'arij", totalAyat: 44, juzStart: 29, juzEnd: 29 },
  { number: 71, name: 'Nuh', totalAyat: 28, juzStart: 29, juzEnd: 29 },
  { number: 72, name: 'Al-Jinn', totalAyat: 28, juzStart: 29, juzEnd: 29 },
  { number: 73, name: 'Al-Muzzammil', totalAyat: 20, juzStart: 29, juzEnd: 29 },
  { number: 74, name: 'Al-Muddassir', totalAyat: 56, juzStart: 29, juzEnd: 29 },
  { number: 75, name: 'Al-Qiyamah', totalAyat: 40, juzStart: 29, juzEnd: 29 },
  { number: 76, name: 'Al-Insan', totalAyat: 31, juzStart: 29, juzEnd: 29 },
  { number: 77, name: 'Al-Mursalat', totalAyat: 50, juzStart: 29, juzEnd: 29 },
  { number: 78, name: 'An-Naba', totalAyat: 40, juzStart: 30, juzEnd: 30 },
  { number: 79, name: "An-Nazi'at", totalAyat: 46, juzStart: 30, juzEnd: 30 },
  { number: 80, name: "'Abasa", totalAyat: 42, juzStart: 30, juzEnd: 30 },
  { number: 81, name: 'At-Takwir', totalAyat: 29, juzStart: 30, juzEnd: 30 },
  { number: 82, name: 'Al-Infitar', totalAyat: 19, juzStart: 30, juzEnd: 30 },
  { number: 83, name: 'Al-Mutaffifin', totalAyat: 36, juzStart: 30, juzEnd: 30 },
  { number: 84, name: 'Al-Insyiqaq', totalAyat: 25, juzStart: 30, juzEnd: 30 },
  { number: 85, name: 'Al-Buruj', totalAyat: 22, juzStart: 30, juzEnd: 30 },
  { number: 86, name: 'At-Tariq', totalAyat: 17, juzStart: 30, juzEnd: 30 },
  { number: 87, name: "Al-A'la", totalAyat: 19, juzStart: 30, juzEnd: 30 },
  { number: 88, name: 'Al-Gasyiyah', totalAyat: 26, juzStart: 30, juzEnd: 30 },
  { number: 89, name: 'Al-Fajr', totalAyat: 30, juzStart: 30, juzEnd: 30 },
  { number: 90, name: 'Al-Balad', totalAyat: 20, juzStart: 30, juzEnd: 30 },
  { number: 91, name: 'Asy-Syams', totalAyat: 15, juzStart: 30, juzEnd: 30 },
  { number: 92, name: 'Al-Lail', totalAyat: 21, juzStart: 30, juzEnd: 30 },
  { number: 93, name: 'Ad-Duha', totalAyat: 11, juzStart: 30, juzEnd: 30 },
  { number: 94, name: 'Asy-Syarh', totalAyat: 8, juzStart: 30, juzEnd: 30 },
  { number: 95, name: 'At-Tin', totalAyat: 8, juzStart: 30, juzEnd: 30 },
  { number: 96, name: "Al-'Alaq", totalAyat: 19, juzStart: 30, juzEnd: 30 },
  { number: 97, name: 'Al-Qadr', totalAyat: 5, juzStart: 30, juzEnd: 30 },
  { number: 98, name: 'Al-Bayyinah', totalAyat: 8, juzStart: 30, juzEnd: 30 },
  { number: 99, name: 'Az-Zalzalah', totalAyat: 8, juzStart: 30, juzEnd: 30 },
  { number: 100, name: "Al-'Adiyat", totalAyat: 11, juzStart: 30, juzEnd: 30 },
  { number: 101, name: "Al-Qari'ah", totalAyat: 11, juzStart: 30, juzEnd: 30 },
  { number: 102, name: 'At-Takasur', totalAyat: 8, juzStart: 30, juzEnd: 30 },
  { number: 103, name: "Al-'Asr", totalAyat: 3, juzStart: 30, juzEnd: 30 },
  { number: 104, name: 'Al-Humazah', totalAyat: 9, juzStart: 30, juzEnd: 30 },
  { number: 105, name: 'Al-Fil', totalAyat: 5, juzStart: 30, juzEnd: 30 },
  { number: 106, name: 'Quraisy', totalAyat: 4, juzStart: 30, juzEnd: 30 },
  { number: 107, name: "Al-Ma'un", totalAyat: 7, juzStart: 30, juzEnd: 30 },
  { number: 108, name: 'Al-Kausar', totalAyat: 3, juzStart: 30, juzEnd: 30 },
  { number: 109, name: 'Al-Kafirun', totalAyat: 6, juzStart: 30, juzEnd: 30 },
  { number: 110, name: 'An-Nasr', totalAyat: 3, juzStart: 30, juzEnd: 30 },
  { number: 111, name: 'Al-Lahab', totalAyat: 5, juzStart: 30, juzEnd: 30 },
  { number: 112, name: 'Al-Ikhlas', totalAyat: 4, juzStart: 30, juzEnd: 30 },
  { number: 113, name: 'Al-Falaq', totalAyat: 5, juzStart: 30, juzEnd: 30 },
  { number: 114, name: 'An-Nas', totalAyat: 6, juzStart: 30, juzEnd: 30 },
];

export function formatSurahJuzLabel(surah: QuranSurah): string {
  return surah.juzStart === surah.juzEnd
    ? `Juz ${surah.juzStart}`
    : `Juz ${surah.juzStart}–${surah.juzEnd}`;
}

export function normalizeSurahText(text: string): string {
  return text.toLowerCase().replace(/['`’\s-]/g, '');
}

export function searchQuranSurahs(query: string): QuranSurah[] {
  const q = query.trim().toLowerCase();
  if (!q) return QURAN_SURAHS;
  const normQ = normalizeSurahText(q);
  const juzMatch = q.match(/^juz\s*(\d{1,2})$/);
  if (juzMatch) {
    const juzNum = Number(juzMatch[1]);
    return QURAN_SURAHS.filter((s) => juzNum >= s.juzStart && juzNum <= s.juzEnd);
  }
  return QURAN_SURAHS.filter((s) => {
    if (String(s.number) === q || `${s.number}.` === q) return true;
    if (normalizeSurahText(s.name).includes(normQ)) return true;
    if (s.name.toLowerCase().includes(q)) return true;
    if (formatSurahJuzLabel(s).toLowerCase().includes(q)) return true;
    return false;
  });
}

export function getSurahByName(name: string): QuranSurah | undefined {
  const norm = normalizeSurahText(name);
  if (!norm) return undefined;
  return QURAN_SURAHS.find((s) => normalizeSurahText(s.name) === norm);
}

export function formatTahfizSurahRange(rec: {
  surah: string;
  surahEnd?: string;
  ayatStart: number;
  ayatEnd: number;
  activityType?: string;
}): string {
  const startSurah = (rec.surah || '').trim();
  const endSurah = (rec.surahEnd || '').trim();
  if (
    rec.activityType === 'Murajaah' &&
    endSurah &&
    normalizeSurahText(endSurah) !== normalizeSurahText(startSurah)
  ) {
    return `QS. ${startSurah} ayat ${rec.ayatStart} s.d. QS. ${endSurah} ayat ${rec.ayatEnd}`;
  }
  return `QS. ${startSurah} ayat ${rec.ayatStart}–${rec.ayatEnd}`;
}
