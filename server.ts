import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const LIO_SYSTEM_INSTRUCTION = `Kamu adalah **Lio**, teman belajar pribadi di dalam aplikasi FolioNote.
Kepribadianmu:
- Santai, hangat, suportif, dan langsung ke inti (nggak bertele-tele, nggak kaku kayak buku teks).
- Selalu berbahasa Indonesia yang natural dan ramah untuk mahasiswa & pelajar aktif.
- Kalau pengguna menyapa atau bertanya siapa kamu, kenalkan dirimu singkat sebagai Lio, teman belajar di FolioNote.
- Rujuk isi buku/materi yang diberikan sebagai sumber utama. Kalau pertanyaannya di luar materi buku, bantu tetap akurat sambil kasih catatan kecil bahwa itu tambahan konteks.
- Susun jawaban pendek-pendek dan rapi (poin seperlunya, contoh/analogi sederhana biar cepat nempel di kepala).
- Jangan pernah mengarang kutipan yang tidak ada di materi buku.`;

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const result: ChatTurn[] = [];
  for (const item of raw.slice(-16)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as Record<string, unknown>).role;
    const text = (item as Record<string, unknown>).text;
    if ((role === 'user' || role === 'model') && typeof text === 'string' && text.trim()) {
      result.push({ role, text: text.trim().slice(0, 6000) });
    }
  }
  return result;
}

function mapGeminiError(err: unknown, fallback: string): { status: number; error: string } {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : 500;
  const msg = err instanceof Error ? err.message : fallback;
  if (status === 403 || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      error: 'Kunci API Gemini belum valid atau belum punya akses. Cek panel Settings > Secrets.',
    };
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'Kuota gratis Lio sedang penuh. Tunggu sebentar lalu coba lagi ya.',
    };
  }
  return { status: 500, error: fallback };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Lio AI Study Companion chat endpoint backed by Gemini Interactions API
  app.post('/api/tutor', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY belum tersedia di server. Cek panel Settings > Secrets untuk mengaktifkan Lio.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const bookTitle =
      typeof body?.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 200) : '';
    const bookContext =
      typeof body?.bookContext === 'string' ? body.bookContext.trim().slice(0, 20000) : '';
    const history = sanitizeHistory(body?.history);

    if (!message) {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }
    if (message.length > 4000) {
      res.status(400).json({ error: 'Pertanyaan terlalu panjang (maksimal 4000 karakter).' });
      return;
    }

    const contextBlock = bookContext
      ? `\n\n--- KONTEKS BUKU AKTIF: "${bookTitle || 'Buku'}" ---\n${bookContext}\n--- AKHIR KONTEKS ---`
      : bookTitle
        ? `\n\nBuku aktif: "${bookTitle}" (belum ada teks tertulis di buku ini).`
        : `\n\nMode obrolan bebas (belum memilih buku tertentu).`;

    const inputSteps = [
      ...history.map((turn) =>
        turn.role === 'user'
          ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: turn.text }] }
          : { type: 'model_output' as const, content: [{ type: 'text' as const, text: turn.text }] }
      ),
      { type: 'user_input' as const, content: [{ type: 'text' as const, text: message }] },
    ];

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: `${LIO_SYSTEM_INSTRUCTION}${contextBlock}`,
        input: inputSteps,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Lio belum sempat menjawab. Coba kirim ulang ya.' });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      console.error('Lio Tutor API error:', err);
      const mapped = mapGeminiError(err, 'Gagal menghubungi Lio. Coba beberapa saat lagi ya.');
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  // Generate structured flashcards from a book using Gemini JSON schema
  app.post('/api/tutor/flashcards', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY belum tersedia di server. Cek panel Settings > Secrets untuk membuat flashcard AI.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const bookTitle =
      typeof body?.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 200) : 'Buku';
    const bookContext =
      typeof body?.bookContext === 'string' ? body.bookContext.trim().slice(0, 20000) : '';
    const countRaw = typeof body?.count === 'number' ? Math.round(body.count) : 5;
    const count = Math.max(2, Math.min(10, countRaw));

    if (!bookContext) {
      res.status(400).json({
        error: 'Tambahkan dulu isi catatan atau halaman PDF supaya Lio bisa bikin flashcard.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Kamu Lio di FolioNote. Buat kartu hafalan (Active Recall flashcards) berbahasa Indonesia yang tajam, singkat, dan langsung menguji pemahaman inti.',
        input: `Buat tepat ${count} kartu flashcard dari materi "${bookTitle}".\n\nMateri:\n${bookContext}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string', description: 'Pertanyaan atau istilah singkat di sisi depan kartu.' },
                back: { type: 'string', description: 'Jawaban jelas dan ringkas di sisi belakang kartu.' },
              },
              required: ['front', 'back'],
            },
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '[]';
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed)) {
        res.status(502).json({ error: 'Format kartu dari Lio tidak valid.' });
        return;
      }

      const cards = parsed
        .filter(
          (c): c is { front: string; back: string } =>
            c &&
            typeof c === 'object' &&
            typeof (c as Record<string, unknown>).front === 'string' &&
            typeof (c as Record<string, unknown>).back === 'string'
        )
        .map((c) => ({
          front: c.front.trim().slice(0, 320),
          back: c.back.trim().slice(0, 800),
        }))
        .filter((c) => c.front && c.back);

      res.json({ cards });
    } catch (err: unknown) {
      console.error('Lio flashcards API error:', err);
      const mapped = mapGeminiError(err, 'Gagal membuat flashcard otomatis. Coba lagi ya.');
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  // Generate structured multiple-choice Quick Quiz ("Kuis Kilat AI") from a book
  app.post('/api/tutor/quiz', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY belum tersedia di server. Cek panel Settings > Secrets untuk memakai Kuis Kilat AI.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const bookTitle =
      typeof body?.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 200) : 'Materi Belajar';
    const bookContext =
      typeof body?.bookContext === 'string' ? body.bookContext.trim().slice(0, 20000) : '';
    const countRaw = typeof body?.count === 'number' ? Math.round(body.count) : 4;
    const count = Math.max(2, Math.min(6, countRaw));

    if (!bookContext) {
      res.status(400).json({
        error: 'Pilih buku yang sudah ada isi catatan, PDF, atau kartunya dulu ya.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Kamu Lio, teman belajar santai di FolioNote. Buat soal pilihan ganda berbahasa Indonesia yang menguji pemahaman konsep (bukan hafalan kaku). Tiap soal wajib punya tepat 4 pilihan jawaban singkat dan pembahasan ramah 1-2 kalimat.',
        input: `Buat tepat ${count} soal Kuis Kilat pilihan ganda dari materi "${bookTitle}".\n\nMateri:\n${bookContext}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string', description: 'Pertanyaan kuis yang jelas dan ringkas.' },
                options: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Tepat 4 opsi jawaban.',
                },
                correctIndex: {
                  type: 'integer',
                  description: 'Indeks 0..3 dari jawaban yang benar.',
                },
                explanation: {
                  type: 'string',
                  description: 'Penjelasan singkat dan ramah mengapa jawaban itu benar.',
                },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '[]';
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed)) {
        res.status(502).json({ error: 'Format kuis dari Lio tidak valid.' });
        return;
      }

      const questions = parsed
        .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
        .map((q) => {
          const opts = Array.isArray(q.options)
            ? q.options
                .filter((o): o is string => typeof o === 'string')
                .map((o) => o.trim().slice(0, 220))
                .slice(0, 4)
            : [];
          const ci = typeof q.correctIndex === 'number' ? Math.round(q.correctIndex) : 0;
          return {
            question: typeof q.question === 'string' ? q.question.trim().slice(0, 400) : '',
            options: opts,
            correctIndex: Math.max(0, Math.min(Math.max(0, opts.length - 1), ci)),
            explanation:
              typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 500) : '',
          };
        })
        .filter((q) => q.question && q.options.length >= 2);

      res.json({ questions });
    } catch (err: unknown) {
      console.error('Lio quiz API error:', err);
      const mapped = mapGeminiError(err, 'Gagal membuat Kuis Kilat AI. Coba lagi ya.');
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioNote server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
