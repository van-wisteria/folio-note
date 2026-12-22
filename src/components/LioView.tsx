import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { StudyDeck, WorkspaceDoc } from '../types/workspace';
import {
  buildBookContext,
  clearLioHistory,
  loadLioHistory,
  saveLioHistory,
  type LioMessage,
} from '../lib/lioStorage';

interface LioViewProps {
  docs: WorkspaceDoc[];
  decks: StudyDeck[];
  initialDocId?: string | null;
  onOpenDoc: (docId: string) => void;
  onAddFlashcardsToBook: (docId: string | null, title: string, cards: { front: string; back: string }[]) => void;
}

const GENERAL_PROMPTS = [
  'Bantu susun jadwal belajar malam ini biar fokus',
  'Jelasin teknik Feynman buat hafalan cepat',
  'Gimana cara meringkas bab tebal dalam 20 menit?',
];

const BOOK_PROMPTS = [
  'Ringkas poin terpenting buku ini dalam 5 poin',
  'Jelasin bagian tersulit pakai analogi santai',
  'Kasih 3 soal latihan pemahaman',
  'Apa istilah kunci yang wajib kuhafal?',
];

export const LioView: React.FC<LioViewProps> = ({
  docs,
  decks,
  initialDocId,
  onOpenDoc,
  onAddFlashcardsToBook,
}) => {
  const activeDocs = useMemo(
    () => docs.filter((d) => !d.deletedAt && !d.lockedPinHash),
    [docs]
  );

  const [selectedScope, setSelectedScope] = useState<string>(initialDocId || 'general');
  const [messages, setMessages] = useState<LioMessage[]>(() =>
    loadLioHistory(initialDocId || 'general')
  );
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatingCards, setGeneratingCards] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const selectedDoc = useMemo(
    () => (selectedScope === 'general' ? null : activeDocs.find((d) => d.id === selectedScope) || null),
    [selectedScope, activeDocs]
  );

  const bookContext = useMemo(
    () => buildBookContext(selectedDoc, decks),
    [selectedDoc, decks]
  );

  useEffect(() => {
    if (initialDocId && activeDocs.some((d) => d.id === initialDocId)) {
      setSelectedScope(initialDocId);
    }
  }, [initialDocId, activeDocs]);

  useEffect(() => {
    setMessages(loadLioHistory(selectedScope));
    setError(null);
  }, [selectedScope]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const appendMessages = (next: LioMessage[]) => {
    setMessages(next);
    saveLioHistory(selectedScope, next);
  };

  const sendMessage = async (textRaw?: string) => {
    const text = (textRaw ?? input).trim();
    if (!text || loading) return;
    setError(null);
    const historyForApi = messages.map((m) => ({ role: m.role, text: m.text }));
    const withUser: LioMessage[] = [...messages, { role: 'user', text, ts: Date.now() }];
    appendMessages(withUser);
    if (!textRaw) setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          bookTitle: selectedDoc?.title || '',
          bookContext,
          history: historyForApi,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setError(data.error || 'Lio belum sempat menjawab. Coba lagi ya.');
      } else {
        appendMessages([...withUser, { role: 'model', text: data.reply, ts: Date.now() }]);
      }
    } catch {
      setError('Koneksi ke Lio lagi terputus. Coba sebentar lagi ya.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    if (!selectedDoc || generatingCards) return;
    setError(null);
    setGeneratingCards(true);
    try {
      const res = await fetch('/api/tutor/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: selectedDoc.title,
          bookContext,
          count: 5,
        }),
      });
      const data = (await res.json()) as {
        cards?: { front: string; back: string }[];
        error?: string;
      };
      if (!res.ok || !data.cards?.length) {
        setError(data.error || 'Belum bisa bikin flashcard dari buku ini.');
      } else {
        onAddFlashcardsToBook(selectedDoc.id, selectedDoc.title, data.cards);
        appendMessages([
          ...messages,
          {
            role: 'model',
            text: `Siap! ${data.cards.length} kartu hafalan baru dari "${selectedDoc.title}" udah aku kirim ke menu Belajar dan tab Kartu buku itu.`,
            ts: Date.now(),
          },
        ]);
      }
    } catch {
      setError('Koneksi ke Lio gagal.');
    } finally {
      setGeneratingCards(false);
    }
  };

  const starterPrompts = selectedDoc ? BOOK_PROMPTS : GENERAL_PROMPTS;

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Top context strip */}
      <div className="shrink-0 px-5 sm:px-8 pt-6 pb-4 border-b glass-divider">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-full bg-amber-500/18 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h1
                  className="text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-50 leading-none"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Lio
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                  {selectedDoc
                    ? `Sedang membaca: ${selectedDoc.title}`
                    : 'Teman belajar santai · Obrolan tersimpan otomatis'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {selectedDoc && (
                <button
                  type="button"
                  onClick={() => onOpenDoc(selectedDoc.id)}
                  className="hidden sm:flex items-center gap-1 px-3 py-1.5 rounded-full glass-tile text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                >
                  <span>Buka buku</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearLioHistory(selectedScope);
                    setMessages([]);
                    setError(null);
                  }}
                  className="p-2 rounded-full text-zinc-400 hover:text-red-500 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  title="Hapus riwayat obrolan ini"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Book selector pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedScope('general')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                selectedScope === 'general'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'glass-tile text-zinc-700 dark:text-zinc-300'
              }`}
            >
              Ngobrol Bebas
            </button>
            {activeDocs.map((d) => {
              const active = selectedScope === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedScope(d.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 max-w-[200px] transition-all cursor-pointer ${
                    active
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'glass-tile text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {d.coverIcon ? (
                    <span className="text-xs leading-none">{d.coverIcon}</span>
                  ) : (
                    <BookOpen className="w-3 h-3 shrink-0 opacity-75" />
                  )}
                  <span className="truncate">{d.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable conversation area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.length === 0 ? (
            <div className="py-6 sm:py-10 space-y-6">
              <div className="text-center max-w-md mx-auto space-y-2">
                <p
                  className="text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  {selectedDoc ? `Mau bahas buku ini?` : 'Hai, aku Lio!'}
                </p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {selectedDoc
                    ? `Aku udah baca catatan, halaman PDF, tugas, dan kartu di "${selectedDoc.title}". Tanya apa aja yang bikin bingung.`
                    : 'Teman belajar santai kamu di FolioNote. Pilih salah satu buku di atas biar aku baca materinya, atau langsung tanya apa aja.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="text-left p-3.5 rounded-2xl glass-tile text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer leading-relaxed"
                  >
                    {prompt}
                  </button>
                ))}
                {selectedDoc && (
                  <button
                    type="button"
                    onClick={handleGenerateFlashcards}
                    disabled={generatingCards}
                    className="sm:col-span-2 flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-amber-500/14 hover:bg-amber-500/22 text-amber-800 dark:text-amber-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {generatingCards ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {generatingCards
                        ? 'Lio lagi menyusun flashcard...'
                        : 'Bikin 5 Flashcard otomatis & kirim ke Belajar'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={`${m.ts}-${i}`}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-amber-600 text-white rounded-br-sm shadow-xs'
                      : 'glass-tile text-zinc-800 dark:text-zinc-100 rounded-bl-sm'
                  }`}
                >
                  {m.role === 'model' && (
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
                      Lio
                    </div>
                  )}
                  {m.text}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="glass-tile rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2 text-xs text-zinc-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                <span>Lio lagi mikir...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 leading-relaxed">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Composer anchored neatly above the floating iOS bottom dock */}
      <div className="shrink-0 px-5 sm:px-8 pt-2 pb-24">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="max-w-3xl mx-auto flex items-end gap-2 p-2 rounded-3xl glass-refractive"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            rows={1}
            placeholder={
              selectedDoc
                ? `Tanya Lio tentang "${selectedDoc.title}"...`
                : 'Tanya atau curhat soal belajarmu ke Lio...'
            }
            className="flex-1 bg-transparent px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none resize-none max-h-28"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="w-10 h-10 rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            aria-label="Kirim ke Lio"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
