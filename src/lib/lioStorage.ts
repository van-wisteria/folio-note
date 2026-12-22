import type { StudyDeck, WorkspaceDoc } from '../types/workspace';

export interface LioMessage {
  role: 'user' | 'model';
  text: string;
  ts: number;
}

const CHAT_PREFIX = 'folionote-lio-chat-v1:';
const FOCUS_KEY = 'folionote-focus-today-v1';

export function loadLioHistory(scopeId: string): LioMessage[] {
  try {
    const raw = localStorage.getItem(`${CHAT_PREFIX}${scopeId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is LioMessage =>
        m &&
        typeof m === 'object' &&
        (m.role === 'user' || m.role === 'model') &&
        typeof m.text === 'string'
    );
  } catch {
    return [];
  }
}

export function saveLioHistory(scopeId: string, messages: LioMessage[]): void {
  try {
    const trimmed = messages.slice(-40);
    localStorage.setItem(`${CHAT_PREFIX}${scopeId}`, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLioHistory(scopeId: string): void {
  try {
    localStorage.removeItem(`${CHAT_PREFIX}${scopeId}`);
  } catch {
    // ignore
  }
}

function todayStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export interface DailyFocusStats {
  date: string;
  minutes: number;
  sessions: number;
}

export function loadTodayFocusStats(): DailyFocusStats {
  const today = todayStamp();
  try {
    const raw = localStorage.getItem(FOCUS_KEY);
    if (!raw) return { date: today, minutes: 0, sessions: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyFocusStats>;
    if (parsed.date !== today) return { date: today, minutes: 0, sessions: 0 };
    return {
      date: today,
      minutes: typeof parsed.minutes === 'number' ? parsed.minutes : 0,
      sessions: typeof parsed.sessions === 'number' ? parsed.sessions : 0,
    };
  } catch {
    return { date: today, minutes: 0, sessions: 0 };
  }
}

export function addFocusSession(minutesAdded: number): DailyFocusStats {
  const current = loadTodayFocusStats();
  const next: DailyFocusStats = {
    date: current.date,
    minutes: current.minutes + Math.max(1, Math.round(minutesAdded)),
    sessions: current.sessions + 1,
  };
  try {
    localStorage.setItem(FOCUS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function buildBookContext(doc: WorkspaceDoc | null, decks: StudyDeck[]): string {
  if (!doc) return '';
  const parts: string[] = [];
  const noteText = (doc.noteHtml || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (noteText) parts.push(`[Catatan Teks]\n${noteText}`);
  if (doc.sections.length > 0) {
    parts.push(
      `[Bagian Terlipat]\n${doc.sections.map((s) => `${s.heading}: ${s.content}`).join('\n')}`
    );
  }
  if (doc.tasks.length > 0) {
    parts.push(
      `[Daftar Tugas]\n${doc.tasks
        .map((t) => `- [${t.checked ? 'x' : ' '}] ${t.text}`)
        .join('\n')}`
    );
  }
  const pageTexts = doc.pages
    .map((p, idx) => {
      const chunks = [
        p.extractedText || '',
        ...p.textBoxes.map((tb) => tb.text),
        ...p.stickyNotes.map((sn) => sn.text),
      ]
        .filter(Boolean)
        .join('\n');
      return chunks ? `[Halaman ${idx + 1}]\n${chunks}` : '';
    })
    .filter(Boolean);
  if (pageTexts.length > 0) parts.push(pageTexts.join('\n\n'));
  const linkedCards = decks
    .filter((d) => d.sourceDocId === doc.id)
    .flatMap((d) => d.cards);
  if (linkedCards.length > 0) {
    parts.push(
      `[Kartu Hafalan]\n${linkedCards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join('\n')}`
    );
  }
  return parts.join('\n\n').slice(0, 19500);
}
