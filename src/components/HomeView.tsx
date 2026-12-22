import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  GraduationCap,
  Infinity as InfinityIcon,
  Pencil,
  Pin,
  Plus,
  Presentation,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { DocKind, Folder, StudyDeck, WorkspaceDoc } from '../types/workspace';
import { coverPatternStyle, getTitleFontClass } from './BookCoverModal';

interface HomeViewProps {
  docs: WorkspaceDoc[];
  folders: Folder[];
  decks: StudyDeck[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenDoc: (docId: string) => void;
  onTogglePin: (docId: string) => void;
  onToggleTask: (docId: string, taskId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onOpenFilter: (filter: 'all' | 'canvas' | 'pinned' | 'study') => void;
  onCreateDoc: (type: 'note' | 'notebook' | 'whiteboard') => void;
  onCreateFolder: (name: string) => void;
  onImportClick: () => void;
  onOpenDeck: (deckId?: string) => void;
  onCustomizeCover?: (docId: string) => void;
  hasSampleData?: boolean;
  onClearSamples?: () => void;
}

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

function formatRelativeTime(ts: number): string {
  const now = new Date();
  const d = new Date(ts);
  const diffMin = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const sameDay =
    now.getFullYear() === d.getFullYear() &&
    now.getMonth() === d.getMonth() &&
    now.getDate() === d.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

interface BookCoverCardProps {
  doc: WorkspaceDoc;
  accentColor?: string;
  cardCount?: number;
  onOpen: () => void;
  onTogglePin: () => void;
  onCustomizeCover?: () => void;
}

const BookCoverCard: React.FC<BookCoverCardProps> = ({
  doc,
  accentColor,
  cardCount = 0,
  onOpen,
  onTogglePin,
  onCustomizeCover,
}) => {
  const isCanvas = doc.kind !== 'note' && doc.kind !== 'docx';
  const coverBgImage = doc.coverImage || doc.pages[0]?.backgroundImage;
  const hasFullCover = Boolean(coverBgImage || doc.coverImage || isCanvas);
  const preview = doc.lockedPinHash
    ? 'Terkunci dengan PIN'
    : isCanvas
      ? doc.pages[0]?.extractedText || ''
      : stripHtmlPreview(doc.noteHtml) || 'Lembar kosong — klik untuk mulai menulis.';
  const spineColor = doc.themeAccent || (isCanvas ? doc.coverColor : accentColor) || '#D97706';
  const titleFont = doc.titleFont || (doc.serifFont ? 'serif' : isCanvas ? 'display' : 'serif');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group relative w-[150px] sm:w-[164px] h-[204px] shrink-0 rounded-r-2xl rounded-l-[5px] overflow-hidden flex flex-col justify-between text-left cursor-pointer transition-all duration-200 hover:-translate-y-2 hover:shadow-[0_18px_32px_-12px_rgba(15,23,42,0.28)] dark:hover:shadow-[0_20px_34px_-12px_rgba(0,0,0,0.7)] shadow-[0_10px_22px_-10px_rgba(15,23,42,0.20)] dark:shadow-[0_12px_24px_-10px_rgba(0,0,0,0.55)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      style={{
        borderLeft: `6px solid ${spineColor}`,
        backgroundColor: hasFullCover && !coverBgImage ? doc.coverColor : undefined,
        ...(hasFullCover && !coverBgImage ? coverPatternStyle(doc.coverPattern) : {}),
      }}
    >
      {/* Thumbnail for custom cover image / PDF / PPTX */}
      {coverBgImage && (
        <>
          <img
            src={coverBgImage}
            alt={doc.title}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/18 to-black/12" />
        </>
      )}

      {/* Subtle cloth book spine crease */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[10px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.16) 0%, rgba(255,255,255,0.12) 45%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Light/Dark Paper surface for text notes */}
      {!hasFullCover && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#FFFCF5] via-[#FBF7EE] to-[#F1EAE0] dark:from-[#232530] dark:via-[#1E202B] dark:to-[#181A23]"
        />
      )}

      {/* Cover grain highlight for colored notebooks */}
      {hasFullCover && !coverBgImage && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-white/18 via-transparent to-black/22"
        />
      )}

      {/* Top row: format badge / cover icon + pin/edit */}
      <div className="relative z-10 flex items-start justify-between gap-1.5 p-3">
        {doc.coverIcon ? (
          <span className="text-lg leading-none drop-shadow-xs">{doc.coverIcon}</span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tracking-wide ${
              hasFullCover
                ? 'bg-black/25 text-white/95 backdrop-blur-xs'
                : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {docKindIcon(doc.kind, 'w-2.5 h-2.5')}
            {docKindLabel(doc.kind)}
          </span>
        )}

        <div className="flex items-center gap-1">
          {onCustomizeCover && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCustomizeCover();
              }}
              title="Hias sampul buku"
              className="p-1.5 rounded-lg opacity-0 lg:group-hover:opacity-100 bg-white/75 dark:bg-zinc-900/75 text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 backdrop-blur-xs transition-all cursor-pointer"
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin();
            }}
            title={doc.pinned ? 'Lepas Sematan' : 'Sematkan'}
            className={`p-1.5 rounded-lg transition-all cursor-pointer ${
              doc.pinned
                ? 'opacity-100 bg-amber-500 text-white shadow-xs'
                : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100 bg-white/75 dark:bg-zinc-900/75 text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 backdrop-blur-xs'
            }`}
          >
            {doc.pinned ? <Bookmark className="w-3 h-3 fill-current" /> : <Pin className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Middle/Bottom typography plate */}
      <div className="relative z-10 p-3.5 pt-2 flex flex-col gap-1.5">
        {!hasFullCover && (
          <p className="text-[10.5px] leading-relaxed text-zinc-600/85 dark:text-zinc-400 line-clamp-4 mb-2 border-t border-black/[0.06] dark:border-white/[0.07] pt-2">
            {preview}
          </p>
        )}

        <h3
          className={`leading-snug line-clamp-2 ${getTitleFontClass(titleFont)} ${
            titleFont === 'handwriting' ? 'text-[19px] font-bold' : 'text-[13.5px] font-semibold'
          } ${
            hasFullCover
              ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
              : 'text-zinc-900 dark:text-zinc-50'
          }`}
        >
          {doc.title || 'Tanpa Judul'}
        </h3>

        <div
          className={`flex items-center justify-between text-[10px] tabular-nums ${
            hasFullCover ? 'text-white/80' : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <span>{formatRelativeTime(doc.updatedAt)}</span>
          {(doc.pages.length > 0 || cardCount > 0) && (
            <span>
              {[
                doc.pages.length > 0 ? `${doc.pages.length}h` : '',
                cardCount > 0 ? `${cardCount}k` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  docs,
  folders,
  decks,
  searchQuery,
  onSearchChange,
  onOpenDoc,
  onTogglePin,
  onToggleTask,
  onOpenFolder,
  onOpenFilter,
  onCreateDoc,
  onCreateFolder,
  onImportClick,
  onOpenDeck,
  onCustomizeCover,
  hasSampleData,
  onClearSamples,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | 'text' | 'canvas' | 'import'>('all');
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderName, setFolderName] = useState('');

  const activeDocs = useMemo(() => docs.filter((d) => !d.deletedAt), [docs]);

  const cardCountByDoc = useMemo(() => {
    const map = new Map<string, number>();
    for (const deck of decks) {
      if (deck.sourceDocId) {
        map.set(deck.sourceDocId, (map.get(deck.sourceDocId) || 0) + deck.cards.length);
      }
    }
    return map;
  }, [decks]);

  const matchesFilter = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (d: WorkspaceDoc) => {
      if (kindFilter === 'text' && d.kind !== 'note' && d.kind !== 'docx') return false;
      if (kindFilter === 'canvas' && d.kind !== 'notebook' && d.kind !== 'whiteboard') return false;
      if (kindFilter === 'import' && !['pdf', 'pptx', 'docx'].includes(d.kind)) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q)) ||
        stripHtmlPreview(d.noteHtml).toLowerCase().includes(q) ||
        d.sourceFileName?.toLowerCase().includes(q)
      );
    };
  }, [kindFilter, searchQuery]);

  // Featured top shelf ("Sedang Dibaca & Disematkan")
  const featuredDocs = useMemo(() => {
    return activeDocs
      .filter(matchesFilter)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, 10);
  }, [activeDocs, matchesFilter]);

  // Group all active docs by folder shelf
  const folderShelves = useMemo(() => {
    return folders.map((folder) => ({
      folder,
      items: activeDocs
        .filter((d) => d.folderId === folder.id && matchesFilter(d))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        }),
    }));
  }, [folders, activeDocs, matchesFilter]);

  const unfiledDocs = useMemo(
    () =>
      activeDocs
        .filter((d) => !d.folderId && matchesFilter(d))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [activeDocs, matchesFilter]
  );

  // Aggregate open checklist tasks across all active notes
  const openTasks = useMemo(() => {
    const items: { docId: string; docTitle: string; taskId: string; text: string }[] = [];
    for (const d of activeDocs) {
      if (d.lockedPinHash) continue;
      for (const t of d.tasks) {
        if (!t.checked && t.text.trim()) {
          items.push({ docId: d.id, docTitle: d.title || 'Tanpa Judul', taskId: t.id, text: t.text });
        }
      }
    }
    return items;
  }, [activeDocs]);

  const submitFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setFolderName('');
    setAddingFolder(false);
  };

  const hasActiveSearch = Boolean(searchQuery.trim());

  return (
    <div className="flex-1 overflow-y-auto h-full">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-10 pt-8 sm:pt-10 pb-28 space-y-11">
        {/* Editorial Library Masthead */}
        <header className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400 tracking-wide mb-1">
                {getGreeting()}
              </p>
              <h1
                className="text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 leading-none"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Perpustakaan
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 tabular-nums">
                {activeDocs.length} buku · {folders.length} rak
                {openTasks.length > 0 ? ` · ${openTasks.length} tugas terbuka` : ''}
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Cari judul, isi, #tag..."
                className="w-full pl-10 pr-8 py-2.5 text-sm rounded-full glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              {hasActiveSearch && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter pills + quiet secondary shelf shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center p-1 rounded-full bg-black/[0.045] dark:bg-white/[0.06] text-xs">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'canvas', label: 'Notebook' },
                  { id: 'text', label: 'Catatan' },
                  { id: 'import', label: 'File' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setKindFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-full font-medium transition-all cursor-pointer ${
                    kindFilter === f.id
                      ? 'bg-white/95 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              {hasSampleData && onClearSamples && (
                <button
                  type="button"
                  onClick={onClearSamples}
                  className="px-3.5 py-1.5 rounded-full glass-tile text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 font-medium cursor-pointer"
                  title="Hapus buku & dek contoh supaya rak langsung bersih"
                >
                  Hapus contoh
                </button>
              )}
              <button
                type="button"
                onClick={onImportClick}
                className="hidden sm:inline-flex px-3.5 py-1.5 rounded-full glass-tile text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white font-medium cursor-pointer"
              >
                Impor PDF / PPTX / DOCX
              </button>
            </div>
          </div>
        </header>

        {/* Shelf 1: Sedang Dibaca & Disematkan */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {hasActiveSearch ? 'Hasil Pencarian' : 'Sedang Dibaca & Disematkan'}
            </h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {featuredDocs.length} buku
            </span>
          </div>

          {featuredDocs.length === 0 ? (
            <div className="library-shelf pb-6">
              <div className="rounded-2xl glass-tile p-8 text-center text-sm text-zinc-500 dark:text-zinc-400 space-y-3">
                <p>
                  {hasActiveSearch
                    ? 'Tidak ada koleksi yang cocok dengan pencarian.'
                    : 'Rak ini masih kosong. Mulai tulis catatan atau buat notebook pertamamu.'}
                </p>
                {!hasActiveSearch && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCreateDoc('note')}
                      className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Catatan Baru
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateDoc('notebook')}
                      className="px-4 py-2 rounded-full glass-tile text-zinc-800 dark:text-zinc-100 text-xs font-semibold cursor-pointer"
                    >
                      Notebook
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="library-shelf pb-6">
              <div className="flex items-end gap-4 sm:gap-5 overflow-x-auto no-scrollbar pt-3 pb-1 px-1">
                {featuredDocs.map((doc) => {
                  const folderColor = folders.find((f) => f.id === doc.folderId)?.color;
                  return (
                    <BookCoverCard
                      key={doc.id}
                      doc={doc}
                      accentColor={folderColor}
                      cardCount={cardCountByDoc.get(doc.id) || 0}
                      onOpen={() => onOpenDoc(doc.id)}
                      onTogglePin={() => onTogglePin(doc.id)}
                      onCustomizeCover={onCustomizeCover ? () => onCustomizeCover(doc.id) : undefined}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Shelf 2+: Rak Buku (grouped by Folder) */}
        <section className="space-y-9">
          <div className="flex items-center justify-between gap-3">
            <h2
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Rak Buku
            </h2>
            <button
              type="button"
              onClick={() => setAddingFolder((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-tile text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Rak Baru
            </button>
          </div>

          {addingFolder && (
            <form onSubmit={submitFolder} className="flex items-center gap-2 max-w-sm">
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="Nama rak buku baru (mis. Riset, Biologi)..."
                autoFocus
                className="flex-1 px-4 py-2 text-xs rounded-full glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-full bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer"
              >
                Simpan
              </button>
            </form>
          )}

          <div className="space-y-8">
            {folderShelves.map(({ folder, items }) => {
              if (hasActiveSearch && items.length === 0) return null;
              return (
                <div key={folder.id} className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-5 rounded-sm shrink-0"
                      style={{ backgroundColor: folder.color }}
                    />
                    <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {folder.name}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {items.length}
                    </span>
                  </div>

                  <div className="library-shelf pb-6">
                    {items.length === 0 ? (
                      <div className="h-[104px] flex items-center justify-center rounded-2xl border border-dashed border-zinc-300/80 dark:border-white/15 px-4">
                        <button
                          type="button"
                          onClick={() => onCreateDoc('notebook')}
                          className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambahkan koleksi ke rak {folder.name}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-end gap-4 sm:gap-5 overflow-x-auto no-scrollbar pt-2.5 pb-1 px-1">
                        {items.map((doc) => (
                          <BookCoverCard
                            key={doc.id}
                            doc={doc}
                            accentColor={folder.color}
                            cardCount={cardCountByDoc.get(doc.id) || 0}
                            onOpen={() => onOpenDoc(doc.id)}
                            onTogglePin={() => onTogglePin(doc.id)}
                            onCustomizeCover={onCustomizeCover ? () => onCustomizeCover(doc.id) : undefined}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Arsip Umum shelf for unfiled docs */}
            {unfiledDocs.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-5 rounded-sm bg-zinc-400/70 shrink-0" />
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Arsip Umum
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {unfiledDocs.length}
                  </span>
                </div>

                <div className="library-shelf pb-6">
                  <div className="flex items-end gap-4 sm:gap-5 overflow-x-auto no-scrollbar pt-2.5 pb-1 px-1">
                    {unfiledDocs.map((doc) => (
                      <BookCoverCard
                        key={doc.id}
                        doc={doc}
                        cardCount={cardCountByDoc.get(doc.id) || 0}
                        onOpen={() => onOpenDoc(doc.id)}
                        onTogglePin={() => onTogglePin(doc.id)}
                        onCustomizeCover={onCustomizeCover ? () => onCustomizeCover(doc.id) : undefined}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Bottom 2-column strip: Meja Belajar (Tugas Terbuka & Kartu Hafalan) */}
        <section className="space-y-4">
          <h2
            className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Meja Belajar
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Open Tasks aggregated across notes */}
            <div className="glass-tile rounded-3xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Tugas Terbuka
                  </h3>
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {openTasks.length} tersisa
                </span>
              </div>

              {openTasks.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                  Semua checklist di catatanmu sudah selesai.
                </p>
              ) : (
                <div className="space-y-2">
                  {openTasks.slice(0, 6).map((t) => (
                    <div
                      key={`${t.docId}-${t.taskId}`}
                      className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-white/45 dark:bg-white/[0.04] hover:bg-white/75 dark:hover:bg-white/[0.08] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(t.docId, t.taskId)}
                        className="mt-0.5 text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 shrink-0 cursor-pointer"
                        title="Tandai selesai"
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
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          dari {t.docTitle}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Study Sets / Flashcards */}
            <div className="glass-tile rounded-3xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Kartu Hafalan
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenFilter('study')}
                  className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Buka semua
                </button>
              </div>

              {decks.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center">
                  Belum ada dek hafalan. Buka buku lalu klik tab Kartu atau tanya Lio untuk membuat kartu otomatis.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {decks.slice(0, 4).map((deck) => {
                    const total = deck.cards.length;
                    const mastered = deck.cards.filter((c) => c.status === 'mastered').length;
                    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
                    const sourceDoc = deck.sourceDocId
                      ? activeDocs.find((d) => d.id === deck.sourceDocId)
                      : undefined;

                    return (
                      <div
                        key={deck.id}
                        onClick={() => onOpenDeck(deck.id)}
                        className="p-3.5 rounded-xl bg-white/45 dark:bg-white/[0.04] hover:bg-white/75 dark:hover:bg-white/[0.08] transition-colors cursor-pointer space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {deck.title}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                            {mastered}/{total}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.09] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {sourceDoc && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDoc(sourceDoc.id);
                            }}
                            className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-amber-400 truncate block cursor-pointer"
                          >
                            Sumber: {sourceDoc.title}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
