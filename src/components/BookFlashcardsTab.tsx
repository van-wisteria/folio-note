import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  GraduationCap,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Flashcard, StudyDeck, WorkspaceDoc } from '../types/workspace';

interface BookFlashcardsTabProps {
  doc: WorkspaceDoc;
  deck: StudyDeck | null;
  bookContext: string;
  onAddCards: (cards: { front: string; back: string }[]) => void;
  onRateCard: (cardId: string, status: Flashcard['status']) => void;
  onDeleteCard: (cardId: string) => void;
  onExtractFromNote: () => void;
}

export const BookFlashcardsTab: React.FC<BookFlashcardsTabProps> = ({
  doc,
  deck,
  bookContext,
  onAddCards,
  onRateCard,
  onDeleteCard,
  onExtractFromNote,
}) => {
  const cards = deck?.cards || [];
  const [studying, setStudying] = useState(false);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const masteredCount = cards.filter((c) => c.status === 'mastered').length;
  const pct = cards.length > 0 ? Math.round((masteredCount / cards.length) * 100) : 0;

  const submitManualCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    onAddCards([{ front: front.trim(), back: back.trim() }]);
    setFront('');
    setBack('');
  };

  const handleGenerateAiCards = async () => {
    if (!bookContext.trim()) {
      setAiError('Isi dulu tab Catatan atau tambahkan halaman PDF agar AI punya materi.');
      return;
    }
    setAiError(null);
    setGeneratingAi(true);
    try {
      const res = await fetch('/api/tutor/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: doc.title,
          bookContext,
          count: 5,
        }),
      });
      const data = (await res.json()) as {
        cards?: { front: string; back: string }[];
        error?: string;
      };
      if (!res.ok || !data.cards?.length) {
        setAiError(data.error || 'Belum berhasil membuat flashcard dari AI.');
      } else {
        onAddCards(data.cards);
      }
    } catch {
      setAiError('Koneksi ke server Tutor AI gagal. Coba beberapa saat lagi.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleRate = (status: Flashcard['status']) => {
    const current = cards[idx];
    if (!current) return;
    onRateCard(current.id, status);
    setFlipped(false);
    if (idx < cards.length - 1) setIdx((n) => n + 1);
    else {
      setStudying(false);
      setIdx(0);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto h-full px-5 sm:px-8 lg:px-12 py-8 pb-24">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header summary */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
              Kartu Hafalan — {doc.title}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              {cards.length} kartu · {masteredCount} dikuasai ({pct}%) · Tersinkron ke menu Belajar
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateAiCards}
              disabled={generatingAi}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {generatingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{generatingAi ? 'Membuat...' : 'Buat dengan AI'}</span>
            </button>
            <button
              type="button"
              onClick={onExtractFromNote}
              className="px-3.5 py-2 rounded-xl glass-tile text-xs font-medium text-zinc-800 dark:text-zinc-100 cursor-pointer"
            >
              Ambil dari Judul
            </button>
            {cards.length > 0 && !studying && (
              <button
                type="button"
                onClick={() => {
                  setIdx(0);
                  setFlipped(false);
                  setStudying(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-tile text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Latihan
              </button>
            )}
          </div>
        </div>

        {/* Mastery bar */}
        <div className="h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.09] overflow-hidden">
          <div
            className="h-full rounded-full bg-amber-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {aiError && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300">
            {aiError}
          </div>
        )}

        {studying && cards.length > 0 ? (
          <div className="space-y-5 pt-2">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <button
                type="button"
                onClick={() => setStudying(false)}
                className="flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Kembali ke daftar
              </button>
              <span className="font-mono tabular-nums">
                {idx + 1} / {cards.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="w-full min-h-[260px] rounded-3xl glass p-8 sm:p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-transform hover:scale-[1.005]"
            >
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-3">
                {flipped ? 'Jawaban (klik untuk balik)' : 'Pertanyaan (klik untuk lihat jawaban)'}
              </span>
              <p className="text-lg sm:text-xl font-medium text-zinc-900 dark:text-zinc-50 max-w-lg leading-relaxed whitespace-pre-wrap">
                {flipped ? cards[idx].back : cards[idx].front}
              </p>
            </button>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleRate('learning')}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl glass-tile text-xs font-semibold text-zinc-800 dark:text-zinc-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Ulangi Lagi
              </button>
              <button
                type="button"
                onClick={() => handleRate('mastered')}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Paham
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Add card form */}
            <form
              onSubmit={submitManualCard}
              className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl glass-tile"
            >
              <textarea
                value={front}
                onChange={(e) => setFront(e.target.value)}
                rows={2}
                placeholder="Pertanyaan / istilah..."
                className="px-3.5 py-2 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              <textarea
                value={back}
                onChange={(e) => setBack(e.target.value)}
                rows={2}
                placeholder="Jawaban singkat..."
                className="px-3.5 py-2 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl glass-tile text-xs font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Kartu
                </button>
              </div>
            </form>

            {/* Card list */}
            {cards.length === 0 ? (
              <div className="rounded-3xl glass-tile p-10 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  Belum ada kartu hafalan di buku ini.
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Klik &ldquo;Buat dengan AI&rdquo; untuk menyusun kartu otomatis dari isi catatan & PDF, atau tambahkan manual di atas.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {cards.map((card, i) => (
                  <div
                    key={card.id}
                    className="group p-4 rounded-2xl glass-tile flex items-start justify-between gap-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                      <div>
                        <span className="text-[10px] font-medium text-zinc-400 tabular-nums">
                          #{i + 1} DEPAN
                        </span>
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {card.front}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-medium text-zinc-400">
                          BELAKANG ·{' '}
                          {card.status === 'mastered'
                            ? 'Sudah Paham'
                            : card.status === 'learning'
                              ? 'Diproses'
                              : 'Baru'}
                        </span>
                        <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-0.5">
                          {card.back}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.id)}
                      className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 p-1.5 text-zinc-400 hover:text-red-500 cursor-pointer"
                      title="Hapus kartu"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
