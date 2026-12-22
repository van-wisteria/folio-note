import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Copy,
  FileSpreadsheet,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  GraduationCap,
  Hash,
  Infinity as InfinityIcon,
  LayoutGrid,
  List,
  Lock,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  DocKind,
  Folder,
  PaperTemplate,
  PaperTone,
  SmartFolder,
  StudyDeck,
  WorkspaceDoc,
  WorkspaceState,
} from './types/workspace';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { NewDocumentModal } from './components/NewDocumentModal';
import { PinLockModal } from './components/PinLockModal';
import { PomodoroTimer } from './components/PomodoroTimer';
import { RichNoteEditor } from './components/RichNoteEditor';
import { StudySetsView } from './components/StudySetsView';
import {
  importPdfFile,
  importPptxFile,
  importWordOrTextFile,
} from './lib/documentIO';
import { FOLDER_COLORS } from './lib/paperTemplates';
import {
  createBlankPage,
  createStarterWorkspace,
  loadWorkspaceState,
  saveWorkspaceState,
} from './lib/storage';

type NavFilter =
  | { type: 'all' }
  | { type: 'quick' }
  | { type: 'canvas' }
  | { type: 'pinned' }
  | { type: 'trash' }
  | { type: 'study' }
  | { type: 'folder'; id: string }
  | { type: 'smart'; id: string };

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

function docKindIcon(kind: DocKind, className = 'w-3.5 h-3.5') {
  switch (kind) {
    case 'note':
      return <FileText className={className} />;
    case 'notebook':
      return <BookOpen className={className} />;
    case 'whiteboard':
      return <InfinityIcon className={className} />;
    case 'pdf':
      return <FileSpreadsheet className={className} />;
    case 'pptx':
      return <Presentation className={className} />;
    case 'docx':
      return <FileText className={className} />;
  }
}

function stripHtmlPreview(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatShortTime(ts: number): string {
  const now = new Date();
  const d = new Date(ts);
  const sameDay =
    now.getFullYear() === d.getFullYear() &&
    now.getMonth() === d.getMonth() &&
    now.getDate() === d.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => createStarterWorkspace());
  const [hydrated, setHydrated] = useState(false);

  // Navigation & UI layout
  const [nav, setNav] = useState<NavFilter>({ type: 'all' });
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'gallery'>('list');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'title'>('updated');
  const [showSidebar, setShowSidebar] = useState(true);
  const [showListColumn, setShowListColumn] = useState(true);

  // Multi-tab workspace
  const [openTabIds, setOpenTabIds] = useState<string[]>(['doc-welcome-note', 'doc-cornell-notebook']);
  const [activeDocId, setActiveDocId] = useState<string | null>('doc-welcome-note');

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

  // Unlocked PIN session cache
  const [unlockedDocIds, setUnlockedDocIds] = useState<Set<string>>(new Set());
  const [pinModal, setPinModal] = useState<{
    mode: 'set' | 'unlock' | 'remove';
    doc: WorkspaceDoc;
  } | null>(null);

  // Modals & Import states
  const [newDocModalType, setNewDocModalType] = useState<'notebook' | 'note' | 'whiteboard' | null>(
    null
  );
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingSmart, setCreatingSmart] = useState(false);
  const [newSmartName, setNewSmartName] = useState('');
  const [newSmartTag, setNewSmartTag] = useState('');

  const [importingLabel, setImportingLabel] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  // Load persisted workspace from IndexedDB
  useEffect(() => {
    let active = true;
    loadWorkspaceState().then((loaded) => {
      if (!active) return;
      // Purge trash items older than 30 days automatically
      const cutoff = Date.now() - THIRTY_DAYS_MS;
      const cleaned: WorkspaceState = {
        ...loaded,
        docs: loaded.docs.filter((d) => !d.deletedAt || d.deletedAt > cutoff),
      };
      setWorkspace(cleaned);
      const firstActive = cleaned.docs.find((d) => !d.deletedAt);
      if (firstActive) {
        setActiveDocId(firstActive.id);
        setOpenTabIds(cleaned.docs.filter((d) => !d.deletedAt).slice(0, 2).map((d) => d.id));
      }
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

  // All non-deleted tags for Tag Browser
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of workspace.docs) {
      if (d.deletedAt) continue;
      for (const t of d.tags) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [workspace.docs]);

  // Filter documents for middle column
  const filteredDocs = useMemo(() => {
    const isTrash = nav.type === 'trash';
    let list = workspace.docs.filter((d) => (isTrash ? Boolean(d.deletedAt) : !d.deletedAt));

    if (nav.type === 'quick') {
      list = list.filter((d) => d.isQuickNote);
    } else if (nav.type === 'canvas') {
      list = list.filter((d) => d.kind !== 'note' && d.kind !== 'docx');
    } else if (nav.type === 'pinned') {
      list = list.filter((d) => d.pinned);
    } else if (nav.type === 'folder') {
      list = list.filter((d) => d.folderId === nav.id);
    } else if (nav.type === 'smart') {
      const sf = workspace.smartFolders.find((s) => s.id === nav.id);
      if (sf) {
        list = list.filter((d) => {
          if (sf.rules.hasUncheckedTasks && !d.tasks.some((t) => !t.checked)) return false;
          if (sf.rules.importedOnly && !['pdf', 'pptx', 'docx'].includes(d.kind)) return false;
          if (sf.rules.pinnedOnly && !d.pinned) return false;
          if (sf.rules.tags?.length && !sf.rules.tags.every((t) => d.tags.includes(t))) return false;
          if (sf.rules.kinds?.length && !sf.rules.kinds.includes(d.kind)) return false;
          return true;
        });
      }
    }

    // Multi-tag intersection filter
    if (selectedTags.length > 0 && !isTrash) {
      list = list.filter((d) => selectedTags.every((t) => d.tags.includes(t)));
    }

    // Full-text search (title, note body, tasks, tags, PDF/PPTX extracted text)
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((d) => {
        if (d.title.toLowerCase().includes(q)) return true;
        if (d.tags.some((t) => t.toLowerCase().includes(q))) return true;
        if (d.sourceFileName?.toLowerCase().includes(q)) return true;
        if (stripHtmlPreview(d.noteHtml).toLowerCase().includes(q)) return true;
        if (d.tasks.some((t) => t.text.toLowerCase().includes(q))) return true;
        if (d.pages.some((p) => p.extractedText?.toLowerCase().includes(q))) return true;
        if (d.pages.some((p) => p.textBoxes.some((tb) => tb.text.toLowerCase().includes(q)))) {
          return true;
        }
        return false;
      });
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });
  }, [workspace.docs, workspace.smartFolders, nav, selectedTags, searchQuery, sortBy]);

  // Apple Notes chronological sections (Pinned, Today, Previous 7 Days, Older)
  const groupedDocs = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();
    const weekAgoTs = todayTs - 7 * 24 * 60 * 60 * 1000;

    const pinned: WorkspaceDoc[] = [];
    const today: WorkspaceDoc[] = [];
    const week: WorkspaceDoc[] = [];
    const older: WorkspaceDoc[] = [];

    for (const d of filteredDocs) {
      if (nav.type !== 'trash' && d.pinned) {
        pinned.push(d);
      } else if (d.updatedAt >= todayTs) {
        today.push(d);
      } else if (d.updatedAt >= weekAgoTs) {
        week.push(d);
      } else {
        older.push(d);
      }
    }

    const groups: { label: string; items: WorkspaceDoc[] }[] = [];
    if (pinned.length) groups.push({ label: 'Disematkan', items: pinned });
    if (today.length) groups.push({ label: 'Hari Ini', items: today });
    if (week.length) groups.push({ label: '7 Hari Terakhir', items: week });
    if (older.length) groups.push({ label: 'Sebelumnya', items: older });
    return groups;
  }, [filteredDocs, nav.type]);

  const openDocument = useCallback((docId: string) => {
    setActiveDocId(docId);
    setOpenTabIds((prev) => (prev.includes(docId) ? prev : [...prev.slice(-7), docId]));
    setNav((prev) => (prev.type === 'study' ? { type: 'all' } : prev));
  }, []);

  const closeTab = (docId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenTabIds((prev) => {
      const next = prev.filter((id) => id !== docId);
      if (activeDocId === docId) {
        setActiveDocId(next[next.length - 1] || null);
      }
      return next;
    });
  };

  const updateDoc = useCallback((docId: string, updater: (prev: WorkspaceDoc) => WorkspaceDoc) => {
    setWorkspace((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === docId ? updater(d) : d)),
    }));
  }, []);

  const activeDoc = useMemo(
    () => workspace.docs.find((d) => d.id === activeDocId) || null,
    [workspace.docs, activeDocId]
  );

  // Create new Note / Notebook / Whiteboard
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
      isQuickNote: nav.type === 'quick',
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
    openDocument(newDoc.id);
    showToast(`${docKindLabel(newDoc.kind)} "${newDoc.title}" berhasil dibuat.`);
  };

  // File Import Handler (PDF, PPTX, PPT, DOCX, DOC, MD, TXT)
  const handleImportFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;
    const targetFolder = nav.type === 'folder' ? nav.id : null;

    for (const file of fileArr) {
      const lower = file.name.toLowerCase();
      try {
        let imported: WorkspaceDoc;
        if (lower.endsWith('.pdf')) {
          setImportingLabel(`Membuka PDF: ${file.name}...`);
          imported = await importPdfFile(file, targetFolder, setImportingLabel);
        } else if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) {
          setImportingLabel(`Membuka presentasi: ${file.name}...`);
          imported = await importPptxFile(file, targetFolder, setImportingLabel);
        } else if (
          lower.endsWith('.docx') ||
          lower.endsWith('.doc') ||
          lower.endsWith('.md') ||
          lower.endsWith('.txt')
        ) {
          setImportingLabel(`Membuka dokumen: ${file.name}...`);
          imported = await importWordOrTextFile(file, targetFolder, setImportingLabel);
        } else {
          showToast(`Format ${file.name} belum didukung. Gunakan PDF, PPTX, DOCX, MD, atau TXT.`);
          continue;
        }

        setWorkspace((prev) => ({ ...prev, docs: [imported, ...prev.docs] }));
        openDocument(imported.id);
        showToast(`"${file.name}" siap diedit!`);
      } catch (err) {
        console.error('Import error:', err);
        showToast(`Gagal mengimpor "${file.name}". Pastikan file tidak rusak atau terenkripsi.`);
      } finally {
        setImportingLabel(null);
      }
    }
  };

  // Trash / Restore / Delete Permanently
  const moveToTrash = (docId: string) => {
    updateDoc(docId, (prev) => ({ ...prev, deletedAt: Date.now(), pinned: false }));
    setOpenTabIds((prev) => prev.filter((id) => id !== docId));
    if (activeDocId === docId) setActiveDocId(null);
    showToast('Dipindahkan ke Baru Dihapus (tersimpan 30 hari).');
  };

  const restoreFromTrash = (docId: string) => {
    updateDoc(docId, (prev) => ({ ...prev, deletedAt: null, updatedAt: Date.now() }));
    showToast('Dokumen berhasil dipulihkan.');
  };

  const deletePermanently = (docId: string) => {
    setWorkspace((prev) => ({ ...prev, docs: prev.docs.filter((d) => d.id !== docId) }));
    if (activeDocId === docId) setActiveDocId(null);
    showToast('Dokumen dihapus permanen.');
  };

  const emptyTrash = () => {
    setWorkspace((prev) => ({ ...prev, docs: prev.docs.filter((d) => !d.deletedAt) }));
    showToast('Folder Baru Dihapus telah dikosongkan.');
  };

  const duplicateDoc = (source: WorkspaceDoc) => {
    const clone: WorkspaceDoc = JSON.parse(JSON.stringify(source));
    const now = Date.now();
    clone.id = `doc-dup-${now}-${Math.random().toString(36).slice(2, 5)}`;
    clone.title = `${source.title} (Salinan)`;
    clone.createdAt = now;
    clone.updatedAt = now;
    clone.deletedAt = null;
    setWorkspace((prev) => ({ ...prev, docs: [clone, ...prev.docs] }));
    openDocument(clone.id);
    showToast('Salinan dokumen dibuat.');
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    const folder: Folder = {
      id: `folder-${Date.now()}`,
      name,
      color: FOLDER_COLORS[workspace.folders.length % FOLDER_COLORS.length],
      parentId: null,
      createdAt: Date.now(),
    };
    setWorkspace((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
    setNewFolderName('');
    setCreatingFolder(false);
    setNav({ type: 'folder', id: folder.id });
  };

  const handleCreateSmartFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSmartName.trim();
    const tag = newSmartTag.trim().replace(/^#/, '').toLowerCase();
    if (!name || !tag) return;
    const sf: SmartFolder = {
      id: `smart-${Date.now()}`,
      name,
      color: FOLDER_COLORS[(workspace.smartFolders.length + 2) % FOLDER_COLORS.length],
      rules: { tags: [tag] },
    };
    setWorkspace((prev) => ({ ...prev, smartFolders: [...prev.smartFolders, sf] }));
    setNewSmartName('');
    setNewSmartTag('');
    setCreatingSmart(false);
    setNav({ type: 'smart', id: sf.id });
  };

  // Generate Flashcards Deck directly from a Rich Note / DOCX
  const handleGenerateFlashcardsFromNote = (doc: WorkspaceDoc) => {
    const cards: StudyDeck['cards'] = [];
    // Extract from collapsible sections
    for (const sec of doc.sections) {
      if (sec.heading.trim() && sec.content.trim()) {
        cards.push({
          id: `fc-sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          front: sec.heading.trim(),
          back: sec.content.trim(),
          status: 'new',
        });
      }
    }
    // Extract from HTML headings + following paragraphs or table rows
    const parser = new DOMParser();
    const parsed = parser.parseFromString(doc.noteHtml || '', 'text/html');
    parsed.querySelectorAll('h1, h2, h3').forEach((h) => {
      const next = h.nextElementSibling;
      if (h.textContent?.trim() && next?.textContent?.trim()) {
        cards.push({
          id: `fc-h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          front: h.textContent.trim(),
          back: next.textContent.trim().slice(0, 260),
          status: 'new',
        });
      }
    });
    // Fallback to checklist items
    if (cards.length === 0 && doc.tasks.length > 0) {
      doc.tasks.slice(0, 6).forEach((t) => {
        cards.push({
          id: `fc-t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          front: `Target: ${t.text}`,
          back: t.checked ? 'Status: Selesai' : 'Status: Belum selesai — segera kerjakan.',
          status: 'new',
        });
      });
    }
    if (cards.length === 0) {
      const snippet = stripHtmlPreview(doc.noteHtml).slice(0, 200);
      cards.push({
        id: `fc-def-${Date.now()}`,
        front: `Ringkas poin utama dari "${doc.title}"`,
        back: snippet || 'Tambahkan jawaban di sini.',
        status: 'new',
      });
    }

    const newDeck: StudyDeck = {
      id: `deck-${Date.now()}`,
      title: `Deck: ${doc.title}`,
      color: '#D97706',
      sourceDocId: doc.id,
      cards,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setWorkspace((prev) => ({ ...prev, decks: [newDeck, ...prev.decks] }));
    setNav({ type: 'study' });
    showToast(`${cards.length} flashcard dibuat dari "${doc.title}".`);
  };

  // Sidebar counters
  const counts = useMemo(() => {
    const active = workspace.docs.filter((d) => !d.deletedAt);
    return {
      all: active.length,
      quick: active.filter((d) => d.isQuickNote).length,
      canvas: active.filter((d) => d.kind !== 'note' && d.kind !== 'docx').length,
      pinned: active.filter((d) => d.pinned).length,
      trash: workspace.docs.filter((d) => Boolean(d.deletedAt)).length,
      decks: workspace.decks.length,
    };
  }, [workspace.docs, workspace.decks]);

  const currentHeadingTitle = useMemo(() => {
    if (nav.type === 'all') return 'Semua Dokumen';
    if (nav.type === 'quick') return 'Catatan Kilat';
    if (nav.type === 'canvas') return 'Notebook, PDF & Slide';
    if (nav.type === 'pinned') return 'Disematkan';
    if (nav.type === 'trash') return 'Baru Dihapus';
    if (nav.type === 'study') return 'Study Sets';
    if (nav.type === 'folder') {
      return workspace.folders.find((f) => f.id === nav.id)?.name || 'Folder';
    }
    if (nav.type === 'smart') {
      return workspace.smartFolders.find((s) => s.id === nav.id)?.name || 'Smart Folder';
    }
    return 'Dokumen';
  }, [nav, workspace.folders, workspace.smartFolders]);

  const isDocLockedAndHidden = Boolean(
    activeDoc && activeDoc.lockedPinHash && !unlockedDocIds.has(activeDoc.id)
  );

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#F6F6F7] dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] overflow-hidden relative"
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
        if (e.dataTransfer.files?.length) {
          handleImportFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Top Multi-Tab Document Bar (Goodnotes + macOS Unified Header) */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-4 px-3 bg-[#EFEFF1] dark:bg-[#161619] border-b border-zinc-200 dark:border-zinc-800 select-none">
        {/* Zone 1: Brand Wordmark + Panel Toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSidebar((v) => !v)}
            className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title={showSidebar ? 'Sembunyikan Sidebar' : 'Tampilkan Sidebar'}
          >
            {showSidebar ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
          <span
            className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0 pr-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FolioNote
          </span>
          {nav.type !== 'study' && (
            <button
              type="button"
              onClick={() => setShowListColumn((v) => !v)}
              className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                showListColumn
                  ? 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
              }`}
              title="Tampilkan / Sembunyikan Daftar Dokumen"
            >
              {showListColumn ? 'Fokus Kanvas' : 'Daftar'}
            </button>
          )}
        </div>

        {/* Zone 2: Multi-Tab Open Documents Strip */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto min-w-0 px-1">
          {openTabIds.map((tabId) => {
            const tabDoc = workspace.docs.find((d) => d.id === tabId && !d.deletedAt);
            if (!tabDoc) return null;
            const isActive = nav.type !== 'study' && activeDocId === tabId;
            return (
              <div
                key={tabId}
                onClick={() => openDocument(tabId)}
                className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer max-w-[190px] shrink-0 transition-colors ${
                  isActive
                    ? 'bg-white dark:bg-[#232327] text-zinc-900 dark:text-zinc-100 shadow-xs border border-zinc-200/90 dark:border-zinc-700'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80'
                }`}
              >
                <span className="shrink-0 opacity-70">{docKindIcon(tabDoc.kind, 'w-3.5 h-3.5')}</span>
                <span className="truncate">{tabDoc.title}</span>
                <button
                  type="button"
                  onClick={(e) => closeTab(tabId, e)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 shrink-0"
                  title="Tutup tab"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setNewDocModalType('notebook')}
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
            title="Buka Dokumen / Notebook Baru"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Zone 3: Timer, Primary Import Action & Theme Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <PomodoroTimer />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Impor PDF / PPT / DOC</span>
          </button>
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

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title={darkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Master-Detail Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Column 1: Left Collapsible Sidebar */}
        {showSidebar && (
          <aside className="w-60 shrink-0 bg-[#EFEFF1] dark:bg-[#161619] border-r border-zinc-200 dark:border-zinc-800 flex flex-col overflow-y-auto p-3 select-none">
            {/* Quick Create Bar */}
            <div className="grid grid-cols-2 gap-1.5 mb-4">
              <button
                type="button"
                onClick={() => setNewDocModalType('note')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200/90 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:border-amber-500 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-amber-600" /> Catatan
              </button>
              <button
                type="button"
                onClick={() => setNewDocModalType('notebook')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200/90 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:border-blue-500 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-blue-600" /> Notebook
              </button>
            </div>

            {/* Library Core Views */}
            <div className="space-y-0.5 mb-5">
              <SidebarItem
                active={nav.type === 'all' && selectedTags.length === 0}
                icon={<FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                label="Semua Dokumen"
                count={counts.all}
                onClick={() => {
                  setNav({ type: 'all' });
                  setSelectedTags([]);
                }}
              />
              <SidebarItem
                active={nav.type === 'quick'}
                icon={<Zap className="w-4 h-4 text-amber-500" />}
                label="Catatan Kilat"
                count={counts.quick}
                onClick={() => {
                  setNav({ type: 'quick' });
                  setSelectedTags([]);
                }}
              />
              <SidebarItem
                active={nav.type === 'canvas'}
                icon={<BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                label="Notebook & PDF"
                count={counts.canvas}
                onClick={() => {
                  setNav({ type: 'canvas' });
                  setSelectedTags([]);
                }}
              />
              <SidebarItem
                active={nav.type === 'pinned'}
                icon={<Pin className="w-4 h-4 text-amber-600" />}
                label="Disematkan"
                count={counts.pinned}
                onClick={() => {
                  setNav({ type: 'pinned' });
                  setSelectedTags([]);
                }}
              />
              <SidebarItem
                active={nav.type === 'study'}
                icon={<GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                label="Study Sets"
                count={counts.decks}
                onClick={() => setNav({ type: 'study' })}
              />
              <SidebarItem
                active={nav.type === 'trash'}
                icon={<Trash2 className="w-4 h-4 text-zinc-500" />}
                label="Baru Dihapus"
                count={counts.trash}
                onClick={() => {
                  setNav({ type: 'trash' });
                  setSelectedTags([]);
                }}
              />
            </div>

            {/* Smart Folders */}
            <div className="mb-5">
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Smart Folders
                </span>
                <button
                  type="button"
                  onClick={() => setCreatingSmart((v) => !v)}
                  className="p-0.5 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                  title="Buat Smart Folder Baru"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {creatingSmart && (
                <form onSubmit={handleCreateSmartFolder} className="p-2 mb-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 space-y-1.5">
                  <input
                    type="text"
                    value={newSmartName}
                    onChange={(e) => setNewSmartName(e.target.value)}
                    placeholder="Nama Smart Folder"
                    className="w-full px-2 py-1 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                    autoFocus
                  />
                  <input
                    type="text"
                    value={newSmartTag}
                    onChange={(e) => setNewSmartTag(e.target.value)}
                    placeholder="Filter tag (mis. kuliah)"
                    className="w-full px-2 py-1 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setCreatingSmart(false)}
                      className="px-2 py-0.5 text-[11px] text-zinc-500"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-2 py-0.5 text-[11px] rounded bg-amber-600 text-white font-medium"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              )}
              <div className="space-y-0.5">
                {workspace.smartFolders.map((sf) => (
                  <SidebarItem
                    key={sf.id}
                    active={nav.type === 'smart' && nav.id === sf.id}
                    icon={<Sparkles className="w-3.5 h-3.5" style={{ color: sf.color }} />}
                    label={sf.name}
                    onClick={() => {
                      setNav({ type: 'smart', id: sf.id });
                      setSelectedTags([]);
                    }}
                  />
                ))}
              </div>
            </div>

            {/* User Folders */}
            <div className="mb-5">
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Folder Saya
                </span>
                <button
                  type="button"
                  onClick={() => setCreatingFolder((v) => !v)}
                  className="p-0.5 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                  title="Tambah Folder"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
              {creatingFolder && (
                <form onSubmit={handleCreateFolder} className="flex items-center gap-1 mb-2 px-1">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Nama folder..."
                    autoFocus
                    className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 text-xs rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  >
                    +
                  </button>
                </form>
              )}
              <div className="space-y-0.5">
                {workspace.folders.map((folder) => {
                  const fCount = workspace.docs.filter(
                    (d) => !d.deletedAt && d.folderId === folder.id
                  ).length;
                  return (
                    <div key={folder.id} className="group flex items-center">
                      <div className="flex-1 min-w-0">
                        <SidebarItem
                          active={nav.type === 'folder' && nav.id === folder.id}
                          icon={<FolderIcon className="w-4 h-4" style={{ color: folder.color }} />}
                          label={folder.name}
                          count={fCount}
                          onClick={() => {
                            setNav({ type: 'folder', id: folder.id });
                            setSelectedTags([]);
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspace((prev) => ({
                            ...prev,
                            folders: prev.folders.filter((f) => f.id !== folder.id),
                            docs: prev.docs.map((d) =>
                              d.folderId === folder.id ? { ...d, folderId: null } : d
                            ),
                          }));
                          if (nav.type === 'folder' && nav.id === folder.id) {
                            setNav({ type: 'all' });
                          }
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500"
                        title="Hapus folder"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tag Browser (Apple Notes Multi-Tag Filter) */}
            <div className="mt-auto pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5" /> Tag Browser
                </span>
                {selectedTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTags([])}
                    className="text-[11px] text-amber-600 hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 px-1">
                {allTags.map(([tag, count]) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        if (nav.type === 'study' || nav.type === 'trash') {
                          setNav({ type: 'all' });
                        }
                        setSelectedTags((prev) =>
                          prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                        );
                      }}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors tabular-nums ${
                        active
                          ? 'bg-amber-600 text-white'
                          : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300/70 dark:hover:bg-zinc-700'
                      }`}
                    >
                      #{tag} <span className="opacity-65">{count}</span>
                    </button>
                  );
                })}
                {allTags.length === 0 && (
                  <span className="text-[11px] text-zinc-400 px-1">
                    Ketik #tag di catatan untuk muncul di sini.
                  </span>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Column 2: Middle Document List / Gallery Column */}
        {showListColumn && nav.type !== 'study' && (
          <section className="w-76 shrink-0 bg-[#FAFAFA] dark:bg-[#141417] border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0">
            <div className="p-3 border-b border-zinc-200/80 dark:border-zinc-800 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  {currentHeadingTitle}
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  {/* List vs Gallery segmented switch */}
                  <div className="flex items-center p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800">
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`p-1 rounded-md transition-colors ${
                        viewMode === 'list'
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500'
                      }`}
                      title="Tampilan Daftar"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('gallery')}
                      className={`p-1 rounded-md transition-colors ${
                        viewMode === 'gallery'
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500'
                      }`}
                      title="Tampilan Galeri"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Instant Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari catatan, PDF, slide, #tag..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Quiet Sort + Count Row */}
              <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span>{filteredDocs.length} item</span>
                {nav.type === 'trash' && filteredDocs.length > 0 ? (
                  <button
                    type="button"
                    onClick={emptyTrash}
                    className="text-red-600 dark:text-red-400 font-medium hover:underline"
                  >
                    Kosongkan Sampah
                  </button>
                ) : (
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'updated' | 'created' | 'title')}
                    className="bg-transparent text-[11px] text-zinc-500 dark:text-zinc-400 focus:outline-none cursor-pointer"
                  >
                    <option value="updated">Urut: Terbaru Diubah</option>
                    <option value="created">Urut: Tanggal Dibuat</option>
                    <option value="title">Urut: Judul A–Z</option>
                  </select>
                )}
              </div>
            </div>

            {/* Trash 30-day info notice */}
            {nav.type === 'trash' && (
              <div className="px-3 py-2 text-[11px] text-zinc-500 dark:text-zinc-400 bg-zinc-100/80 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800">
                Item di sini tersimpan selama 30 hari sebelum dihapus permanen secara otomatis.
              </div>
            )}

            {/* List View or Gallery View */}
            <div className="flex-1 overflow-y-auto p-2.5">
              {filteredDocs.length === 0 ? (
                <div className="text-center py-14 px-4">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">
                    {searchQuery
                      ? 'Tidak ada dokumen yang cocok dengan pencarian.'
                      : 'Belum ada dokumen di bagian ini.'}
                  </p>
                  {nav.type !== 'trash' && (
                    <button
                      type="button"
                      onClick={() => setNewDocModalType('note')}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                    >
                      Buat Catatan Pertama
                    </button>
                  )}
                </div>
              ) : viewMode === 'list' ? (
                <div className="space-y-4">
                  {groupedDocs.map((group) => (
                    <div key={group.label}>
                      <div className="px-2 pb-1 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                        {group.label}
                      </div>
                      <div className="space-y-1">
                        {group.items.map((item) => {
                          const selected = activeDocId === item.id;
                          const preview = item.lockedPinHash
                            ? 'Konten terkunci dengan PIN'
                            : item.kind === 'note' || item.kind === 'docx'
                              ? stripHtmlPreview(item.noteHtml) || 'Catatan kosong'
                              : item.pages[0]?.extractedText ||
                                item.pages[0]?.textBoxes[0]?.text ||
                                `${item.pages.length} halaman kanvas`;

                          return (
                            <div
                              key={item.id}
                              onClick={() => openDocument(item.id)}
                              className={`group rounded-xl p-3 cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-amber-500/14 dark:bg-amber-500/18 border border-amber-500/35'
                                  : 'hover:bg-zinc-200/55 dark:hover:bg-zinc-800/60 border border-transparent'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {item.title || 'Tanpa Judul'}
                                </h3>
                                <div
                                  className="flex items-center gap-0.5 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {item.lockedPinHash && (
                                    <Lock className="w-3 h-3 text-amber-600 mr-0.5" />
                                  )}
                                  {nav.type === 'trash' ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => restoreFromTrash(item.id)}
                                        className="p-1 rounded text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                                        title="Pulihkan"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => deletePermanently(item.id)}
                                        className="p-1 rounded text-red-500 hover:bg-red-100 dark:hover:bg-red-900/40"
                                        title="Hapus Permanen"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateDoc(item.id, (p) => ({
                                            ...p,
                                            pinned: !p.pinned,
                                          }))
                                        }
                                        className={`p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 ${
                                          item.pinned ? 'text-amber-600' : 'text-zinc-500'
                                        }`}
                                        title={item.pinned ? 'Lepas Sematan' : 'Sematkan'}
                                      >
                                        <Pin className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => duplicateDoc(item)}
                                        className="p-1 rounded text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                        title="Duplikat"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => moveToTrash(item.id)}
                                        className="p-1 rounded text-zinc-500 hover:text-red-500 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                        title="Hapus"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                                {preview}
                              </p>

                              {/* Clean unboxed metadata with typographic separators (Zero-Pill) */}
                              <div className="flex items-center gap-1.5 mt-2 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums truncate">
                                <span>{formatShortTime(item.updatedAt)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{docKindLabel(item.kind)}</span>
                                {item.pages.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.pages.length} hal</span>
                                  </>
                                )}
                                {item.tags[0] && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-700/80 dark:text-amber-400/80">
                                      #{item.tags[0]}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* Apple Notes + Goodnotes Visual Gallery View */
                <div className="grid grid-cols-2 gap-2.5">
                  {filteredDocs.map((item) => {
                    const selected = activeDocId === item.id;
                    const isCanvasDoc = item.kind !== 'note' && item.kind !== 'docx';
                    const firstBg = item.pages[0]?.backgroundImage;
                    return (
                      <div
                        key={item.id}
                        onClick={() => openDocument(item.id)}
                        className={`rounded-xl border overflow-hidden cursor-pointer transition-colors bg-white dark:bg-zinc-900 ${
                          selected
                            ? 'border-amber-500 ring-1 ring-amber-500/40'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        <div
                          className="h-28 p-2.5 relative overflow-hidden flex flex-col justify-between"
                          style={{
                            backgroundColor: isCanvasDoc && !firstBg ? item.coverColor : undefined,
                          }}
                        >
                          {firstBg ? (
                            <img
                              src={firstBg}
                              alt={item.title}
                              className="absolute inset-0 w-full h-full object-cover"
                            />
                          ) : isCanvasDoc ? (
                            <>
                              <div className="flex items-center justify-between text-white/90">
                                {docKindIcon(item.kind, 'w-4 h-4')}
                                {item.pinned && <Pin className="w-3 h-3" />}
                              </div>
                              <div className="bg-white/92 dark:bg-zinc-950/85 rounded-md px-2 py-1">
                                <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-tight">
                                  {item.title}
                                </span>
                              </div>
                            </>
                          ) : (
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-5 leading-relaxed">
                              {item.lockedPinHash
                                ? 'Catatan ini terkunci dengan PIN.'
                                : stripHtmlPreview(item.noteHtml) || 'Catatan kosong'}
                            </p>
                          )}
                        </div>
                        <div className="p-2 border-t border-zinc-100 dark:border-zinc-800">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] text-zinc-400 tabular-nums mt-0.5">
                            {docKindLabel(item.kind)} · {formatShortTime(item.updatedAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Column 3: Main Editor / Canvas / Study Stage */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-white dark:bg-[#19191C]">
          {nav.type === 'study' ? (
            <StudySetsView
              decks={workspace.decks}
              onChangeDecks={(updater) =>
                setWorkspace((prev) => ({ ...prev, decks: updater(prev.decks) }))
              }
            />
          ) : !activeDoc ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-4">
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  Pilih atau Buat Dokumen Baru
                </h2>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Tulis catatan bergaya Apple Notes, coret-coret di Notebook & Whiteboard ala Goodnotes, atau seret file PDF, PPTX, dan DOCX langsung ke sini untuk diedit.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setNewDocModalType('note')}
                    className="px-4 py-2 text-xs font-semibold rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  >
                    Catatan Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDocModalType('notebook')}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    Notebook Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewDocModalType('whiteboard')}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    Whiteboard
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Upload PDF / PPTX / DOCX
                  </button>
                </div>
              </div>
            </div>
          ) : isDocLockedAndHidden ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center mb-4">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Dokumen Ini Terkunci
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 mb-5">
                Masukkan PIN 4 digit untuk membuka "{activeDoc.title}".
              </p>
              <button
                type="button"
                onClick={() => setPinModal({ mode: 'unlock', doc: activeDoc })}
                className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700"
              >
                Buka dengan PIN
              </button>
            </div>
          ) : activeDoc.kind === 'note' || activeDoc.kind === 'docx' ? (
            <RichNoteEditor
              key={activeDoc.id}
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
          ) : (
            <CanvasWorkspace
              key={activeDoc.id}
              doc={activeDoc}
              onChange={(updater) => updateDoc(activeDoc.id, updater)}
              onToggleLock={() =>
                setPinModal({
                  mode: activeDoc.lockedPinHash ? 'remove' : 'set',
                  doc: activeDoc,
                })
              }
            />
          )}
        </main>
      </div>

      {/* Drag & Drop Global Upload Overlay */}
      {dragOver && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-amber-400 bg-white dark:bg-zinc-900 p-10 text-center shadow-2xl">
            <Upload className="w-8 h-8 text-amber-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Lepaskan File untuk Diimpor & Diedit
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
              Mendukung PDF (anotasi penuh), PPTX (slide & teks dapat diedit), DOCX/DOC, Markdown, dan TXT.
            </p>
          </div>
        </div>
      )}

      {/* Import Progress Modal */}
      {importingLabel && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-6 py-5 shadow-2xl flex items-center gap-3">
            <div className="w-4 h-4 rounded-full border-2 border-amber-600 border-t-transparent animate-spin" />
            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
              {importingLabel}
            </span>
          </div>
        </div>
      )}

      {/* New Document Modal */}
      {newDocModalType && (
        <NewDocumentModal
          initialType={newDocModalType}
          folders={workspace.folders}
          defaultFolderId={nav.type === 'folder' ? nav.id : null}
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
              showToast('Dokumen berhasil dikunci dengan PIN.');
            } else if (pinModal.mode === 'remove') {
              updateDoc(targetId, (p) => ({ ...p, lockedPinHash: null, updatedAt: Date.now() }));
              showToast('Kunci PIN telah dihapus.');
            }
            setPinModal(null);
          }}
        />
      )}

      {/* Subtle Bottom Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

interface SidebarItemProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count?: number;
  onClick: () => void;
}

const SidebarItem: React.FC<SidebarItemProps> = ({ active, icon, label, count, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
      active
        ? 'bg-zinc-900/10 dark:bg-white/10 text-zinc-950 dark:text-white font-semibold'
        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70'
    }`}
  >
    <div className="flex items-center gap-2 min-w-0">
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </div>
    {typeof count === 'number' && (
      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
        {count}
      </span>
    )}
  </button>
);
