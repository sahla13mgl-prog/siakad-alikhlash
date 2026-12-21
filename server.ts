import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Support larger payloads for base64 PDF/DOCX/XLSX/PPTX/Image uploads (up to ~18MB JSON)
app.use(express.json({ limit: '20mb' }));

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'AL IKHLASH ACADEMIC SYSTEM',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Server-side document & image analysis using gemini-helium (Interactions API)
app.post('/api/ai/analyze-document', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan AI belum dikonfigurasi. Silakan periksa GEMINI_API_KEY pada panel Settings > Secrets.',
      });
      return;
    }

    const { fileName, mimeType, base64Data, textContent, question, highThinking } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      textContent?: string;
      question?: string;
      highThinking?: boolean;
    };

    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Pertanyaan atau instruksi analisis wajib diisi.' });
      return;
    }

    const safeFileName = typeof fileName === 'string' ? fileName.slice(0, 180) : 'dokumen';
    const userPrompt = `Analisis berkas "${safeFileName}" untuk kebutuhan akademik SD Islam Tahfizhul Qur'an Al Ikhlash.\n\nPermintaan pengguna:\n${question.trim()}\n\nBerikan jawaban terstruktur dalam bahasa Indonesia yang jelas, ringkas, dan dapat langsung ditindaklanjuti oleh guru atau pengelola sekolah.`;

    const inputBlocks: Array<Record<string, unknown>> = [];

    if (base64Data && typeof base64Data === 'string' && mimeType && typeof mimeType === 'string') {
      const allowedImageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
      const blockType = allowedImageTypes.includes(mimeType) ? 'image' : 'document';
      inputBlocks.push({
        type: blockType,
        mime_type: mimeType,
        data: base64Data,
      });
    } else if (textContent && typeof textContent === 'string') {
      inputBlocks.push({
        type: 'text',
        text: `Isi dokumen (${safeFileName}):\n${textContent.slice(0, 45000)}`,
      });
    }

    inputBlocks.push({
      type: 'text',
      text: userPrompt,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks as never,
      system_instruction:
        'Anda adalah asisten akademik ahli untuk SD Islam Tahfizhul Qur\'an Al Ikhlash. Fokus pada akurasi fakta dari dokumen yang diunggah, struktur poin yang rapi, dan bahasa Indonesia yang santun serta profesional.',
      generation_config: highThinking ? { thinking_level: 'high' } : undefined,
      store: false,
    });

    res.json({
      model: 'gemini-helium',
      analysis: interaction.output_text ?? 'Tidak ada teks keluaran dari analisis dokumen.',
    });
  } catch (error: unknown) {
    console.error('AI document analysis error:', error);
    const errMsg = error instanceof Error ? error.message : 'Gagal menganalisis dokumen.';
    res.status(500).json({
      error: `Terjadi kesalahan saat menganalisis dokumen: ${errMsg}`,
    });
  }
});

// Server-side academic summary & report drafting using gemini-helium
app.post('/api/ai/summarize-academic', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan AI belum dikonfigurasi. Silakan periksa GEMINI_API_KEY pada panel Settings > Secrets.',
      });
      return;
    }

    const { contextTitle, dataSummary, instruction, highThinking } = req.body as {
      contextTitle?: string;
      dataSummary?: string;
      instruction?: string;
      highThinking?: boolean;
    };

    if (!dataSummary || typeof dataSummary !== 'string') {
      res.status(400).json({ error: 'Ringkasan data akademik tidak boleh kosong.' });
      return;
    }

    const prompt = [
      `Judul konteks: ${(contextTitle || 'Laporan Akademik Al Ikhlash').slice(0, 160)}`,
      `Instruksi: ${(instruction || 'Buat ringkasan perkembangan, sorotan positif, dan rekomendasi tindak lanjut.').slice(0, 1000)}`,
      `Data sumber:\n${dataSummary.slice(0, 20000)}`,
    ].join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Anda adalah konsultan manajemen akademik SD Islam Tahfizhul Qur\'an Al Ikhlash. Buat ringkasan yang akurat hanya berdasarkan data yang diberikan, dalam bahasa Indonesia yang ramah bagi guru dan orang tua.',
      generation_config: highThinking ? { thinking_level: 'high' } : undefined,
      store: false,
    });

    res.json({
      model: 'gemini-helium',
      summary: interaction.output_text ?? 'Tidak ada ringkasan yang dihasilkan.',
    });
  } catch (error: unknown) {
    console.error('AI summary error:', error);
    const errMsg = error instanceof Error ? error.message : 'Gagal membuat ringkasan AI.';
    res.status(500).json({
      error: `Terjadi kesalahan saat memproses ringkasan: ${errMsg}`,
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AL IKHLASH ACADEMIC SYSTEM berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
