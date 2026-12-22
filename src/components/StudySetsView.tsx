import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { Flashcard, StudyDeck } from '../types/workspace';
import { FOLDER_COLORS } from '../lib/paperTemplates';

interface StudySetsViewProps {
  decks: StudyDeck[];
  initialDeckId?: string | null;
  onChangeDecks: (updater: (prev: StudyDeck[]) => StudyDeck[]) => void;
}

export const StudySetsView: React.FC<StudySetsViewProps> = ({
  decks,
  initialDeckId,
  onChangeDecks,
}) => {
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(
    initialDeckId || decks[0]?.id || null
  );
  const [studying, setStudying] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');

  React.useEffect(() => {
    if (initialDeckId) {
      setSelectedDeckId(initialDeckId);
      setStudying(false);
      setCardIndex(0);
      setFlipped(false);
    }
  }, [initialDeckId]);

  const activeDeck = decks.find((d) => d.id === selectedDeckId) || decks[0] || null;

  const createDeck = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newDeckTitle.trim();
    if (!title) return;
    const deck: StudyDeck = {
      id: `deck-${Date.now()}`,
      title,
      color: FOLDER_COLORS[decks.length % FOLDER_COLORS.length],
      cards: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    onChangeDecks((prev) => [deck, ...prev]);
    setSelectedDeckId(deck.id);
    setNewDeckTitle('');
  };

  const addCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeck || !newFront.trim() || !newBack.trim()) return;
    const card: Flashcard = {
      id: `card-${Date.now()}`,
      front: newFront.trim(),
      back: newBack.trim(),
      status: 'new',
    };
    onChangeDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id
          ? { ...d, cards: [...d.cards, card], updatedAt: Date.now() }
          : d
      )
    );
    setNewFront('');
    setNewBack('');
  };

  const rateCard = (status: Flashcard['status']) => {
    if (!activeDeck) return;
    const current = activeDeck.cards[cardIndex];
    if (!current) return;
    onChangeDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id
          ? {
              ...d,
              cards: d.cards.map((c) =>
                c.id === current.id ? { ...c, status, lastReviewedAt: Date.now() } : c
              ),
              updatedAt: Date.now(),
            }
          : d
      )
    );
    setFlipped(false);
    if (cardIndex < activeDeck.cards.length - 1) {
      setCardIndex((i) => i + 1);
    } else {
      setStudying(false);
      setCardIndex(0);
    }
  };

  const deleteCard = (cardId: string) => {
    if (!activeDeck) return;
    onChangeDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id
          ? { ...d, cards: d.cards.filter((c) => c.id !== cardId), updatedAt: Date.now() }
          : d
      )
    );
  };

  const deleteDeck = (deckId: string) => {
    onChangeDecks((prev) => prev.filter((d) => d.id !== deckId));
    if (selectedDeckId === deckId) {
      setSelectedDeckId(null);
      setStudying(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-transparent overflow-y-auto">
      <div className="max-w-5xl w-full mx-auto px-5 sm:px-8 lg:px-12 pt-8 sm:pt-10 pb-28">
        <div className="flex flex-wrap items-center justify-between gap-5 pb-7 border-b glass-divider">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Study Sets & Flashcards
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
              Latihan hafalan aktif (Active Recall) langsung dari catatan dan materi kuliah kamu.
            </p>
          </div>
          <form onSubmit={createDeck} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={newDeckTitle}
              onChange={(e) => setNewDeckTitle(e.target.value)}
              placeholder="Nama dek belajar baru..."
              className="flex-1 sm:w-56 px-3.5 py-2.5 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl glass-tile text-zinc-900 dark:text-zinc-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Dek
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
          {/* Deck Selector Column */}
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-3">
              Daftar Dek ({decks.length})
            </h2>
            {decks.map((deck) => {
              const mastered = deck.cards.filter((c) => c.status === 'mastered').length;
              return (
                <div
                  key={deck.id}
                  onClick={() => {
                    setSelectedDeckId(deck.id);
                    setStudying(false);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                  className={`group p-4 rounded-2xl cursor-pointer transition-all duration-150 ${
                    activeDeck?.id === deck.id
                      ? 'bg-white/75 dark:bg-white/[0.11] ring-1 ring-amber-500/40 shadow-sm'
                      : 'glass-tile'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {deck.title}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteDeck(deck.id);
                      }}
                      className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums flex items-center gap-1.5">
                    <span>{deck.cards.length} kartu</span>
                    <span aria-hidden="true">·</span>
                    <span>{mastered} dikuasai</span>
                  </div>
                </div>
              );
            })}
            {decks.length === 0 && (
              <p className="text-xs text-zinc-500 py-6">
                Belum ada dek belajar. Buat dek baru atau klik "+ Flashcard" dari catatan teks.
              </p>
            )}
          </div>

          {/* Active Deck Stage */}
          <div className="lg:col-span-8">
            {!activeDeck ? (
              <div className="rounded-3xl glass-tile p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Pilih atau buat dek belajar untuk mulai latihan flashcard.
              </div>
            ) : studying && activeDeck.cards.length > 0 ? (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStudying(false)}
                    className="flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <ChevronLeft className="w-4 h-4" /> Kembali ke daftar kartu
                  </button>
                  <span className="text-xs font-mono text-zinc-500 tabular-nums">
                    Kartu {cardIndex + 1} / {activeDeck.cards.length}
                  </span>
                </div>

                {/* Interactive Flashcard */}
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="w-full min-h-[300px] rounded-3xl glass p-8 sm:p-12 flex flex-col items-center justify-center text-center transition-all hover:scale-[1.005] cursor-pointer"
                >
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-4">
                    {flipped ? 'Jawaban (Klik untuk balik)' : 'Pertanyaan (Klik untuk lihat jawaban)'}
                  </span>
                  <p className="text-xl sm:text-2xl font-medium text-zinc-900 dark:text-zinc-50 max-w-lg leading-relaxed whitespace-pre-wrap">
                    {flipped ? activeDeck.cards[cardIndex].back : activeDeck.cards[cardIndex].front}
                  </p>
                </button>

                {/* Rating Actions */}
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => rateCard('learning')}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl glass-tile text-zinc-800 dark:text-zinc-200 text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Masih Dipelajari
                  </button>
                  <button
                    type="button"
                    onClick={() => rateCard('mastered')}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Paham
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                      {activeDeck.title}
                    </h2>
                    <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
                      {activeDeck.cards.length} kartu ·{' '}
                      {activeDeck.cards.filter((c) => c.status === 'mastered').length} sudah paham
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={activeDeck.cards.length === 0}
                    onClick={() => {
                      setCardIndex(0);
                      setFlipped(false);
                      setStudying(true);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-40 whitespace-nowrap"
                  >
                    <GraduationCap className="w-4 h-4" /> Mulai Latihan
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Add Card Form */}
                <form
                  onSubmit={addCard}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 rounded-3xl glass-tile"
                >
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Sisi Depan (Pertanyaan / Istilah)
                    </label>
                    <textarea
                      value={newFront}
                      onChange={(e) => setNewFront(e.target.value)}
                      rows={2}
                      placeholder="Contoh: Apa rumus hukum Ohm?"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Sisi Belakang (Jawaban)
                    </label>
                    <textarea
                      value={newBack}
                      onChange={(e) => setNewBack(e.target.value)}
                      rows={2}
                      placeholder="Contoh: V = I × R"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl glass-tile text-zinc-900 dark:text-zinc-100 text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Kartu
                    </button>
                  </div>
                </form>

                {/* Cards List */}
                <div className="space-y-3">
                  {activeDeck.cards.map((card, i) => (
                    <div
                      key={card.id}
                      className="group p-5 rounded-2xl glass-tile flex items-start justify-between gap-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                        <div>
                          <span className="text-[11px] text-zinc-400 tabular-nums">
                            #{i + 1} Depan
                          </span>
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {card.front}
                          </p>
                        </div>
                        <div>
                          <span className="text-[11px] text-zinc-400">
                            Belakang ·{' '}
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
                        onClick={() => deleteCard(card.id)}
                        className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
