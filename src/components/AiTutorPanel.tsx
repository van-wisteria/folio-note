import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Loader2, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { WorkspaceDoc } from '../types/workspace';
import {
  clearLioHistory,
  loadLioHistory,
  saveLioHistory,
  type LioMessage,
} from '../lib/lioStorage';

interface AiTutorPanelProps {
  doc: WorkspaceDoc;
  bookContext: string;
  cardCount: number;
  onClose: () => void;
  onGenerateFlashcards: (cards: { front: string; back: string }[]) => void;
}

const QUICK_PROMPTS = [
  'Ringkas poin terpenting buku ini',
  'Jelasin bagian tersulit pakai analogi santai',
  'Kasih 3 soal latihan pemahaman',
  'Apa istilah kunci yang wajib kuhafal?',
];

export const AiTutorPanel: React.FC<AiTutorPanelProps> = ({
  doc,
  bookContext,
  cardCount,
  onClose,
  onGenerateFlashcards,
}) => {
  const [messages, setMessages] = useState<LioMessage[]>(() => loadLioHistory(doc.id));
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatingCards, setGeneratingCards] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(loadLioHistory(doc.id));
    setError(null);
  }, [doc.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const appendMessages = (next: LioMessage[]) => {
    setMessages(next);
    saveLioHistory(doc.id, next);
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
          bookTitle: doc.title,
          bookContext,
          history: historyForApi,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setError(data.error || 'Lio belum sempat menjawab. Coba lagi ya.');
      } else {
        appendMessages([
          ...withUser,
          { role: 'model', text: data.reply, ts: Date.now() },
        ]);
      }
    } catch {
      setError('Koneksi ke Lio lagi terputus. Coba sebentar lagi ya.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFlashcards = async () => {
    if (generatingCards) return;
    setError(null);
    setGeneratingCards(true);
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
        setError(data.error || 'Belum bisa bikin flashcard dari materi ini.');
      } else {
        onGenerateFlashcards(data.cards);
        appendMessages([
          ...messages,
          {
            role: 'model',
            text: `Siap! ${data.cards.length} kartu hafalan baru udah aku masukin ke tab Kartu buku ini dan ke menu Belajar.`,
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

  return (
    <aside className="glass-float w-[336px] sm:w-[368px] max-w-[92vw] shrink-0 rounded-3xl overflow-hidden flex flex-col min-h-0">
      {/* Header */}
      <div className="px-4 py-3.5 border-b glass-divider flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
              Lio
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate flex items-center gap-1">
              <BookOpen className="w-3 h-3 shrink-0" />
              {doc.pages.length} hal · {cardCount} kartu terbaca
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearLioHistory(doc.id);
                setMessages([]);
                setError(null);
              }}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
              title="Bersihkan obrolan"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Tutup Lio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat stream */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-2xl glass-tile space-y-1.5">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                Hai, aku Lio!
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Aku udah baca isi &ldquo;{doc.title}&rdquo;. Mau diringkasin, dibantu paham konsep sulit, atau langsung latihan soal? Obrolan kita tersimpan otomatis di buku ini.
              </p>
            </div>

            <div className="space-y-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl glass-tile text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
              <button
                type="button"
                onClick={handleQuickFlashcards}
                disabled={generatingCards}
                className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-600/12 hover:bg-amber-600/20 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {generatingCards ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{generatingCards ? 'Menyusun kartu...' : 'Buat 5 Flashcard ke Belajar'}</span>
              </button>
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={`${m.ts}-${i}`}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-amber-600 text-white rounded-br-sm'
                    : 'glass-tile text-zinc-800 dark:text-zinc-100 rounded-bl-sm'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex justify-start">
            <div className="glass-tile rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
              <span>Lio lagi mikir...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300 leading-relaxed">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 border-t glass-divider flex items-end gap-2 shrink-0"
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
          placeholder="Ngobrol sama Lio..."
          className="flex-1 px-3.5 py-2 text-xs rounded-2xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 resize-none max-h-24"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="p-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white shrink-0 cursor-pointer transition-colors"
          aria-label="Kirim ke Lio"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};
