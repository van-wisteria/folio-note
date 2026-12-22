import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  GraduationCap,
  Hash,
  Home,
  Infinity as InfinityIcon,
  LayoutGrid,
  Library,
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
import { HomeView } from './components/HomeView';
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
  | { type: 'home' }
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

  // Navigation & responsive layout
  const [nav, setNav] = useState<NavFilter>({ type: 'home' });
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'gallery'>('list');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'title'>('updated');
  const [targetDeckId, setTargetDeckId] = useState<string | null>(null);
  const [showMoreCollections, setShowMoreCollections] = useState(false);
  const [showTagDrawer, setShowTagDrawer] = useState(false);

  const [isDesktopXl, setIsDesktopXl] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1440 : true
  );
  const [isTabletUp, setIsTabletUp] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const [showSidebar, setShowSidebar] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1440 : false
  );
  const [showListColumn, setShowListColumn] = useState<boolean>(false);
  // On narrow screens (< lg), tracks whether the list view or the active stage is displayed
  const [mobilePane, setMobilePane] = useState<'list' | 'editor'>('editor');

  useEffect(() => {
    const handleResize = () => {
      const xl = window.innerWidth >= 1440;
      const lg = window.innerWidth >= 1024;
      setIsDesktopXl(xl);
      setIsTabletUp(lg);
      if (!xl) setShowSidebar(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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
  const [showQuickCreateMenu, setShowQuickCreateMenu] = useState(false);
  const quickCreateRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!showQuickCreateMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (quickCreateRef.current && !quickCreateRef.current.contains(e.target as Node)) {
        setShowQuickCreateMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [showQuickCreateMenu]);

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
      const firstActive = cleaned.docs.filter((d) => !d.deletedAt);
      if (firstActive.length > 0) {
        setActiveDocId(firstActive[0].id);
        setOpenTabIds(firstActive.slice(0, 2).map((d) => d.id));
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

    if (selectedTags.length > 0 && !isTrash) {
      list = list.filter((d) => selectedTags.every((t) => d.tags.includes(t)));
    }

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

  // Chronological groups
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

  const goHome = useCallback(() => {
    setNav({ type: 'home' });
    setSelectedTags([]);
    setTargetDeckId(null);
    if (!isDesktopXl) setShowSidebar(false);
    setMobilePane('editor');
  }, [isDesktopXl]);

  const openDocument = useCallback((docId: string) => {
    setActiveDocId(docId);
    setOpenTabIds((prev) => (prev.includes(docId) ? prev : [...prev.slice(-7), docId]));
    setNav((prev) => (prev.type === 'study' || prev.type === 'home' ? { type: 'all' } : prev));
    setMobilePane('editor');
  }, []);

  const selectNav = useCallback(
    (nextNav: NavFilter, clearTags = true) => {
      setNav(nextNav);
      if (clearTags) setSelectedTags([]);
      if (nextNav.type !== 'study') setTargetDeckId(null);
      if (!isDesktopXl) setShowSidebar(false);
      if (nextNav.type === 'home' || nextNav.type === 'study') {
        setMobilePane('editor');
      } else if (isTabletUp) {
        setShowListColumn(true);
      } else {
        setMobilePane('list');
      }
    },
    [isDesktopXl, isTabletUp]
  );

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
    if (!isDesktopXl) setShowSidebar(false);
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

  const createFolderByName = useCallback(
    (rawName: string, navigateAfter = true) => {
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
      if (navigateAfter) selectNav({ type: 'folder', id: folder.id });
    },
    [workspace.folders.length, selectNav]
  );

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    createFolderByName(newFolderName, true);
    setNewFolderName('');
    setCreatingFolder(false);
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
    selectNav({ type: 'smart', id: sf.id });
  };

  // Generate Flashcards Deck directly from a Rich Note / DOCX
  const handleGenerateFlashcardsFromNote = (doc: WorkspaceDoc) => {
    const cards: StudyDeck['cards'] = [];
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
    if (nav.type === 'home') return 'Beranda';
    if (nav.type === 'all') return 'Semua Dokumen';
    if (nav.type === 'quick') return 'Catatan Kilat';
    if (nav.type === 'canvas') return 'Notebook & PDF';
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

  // Compact, tidy sidebar reused between desktop docked column and responsive glass drawer
  const sidebarContent = (
    <div className="flex flex-col h-full overflow-y-auto p-3.5 select-none">
      {/* Header inside drawer for smaller screens (clickable brand returns Home) */}
      {!isDesktopXl && (
        <div className="flex items-center justify-between mb-4 pb-3 border-b glass-divider">
          <button
            type="button"
            onClick={goHome}
            className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity cursor-pointer"
            title="Kembali ke Beranda"
          >
            <span className="w-6 h-6 rounded-lg bg-amber-500/18 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5" />
            </span>
            <span
              className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              FolioNote
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowSidebar(false)}
            className="p-1.5 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Single Calm Primary Create Action */}
      <button
        type="button"
        onClick={() => setNewDocModalType('note')}
        className="w-full flex items-center justify-center gap-2 py-2 px-3 mb-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Dokumen Baru</span>
      </button>

      {/* Primary Workspace Navigation */}
      <nav className="space-y-0.5 mb-5" aria-label="Ruang kerja">
        <SidebarItem
          active={nav.type === 'home'}
          icon={<Home className={`w-4 h-4 ${nav.type === 'home' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
          label="Beranda"
          onClick={goHome}
        />
        <SidebarItem
          active={nav.type === 'all' && selectedTags.length === 0}
          icon={<FileText className={`w-4 h-4 ${nav.type === 'all' && selectedTags.length === 0 ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
          label="Semua"
          count={counts.all}
          onClick={() => selectNav({ type: 'all' })}
        />
        <SidebarItem
          active={nav.type === 'study'}
          icon={<GraduationCap className={`w-4 h-4 ${nav.type === 'study' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
          label="Study Sets"
          count={counts.decks}
          onClick={() => selectNav({ type: 'study' }, false)}
        />
      </nav>

      {/* Folder Saya */}
      <div className="mb-4">
        <div className="flex items-center justify-between px-2.5 mb-1.5">
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Folder
          </span>
          <button
            type="button"
            onClick={() => setCreatingFolder((v) => !v)}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-white/40 dark:hover:bg-white/10 transition-colors cursor-pointer"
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
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors"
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
              <div key={folder.id} className="group flex items-center gap-0.5">
                <div className="flex-1 min-w-0">
                  <SidebarItem
                    active={nav.type === 'folder' && nav.id === folder.id}
                    icon={<FolderIcon className="w-3.5 h-3.5" style={{ color: folder.color }} />}
                    label={folder.name}
                    count={fCount}
                    onClick={() => selectNav({ type: 'folder', id: folder.id })}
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
                      setNav({ type: 'home' });
                    }
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-zinc-400 hover:text-red-500 transition-opacity cursor-pointer"
                  title="Hapus folder"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collapsible Secondary Collections */}
      <div className="mb-3 pt-3 border-t glass-divider">
        <button
          type="button"
          onClick={() => setShowMoreCollections((v) => !v)}
          className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <span>Koleksi</span>
          {showMoreCollections ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>
        {(showMoreCollections ||
          nav.type === 'pinned' ||
          nav.type === 'canvas' ||
          nav.type === 'quick' ||
          nav.type === 'trash') && (
          <div className="space-y-0.5 mt-1">
            <SidebarItem
              active={nav.type === 'pinned'}
              icon={<Pin className={`w-3.5 h-3.5 ${nav.type === 'pinned' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
              label="Disematkan"
              count={counts.pinned}
              onClick={() => selectNav({ type: 'pinned' })}
            />
            <SidebarItem
              active={nav.type === 'canvas'}
              icon={<BookOpen className={`w-3.5 h-3.5 ${nav.type === 'canvas' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
              label="Notebook & PDF"
              count={counts.canvas}
              onClick={() => selectNav({ type: 'canvas' })}
            />
            <SidebarItem
              active={nav.type === 'quick'}
              icon={<Zap className={`w-3.5 h-3.5 ${nav.type === 'quick' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
              label="Catatan Kilat"
              count={counts.quick}
              onClick={() => selectNav({ type: 'quick' })}
            />
            <SidebarItem
              active={nav.type === 'trash'}
              icon={<Trash2 className={`w-3.5 h-3.5 ${nav.type === 'trash' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />}
              label="Baru Dihapus"
              count={counts.trash}
              onClick={() => selectNav({ type: 'trash' })}
            />
          </div>
        )}
      </div>

      {/* Collapsible Smart Folders & Tags */}
      <div className="pt-2 border-t glass-divider">
        <button
          type="button"
          onClick={() => setShowTagDrawer((v) => !v)}
          className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Hash className="w-3 h-3" /> Smart & Tag
          </span>
          {showTagDrawer || selectedTags.length > 0 || nav.type === 'smart' ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {(showTagDrawer || selectedTags.length > 0 || nav.type === 'smart') && (
          <div className="mt-2 space-y-3 px-1">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between px-1.5 mb-1">
                <span className="text-[10px] font-semibold text-zinc-400">Smart Folders</span>
                <button
                  type="button"
                  onClick={() => setCreatingSmart((v) => !v)}
                  className="p-0.5 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  title="Buat Smart Folder Baru"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
              {creatingSmart && (
                <form onSubmit={handleCreateSmartFolder} className="p-2.5 mb-2 rounded-xl glass-tile space-y-1.5">
                  <input
                    type="text"
                    value={newSmartName}
                    onChange={(e) => setNewSmartName(e.target.value)}
                    placeholder="Nama Smart Folder"
                    className="w-full px-2 py-1 text-xs rounded-lg glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    autoFocus
                  />
                  <input
                    type="text"
                    value={newSmartTag}
                    onChange={(e) => setNewSmartTag(e.target.value)}
                    placeholder="Filter tag (mis. kuliah)"
                    className="w-full px-2 py-1 text-xs rounded-lg glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCreatingSmart(false)}
                      className="px-2 py-0.5 text-[11px] text-zinc-500"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-2.5 py-0.5 text-[11px] rounded-lg bg-amber-600 text-white font-medium"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              )}
              {workspace.smartFolders.map((sf) => (
                <SidebarItem
                  key={sf.id}
                  active={nav.type === 'smart' && nav.id === sf.id}
                  icon={<Sparkles className="w-3 h-3" style={{ color: sf.color }} />}
                  label={sf.name}
                  onClick={() => selectNav({ type: 'smart', id: sf.id })}
                />
              ))}
            </div>

            <div>
              <div className="flex items-center justify-between px-1.5 mb-1.5">
                <span className="text-[10px] font-semibold text-zinc-400">Tag</span>
                {selectedTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTags([])}
                    className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline font-medium"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1 px-0.5">
                {allTags.map(([tag, count]) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        if (nav.type === 'study' || nav.type === 'trash' || nav.type === 'home') {
                          setNav({ type: 'all' });
                        }
                        setSelectedTags((prev) =>
                          prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                        );
                        if (isTabletUp) setShowListColumn(true);
                        else setMobilePane('list');
                      }}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-lg transition-colors tabular-nums cursor-pointer ${
                        active
                          ? 'bg-amber-600 text-white'
                          : 'bg-white/45 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 hover:bg-white/75 dark:hover:bg-white/[0.12]'
                      }`}
                    >
                      #{tag} <span className="opacity-65">{count}</span>
                    </button>
                  );
                })}
                {allTags.length === 0 && (
                  <span className="text-[11px] text-zinc-400 px-1">Belum ada tag.</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // Whether the middle list column is rendered on screen (hidden on Beranda & Study Sets)
  const isLibraryView = nav.type !== 'home' && nav.type !== 'study';
  const showDesktopList = isTabletUp && showListColumn && isLibraryView;
  const showMobileList = !isTabletUp && isLibraryView && mobilePane === 'list';
  // Show iOS-style floating Liquid Glass dock on Rumah, Belajar, mobile list, or empty stage (never collides with CanvasWorkspace dock)
  const showFloatingDock =
    nav.type === 'home' || nav.type === 'study' || showMobileList || !activeDoc;

  const listPanelContent = (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3.5 py-3 border-b glass-divider space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
            {currentHeadingTitle}
          </h2>
          <div className="flex items-center gap-1 shrink-0">
            {/* List vs Gallery segmented switch */}
            <div className="flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.07]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
                title="Tampilan Daftar"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'gallery'
                    ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
                title="Tampilan Galeri"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
            {/* Explicit close button to dismiss the document list bar */}
            {isTabletUp && (
              <button
                type="button"
                onClick={() => setShowListColumn(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title="Tutup daftar dokumen"
                aria-label="Tutup daftar dokumen"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Instant Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari di daftar..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl glass-input text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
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
              Kosongkan
            </button>
          ) : (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'created' | 'title')}
              className="bg-transparent text-[11px] text-zinc-500 dark:text-zinc-400 focus:outline-none cursor-pointer hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              <option value="updated">Terbaru</option>
              <option value="created">Dibuat</option>
              <option value="title">A–Z</option>
            </select>
          )}
        </div>
      </div>

      {/* Trash 30-day info notice */}
      {nav.type === 'trash' && (
        <div className="px-4 sm:px-5 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 bg-white/30 dark:bg-white/[0.04] border-b glass-divider">
          Item tersimpan selama 30 hari sebelum dihapus permanen secara otomatis.
        </div>
      )}

      {/* List View or Gallery View */}
      <div className="flex-1 overflow-y-auto p-2.5 pb-28">
        {filteredDocs.length === 0 ? (
          <div className="text-center py-12 px-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3 leading-relaxed">
              {searchQuery
                ? 'Tidak ada dokumen yang cocok.'
                : 'Belum ada dokumen di bagian ini.'}
            </p>
            {nav.type !== 'trash' && (
              <button
                type="button"
                onClick={() => setNewDocModalType('note')}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors"
              >
                Buat Baru
              </button>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-4">
            {groupedDocs.map((group) => (
              <div key={group.label}>
                <div className="px-2 pb-1.5 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const selected = activeDocId === item.id;
                    const preview = item.lockedPinHash
                      ? 'Terkunci PIN'
                      : item.kind === 'note' || item.kind === 'docx'
                        ? stripHtmlPreview(item.noteHtml) || 'Kosong'
                        : item.pages[0]?.extractedText ||
                          item.pages[0]?.textBoxes[0]?.text ||
                          `${item.pages.length} hal`;

                    return (
                      <div
                        key={item.id}
                        onClick={() => openDocument(item.id)}
                        className={`group rounded-xl px-2.5 py-2 cursor-pointer transition-all duration-150 ${
                          selected
                            ? 'bg-white/75 dark:bg-white/[0.11] shadow-xs ring-1 ring-amber-500/35'
                            : 'hover:bg-white/45 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`shrink-0 ${selected ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400'}`}>
                              {docKindIcon(item.kind, 'w-3 h-3')}
                            </span>
                            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                              {item.title || 'Tanpa Judul'}
                            </h3>
                          </div>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {item.lockedPinHash && (
                              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 mr-0.5" />
                            )}
                            {nav.type === 'trash' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => restoreFromTrash(item.id)}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/15"
                                  title="Pulihkan"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deletePermanently(item.id)}
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/15"
                                  title="Hapus Permanen"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <div
                                className={`flex items-center gap-0.5 transition-opacity ${
                                  selected
                                    ? 'opacity-100'
                                    : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDoc(item.id, (p) => ({ ...p, pinned: !p.pinned }))
                                  }
                                  className={`p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${
                                    item.pinned ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500'
                                  }`}
                                  title={item.pinned ? 'Lepas Sematan' : 'Sematkan'}
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => duplicateDoc(item)}
                                  className="p-1 rounded-lg text-zinc-500 hover:bg-black/5 dark:hover:bg-white/10"
                                  title="Duplikat"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveToTrash(item.id)}
                                  className="p-1 rounded-lg text-zinc-500 hover:text-red-500 hover:bg-black/5 dark:hover:bg-white/10"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 mt-1 pl-[18px] text-[11px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                          <span className="shrink-0">{formatShortTime(item.updatedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{preview}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Visual Gallery View */
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3">
            {filteredDocs.map((item) => {
              const selected = activeDocId === item.id;
              const isCanvasDoc = item.kind !== 'note' && item.kind !== 'docx';
              const firstBg = item.pages[0]?.backgroundImage;
              return (
                <div
                  key={item.id}
                  onClick={() => openDocument(item.id)}
                  className={`rounded-2xl overflow-hidden cursor-pointer transition-all duration-150 glass-tile ${
                    selected ? 'ring-2 ring-amber-500/60 bg-white/75 dark:bg-white/10' : ''
                  }`}
                >
                  <div
                    className="h-28 p-3 relative overflow-hidden flex flex-col justify-between"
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
                        <div className="bg-white/88 dark:bg-zinc-950/78 backdrop-blur-md rounded-xl px-2.5 py-1.5">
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
                  <div className="p-2.5 border-t glass-divider">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {docKindLabel(item.kind)} · {formatShortTime(item.updatedAt)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="h-screen w-screen liquid-backdrop text-[#18181B] dark:text-[#F4F4F5] overflow-hidden relative flex flex-col p-2.5 sm:p-3 lg:p-4 gap-2.5 sm:gap-3 lg:gap-4"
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
      {/* Floating Liquid Glass Top Header */}
      <header className="glass h-14 shrink-0 rounded-2xl flex items-center justify-between gap-2 sm:gap-4 px-2.5 sm:px-4 select-none z-30">
        {/* Zone 1: Panel Toggle + Brand + Contextual List Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowSidebar((v) => !v)}
            className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title={showSidebar ? 'Sembunyikan Menu' : 'Tampilkan Menu'}
            aria-label={showSidebar ? 'Sembunyikan Menu' : 'Tampilkan Menu'}
          >
            {showSidebar ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          {!isTabletUp && isLibraryView && mobilePane === 'editor' ? (
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Daftar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={goHome}
              className="flex items-center gap-2 px-1.5 py-1 rounded-xl hover:bg-white/50 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Kembali ke Beranda"
            >
              <span className="w-6 h-6 rounded-lg bg-amber-500/18 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
              </span>
              <span
                className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                FolioNote
              </span>
            </button>
          )}

          {isTabletUp && isLibraryView && (
            <button
              type="button"
              onClick={() => setShowListColumn((v) => !v)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showListColumn
                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/25'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10'
              }`}
              title={showListColumn ? 'Tutup Daftar Dokumen' : 'Buka Daftar Dokumen'}
            >
              {showListColumn ? 'Tutup Daftar' : 'Daftar'}
            </button>
          )}
        </div>

        {/* Zone 2: Multi-Tab Open Documents Strip (hidden on tiny phones to stay airy) */}
        <div className="hidden md:flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 px-2">
          {openTabIds.map((tabId) => {
            const tabDoc = workspace.docs.find((d) => d.id === tabId && !d.deletedAt);
            if (!tabDoc) return null;
            const isActive = isLibraryView && activeDocId === tabId;
            return (
              <div
                key={tabId}
                onClick={() => openDocument(tabId)}
                className={`group flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer max-w-[210px] shrink-0 transition-all duration-150 ${
                  isActive
                    ? 'bg-white/90 dark:bg-white/[0.16] text-zinc-950 dark:text-white font-semibold shadow-sm ring-1 ring-amber-500/35'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-white/45 dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className={`shrink-0 ${isActive ? 'text-amber-600 dark:text-amber-400' : 'opacity-70'}`}>
                  {docKindIcon(tabDoc.kind, 'w-3.5 h-3.5')}
                </span>
                <span className="truncate">{tabDoc.title}</span>
                <button
                  type="button"
                  onClick={(e) => closeTab(tabId, e)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded-md hover:bg-black/10 dark:hover:bg-white/15 shrink-0 transition-opacity"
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
            className="p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-white/55 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0 transition-colors cursor-pointer"
            title="Buka Dokumen / Notebook Baru"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Zone 3: Timer, Quiet Glass Import Action & Theme Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden sm:block">
            <PomodoroTimer />
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="glass-tile flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Impor PDF, PPTX, DOCX, MD, atau TXT"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Impor</span>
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
            className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title={darkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            aria-label={darkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Floating Liquid Glass Workspace Body */}
      <div className="flex-1 flex min-h-0 gap-3 lg:gap-4 relative">
        {/* Desktop Docked Floating Sidebar (xl+) */}
        {isDesktopXl && showSidebar && (
          <aside className="glass w-[228px] shrink-0 rounded-3xl overflow-hidden flex flex-col">
            {sidebarContent}
          </aside>
        )}

        {/* Responsive Slide-Over Glass Sidebar Drawer (< xl) */}
        {!isDesktopXl && showSidebar && (
          <div className="fixed inset-0 z-40 flex">
            <div
              className="absolute inset-0 bg-slate-950/25 dark:bg-black/45 backdrop-blur-xs"
              onClick={() => setShowSidebar(false)}
            />
            <aside className="relative z-10 m-3 w-[min(272px,82vw)] rounded-3xl glass-float overflow-hidden flex flex-col">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Desktop Floating Compact Document List Column (lg+) */}
        {showDesktopList && (
          <section className="glass w-[264px] xl:w-[276px] shrink-0 rounded-3xl overflow-hidden flex flex-col min-h-0">
            {listPanelContent}
          </section>
        )}

        {/* Mobile / Tablet Full-Width Document List Stage (< lg) */}
        {showMobileList && (
          <section className="glass flex-1 rounded-3xl overflow-hidden flex flex-col min-h-0">
            {listPanelContent}
          </section>
        )}

        {/* Main Beranda / Editor / Canvas / Study Stage */}
        {!showMobileList && (
          <main className="glass-strong flex-1 min-w-0 min-h-0 rounded-3xl overflow-hidden flex flex-col">
            {nav.type === 'home' ? (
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
                onOpenFolder={(folderId) => selectNav({ type: 'folder', id: folderId })}
                onOpenFilter={(filter) => selectNav({ type: filter })}
                onCreateDoc={(type) => setNewDocModalType(type)}
                onCreateFolder={(name) => {
                  createFolderByName(name, false);
                  showToast(`Folder "${name}" ditambahkan.`);
                }}
                onImportClick={() => fileInputRef.current?.click()}
                onOpenDeck={(deckId) => {
                  setTargetDeckId(deckId || null);
                  selectNav({ type: 'study' }, false);
                }}
              />
            ) : nav.type === 'study' ? (
              <StudySetsView
                decks={workspace.decks}
                initialDeckId={targetDeckId}
                onChangeDecks={(updater) =>
                  setWorkspace((prev) => ({ ...prev, decks: updater(prev.decks) }))
                }
              />
            ) : !activeDoc ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center">
                <div className="max-w-md space-y-5">
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                    Pilih atau Buat Dokumen Baru
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Tulis catatan dengan editor teks editorial, coret-coret di Notebook & Whiteboard kanvas, atau seret file PDF, PPTX, dan DOCX langsung ke sini.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setNewDocModalType('note')}
                      className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer"
                    >
                      Catatan Baru
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewDocModalType('notebook')}
                      className="glass-tile px-4 py-2.5 text-xs font-semibold rounded-xl text-zinc-800 dark:text-zinc-100 cursor-pointer"
                    >
                      Notebook Baru
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewDocModalType('whiteboard')}
                      className="glass-tile px-4 py-2.5 text-xs font-semibold rounded-xl text-zinc-800 dark:text-zinc-100 cursor-pointer"
                    >
                      Whiteboard
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 transition-colors cursor-pointer"
                    >
                      Upload PDF / PPTX / DOCX
                    </button>
                  </div>
                </div>
              </div>
            ) : isDocLockedAndHidden ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-5">
                  <Lock className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                  Dokumen Ini Terkunci
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 mb-6 max-w-sm">
                  Masukkan PIN 4 digit untuk membuka &ldquo;{activeDoc.title}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setPinModal({ mode: 'unlock', doc: activeDoc })}
                  className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 transition-colors cursor-pointer"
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
        )}
      </div>

      {/* Drag & Drop Global Upload Overlay */}
      {dragOver && (
        <div className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-3xl border-2 border-dashed border-amber-400 glass-float p-10 text-center">
            <Upload className="w-8 h-8 text-amber-500 mx-auto mb-3" />
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Lepaskan File untuk Diimpor & Diedit
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">
              Mendukung PDF (anotasi penuh), PPTX (slide & teks dapat diedit), DOCX/DOC, Markdown, dan TXT.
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

      {/* iOS-style Floating Liquid Glass Bottom Dock */}
      {showFloatingDock && (
        <nav
          aria-label="Navigasi utama"
          className="fixed bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 select-none"
        >
          {/* Main 3-item glass pill */}
          <div className="glass-refractive rounded-full p-1.5 flex items-center gap-1">
            <button
              type="button"
              onClick={goHome}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer ${
                nav.type === 'home'
                  ? 'bg-white/90 dark:bg-white/[0.16] text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Rumah</span>
            </button>

            <button
              type="button"
              onClick={() => selectNav({ type: 'all' })}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer ${
                isLibraryView
                  ? 'bg-white/90 dark:bg-white/[0.16] text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Library className="w-4 h-4 shrink-0" />
              <span>Koleksi</span>
            </button>

            <button
              type="button"
              onClick={() => selectNav({ type: 'study' }, false)}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer ${
                nav.type === 'study'
                  ? 'bg-white/90 dark:bg-white/[0.16] text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/[0.08]'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Belajar</span>
            </button>
          </div>

          {/* Detached circular '+' orb with unclipped quick-create popover */}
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
                  <span>Impor File</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowQuickCreateMenu((v) => !v)}
              className="w-12 h-12 rounded-full glass-refractive flex items-center justify-center text-amber-700 dark:text-amber-300 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              title="Buat atau Impor Cepat"
              aria-label="Buat atau Impor Cepat"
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

      {/* Subtle Floating Glass Toast */}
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
    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] transition-all duration-150 cursor-pointer ${
      active
        ? 'bg-white/75 dark:bg-white/[0.12] text-zinc-950 dark:text-white font-semibold shadow-xs'
        : 'text-zinc-700 dark:text-zinc-300 font-medium hover:bg-white/45 dark:hover:bg-white/[0.06]'
    }`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </div>
    {typeof count === 'number' && (
      <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
        {count}
      </span>
    )}
  </button>
);
