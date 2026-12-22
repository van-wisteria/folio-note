import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Flashcard, StudyDeck, WorkspaceDoc } from '../types/workspace';
import {
  addFocusSession,
  buildBookContext,
  loadTodayFocusStats,
  type DailyFocusStats,
} from '../lib/lioStorage';
import { FOLDER_COLORS } from '../lib/paperTemplates';

interface StudySetsViewProps {
  decks: StudyDeck[];
  docs: WorkspaceDoc[];
  initialDeckId?: string | null;
  onChangeDecks: (updater: (prev: StudyDeck[]) => StudyDeck[]) => void;
  onToggleTask: (docId: string, taskId: string) => void;
  onOpenDoc: (docId: string) => void;
  onAskLio: (docId?: string | null) => void;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const StudySetsView: React.FC<StudySetsViewProps> = ({
  decks,
  docs,
  initialDeckId,
  onChangeDecks,
  onToggleTask,
  onOpenDoc,
  onAskLio,
}) => {
  const activeDocs = useMemo(
    () => docs.filter((d) => !d.deletedAt && !d.lockedPinHash),
    [docs]
  );

  // --- Pomodoro Focus Timer ---
  const [pomoMode, setPomoMode] = useState<'focus' | 'break'>('focus');
  const [pomoRunning, setPomoRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [focusDocId, setFocusDocId] = useState<string>('');
  const [focusStats, setFocusStats] = useState<DailyFocusStats>(() => loadTodayFocusStats());

  const totalDuration = pomoMode === 'focus' ? 25 * 60 : 5 * 60;
  const pomoProgress = Math.max(0, Math.min(1, (totalDuration - secondsLeft) / totalDuration));

  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          if (pomoMode === 'focus') {
            setFocusStats(addFocusSession(25));
            setPomoMode('break');
            return 5 * 60;
          } else {
            setPomoMode('focus');
            return 25 * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning, pomoMode]);

  const switchPomoMode = (next: 'focus' | 'break') => {
    setPomoRunning(false);
    setPomoMode(next);
    setSecondsLeft(next === 'focus' ? 25 * 60 : 5 * 60);
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // --- Quick Review Stats (cards needing review + open tasks) ---
  const reviewQueueCount = useMemo(
    () =>
      decks.reduce(
        (acc, d) => acc + d.cards.filter((c) => c.status !== 'mastered').length,
        0
      ),
    [decks]
  );

  const openTasks = useMemo(() => {
    const items: { docId: string; docTitle: string; taskId: string; text: string }[] = [];
    for (const d of activeDocs) {
      for (const t of d.tasks) {
        if (!t.checked && t.text.trim()) {
          items.push({ docId: d.id, docTitle: d.title, taskId: t.id, text: t.text });
        }
      }
    }
    return items;
  }, [activeDocs]);

  // --- Quick Quiz AI ("Kuis Kilat AI by Lio") ---
  const [quizDocId, setQuizDocId] = useState<string>(activeDocs[0]?.id || '');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizSelected, setQuizSelected] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  const startAiQuiz = async () => {
    const target = activeDocs.find((d) => d.id === quizDocId) || activeDocs[0];
    if (!target) {
      setQuizError('Buat atau pilih buku dulu untuk mulai kuis.');
      return;
    }
    const ctx = buildBookContext(target, decks);
    if (!ctx.trim()) {
      setQuizError('Buku ini belum punya isi catatan, PDF, atau kartu.');
      return;
    }
    setQuizError(null);
    setQuizLoading(true);
    setQuizDone(false);
    setQuizQuestions([]);
    setQuizIdx(0);
    setQuizSelected(null);
    setQuizScore(0);

    try {
      const res = await fetch('/api/tutor/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: target.title,
          bookContext: ctx,
          count: 4,
        }),
      });
      const data = (await res.json()) as { questions?: QuizQuestion[]; error?: string };
      if (!res.ok || !data.questions?.length) {
        setQuizError(data.error || 'Belum berhasil membuat kuis dari Lio.');
      } else {
        setQuizQuestions(data.questions);
      }
    } catch {
      setQuizError('Koneksi ke Lio gagal. Coba lagi sebentar ya.');
    } finally {
      setQuizLoading(false);
    }
  };

  const selectQuizAnswer = (optionIdx: number) => {
    if (quizSelected !== null) return;
    setQuizSelected(optionIdx);
    if (optionIdx === quizQuestions[quizIdx]?.correctIndex) {
      setQuizScore((s) => s + 1);
    }
  };

  const nextQuizQuestion = () => {
    if (quizIdx < quizQuestions.length - 1) {
      setQuizIdx((i) => i + 1);
      setQuizSelected(null);
    } else {
      setQuizDone(true);
    }
  };

  // --- Flashcards & Decks ---
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(
    initialDeckId || decks[0]?.id || null
  );
  const [studying, setStudying] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [aiDeckLoading, setAiDeckLoading] = useState(false);
  const [aiDeckError, setAiDeckError] = useState<string | null>(null);

  useEffect(() => {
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

  const generateAiCardsForDeck = async () => {
    if (!activeDeck || aiDeckLoading) return;
    const sourceDoc = activeDeck.sourceDocId
      ? activeDocs.find((d) => d.id === activeDeck.sourceDocId) || null
      : activeDocs[0] || null;
    const ctx = sourceDoc
      ? buildBookContext(sourceDoc, decks)
      : activeDeck.cards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join('\n');

    if (!ctx.trim()) {
      setAiDeckError('Belum ada materi buku atau kartu untuk dijadikan acuan AI.');
      return;
    }

    setAiDeckError(null);
    setAiDeckLoading(true);
    try {
      const res = await fetch('/api/tutor/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: sourceDoc?.title || activeDeck.title,
          bookContext: ctx,
          count: 5,
        }),
      });
      const data = (await res.json()) as {
        cards?: { front: string; back: string }[];
        error?: string;
      };
      if (!res.ok || !data.cards?.length) {
        setAiDeckError(data.error || 'Belum berhasil membuat flashcard dari AI.');
      } else {
        const stamped: Flashcard[] = data.cards.map((c, i) => ({
          id: `fc-ai-${Date.now()}-${i}`,
          front: c.front,
          back: c.back,
          status: 'new',
        }));
        onChangeDecks((prev) =>
          prev.map((d) =>
            d.id === activeDeck.id
              ? { ...d, cards: [...d.cards, ...stamped], updatedAt: Date.now() }
              : d
          )
        );
      }
    } catch {
      setAiDeckError('Koneksi ke Lio gagal.');
    } finally {
      setAiDeckLoading(false);
    }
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
    if (cardIndex < activeDeck.cards.length - 1) setCardIndex((i) => i + 1);
    else {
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

  const ringCircumference = 2 * Math.PI * 50;

  return (
    <div className="flex flex-col h-full bg-transparent overflow-y-auto">
      <div className="max-w-6xl w-full mx-auto px-5 sm:px-8 lg:px-10 pt-8 sm:pt-10 pb-28 space-y-10">
        {/* Masthead */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1
              className="text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 leading-none"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Belajar
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 tabular-nums">
              {focusStats.minutes} mnt fokus hari ini · {reviewQueueCount} kartu perlu diulang ·{' '}
              {openTasks.length} tugas
            </p>
          </div>

          <button
            type="button"
            onClick={() => onAskLio(focusDocId || quizDocId || null)}
            className="self-start sm:self-auto flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/15 hover:bg-amber-500/24 text-amber-800 dark:text-amber-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tanya Lio</span>
          </button>
        </header>

        {/* Top Row: Ruang Fokus (Pomodoro) + Review Hari Ini */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Pomodoro Focus Hero */}
          <div className="lg:col-span-7 glass-tile rounded-3xl p-6 flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-black/[0.06] dark:text-white/[0.08]"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - pomoProgress)}
                  className="text-amber-500 transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                  {formatTimer(secondsLeft)}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {pomoMode === 'focus' ? 'Fokus' : 'Rehat'}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-4 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-1.5">
                <div className="inline-flex items-center p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] text-xs">
                  <button
                    type="button"
                    onClick={() => switchPomoMode('focus')}
                    className={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors ${
                      pomoMode === 'focus'
                        ? 'bg-white/95 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    Fokus 25m
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPomoMode('break')}
                    className={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors ${
                      pomoMode === 'break'
                        ? 'bg-white/95 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    Istirahat 5m
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-center sm:justify-start gap-1">
                  <Clock className="w-3 h-3" /> Buku yang sedang dipelajari
                </label>
                <select
                  value={focusDocId}
                  onChange={(e) => setFocusDocId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl glass-input text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">Sesi fokus bebas</option>
                  {activeDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => setPomoRunning((r) => !r)}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  {pomoRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{pomoRunning ? 'Jeda' : 'Mulai'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchPomoMode(pomoMode)}
                  className="p-2 rounded-full glass-tile text-zinc-600 dark:text-zinc-300 cursor-pointer"
                  title="Reset timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums ml-1">
                  {focusStats.sessions} sesi selesai
                </span>
              </div>
            </div>
          </div>

          {/* Review Hari Ini (Tugas + Kartu yang perlu diulang) */}
          <div className="lg:col-span-5 glass-tile rounded-3xl p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Review Hari Ini
                </h2>
              </div>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                {openTasks.length} tugas · {reviewQueueCount} kartu
              </span>
            </div>

            {openTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                Semua tugas belajar sudah beres! Lanjut latihan kartu atau Kuis Kilat di bawah.
              </p>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-[168px] pr-1">
                {openTasks.slice(0, 5).map((t) => (
                  <div
                    key={`${t.docId}-${t.taskId}`}
                    className="flex items-start gap-2.5 px-3 py-2 rounded-xl bg-white/45 dark:bg-white/[0.04] hover:bg-white/75 dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.docId, t.taskId)}
                      className="mt-0.5 text-zinc-400 hover:text-amber-600 shrink-0 cursor-pointer"
                    >
                      <Square className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDoc(t.docId)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="text-xs font-medium text-zinc-800 dark:text-zinc-100 truncate">
                        {t.text}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">{t.docTitle}</div>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Middle Section: Kuis Kilat AI (by Lio) */}
        <section className="glass-tile rounded-3xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2
                  className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Kuis Kilat bareng Lio
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Pemanasan 4 soal pilihan ganda otomatis langsung dari buku pilihanmu.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={quizDocId}
                onChange={(e) => setQuizDocId(e.target.value)}
                className="px-3.5 py-2 rounded-full glass-input text-xs text-zinc-900 dark:text-zinc-100 max-w-[200px]"
              >
                {activeDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={startAiQuiz}
                disabled={quizLoading || activeDocs.length === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {quizLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{quizLoading ? 'Menyusun...' : quizQuestions.length ? 'Kuis Baru' : 'Mulai Kuis'}</span>
              </button>
            </div>
          </div>

          {quizError && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300">
              {quizError}
            </div>
          )}

          {quizQuestions.length > 0 && !quizDone && (
            <div className="space-y-4 pt-2 border-t glass-divider">
              <div className="flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                <span>
                  Soal {quizIdx + 1} dari {quizQuestions.length}
                </span>
                <span>Skor sementara: {quizScore}</span>
              </div>

              <p className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 leading-relaxed">
                {quizQuestions[quizIdx].question}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {quizQuestions[quizIdx].options.map((opt, oi) => {
                  const isChosen = quizSelected === oi;
                  const isRight = oi === quizQuestions[quizIdx].correctIndex;
                  const revealed = quizSelected !== null;
                  let styleCls = 'glass-tile text-zinc-800 dark:text-zinc-100 hover:border-amber-500/40';
                  if (revealed && isRight) {
                    styleCls = 'bg-emerald-500/15 border border-emerald-500/45 text-emerald-900 dark:text-emerald-200';
                  } else if (revealed && isChosen && !isRight) {
                    styleCls = 'bg-red-500/15 border border-red-500/45 text-red-900 dark:text-red-200';
                  }

                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => selectQuizAnswer(oi)}
                      className={`p-3.5 rounded-2xl text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${styleCls}`}
                    >
                      <span>{opt}</span>
                      {revealed && isRight && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />}
                      {revealed && isChosen && !isRight && <XCircle className="w-4 h-4 shrink-0 text-red-500" />}
                    </button>
                  );
                })}
              </div>

              {quizSelected !== null && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white/55 dark:bg-white/[0.06]">
                  <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    <strong className="text-amber-700 dark:text-amber-400">Lio: </strong>
                    {quizQuestions[quizIdx].explanation}
                  </p>
                  <button
                    type="button"
                    onClick={nextQuizQuestion}
                    className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {quizIdx < quizQuestions.length - 1 ? 'Soal Berikutnya' : 'Lihat Hasil'}
                  </button>
                </div>
              )}
            </div>
          )}

          {quizDone && (
            <div className="p-6 rounded-2xl bg-white/50 dark:bg-white/[0.05] text-center space-y-2 border-t glass-divider">
              <p className="text-xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                Skor kamu: {quizScore} / {quizQuestions.length}
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {quizScore === quizQuestions.length
                  ? 'Mantap banget! Materi ini udah nempel kuat di kepalamu.'
                  : 'Keren udah latihan! Mau bahas bagian yang kelewat bareng Lio?'}
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={startAiQuiz}
                  className="px-4 py-2 rounded-full glass-tile text-xs font-semibold text-zinc-800 dark:text-zinc-100 cursor-pointer"
                >
                  Coba Soal Baru
                </button>
                <button
                  type="button"
                  onClick={() => onAskLio(quizDocId)}
                  className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Bahas bareng Lio
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Bottom Section: Kartu Hafalan (Flashcards + AI) */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Kartu Hafalan
            </h2>
            <form onSubmit={createDeck} className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
                placeholder="Nama dek baru..."
                className="flex-1 sm:w-52 px-3.5 py-2 text-xs rounded-full glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-4 py-2 text-xs font-semibold rounded-full glass-tile text-zinc-900 dark:text-zinc-100 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Buat Dek
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Deck List */}
            <div className="lg:col-span-4 space-y-2.5">
              {decks.map((deck) => {
                const total = deck.cards.length;
                const mastered = deck.cards.filter((c) => c.status === 'mastered').length;
                const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                const sourceDoc = deck.sourceDocId
                  ? activeDocs.find((d) => d.id === deck.sourceDocId)
                  : undefined;

                return (
                  <div
                    key={deck.id}
                    onClick={() => {
                      setSelectedDeckId(deck.id);
                      setStudying(false);
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`group p-4 rounded-2xl cursor-pointer transition-all space-y-2 ${
                      activeDeck?.id === deck.id
                        ? 'bg-white/80 dark:bg-white/[0.12] ring-1 ring-amber-500/45 shadow-sm'
                        : 'glass-tile'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                        {deck.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteDeck(deck.id);
                        }}
                        className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>
                        {mastered}/{total} dikuasai
                      </span>
                      {sourceDoc && <span className="truncate max-w-[120px]">{sourceDoc.title}</span>}
                    </div>
                  </div>
                );
              })}
              {decks.length === 0 && (
                <p className="text-xs text-zinc-500 py-6">
                  Belum ada dek. Buat baru di atas atau minta Lio menyusun kartu dari bukumu.
                </p>
              )}
            </div>

            {/* Active Deck Stage */}
            <div className="lg:col-span-8">
              {!activeDeck ? (
                <div className="rounded-3xl glass-tile p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  Pilih atau buat dek untuk mulai latihan.
                </div>
              ) : studying && activeDeck.cards.length > 0 ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStudying(false)}
                      className="flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Kembali ke daftar
                    </button>
                    <span className="text-xs font-mono text-zinc-500 tabular-nums">
                      {cardIndex + 1} / {activeDeck.cards.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="w-full min-h-[280px] rounded-3xl glass p-8 sm:p-12 flex flex-col items-center justify-center text-center transition-all hover:scale-[1.005] cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-4">
                      {flipped
                        ? 'Jawaban (klik untuk balik)'
                        : 'Pertanyaan (klik untuk lihat jawaban)'}
                    </span>
                    <p className="text-xl sm:text-2xl font-medium text-zinc-900 dark:text-zinc-50 max-w-lg leading-relaxed whitespace-pre-wrap">
                      {flipped ? activeDeck.cards[cardIndex].back : activeDeck.cards[cardIndex].front}
                    </p>
                  </button>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => rateCard('learning')}
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-full glass-tile text-zinc-800 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Ulangi Lagi
                    </button>
                    <button
                      type="button"
                      onClick={() => rateCard('mastered')}
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Paham
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                        {activeDeck.title}
                      </h3>
                      <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
                        {activeDeck.cards.length} kartu ·{' '}
                        {activeDeck.cards.filter((c) => c.status === 'mastered').length} sudah paham
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={generateAiCardsForDeck}
                        disabled={aiDeckLoading}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-full glass-tile text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {aiDeckLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{aiDeckLoading ? 'Membuat...' : 'Tambah Kartu AI'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={activeDeck.cards.length === 0}
                        onClick={() => {
                          setCardIndex(0);
                          setFlipped(false);
                          setStudying(true);
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-40 cursor-pointer"
                      >
                        <GraduationCap className="w-4 h-4" /> Mulai Latihan
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {aiDeckError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300">
                      {aiDeckError}
                    </div>
                  )}

                  {/* Add Card Form */}
                  <form
                    onSubmit={addCard}
                    className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl glass-tile"
                  >
                    <textarea
                      value={newFront}
                      onChange={(e) => setNewFront(e.target.value)}
                      rows={2}
                      placeholder="Sisi depan (pertanyaan / istilah)..."
                      className="w-full px-3.5 py-2 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    />
                    <textarea
                      value={newBack}
                      onChange={(e) => setNewBack(e.target.value)}
                      rows={2}
                      placeholder="Sisi belakang (jawaban)..."
                      className="w-full px-3.5 py-2 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-full glass-tile text-zinc-900 dark:text-zinc-100 text-xs font-semibold cursor-pointer"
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
                                  ? 'Ulangi Lagi'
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
                          className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-opacity cursor-pointer"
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
        </section>
      </div>
    </div>
  );
};
