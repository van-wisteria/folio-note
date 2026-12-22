import React, { useState } from 'react';
import { BookOpen, FileText, Infinity as InfinityIcon, X } from 'lucide-react';
import type { Folder, PaperTemplate, PaperTone } from '../types/workspace';
import { COVER_PRESETS, PAPER_TEMPLATE_LABELS, PAPER_TONES } from '../lib/paperTemplates';

interface NewDocumentModalProps {
  initialType: 'notebook' | 'note' | 'whiteboard';
  folders: Folder[];
  defaultFolderId: string | null;
  onCreate: (opts: {
    type: 'notebook' | 'note' | 'whiteboard';
    title: string;
    folderId: string | null;
    template: PaperTemplate;
    tone: PaperTone;
    coverColor: string;
    coverPattern: 'minimal' | 'linen' | 'grid' | 'arch' | 'stripe';
    orientation: 'portrait' | 'landscape';
  }) => void;
  onClose: () => void;
}

export const NewDocumentModal: React.FC<NewDocumentModalProps> = ({
  initialType,
  folders,
  defaultFolderId,
  onCreate,
  onClose,
}) => {
  const [type, setType] = useState<'notebook' | 'note' | 'whiteboard'>(initialType);
  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [template, setTemplate] = useState<PaperTemplate>(
    initialType === 'whiteboard' ? 'dotted' : 'ruled'
  );
  const [tone, setTone] = useState<PaperTone>('white');
  const [coverId, setCoverId] = useState(COVER_PRESETS[1].id);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');

  const activeCover = COVER_PRESETS.find((c) => c.id === coverId) || COVER_PRESETS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultTitle =
      type === 'notebook'
        ? 'Notebook Baru'
        : type === 'whiteboard'
          ? 'Whiteboard Baru'
          : 'Catatan Baru';
    onCreate({
      type,
      title: title.trim() || defaultTitle,
      folderId,
      template,
      tone,
      coverColor: activeCover.color,
      coverPattern: activeCover.pattern,
      orientation,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 dark:bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-3xl glass-float overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b glass-divider">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
            Buat Dokumen Baru
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Document Mode Switcher */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.07]">
            <button
              type="button"
              onClick={() => setType('notebook')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                type === 'notebook'
                  ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Notebook
            </button>
            <button
              type="button"
              onClick={() => setType('note')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                type === 'note'
                  ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Catatan Teks
            </button>
            <button
              type="button"
              onClick={() => {
                setType('whiteboard');
                setTemplate('dotted');
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                type === 'whiteboard'
                  ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" /> Whiteboard
            </button>
          </div>

          {/* Title & Folder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Judul
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                placeholder={
                  type === 'notebook'
                    ? 'Contoh: Kalkulus Semester 2'
                    : type === 'whiteboard'
                      ? 'Contoh: Arsitektur Sistem'
                      : 'Contoh: Ringkasan Rapat'
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl glass-input text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Folder
              </label>
              <select
                value={folderId || ''}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl glass-input text-zinc-900 dark:text-zinc-100"
              >
                <option value="">Tanpa Folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Goodnotes Notebook / Whiteboard Paper & Cover Options */}
          {type !== 'note' && (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Template Kertas
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(Object.keys(PAPER_TEMPLATE_LABELS) as PaperTemplate[]).map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setTemplate(tpl)}
                      className={`px-2.5 py-2 text-xs font-medium rounded-xl border text-left transition-colors ${
                        template === tpl
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {PAPER_TEMPLATE_LABELS[tpl]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                    Warna Kertas
                  </label>
                  <div className="flex items-center gap-2">
                    {(['white', 'cream', 'dark'] as PaperTone[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTone(t)}
                        className={`flex-1 flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                          tone === t
                            ? 'border-blue-600 ring-1 ring-blue-600/30'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-zinc-300 shrink-0"
                          style={{ backgroundColor: PAPER_TONES[t].bg }}
                        />
                        <span className="truncate text-zinc-800 dark:text-zinc-200">
                          {t === 'white' ? 'Putih' : t === 'cream' ? 'Krem' : 'Gelap'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {type === 'notebook' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                      Orientasi Halaman
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setOrientation('portrait')}
                        className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors ${
                          orientation === 'portrait'
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        Potret (A4)
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrientation('landscape')}
                        className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors ${
                          orientation === 'landscape'
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        Lanskap (16:9)
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Sampul Notebook
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {COVER_PRESETS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCoverId(c.id)}
                      title={c.name}
                      className={`w-9 h-11 rounded-lg border-2 transition-transform hover:scale-105 relative overflow-hidden ${
                        coverId === c.id
                          ? 'border-zinc-900 dark:border-white scale-105'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c.color }}
                    >
                      <span
                        className="absolute inset-x-1.5 bottom-2 h-1.5 rounded-xs opacity-75"
                        style={{ backgroundColor: c.accent }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t glass-divider">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity"
            >
              Buat Sekarang
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
