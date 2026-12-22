import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  Copy,
  FileText,
  GraduationCap,
  Home,
  Infinity as InfinityIcon,
  Lock,
  Moon,
  MoreHorizontal,
  Palette,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DocKind,
  Flashcard,
  Folder,
  PaperTemplate,
  PaperTone,
  StudyDeck,
  WorkspaceDoc,
  WorkspaceState,
} from './types/workspace';
import { AiTutorPanel } from './components/AiTutorPanel';
import { BookCoverModal } from './components/BookCoverModal';
import { BookFlashcardsTab } from './components/BookFlashcardsTab';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { HomeView } from './components/HomeView';
import { LioView } from './components/LioView';
import { NewDocumentModal } from './components/NewDocumentModal';
import { PinLockModal } from './components/PinLockModal';
import { RichNoteEditor } from './components/RichNoteEditor';
import { StudySetsView } from './components/StudySetsView';
import {
  importPdfFile,
  importPptxFile,
  importWordOrTextFile,
} from './lib/documentIO';
import { buildBookContext } from './lib/lioStorage';
import { FOLDER_COLORS } from './lib/paperTemplates';
import {
  LEGACY_DEMO_FOLDER_IDS,
  STARTER_DECK_IDS,
  STARTER_DOC_IDS,
  createBlankPage,
  createStarterWorkspace,
  loadWorkspaceState,
  saveWorkspaceState,
} from './lib/storage';

type PrimaryTab = 'home' | 'study' | 'lio';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function docKindLabel(kind: DocKind): string {
  switch (kind) {
    case 'note':
      return 'Catatan';
    case 'notebook':
      return 'Notebook';
    case 'whiteboard':
      return 'Whiteboard';
    case 'pdf':
      return 'PDF';
    case 'pptx':
      return 'PPTX';
    case 'docx':
      return 'DOCX';
  }
}

function stripHtmlPreview(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => createStarterWorkspace());
  const [hydrated, setHydrated] = useState(false);

  // Calm 3-tab navigation: Rumah | Belajar | Lio (+ open book stage)
  const [activeTab, setActiveTab] = useState<PrimaryTab>('home');
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [bookMode, setBookMode] = useState<'note' | 'canvas' | 'cards'>('note');
  const [showLioPanel, setShowLioPanel] = useState(false);
  const [lioTargetDocId, setLioTargetDocId] = useState<string | null>(null);
  const [targetDeckId, setTargetDeckId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Quick responsive check for side-by-side Lio panel
  const [isTabletUp, setIsTabletUp] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const handleResize = () => setIsTabletUp(window.innerWidth >= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Theme (Light / Dark synced to <html class="dark">)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('folionote-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('folionote-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage restrictions
    }
  }, [darkMode]);

  // PIN session cache
  const [unlockedDocIds, setUnlockedDocIds] = useState<Set<string>>(new Set());
  const [pinModal, setPinModal] = useState<{
    mode: 'set' | 'unlock' | 'remove';
    doc: WorkspaceDoc;
  } | null>(null);

  // Modals, popovers & file import
  const [newDocModalType, setNewDocModalType] = useState<'notebook' | 'note' | 'whiteboard' | null>(
    null
  );
  const [customizingCoverDocId, setCustomizingCoverDocId] = useState<string | null>(null);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [showQuickCreateMenu, setShowQuickCreateMenu] = useState(false);
  const [showBookActionsMenu, setShowBookActionsMenu] = useState(false);
  const [importingLabel, setImportingLabel] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const quickCreateRef = useRef<HTMLDivElement | null>(null);
  const bookActionsRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (quickCreateRef.current && !quickCreateRef.current.contains(target)) {
        setShowQuickCreateMenu(false);
      }
      if (bookActionsRef.current && !bookActionsRef.current.contains(target)) {
        setShowBookActionsMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  // Load persisted workspace from IndexedDB
  useEffect(() => {
    let active = true;
    loadWorkspaceState().then((loaded) => {
      if (!active) return;
      const cutoff = Date.now() - THIRTY_DAYS_MS;
      const cleaned: WorkspaceState = {
        ...loaded,
        docs: loaded.docs.filter((d) => !d.deletedAt || d.deletedAt > cutoff),
      };
      setWorkspace(cleaned);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    const handle = window.setTimeout(() => {
      saveWorkspaceState(workspace);
    }, 350);
    return () => window.clearTimeout(handle);
  }, [workspace, hydrated]);

  const hasSampleData = useMemo(
    () =>
      workspace.docs.some((d) => !d.deletedAt && STARTER_DOC_IDS.has(d.id)) ||
      workspace.decks.some((d) => STARTER_DECK_IDS.has(d.id)),
    [workspace.docs, workspace.decks]
  );

  const handleClearSamples = useCallback(() => {
    setWorkspace((prev) => {
      const remainingDocs = prev.docs.filter((d) => !STARTER_DOC_IDS.has(d.id));
      const remainingDecks = prev.decks.filter((d) => !STARTER_DECK_IDS.has(d.id));
      const remainingFolders = prev.folders.filter((f) => {
        if (!LEGACY_DEMO_FOLDER_IDS.has(f.id)) return true;
        return remainingDocs.some((d) => d.folderId === f.id);
      });
      return {
        ...prev,
        docs: remainingDocs,
        decks: remainingDecks,
        folders: remainingFolders,
        smartFolders: [],
      };
    });
    if (activeDocId && STARTER_DOC_IDS.has(activeDocId)) {
      setActiveDocId(null);
      setShowLioPanel(false);
    }
    showToast('Contoh dihapus. Rak belajarmu sekarang bersih dan siap dipakai.');
  }, [activeDocId, showToast]);

  const updateDoc = useCallback((docId: string, updater: (prev: WorkspaceDoc) => WorkspaceDoc) => {
    setWorkspace((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === docId ? updater(d) : d)),
    }));
  }, []);

  const activeDoc = useMemo(
    () => (activeDocId ? workspace.docs.find((d) => d.id === activeDocId && !d.deletedAt) || null : null),
    [workspace.docs, activeDocId]
  );

  const trashedDocs = useMemo(
    () => workspace.docs.filter((d) => Boolean(d.deletedAt)),
    [workspace.docs]
  );

  const activeBookDeck = useMemo(() => {
    if (!activeDoc) return null;
    return workspace.decks.find((d) => d.sourceDocId === activeDoc.id) || null;
  }, [workspace.decks, activeDoc]);

  const activeBookContext = useMemo(
    () => buildBookContext(activeDoc, workspace.decks),
    [activeDoc, workspace.decks]
  );

  const isDocLockedAndHidden = Boolean(
    activeDoc && activeDoc.lockedPinHash && !unlockedDocIds.has(activeDoc.id)
  );

  // Navigation actions
  const goToTab = useCallback((tab: PrimaryTab) => {
    setActiveDocId(null);
    setShowLioPanel(false);
    setShowBookActionsMenu(false);
    setActiveTab(tab);
    if (tab !== 'study') setTargetDeckId(null);
  }, []);

  const openDocument = useCallback(
    (docId: string) => {
      const target = workspace.docs.find((d) => d.id === docId && !d.deletedAt);
      if (!target) return;
      setActiveDocId(docId);
      setBookMode(target.kind === 'note' || target.kind === 'docx' ? 'note' : 'canvas');
      setShowBookActionsMenu(false);
    },
    [workspace.docs]
  );

  const openLioWithDoc = useCallback((docId?: string | null) => {
    setLioTargetDocId(docId || null);
    setActiveDocId(null);
    setShowLioPanel(false);
    setActiveTab('lio');
  }, []);

  // Flashcard helpers linked to a book
  const addCardsToDoc = useCallback(
    (docId: string | null, title: string, newCards: { front: string; back: string }[]) => {
      if (newCards.length === 0) return;
      const stamped: Flashcard[] = newCards.map((c, idx) => ({
        id: `fc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        front: c.front,
        back: c.back,
        status: 'new',
      }));
      setWorkspace((prev) => {
        const existing = docId ? prev.decks.find((d) => d.sourceDocId === docId) : undefined;
        if (existing) {
          return {
            ...prev,
            decks: prev.decks.map((d) =>
              d.id === existing.id
                ? { ...d, cards: [...d.cards, ...stamped], updatedAt: Date.now() }
                : d
            ),
          };
        }
        const sourceDoc = docId ? prev.docs.find((d) => d.id === docId) : undefined;
        const created: StudyDeck = {
          id: `deck-${Date.now()}`,
          title: title || sourceDoc?.title || 'Dek Baru',
          color: sourceDoc?.themeAccent || sourceDoc?.coverColor || '#D97706',
          sourceDocId: docId || undefined,
          cards: stamped,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        return { ...prev, decks: [created, ...prev.decks] };
      });
      showToast(`${stamped.length} kartu ditambahkan ke Belajar.`);
    },
    [showToast]
  );

  const rateActiveBookCard = useCallback(
    (cardId: string, status: Flashcard['status']) => {
      if (!activeDoc) return;
      setWorkspace((prev) => ({
        ...prev,
        decks: prev.decks.map((d) =>
          d.sourceDocId === activeDoc.id
            ? {
                ...d,
                updatedAt: Date.now(),
                cards: d.cards.map((c) =>
                  c.id === cardId ? { ...c, status, lastReviewedAt: Date.now() } : c
                ),
              }
            : d
        ),
      }));
    },
    [activeDoc]
  );

  const deleteActiveBookCard = useCallback(
    (cardId: string) => {
      if (!activeDoc) return;
      setWorkspace((prev) => ({
        ...prev,
        decks: prev.decks.map((d) =>
          d.sourceDocId === activeDoc.id
            ? { ...d, updatedAt: Date.now(), cards: d.cards.filter((c) => c.id !== cardId) }
            : d
        ),
      }));
    },
    [activeDoc]
  );

  const handleGenerateFlashcardsFromNote = (doc: WorkspaceDoc) => {
    const cards: { front: string; back: string }[] = [];
    for (const sec of doc.sections) {
      if (sec.heading.trim() && sec.content.trim()) {
        cards.push({ front: sec.heading.trim(), back: sec.content.trim() });
      }
    }
    const parsed = new DOMParser().parseFromString(doc.noteHtml || '', 'text/html');
    parsed.querySelectorAll('h1, h2, h3').forEach((h) => {
      const next = h.nextElementSibling;
      if (h.textContent?.trim() && next?.textContent?.trim()) {
        cards.push({
          front: h.textContent.trim(),
          back: next.textContent.trim().slice(0, 260),
        });
      }
    });
    if (cards.length === 0 && doc.tasks.length > 0) {
      doc.tasks.slice(0, 6).forEach((t) => {
        cards.push({
          front: `Target: ${t.text}`,
          back: t.checked ? 'Status: Selesai' : 'Status: Belum selesai — segera kerjakan.',
        });
      });
    }
    if (cards.length === 0) {
      const snippet = stripHtmlPreview(doc.noteHtml).slice(0, 200);
      cards.push({
        front: `Ringkas poin utama dari "${doc.title}"`,
        back: snippet || 'Tambahkan jawaban di sini.',
      });
    }
    addCardsToDoc(doc.id, doc.title, cards);
    setBookMode('cards');
  };

  const handleSwitchBookMode = (mode: 'note' | 'canvas' | 'cards') => {
    if (mode === 'canvas' && activeDoc && activeDoc.pages.length === 0) {
      updateDoc(activeDoc.id, (prev) => ({
        ...prev,
        pages: [createBlankPage('ruled', 'cream', 820, 1080)],
        activePageIndex: 0,
        updatedAt: Date.now(),
      }));
    }
    setBookMode(mode);
  };

  // Document creation & import
  const handleCreateDocument = (opts: {
    type: 'notebook' | 'note' | 'whiteboard';
    title: string;
    folderId: string | null;
    template: PaperTemplate;
    tone: PaperTone;
    coverColor: string;
    coverPattern: 'minimal' | 'linen' | 'grid' | 'arch' | 'stripe';
    orientation: 'portrait' | 'landscape';
  }) => {
    const now = Date.now();
    const id = `doc-${opts.type}-${now}-${Math.random().toString(36).slice(2, 5)}`;
    const width =
      opts.type === 'whiteboard' ? 2400 : opts.orientation === 'landscape' ? 1080 : 820;
    const height =
      opts.type === 'whiteboard' ? 1600 : opts.orientation === 'landscape' ? 680 : 1080;

    const newDoc: WorkspaceDoc = {
      id,
      title: opts.title,
      kind: opts.type,
      folderId: opts.folderId,
      pinned: false,
      isQuickNote: false,
      lockedPinHash: null,
      tags: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      coverColor: opts.coverColor,
      coverPattern: opts.coverPattern,
      noteHtml: opts.type === 'note' ? '<p></p>' : '',
      tasks: [],
      autoSortTasks: true,
      sections: [],
      serifFont: false,
      pages: opts.type === 'note' ? [] : [createBlankPage(opts.template, opts.tone, width, height)],
      outlines: [],
      activePageIndex: 0,
    };

    setWorkspace((prev) => ({ ...prev, docs: [newDoc, ...prev.docs] }));
    setNewDocModalType(null);
    setActiveDocId(newDoc.id);
    setBookMode(newDoc.kind === 'note' ? 'note' : 'canvas');
    showToast(`${docKindLabel(newDoc.kind)} "${newDoc.title}" dibuat.`);
  };

  const handleImportFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;

    for (const file of fileArr) {
      const lower = file.name.toLowerCase();
      try {
        let imported: WorkspaceDoc;
        if (lower.endsWith('.pdf')) {
          setImportingLabel(`Membuka PDF: ${file.name}...`);
          imported = await importPdfFile(file, null, setImportingLabel);
        } else if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) {
          setImportingLabel(`Membuka presentasi: ${file.name}...`);
          imported = await importPptxFile(file, null, setImportingLabel);
        } else if (
          lower.endsWith('.docx') ||
          lower.endsWith('.doc') ||
          lower.endsWith('.md') ||
          lower.endsWith('.txt')
        ) {
          setImportingLabel(`Membuka dokumen: ${file.name}...`);
          imported = await importWordOrTextFile(file, null, setImportingLabel);
        } else {
          showToast(`Format ${file.name} belum didukung. Gunakan PDF, PPTX, DOCX, MD, atau TXT.`);
          continue;
        }

        setWorkspace((prev) => ({ ...prev, docs: [imported, ...prev.docs] }));
        setActiveDocId(imported.id);
        setBookMode(imported.kind === 'docx' || imported.kind === 'note' ? 'note' : 'canvas');
        showToast(`"${file.name}" siap dibuka!`);
      } catch (err) {
        console.error('Import error:', err);
        showToast(`Gagal mengimpor "${file.name}". Pastikan file tidak rusak atau terenkripsi.`);
      } finally {
        setImportingLabel(null);
      }
    }
  };

  const createFolderByName = useCallback(
    (rawName: string) => {
      const name = rawName.trim();
      if (!name) return;
      const folder: Folder = {
        id: `folder-${Date.now()}`,
        name,
        color: FOLDER_COLORS[workspace.folders.length % FOLDER_COLORS.length],
        parentId: null,
        createdAt: Date.now(),
      };
      setWorkspace((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
      showToast(`Rak "${name}" ditambahkan.`);
    },
    [workspace.folders.length, showToast]
  );

  const duplicateDoc = (source: WorkspaceDoc) => {
    const clone: WorkspaceDoc = JSON.parse(JSON.stringify(source));
    const now = Date.now();
    clone.id = `doc-dup-${now}-${Math.random().toString(36).slice(2, 5)}`;
    clone.title = `${source.title} (Salinan)`;
    clone.createdAt = now;
    clone.updatedAt = now;
    clone.deletedAt = null;
    setWorkspace((prev) => ({ ...prev, docs: [clone, ...prev.docs] }));
    setActiveDocId(clone.id);
    showToast('Salinan buku dibuat.');
  };

  const moveToTrash = (docId: string) => {
    updateDoc(docId, (prev) => ({ ...prev, deletedAt: Date.now(), pinned: false }));
    if (activeDocId === docId) setActiveDocId(null);
    setShowBookActionsMenu(false);
    showToast('Dipindahkan ke Baru Dihapus (tersimpan 30 hari).');
  };

  const restoreFromTrash = (docId: string) => {
    updateDoc(docId, (prev) => ({ ...prev, deletedAt: null, updatedAt: Date.now() }));
    showToast('Buku berhasil dipulihkan.');
  };

  const deletePermanently = (docId: string) => {
    setWorkspace((prev) => ({ ...prev, docs: prev.docs.filter((d) => d.id !== docId) }));
    showToast('Buku dihapus permanen.');
  };

  const emptyTrash = () => {
    setWorkspace((prev) => ({ ...prev, docs: prev.docs.filter((d) => !d.deletedAt) }));
    showToast('Sampah dikosongkan.');
  };

  const showFloatingDock = !activeDoc;

  return (
    <div
      className="h-screen w-screen liquid-backdrop text-[#18181B] dark:text-[#F4F4F5] overflow-hidden relative flex flex-col p-2.5 sm:p-3 lg:p-4 gap-2.5 sm:gap-3"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) handleImportFiles(e.dataTransfer.files);
      }}
    >
      {/* Ultra-minimal iOS-inspired top header: logo + name only, plus quiet trash & theme */}
      <header className="glass h-12 shrink-0 rounded-2xl flex items-center justify-between px-3 sm:px-4 select-none z-30">
        <button
          type="button"
          onClick={() => goToTab('home')}
          className="flex items-center gap-2 px-1 py-1 rounded-xl hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
          title="Kembali ke Rumah"
        >
          <span className="w-6 h-6 rounded-lg bg-amber-500/18 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-3.5 h-3.5" />
          </span>
          <span
            className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FolioNote
          </span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowTrashModal(true)}
            className="relative p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title="Baru Dihapus"
            aria-label="Baru Dihapus"
          >
            <Trash2 className="w-4 h-4" />
            {trashedDocs.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
            aria-label={darkMode ? 'Mode Terang' : 'Mode Gelap'}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Hidden global file input for + orb Impor & HomeView */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.pptx,.ppt,.docx,.doc,.md,.txt"
        onChange={(e) => {
          if (e.target.files?.length) handleImportFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Main Stage */}
      <div className="flex-1 flex min-h-0 gap-3 relative">
        <main className="glass-strong flex-1 min-w-0 min-h-0 rounded-3xl overflow-hidden flex flex-col">
          {!activeDoc ? (
            activeTab === 'home' ? (
              <HomeView
                docs={workspace.docs}
                folders={workspace.folders}
                decks={workspace.decks}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onOpenDoc={openDocument}
                onTogglePin={(docId) =>
                  updateDoc(docId, (p) => ({ ...p, pinned: !p.pinned }))
                }
                onToggleTask={(docId, taskId) =>
                  updateDoc(docId, (p) => ({
                    ...p,
                    updatedAt: Date.now(),
                    tasks: p.tasks.map((t) =>
                      t.id === taskId ? { ...t, checked: !t.checked } : t
                    ),
                  }))
                }
                onOpenFolder={() => {
                  // Stay on library shelf view with folder focused via search/scroll
                }}
                onOpenFilter={(filter) => {
                  if (filter === 'study') goToTab('study');
                }}
                onCreateDoc={(type) => setNewDocModalType(type)}
                onCreateFolder={createFolderByName}
                onImportClick={() => fileInputRef.current?.click()}
                onOpenDeck={(deckId) => {
                  setTargetDeckId(deckId || null);
                  goToTab('study');
                }}
                onCustomizeCover={(docId) => setCustomizingCoverDocId(docId)}
                hasSampleData={hasSampleData}
                onClearSamples={handleClearSamples}
              />
            ) : activeTab === 'study' ? (
              <StudySetsView
                decks={workspace.decks}
                docs={workspace.docs}
                initialDeckId={targetDeckId}
                onChangeDecks={(updater) =>
                  setWorkspace((prev) => ({ ...prev, decks: updater(prev.decks) }))
                }
                onToggleTask={(docId, taskId) =>
                  updateDoc(docId, (p) => ({
                    ...p,
                    updatedAt: Date.now(),
                    tasks: p.tasks.map((t) =>
                      t.id === taskId ? { ...t, checked: !t.checked } : t
                    ),
                  }))
                }
                onOpenDoc={openDocument}
                onAskLio={openLioWithDoc}
              />
            ) : (
              <LioView
                docs={workspace.docs}
                decks={workspace.decks}
                initialDocId={lioTargetDocId}
                onOpenDoc={openDocument}
                onAddFlashcardsToBook={addCardsToDoc}
              />
            )
          ) : isDocLockedAndHidden ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-5">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                Buku Ini Terkunci
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 mb-6 max-w-sm">
                Masukkan PIN 4 digit untuk membuka &ldquo;{activeDoc.title}&rdquo;.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goToTab('home')}
                  className="px-4 py-2.5 text-xs font-medium rounded-xl glass-tile cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={() => setPinModal({ mode: 'unlock', doc: activeDoc })}
                  className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 transition-colors cursor-pointer"
                >
                  Buka dengan PIN
                </button>
              </div>
            </div>
          ) : (
            /* Unified Book Stage: ← Rumah | Catatan · Kanvas/PDF · Kartu | Sampul · Lio · ⋯ */
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b glass-divider overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => goToTab('home')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
                    title="Kembali ke Rumah"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Rumah</span>
                  </button>

                  <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-black/[0.045] dark:bg-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => handleSwitchBookMode('note')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        bookMode === 'note'
                          ? 'bg-white/95 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Catatan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchBookMode('canvas')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        bookMode === 'canvas'
                          ? 'bg-white/95 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Kanvas</span>
                      {activeDoc.pages.length > 0 && (
                        <span className="text-[10px] opacity-65 tabular-nums">
                          {activeDoc.pages.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchBookMode('cards')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        bookMode === 'cards'
                          ? 'bg-white/95 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Kartu</span>
                      {(activeBookDeck?.cards.length || 0) > 0 && (
                        <span className="text-[10px] opacity-65 tabular-nums">
                          {activeBookDeck?.cards.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCustomizingCoverDocId(activeDoc.id)}
                    className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl glass-tile text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                    title="Hias sampul & font judul buku"
                  >
                    <Palette className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="hidden sm:inline">Sampul</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLioPanel((v) => !v)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      showLioPanel
                        ? 'bg-amber-600 text-white'
                        : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200'
                    }`}
                    title="Bahas buku ini bareng Lio"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Lio</span>
                  </button>

                  <div ref={bookActionsRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setShowBookActionsMenu((v) => !v)}
                      className="p-1.5 rounded-xl text-zinc-500 hover:bg-white/55 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Opsi buku"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {showBookActionsMenu && (
                      <div className="absolute right-0 top-full mt-2 w-44 rounded-2xl glass-float p-1.5 z-50 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            updateDoc(activeDoc.id, (p) => ({ ...p, pinned: !p.pinned }));
                            setShowBookActionsMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Pin className="w-3.5 h-3.5" />
                          <span>{activeDoc.pinned ? 'Lepas Sematan' : 'Sematkan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            duplicateDoc(activeDoc);
                            setShowBookActionsMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplikat Buku</span>
                        </button>
                        <div className="my-1 border-t glass-divider" />
                        <button
                          type="button"
                          onClick={() => moveToTrash(activeDoc.id)}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus ke Sampah</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                {bookMode === 'note' ? (
                  <RichNoteEditor
                    key={`note-${activeDoc.id}`}
                    doc={activeDoc}
                    allDocs={workspace.docs}
                    onChange={(updater) => updateDoc(activeDoc.id, updater)}
                    onNavigateDoc={openDocument}
                    onToggleLock={() =>
                      setPinModal({
                        mode: activeDoc.lockedPinHash ? 'remove' : 'set',
                        doc: activeDoc,
                      })
                    }
                    onGenerateFlashcards={handleGenerateFlashcardsFromNote}
                  />
                ) : bookMode === 'canvas' ? (
                  <CanvasWorkspace
                    key={`canvas-${activeDoc.id}`}
                    doc={activeDoc}
                    onChange={(updater) => updateDoc(activeDoc.id, updater)}
                    onToggleLock={() =>
                      setPinModal({
                        mode: activeDoc.lockedPinHash ? 'remove' : 'set',
                        doc: activeDoc,
                      })
                    }
                  />
                ) : (
                  <BookFlashcardsTab
                    doc={activeDoc}
                    deck={activeBookDeck}
                    bookContext={activeBookContext}
                    onAddCards={(cards) => addCardsToDoc(activeDoc.id, activeDoc.title, cards)}
                    onRateCard={rateActiveBookCard}
                    onDeleteCard={deleteActiveBookCard}
                    onExtractFromNote={() => handleGenerateFlashcardsFromNote(activeDoc)}
                  />
                )}
              </div>
            </div>
          )}
        </main>

        {/* Slide-over Lio Panel inside an open book */}
        {showLioPanel && activeDoc && !isDocLockedAndHidden && (
          isTabletUp ? (
            <AiTutorPanel
              doc={activeDoc}
              bookContext={activeBookContext}
              cardCount={activeBookDeck?.cards.length || 0}
              onClose={() => setShowLioPanel(false)}
              onGenerateFlashcards={(cards) => addCardsToDoc(activeDoc.id, activeDoc.title, cards)}
            />
          ) : (
            <div className="fixed inset-0 z-40 flex justify-end p-3 bg-slate-950/30 dark:bg-black/55 backdrop-blur-xs">
              <div className="flex-1" onClick={() => setShowLioPanel(false)} />
              <AiTutorPanel
                doc={activeDoc}
                bookContext={activeBookContext}
                cardCount={activeBookDeck?.cards.length || 0}
                onClose={() => setShowLioPanel(false)}
                onGenerateFlashcards={(cards) => addCardsToDoc(activeDoc.id, activeDoc.title, cards)}
              />
            </div>
          )
        )}
      </div>

      {/* Iconic iOS-style Floating Liquid Glass Bottom Dock: Rumah · Belajar · Lio + Orb '+' */}
      {showFloatingDock && (
        <nav
          aria-label="Navigasi utama"
          className="fixed bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 select-none"
        >
          <div className="glass-refractive rounded-full p-1.5 flex items-center gap-1">
            <button
              type="button"
              onClick={() => goToTab('home')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer ${
                activeTab === 'home'
                  ? 'bg-white/92 dark:bg-white/[0.16] text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Rumah</span>
            </button>

            <button
              type="button"
              onClick={() => goToTab('study')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer ${
                activeTab === 'study'
                  ? 'bg-white/92 dark:bg-white/[0.16] text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/[0.08]'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Belajar</span>
            </button>

            <button
              type="button"
              onClick={() => goToTab('lio')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer ${
                activeTab === 'lio'
                  ? 'bg-white/92 dark:bg-white/[0.16] text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Lio</span>
            </button>
          </div>

          <div ref={quickCreateRef} className="relative">
            {showQuickCreateMenu && (
              <div className="absolute bottom-full right-0 mb-3 w-52 rounded-2xl glass-float p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickCreateMenu(false);
                    setNewDocModalType('note');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Catatan Baru</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickCreateMenu(false);
                    setNewDocModalType('notebook');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Notebook</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickCreateMenu(false);
                    setNewDocModalType('whiteboard');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <InfinityIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Whiteboard</span>
                </button>
                <div className="my-1 border-t glass-divider" />
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickCreateMenu(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                  <span>Impor PDF / PPTX / DOCX</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowQuickCreateMenu((v) => !v)}
              className="w-12 h-12 rounded-full glass-refractive flex items-center justify-center text-amber-700 dark:text-amber-300 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              title="Buat atau Impor"
              aria-label="Buat atau Impor"
              aria-expanded={showQuickCreateMenu}
            >
              <Plus
                className={`w-5 h-5 transition-transform duration-200 ${
                  showQuickCreateMenu ? 'rotate-45' : ''
                }`}
              />
            </button>
          </div>
        </nav>
      )}

      {/* Trash / Recently Deleted Modal */}
      {showTrashModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl glass-float overflow-hidden flex flex-col max-h-[75vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b glass-divider">
              <div>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Baru Dihapus
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Tersimpan 30 hari sebelum dihapus permanen.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {trashedDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={emptyTrash}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline px-2 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowTrashModal(false)}
                  className="p-1.5 rounded-xl text-zinc-500 hover:bg-white/55 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-4 space-y-2">
              {trashedDocs.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">
                  Tidak ada buku di sampah.
                </p>
              ) : (
                trashedDocs.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl glass-tile"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-zinc-500">{docKindLabel(item.kind)}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => restoreFromTrash(item.id)}
                        className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/15 cursor-pointer"
                        title="Pulihkan"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePermanently(item.id)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/15 cursor-pointer"
                        title="Hapus Permanen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drag & Drop Global Upload Overlay */}
      {dragOver && (
        <div className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-3xl border-2 border-dashed border-amber-400 glass-float p-10 text-center">
            <Upload className="w-8 h-8 text-amber-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Lepaskan File untuk Diimpor
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">
              Mendukung PDF, PPTX, DOCX/DOC, Markdown, dan TXT.
            </p>
          </div>
        </div>
      )}

      {/* Import Progress Modal */}
      {importingLabel && (
        <div className="fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="rounded-2xl glass-float px-6 py-4 flex items-center gap-3">
            <div className="w-4 h-4 rounded-full border-2 border-amber-600 border-t-transparent animate-spin" />
            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
              {importingLabel}
            </span>
          </div>
        </div>
      )}

      {/* Custom Book Cover & Typography Modal */}
      {customizingCoverDocId && (() => {
        const target = workspace.docs.find((d) => d.id === customizingCoverDocId);
        if (!target) return null;
        return (
          <BookCoverModal
            doc={target}
            onClose={() => setCustomizingCoverDocId(null)}
            onSave={(patch) => {
              updateDoc(target.id, (prev) => ({ ...prev, ...patch }));
              showToast('Sampul buku diperbarui.');
            }}
          />
        );
      })()}

      {/* New Document Modal */}
      {newDocModalType && (
        <NewDocumentModal
          initialType={newDocModalType}
          folders={workspace.folders}
          defaultFolderId={null}
          onCreate={handleCreateDocument}
          onClose={() => setNewDocModalType(null)}
        />
      )}

      {/* PIN Lock / Unlock Modal */}
      {pinModal && (
        <PinLockModal
          mode={pinModal.mode}
          docTitle={pinModal.doc.title}
          expectedHash={pinModal.doc.lockedPinHash}
          onClose={() => setPinModal(null)}
          onSuccess={(newHash) => {
            const targetId = pinModal.doc.id;
            if (pinModal.mode === 'unlock') {
              setUnlockedDocIds((prev) => new Set(prev).add(targetId));
            } else if (pinModal.mode === 'set') {
              updateDoc(targetId, (p) => ({ ...p, lockedPinHash: newHash, updatedAt: Date.now() }));
              setUnlockedDocIds((prev) => new Set(prev).add(targetId));
              showToast('Buku dikunci dengan PIN.');
            } else if (pinModal.mode === 'remove') {
              updateDoc(targetId, (p) => ({ ...p, lockedPinHash: null, updatedAt: Date.now() }));
              showToast('Kunci PIN dihapus.');
            }
            setPinModal(null);
          }}
        />
      )}

      {/* Floating Glass Toast */}
      {toast && (
        <div
          className={`fixed right-6 z-50 px-4 py-2.5 rounded-2xl glass-float text-zinc-900 dark:text-zinc-50 text-xs font-semibold ${
            showFloatingDock ? 'bottom-24' : 'bottom-6'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
