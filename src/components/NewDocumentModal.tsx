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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Buat Dokumen Baru
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Document Mode Switcher */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setType('notebook')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                type === 'notebook'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Notebook
            </button>
            <button
              type="button"
              onClick={() => setType('note')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                type === 'note'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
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
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                type === 'whiteboard'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" /> Whiteboard
            </button>
          </div>

          {/* Title & Folder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                className="w-full px-3 py-2 text-sm rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Folder
              </label>
              <select
                value={folderId || ''}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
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

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity"
            >
              Buat Sekarang
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
