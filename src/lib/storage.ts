import type { CanvasPage, WorkspaceState } from '../types/workspace';

const DB_NAME = 'FolioNoteDB_v1';
const STORE_NAME = 'workspace';
const STATE_KEY = 'main_state';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadWorkspaceState(): Promise<WorkspaceState> {
  try {
    const db = await openDB();
    return await new Promise<WorkspaceState>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result as WorkspaceState);
        } else {
          resolve(createStarterWorkspace());
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return createStarterWorkspace();
  }
}

export async function saveWorkspaceState(state: WorkspaceState): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to persist workspace to IndexedDB:', err);
  }
}

export function createBlankPage(
  template: CanvasPage['template'] = 'ruled',
  tone: CanvasPage['tone'] = 'white',
  width = 820,
  height = 1080
): CanvasPage {
  const defaultLayerId = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    width,
    height,
    template,
    tone,
    bookmarked: false,
    layers: [{ id: defaultLayerId, name: 'Lapisan Utama', visible: true, locked: false }],
    strokes: [],
    shapes: [],
    textBoxes: [],
    stickyNotes: [],
    tapeStrips: [],
    images: [],
    stickers: [],
  };
}

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`folionote:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function extractTagsFromText(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_\u00C0-\u024F-]+/g) || [];
  const unique = new Set(matches.map((m) => m.slice(1).toLowerCase()));
  return Array.from(unique);
}

export const STARTER_DOC_IDS = new Set([
  'doc-starter-guide',
  // Legacy demo IDs so returning testers can clear old samples in one click
  'doc-welcome-note',
  'doc-cornell-notebook',
  'doc-whiteboard-roadmap',
  'doc-quick-ideas',
]);

export const STARTER_DECK_IDS = new Set(['deck-starter', 'deck-biologi']);

export const LEGACY_DEMO_FOLDER_IDS = new Set(['folder-kerja', 'folder-pribadi']);

export function createStarterWorkspace(): WorkspaceState {
  const now = Date.now();

  const starterPage = createBlankPage('cornell', 'cream', 820, 1080);
  const mainLayerId = starterPage.layers[0].id;
  starterPage.bookmarked = true;
  starterPage.textBoxes = [
    {
      id: 'tb-start-title',
      layerId: mainLayerId,
      x: 42,
      y: 54,
      width: 560,
      height: 40,
      text: 'Coba Mode Kanvas & Active Recall',
      fontSize: 22,
      color: '#292524',
      bold: true,
      align: 'left',
    },
    {
      id: 'tb-start-cue',
      layerId: mainLayerId,
      x: 40,
      y: 152,
      width: 175,
      height: 110,
      text: 'Tips menghafal lebih cepat?',
      fontSize: 14,
      color: '#92400E',
      bold: true,
      align: 'left',
    },
    {
      id: 'tb-start-body',
      layerId: mainLayerId,
      x: 252,
      y: 146,
      width: 510,
      height: 150,
      text: '1. Coret, stabilo, atau gambar diagram langsung di sini.\n2. Pakai Tape Tool di bawah untuk menutup poin penting.\n3. Klik selotip kuning di bawah untuk mengetes ingatanmu!',
      fontSize: 15,
      color: '#292524',
      bold: false,
      align: 'left',
    },
    {
      id: 'tb-start-answer',
      layerId: mainLayerId,
      x: 254,
      y: 312,
      width: 470,
      height: 44,
      text: 'Kunci: Tutup jawaban, tebak dulu, baru intip (Active Recall)',
      fontSize: 15,
      color: '#1D4ED8',
      bold: true,
      align: 'left',
    },
  ];
  starterPage.tapeStrips = [
    {
      id: 'tape-starter-1',
      layerId: mainLayerId,
      x: 318,
      y: 308,
      width: 410,
      height: 36,
      color: '#F59E0B',
      pattern: 'stripes',
      revealed: false,
      label: 'Klik selotip ini untuk intip jawaban',
    },
  ];

  return {
    folders: [
      { id: 'folder-kuliah', name: 'Kuliah', color: '#2563EB', parentId: null, createdAt: now },
    ],
    smartFolders: [],
    docs: [
      {
        id: 'doc-starter-guide',
        title: 'Mulai di Sini — FolioNote',
        kind: 'note',
        folderId: 'folder-kuliah',
        pinned: true,
        isQuickNote: false,
        lockedPinHash: null,
        tags: ['kuliah', 'panduan'],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        coverColor: '#D97706',
        coverPattern: 'linen',
        coverIcon: '✨',
        themeAccent: '#D97706',
        titleFont: 'serif',
        notePaperStyle: 'grid',
        noteHtml: `<p>Hai, selamat datang di <strong>FolioNote</strong>! Satu buku di sini bisa menampung <strong>Catatan</strong>, <strong>Kanvas/PDF</strong>, dan <strong>Kartu Hafalan</strong> sekaligus — jadi materi kuliahmu nggak tercecer.</p>
<h2>Langkah cepat 1 menit</h2>
<ul>
  <li><strong>Buat atau impor materi</strong>: tekan tombol <strong>+</strong> di kanan bawah untuk membuat Catatan, Notebook, Whiteboard, atau <em>Impor PDF / PPTX / DOCX</em>.</li>
  <li><strong>Hias catatan &amp; sampul</strong>: pakai menu <strong>Hias</strong> di editor untuk gaya kertas, stabilo pastel, callout, washi tape, dan stempel. Klik <strong>Sampul</strong> di kanan atas buku untuk ganti warna, ikon, font judul, atau upload foto sampul.</li>
  <li><strong>Latih hafalan</strong>: pindah ke tab <strong>Kanvas</strong> di atas untuk coba selotip <em>active recall</em>, atau buka tab <strong>Kartu</strong> &amp; <strong>Belajar</strong> untuk Pomodoro, flashcard, dan kuis kilat.</li>
  <li><strong>Ajak Lio ngobrol</strong>: klik tombol <strong>Lio</strong> di kanan atas buku (atau tab <strong>Lio</strong> di bawah) untuk merangkum isi buku dan bikin kartu otomatis.</li>
</ul>
<p>Trik kecil: ketik <code>125000 * 4 = </code> lalu tekan spasi untuk hitung cepat, dan pakai <code>#tag</code> seperti #kuliah supaya gampang dicari.</p>`,
        tasks: [],
        autoSortTasks: true,
        sections: [],
        serifFont: false,
        pages: [starterPage],
        outlines: [{ id: 'out-start-1', title: 'Coba Kanvas & Active Recall', pageIndex: 0 }],
        activePageIndex: 0,
      },
    ],
    decks: [
      {
        id: 'deck-starter',
        title: 'Tips Belajar Cepat',
        color: '#D97706',
        sourceDocId: 'doc-starter-guide',
        createdAt: now,
        updatedAt: now,
        cards: [
          {
            id: 'c-start-1',
            front: 'Apa bedanya Active Recall dengan membaca ulang catatan?',
            back: 'Active Recall memaksa otak menarik informasi dari ingatan (lewat flashcard, kuis, atau selotip penutup), jadi materi jauh lebih cepat menempel.',
            status: 'new',
          },
          {
            id: 'c-start-2',
            front: 'Di mana tempat mengubah buku ini menjadi flashcard atau kuis otomatis?',
            back: 'Buka tab Kartu di dalam buku, atau tanya langsung ke Lio dan klik tombol bikin flashcard / Kuis Kilat di tab Belajar.',
            status: 'new',
          },
        ],
      },
    ],
  };
}
