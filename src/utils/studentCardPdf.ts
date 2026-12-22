import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { Student } from '../types';

export function getStudentQrPayload(student: Pick<Student, 'nis' | 'nisn' | 'id' | 'name'>): string {
  return JSON.stringify({
    nis: (student.nis || student.nisn || student.id || '0000').trim(),
    id: student.id,
    name: student.name,
  });
}

export async function renderQrCodeDataUrl(
  student: Pick<Student, 'nis' | 'nisn' | 'id' | 'name'>,
  size = 240,
): Promise<string> {
  return QRCode.toDataURL(getStudentQrPayload(student), {
    width: size,
    margin: 1,
    color: { dark: '#263238', light: '#FFFFFF' },
  });
}

async function loadImageAsDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/png;')) return url;
  return new Promise((resolve) => {
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 256;
        canvas.height = img.naturalHeight || 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(url.startsWith('data:image/') ? url : null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(url.startsWith('data:image/') ? url : null);
      }
    };
    img.onerror = () => resolve(url.startsWith('data:image/') ? url : null);
    img.src = url;
  });
}

export interface StudentCardPdfOptions {
  students: Student[];
  schoolName: string;
  schoolSubtitle?: string;
  schoolLogoUrl?: string;
  academicYear?: string;
  filename: string;
}

/**
 * Generates a downloadable multi-page A4 PDF containing 6 (3x2) PORTRAIT ID cards
 * per page with school crest, large crisp scannable QR Code (~42x42 mm), and student identity.
 */
export async function downloadStudentQrCardsPdf({
  students,
  schoolName,
  schoolSubtitle = 'Kartu Absensi QR Siswa',
  schoolLogoUrl,
  academicYear = '',
  filename,
}: StudentCardPdfOptions): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadImageAsDataUrl(schoolLogoUrl);

  // A4: 210 x 297 mm. Layout: 3 cols x 2 rows = 6 portrait cards per page
  const cols = 3;
  const rows = 2;
  const cardW = 58;
  const cardH = 92;
  const gapX = 7;
  const gapY = 12;
  const startX = (210 - (cardW * cols + gapX * (cols - 1))) / 2; // 11 mm
  const startY = (297 - (cardH * rows + gapY * (rows - 1))) / 2; // 50.5 mm
  const perPage = cols * rows;

  for (let idx = 0; idx < students.length; idx++) {
    const student = students[idx];
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
    }
    const localIdx = idx % perPage;
    const col = localIdx % cols;
    const row = Math.floor(localIdx / cols);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    // Outer dashed cut guide
    doc.setDrawColor(176, 190, 197);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.rect(x - 1.2, y - 1.2, cardW + 2.4, cardH + 2.4);
    doc.setLineDashPattern([], 0);

    // Portrait card background & border
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(207, 216, 220);
    doc.setLineWidth(0.45);
    doc.roundedRect(x, y, cardW, cardH, 3, 3, 'FD');

    // Header band
    doc.setFillColor(55, 71, 79);
    doc.roundedRect(x, y, cardW, 17, 3, 3, 'F');
    doc.rect(x, y + 13, cardW, 4, 'F');

    let textStartX = x + 3.5;
    let maxTitleW = cardW - 7;
    if (logoDataUrl) {
      try {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(x + 3.2, y + 3.2, 10, 10, 1.4, 1.4, 'F');
        doc.addImage(logoDataUrl, 'PNG', x + 3.7, y + 3.7, 9, 9);
        textStartX = x + 15;
        maxTitleW = cardW - 18.2;
      } catch {
        // Ignore invalid logo image formats gracefully
      }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    const schoolLines = doc.splitTextToSize(schoolName, maxTitleW) as string[];
    doc.text(schoolLines.slice(0, 2), textStartX, y + (schoolLines.length > 1 ? 6.2 : 8.2));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.4);
    doc.setTextColor(207, 216, 220);
    doc.text(
      academicYear ? `${schoolSubtitle} · TA ${academicYear}` : schoolSubtitle,
      textStartX,
      y + 14.2,
    );

    // Centerpiece: Large Portrait QR Code
    const qrDataUrl = await renderQrCodeDataUrl(student, 360);
    const qrSize = 42;
    const qrX = x + (cardW - qrSize) / 2;
    const qrY = y + 21.5;
    doc.setDrawColor(207, 216, 220);
    doc.setLineWidth(0.35);
    doc.roundedRect(qrX - 1.8, qrY - 1.8, qrSize + 3.6, qrSize + 3.6, 2, 2, 'S');
    doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

    // Student Identity centered below QR Code
    const nameY = qrY + qrSize + 6.5;
    doc.setTextColor(38, 50, 56);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    const nameLines = doc.splitTextToSize(student.name, cardW - 6) as string[];
    doc.text(nameLines.slice(0, 2), x + cardW / 2, nameY, { align: 'center' });

    const classY = nameY + Math.min(2, nameLines.length) * 4.0 + 0.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(84, 110, 122);
    doc.text(student.className || '-', x + cardW / 2, classY, { align: 'center' });

    doc.setFont('courier', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(96, 125, 139);
    doc.text(`NIS: ${student.nis || '-'}`, x + cardW / 2, classY + 4.4, { align: 'center' });
    doc.text(`NISN: ${student.nisn || '-'}`, x + cardW / 2, classY + 7.8, { align: 'center' });

    // Bottom divider & footer
    doc.setDrawColor(236, 239, 241);
    doc.setLineWidth(0.3);
    doc.line(x + 4, y + cardH - 7.5, x + cardW - 4, y + cardH - 7.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(144, 164, 174);
    doc.text('Arahkan QR ke kamera absensi sekolah', x + cardW / 2, y + cardH - 3.6, {
      align: 'center',
    });
  }

  doc.save(filename);
}
