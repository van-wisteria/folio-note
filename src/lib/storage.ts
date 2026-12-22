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

export function createStarterWorkspace(): WorkspaceState {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;

  const studyPage1 = createBlankPage('cornell', 'cream', 820, 1080);
  const mainLayerId = studyPage1.layers[0].id;
  studyPage1.bookmarked = true;
  studyPage1.textBoxes = [
    {
      id: 'tb-title',
      layerId: mainLayerId,
      x: 42,
      y: 54,
      width: 520,
      height: 40,
      text: 'Sistem Saraf & Plastisitas Sinaptik — Bab 4',
      fontSize: 22,
      color: '#292524',
      bold: true,
      align: 'left',
    },
    {
      id: 'tb-cue',
      layerId: mainLayerId,
      x: 40,
      y: 152,
      width: 175,
      height: 110,
      text: 'Apa mekanisme utama Long-Term Potentiation (LTP)?',
      fontSize: 14,
      color: '#92400E',
      bold: true,
      align: 'left',
    },
    {
      id: 'tb-body',
      layerId: mainLayerId,
      x: 252,
      y: 146,
      width: 510,
      height: 210,
      text: '1. Aktivasi reseptor NMDA memicu masuknya ion Ca2+ ke post-sinaps.\n2. Penguatan koneksi sinaps berulang meningkatkan efisiensi transmisi sinyal.\n3. Klik selotip kuning di bawah untuk latihan Active Recall!',
      fontSize: 15,
      color: '#292524',
      bold: false,
      align: 'left',
    },
    {
      id: 'tb-answer',
      layerId: mainLayerId,
      x: 254,
      y: 344,
      width: 440,
      height: 44,
      text: 'Jawaban Kunci: Reseptor AMPA & NMDA di Hipokampus',
      fontSize: 15,
      color: '#1D4ED8',
      bold: true,
      align: 'left',
    },
  ];
  studyPage1.tapeStrips = [
    {
      id: 'tape-demo-1',
      layerId: mainLayerId,
      x: 374,
      y: 340,
      width: 318,
      height: 36,
      color: '#F59E0B',
      pattern: 'stripes',
      revealed: false,
      label: 'Klik untuk intip jawaban',
    },
  ];
  studyPage1.stickyNotes = [
    {
      id: 'sticky-demo-1',
      layerId: mainLayerId,
      x: 548,
      y: 445,
      width: 215,
      height: 155,
      text: 'Tips Belajar:\nGunakan Tape Tool di toolbar untuk menutup rumus penting, lalu klik saat mengulang materi.',
      color: 'yellow',
    },
  ];
  studyPage1.shapes = [
    {
      id: 'shape-demo-1',
      layerId: mainLayerId,
      kind: 'rect',
      x1: 260,
      y1: 455,
      x2: 490,
      y2: 525,
      strokeColor: '#2563EB',
      fillColor: 'rgba(37, 99, 235, 0.08)',
      strokeWidth: 2,
    },
    {
      id: 'shape-demo-2',
      layerId: mainLayerId,
      kind: 'arrow',
      x1: 375,
      y1: 528,
      x2: 375,
      y2: 590,
      strokeColor: '#2563EB',
      fillColor: 'transparent',
      strokeWidth: 2.5,
    },
    {
      id: 'shape-demo-3',
      layerId: mainLayerId,
      kind: 'ellipse',
      x1: 270,
      y1: 595,
      x2: 480,
      y2: 675,
      strokeColor: '#059669',
      fillColor: 'rgba(5, 150, 105, 0.09)',
      strokeWidth: 2,
    },
  ];
  studyPage1.textBoxes.push(
    {
      id: 'tb-diag-1',
      layerId: mainLayerId,
      x: 278,
      y: 477,
      width: 194,
      height: 30,
      text: 'Stimulasi Berulang',
      fontSize: 14,
      color: '#1E40AF',
      bold: true,
      align: 'center',
    },
    {
      id: 'tb-diag-2',
      layerId: mainLayerId,
      x: 288,
      y: 622,
      width: 174,
      height: 30,
      text: 'Memori Jangka Panjang',
      fontSize: 13,
      color: '#065F46',
      bold: true,
      align: 'center',
    }
  );

  const studyPage2 = createBlankPage('dotted', 'cream', 820, 1080);

  const whiteboardPage = createBlankPage('dotted', 'white', 2400, 1600);
  const wbLayer = whiteboardPage.layers[0].id;
  whiteboardPage.shapes = [
    {
      id: 'wb-s1',
      layerId: wbLayer,
      kind: 'rect',
      x1: 280,
      y1: 240,
      x2: 540,
      y2: 340,
      strokeColor: '#18181B',
      fillColor: 'rgba(217, 119, 6, 0.12)',
      strokeWidth: 2.5,
    },
    {
      id: 'wb-s2',
      layerId: wbLayer,
      kind: 'arrow',
      x1: 545,
      y1: 290,
      x2: 660,
      y2: 220,
      strokeColor: '#71717A',
      fillColor: 'transparent',
      strokeWidth: 2,
    },
    {
      id: 'wb-s3',
      layerId: wbLayer,
      kind: 'arrow',
      x1: 545,
      y1: 290,
      x2: 660,
      y2: 375,
      strokeColor: '#71717A',
      fillColor: 'transparent',
      strokeWidth: 2,
    },
  ];
  whiteboardPage.textBoxes = [
    {
      id: 'wb-t1',
      layerId: wbLayer,
      x: 300,
      y: 274,
      width: 220,
      height: 36,
      text: 'Roadmap Peluncuran Q3',
      fontSize: 18,
      color: '#18181B',
      bold: true,
      align: 'center',
    },
  ];
  whiteboardPage.stickyNotes = [
    {
      id: 'wb-st1',
      layerId: wbLayer,
      x: 670,
      y: 150,
      width: 220,
      height: 135,
      text: 'Riset Pengguna\n• Wawancara 12 responden\n• Uji prototipe navigasi',
      color: 'mint',
    },
    {
      id: 'wb-st2',
      layerId: wbLayer,
      x: 670,
      y: 325,
      width: 220,
      height: 135,
      text: 'Target Rilis\n• Impor PDF & PPTX lancar\n• Ekspor catatan 1-klik',
      color: 'sky',
    },
  ];

  return {
    folders: [
      { id: 'folder-kuliah', name: 'Kuliah & Riset', color: '#2563EB', parentId: null, createdAt: now - 10 * day },
      { id: 'folder-kerja', name: 'Proyek & Kerja', color: '#D97706', parentId: null, createdAt: now - 8 * day },
      { id: 'folder-pribadi', name: 'Catatan Pribadi', color: '#16A34A', parentId: null, createdAt: now - 5 * day },
    ],
    smartFolders: [
      {
        id: 'smart-tasks',
        name: 'Tugas Belum Selesai',
        color: '#D97706',
        rules: { hasUncheckedTasks: true },
      },
      {
        id: 'smart-imported',
        name: 'Dokumen Impor (PDF/PPT/DOC)',
        color: '#2563EB',
        rules: { importedOnly: true },
      },
    ],
    docs: [
      {
        id: 'doc-welcome-note',
        title: 'Panduan Cepat FolioNote & Rencana Mingguan',
        kind: 'note',
        folderId: 'folder-kerja',
        pinned: true,
        isQuickNote: false,
        lockedPinHash: null,
        tags: ['produktif', 'panduan', 'kerja'],
        createdAt: now - 2 * day,
        updatedAt: now - hour * 0.5,
        deletedAt: null,
        coverColor: '#D97706',
        coverPattern: 'linen',
        noteHtml: `<p>Selamat datang di <strong>FolioNote</strong> — ruang kerja gabungan <em>Apple Notes</em> dan <em>Goodnotes</em> dengan dukungan upload & edit <strong>PDF, PPTX, dan DOCX</strong> langsung di browser.</p>
<p>Coba ketik rumus matematika langsung lalu tekan spasi setelah tanda sama dengan, contoh: <code>125000 * 4 = 500000</code> atau <code>(45 + 15) / 2 = 30</code>. Kamu juga bisa mengetik <code>[[</code> untuk menautkan catatan lain, dan <code>#tag</code> untuk mengelompokkan otomatis. #produktif #panduan #kerja</p>
<h2>Ringkasan Anggaran Proyek</h2>
<table><thead><tr><th>Item</th><th>Qty</th><th>Estimasi</th></tr></thead><tbody><tr><td>Desain Sistem UI</td><td>1 paket</td><td>Rp 4.500.000</td></tr><tr><td>Pengujian Usabilitas</td><td>5 sesi</td><td>Rp 1.750.000</td></tr></tbody></table>`,
        tasks: [
          { id: 't-1', text: 'Coba upload file PDF, PPTX, atau DOCX lewat tombol Impor di sidebar', checked: false },
          { id: 't-2', text: 'Buka Notebook "Catatan Biologi — Cornell Notes" dan klik selotip kuning', checked: false },
          { id: 't-3', text: 'Coba mode Gelap / Terang di kanan atas tab dokumen', checked: true },
        ],
        autoSortTasks: true,
        sections: [
          {
            id: 'sec-1',
            heading: 'Pintasan & Trik Cepat (Klik untuk lipat/buka)',
            content:
              '• Klik tombol Impor PDF/PPTX/DOCX di kiri atau seret file langsung ke layar.\n• File DOCX otomatis terbuka di editor teks kaya yang bisa diedit penuh & diekspor kembali ke .doc/.md.\n• File PPTX otomatis diubah menjadi halaman slide 16:9 dengan kotak teks yang bisa diedit + dicoret.\n• File PDF menjadi notebook yang bisa diberi stabilo, catatan tangan, selotip belajar, dan diekspor ke PDF baru.',
            collapsed: false,
          },
        ],
        serifFont: false,
        pages: [],
        outlines: [],
        activePageIndex: 0,
      },
      {
        id: 'doc-cornell-notebook',
        title: 'Catatan Biologi — Cornell Notes',
        kind: 'notebook',
        folderId: 'folder-kuliah',
        pinned: true,
        isQuickNote: false,
        lockedPinHash: null,
        tags: ['kuliah', 'biologi', 'ujian'],
        createdAt: now - 3 * day,
        updatedAt: now - hour * 2,
        deletedAt: null,
        coverColor: '#1D4ED8',
        coverPattern: 'grid',
        noteHtml: '',
        tasks: [],
        autoSortTasks: true,
        sections: [],
        serifFont: false,
        pages: [studyPage1, studyPage2],
        outlines: [
          { id: 'out-1', title: 'Bab 4: Plastisitas Sinaptik & LTP', pageIndex: 0 },
          { id: 'out-2', title: 'Sketsa & Latihan Soal', pageIndex: 1 },
        ],
        activePageIndex: 0,
      },
      {
        id: 'doc-whiteboard-roadmap',
        title: 'Papan Ide & Mindmap Q3',
        kind: 'whiteboard',
        folderId: 'folder-kerja',
        pinned: false,
        isQuickNote: false,
        lockedPinHash: null,
        tags: ['mindmap', 'kerja'],
        createdAt: now - 4 * day,
        updatedAt: now - day,
        deletedAt: null,
        coverColor: '#0F766E',
        coverPattern: 'arch',
        noteHtml: '',
        tasks: [],
        autoSortTasks: true,
        sections: [],
        serifFont: false,
        pages: [whiteboardPage],
        outlines: [],
        activePageIndex: 0,
      },
      {
        id: 'doc-quick-ideas',
        title: 'Catatan Kilat & Daftar Bacaan',
        kind: 'note',
        folderId: 'folder-pribadi',
        pinned: false,
        isQuickNote: true,
        lockedPinHash: null,
        tags: ['bacaan', 'ide'],
        createdAt: now - 6 * day,
        updatedAt: now - 2 * day,
        deletedAt: null,
        coverColor: '#15803D',
        coverPattern: 'minimal',
        noteHtml: `<p>Daftar buku dan artikel yang ingin diringkas minggu ini #bacaan #ide:</p>
<blockquote>"Menulis catatan yang baik bukan sekadar menyalin informasi, melainkan menata ulang cara berpikir kita."</blockquote>
<ul><li><em>The Design of Everyday Things</em> — Don Norman</li><li><em>Make It Stick</em> — Active Recall & Spaced Repetition</li></ul>`,
        tasks: [
          { id: 'q-1', text: 'Buat 5 kartu flashcard dari Bab 4 Biologi', checked: false },
          { id: 'q-2', text: 'Rapikan struktur folder kuliah semester ini', checked: false },
        ],
        autoSortTasks: false,
        sections: [],
        serifFont: true,
        pages: [],
        outlines: [],
        activePageIndex: 0,
      },
    ],
    decks: [
      {
        id: 'deck-biologi',
        title: 'Biologi — Plastisitas Sinaptik',
        color: '#2563EB',
        sourceDocId: 'doc-cornell-notebook',
        createdAt: now - 2 * day,
        updatedAt: now - hour * 3,
        cards: [
          {
            id: 'c-1',
            front: 'Apa yang dimaksud dengan Long-Term Potentiation (LTP)?',
            back: 'Penguatan transmisi sinyal antar neuron secara jangka panjang akibat stimulasi sinaptik berulang.',
            status: 'new',
          },
          {
            id: 'c-2',
            front: 'Reseptor utama apa yang berperan membuka kanal ion Ca2+ saat LTP?',
            back: 'Reseptor NMDA (dan diikuti peningkatan densitas reseptor AMPA di membran post-sinaps).',
            status: 'learning',
          },
          {
            id: 'c-3',
            front: 'Apa manfaat metode Active Recall (Tape Tool & Flashcards)?',
            back: 'Memaksa otak mengambil informasi secara aktif dari memori sehingga retensi jauh lebih kuat daripada membaca ulang pasif.',
            status: 'mastered',
          },
        ],
      },
    ],
  };
}
