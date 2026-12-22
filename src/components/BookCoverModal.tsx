import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import type { WorkspaceDoc } from '../types/workspace';
import { COVER_PRESETS } from '../lib/paperTemplates';

interface BookCoverModalProps {
  doc: WorkspaceDoc;
  onSave: (patch: Partial<WorkspaceDoc>) => void;
  onClose: () => void;
}

const COVER_ICONS = [
  '📚',
  '🧠',
  '⚗️',
  '📐',
  '🧬',
  '🎨',
  '💡',
  '🌿',
  '📝',
  '🌍',
  '💻',
  '✨',
];

const PATTERNS: { id: WorkspaceDoc['coverPattern']; label: string }[] = [
  { id: 'minimal', label: 'Polos' },
  { id: 'linen', label: 'Linen' },
  { id: 'grid', label: 'Kotak' },
  { id: 'arch', label: 'Lengkung' },
  { id: 'stripe', label: 'Garis' },
];

const TITLE_FONTS: { id: NonNullable<WorkspaceDoc['titleFont']>; label: string; sampleClass: string }[] = [
  { id: 'display', label: 'Modern', sampleClass: 'font-sans font-bold' },
  { id: 'serif', label: 'Klasik', sampleClass: 'font-serif font-semibold' },
  { id: 'handwriting', label: 'Tangan', sampleClass: 'font-handwriting text-xl font-semibold' },
  { id: 'mono', label: 'Mono', sampleClass: 'font-mono font-semibold' },
];

export function coverPatternStyle(pattern: WorkspaceDoc['coverPattern']): React.CSSProperties {
  switch (pattern) {
    case 'grid':
      return {
        backgroundImage:
          'linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      };
    case 'stripe':
      return {
        backgroundImage:
          'repeating-linear-gradient(-45deg, rgba(255,255,255,0.10), rgba(255,255,255,0.10) 6px, transparent 6px, transparent 14px)',
      };
    case 'linen':
      return {
        backgroundImage:
          'repeating-linear-gradient(0deg, rgba(255,255,255,0.06), rgba(255,255,255,0.06) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(0,0,0,0.05), rgba(0,0,0,0.05) 1px, transparent 1px, transparent 4px)',
      };
    case 'arch':
      return {
        backgroundImage:
          'radial-gradient(circle at 80% 20%, rgba(255,255,255,0.22) 0%, transparent 45%), radial-gradient(circle at 20% 90%, rgba(0,0,0,0.18) 0%, transparent 50%)',
      };
    default:
      return {};
  }
}

export function getTitleFontClass(font?: WorkspaceDoc['titleFont']): string {
  switch (font) {
    case 'serif':
      return 'font-serif';
    case 'handwriting':
      return 'font-handwriting';
    case 'mono':
      return 'font-mono';
    default:
      return '';
  }
}

export const BookCoverModal: React.FC<BookCoverModalProps> = ({ doc, onSave, onClose }) => {
  const [title, setTitle] = useState(doc.title);
  const [coverColor, setCoverColor] = useState(doc.coverColor || '#D97706');
  const [themeAccent, setThemeAccent] = useState(doc.themeAccent || doc.coverColor || '#D97706');
  const [coverPattern, setCoverPattern] = useState<WorkspaceDoc['coverPattern']>(
    doc.coverPattern || 'linen'
  );
  const [coverImage, setCoverImage] = useState<string | undefined>(doc.coverImage);
  const [coverIcon, setCoverIcon] = useState<string | undefined>(doc.coverIcon);
  const [titleFont, setTitleFont] = useState<NonNullable<WorkspaceDoc['titleFont']>>(
    doc.titleFont || (doc.serifFont ? 'serif' : 'display')
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleUploadCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = () => {
    onSave({
      title: title.trim() || 'Buku Tanpa Judul',
      coverColor,
      themeAccent,
      coverPattern,
      coverImage,
      coverIcon,
      titleFont,
      serifFont: titleFont === 'serif',
      updatedAt: Date.now(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl glass-float overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b glass-divider">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Hias Sampul & Gaya Buku
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Atur tampilan buku di rak Perpustakaan dan gaya judulnya.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-500 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Live vertical Book Cover Preview */}
          <div className="md:col-span-5 flex flex-col items-center justify-center gap-3">
            <div
              className="relative w-[178px] h-[238px] rounded-r-2xl rounded-l-[6px] overflow-hidden flex flex-col justify-between p-4 shadow-[0_18px_36px_-12px_rgba(15,23,42,0.34)]"
              style={{
                borderLeft: `8px solid ${themeAccent}`,
                backgroundColor: coverImage ? undefined : coverColor,
                ...(coverImage ? {} : coverPatternStyle(coverPattern)),
              }}
            >
              {coverImage && (
                <>
                  <img
                    src={coverImage}
                    alt="Sampul buku"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/15" />
                </>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-3 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.14) 50%, rgba(0,0,0,0) 100%)',
                }}
              />
              <div className="relative z-10 flex items-center justify-between">
                {coverIcon ? (
                  <span className="text-2xl drop-shadow-sm">{coverIcon}</span>
                ) : (
                  <span />
                )}
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-black/25 text-white/95 backdrop-blur-xs">
                  Folio
                </span>
              </div>
              <div className="relative z-10">
                <p
                  className={`text-white leading-tight line-clamp-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] ${getTitleFontClass(
                    titleFont
                  )} ${titleFont === 'handwriting' ? 'text-2xl' : 'text-base font-bold'}`}
                >
                  {title || 'Judul Buku'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-tile text-xs font-medium text-zinc-800 dark:text-zinc-100 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {coverImage ? 'Ganti Gambar' : 'Upload Sampul'}
              </button>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage(undefined)}
                  className="p-1.5 rounded-xl glass-tile text-red-500 cursor-pointer"
                  title="Hapus gambar sampul"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadCover}
                className="hidden"
              />
            </div>
          </div>

          {/* Controls */}
          <div className="md:col-span-7 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1.5">
                Judul Buku
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl glass-input text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-2">
                Tema Warna Sampul
              </label>
              <div className="flex flex-wrap gap-2">
                {COVER_PRESETS.map((preset) => {
                  const active = coverColor === preset.color;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setCoverColor(preset.color);
                        setThemeAccent(preset.color);
                      }}
                      title={preset.name}
                      className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                        active ? 'ring-2 ring-offset-2 ring-amber-500 scale-110' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.color }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-2">
                Pola Sampul
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PATTERNS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCoverPattern(p.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                      coverPattern === p.id
                        ? 'bg-amber-600 text-white'
                        : 'glass-tile text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-2">
                Font Judul
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TITLE_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTitleFont(f.id)}
                    className={`px-2 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                      titleFont === f.id
                        ? 'bg-amber-600 text-white'
                        : 'glass-tile text-zinc-800 dark:text-zinc-100'
                    }`}
                  >
                    <div className={f.sampleClass}>Aa</div>
                    <div className="text-[10px] opacity-80 mt-0.5">{f.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                  Ikon Sampul
                </label>
                {coverIcon && (
                  <button
                    type="button"
                    onClick={() => setCoverIcon(undefined)}
                    className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    Tanpa ikon
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {COVER_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setCoverIcon(icon)}
                    className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center cursor-pointer transition-all ${
                      coverIcon === icon
                        ? 'bg-amber-500/20 ring-1 ring-amber-500 scale-105'
                        : 'glass-tile hover:scale-105'
                    }`}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t glass-divider">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
          >
            Simpan Sampul
          </button>
        </div>
      </div>
    </div>
  );
};
