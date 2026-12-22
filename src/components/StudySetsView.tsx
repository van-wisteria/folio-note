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
  onChangeDecks: (updater: (prev: StudyDeck[]) => StudyDeck[]) => void;
}

export const StudySetsView: React.FC<StudySetsViewProps> = ({ decks, onChangeDecks }) => {
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(decks[0]?.id || null);
  const [studying, setStudying] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');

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
    <div className="flex flex-col h-full bg-white dark:bg-[#19191C] overflow-y-auto">
      <div className="max-w-5xl w-full mx-auto px-6 md:px-10 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Study Sets & Flashcards
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Latihan hafalan aktif (Active Recall) langsung dari catatan dan materi kuliah kamu.
            </p>
          </div>
          <form onSubmit={createDeck} className="flex items-center gap-2">
            <input
              type="text"
              value={newDeckTitle}
              onChange={(e) => setNewDeckTitle(e.target.value)}
              placeholder="Nama dek belajar baru..."
              className="px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Dek
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6">
          {/* Deck Selector Column */}
          <div className="lg:col-span-4 space-y-2">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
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
                  className={`group p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    activeDeck?.id === deck.id
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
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
                      className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500"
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
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-12 text-center text-sm text-zinc-500">
                Pilih atau buat dek belajar untuk mulai latihan flashcard.
              </div>
            ) : studying && activeDeck.cards.length > 0 ? (
              <div className="space-y-5">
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
                  className="w-full min-h-[260px] rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 p-8 flex flex-col items-center justify-center text-center transition-colors hover:border-amber-500"
                >
                  <span className="text-xs font-medium text-zinc-400 mb-3">
                    {flipped ? 'Jawaban (Klik untuk balik)' : 'Pertanyaan (Klik untuk lihat jawaban)'}
                  </span>
                  <p className="text-lg md:text-xl font-medium text-zinc-900 dark:text-zinc-100 max-w-lg leading-relaxed whitespace-pre-wrap">
                    {flipped ? activeDeck.cards[cardIndex].back : activeDeck.cards[cardIndex].front}
                  </p>
                </button>

                {/* Rating Actions */}
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => rateCard('learning')}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:opacity-90"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Masih Dipelajari
                  </button>
                  <button
                    type="button"
                    onClick={() => rateCard('mastered')}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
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
                  className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800"
                >
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Sisi Depan (Pertanyaan / Istilah)
                    </label>
                    <textarea
                      value={newFront}
                      onChange={(e) => setNewFront(e.target.value)}
                      rows={2}
                      placeholder="Contoh: Apa rumus hukum Ohm?"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Sisi Belakang (Jawaban)
                    </label>
                    <textarea
                      value={newBack}
                      onChange={(e) => setNewBack(e.target.value)}
                      rows={2}
                      placeholder="Contoh: V = I × R"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Kartu
                    </button>
                  </div>
                </form>

                {/* Cards List */}
                <div className="space-y-2.5">
                  {activeDeck.cards.map((card, i) => (
                    <div
                      key={card.id}
                      className="group p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-4"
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
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500"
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
