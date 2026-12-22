import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code,
  Download,
  FileText,
  Heading1,
  Heading2,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Layers,
  Link2,
  List,
  ListOrdered,
  Lock,
  Minus,
  Pin,
  Plus,
  Printer,
  Quote,
  Strikethrough,
  Table,
  Trash2,
  Type,
  Underline,
  Unlock,
} from 'lucide-react';
import type { ChecklistTask, CollapsibleSection, WorkspaceDoc } from '../types/workspace';
import { exportRichDocToMarkdown, exportRichDocToWord, printRichDocToPdf } from '../lib/documentIO';
import { extractTagsFromText } from '../lib/storage';

interface RichNoteEditorProps {
  doc: WorkspaceDoc;
  allDocs: WorkspaceDoc[];
  onChange: (updater: (prev: WorkspaceDoc) => WorkspaceDoc) => void;
  onNavigateDoc: (docId: string) => void;
  onToggleLock: () => void;
  onGenerateFlashcards: (doc: WorkspaceDoc) => void;
}

/**
 * Safe recursive-descent arithmetic evaluator (no eval/Function).
 * Supports +, -, *, /, %, ^, parentheses, and decimals.
 */
function evaluateMathExpression(expr: string): number | null {
  const cleaned = expr.replace(/,/g, '').replace(/\s+/g, '');
  if (!cleaned || !/^[0-9+\-*/().^]+$/.test(cleaned)) return null;
  if (!/[+\-*/^]/.test(cleaned)) return null;

  let pos = 0;

  function peek(): string {
    return cleaned[pos] || '';
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = cleaned[pos++];
      const right = parsePower();
      if (op === '/' && right === 0) return NaN;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      pos++;
      const val = parseExpression();
      if (peek() === ')') pos++;
      return val;
    }
    const start = pos;
    while (/[0-9.]/.test(peek())) pos++;
    if (start === pos) return NaN;
    return parseFloat(cleaned.slice(start, pos));
  }

  const result = parseExpression();
  if (pos !== cleaned.length || !Number.isFinite(result)) return null;
  return Math.round(result * 100000) / 100000;
}

const HIGHLIGHT_SWATCHES = [
  { label: 'Kuning', color: '#FEF08A' },
  { label: 'Hijau', color: '#BBF7D0' },
  { label: 'Biru', color: '#BAE6FD' },
  { label: 'Merah Muda', color: '#FECDD3' },
  { label: 'Hapus', color: 'transparent' },
];

export const RichNoteEditor: React.FC<RichNoteEditorProps> = ({
  doc,
  allDocs,
  onChange,
  onNavigateDoc,
  onToggleLock,
  onGenerateFlashcards,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const lastDocIdRef = useRef<string>(doc.id);

  const [showFormatMenu, setShowFormatMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [linkQuery, setLinkQuery] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [mathHint, setMathHint] = useState<string | null>(null);

  // Sync contentEditable DOM only when switching documents
  useEffect(() => {
    if (editorRef.current && lastDocIdRef.current !== doc.id) {
      editorRef.current.innerHTML = doc.noteHtml || '';
      lastDocIdRef.current = doc.id;
    }
  }, [doc.id, doc.noteHtml]);

  // Initial mount hydration
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML === '' && doc.noteHtml) {
      editorRef.current.innerHTML = doc.noteHtml;
    }
  }, []);

  const wordStats = useMemo(() => {
    const tmp = doc.noteHtml.replace(/<[^>]+>/g, ' ');
    const taskText = doc.tasks.map((t) => t.text).join(' ');
    const secText = doc.sections.map((s) => `${s.heading} ${s.content}`).join(' ');
    const full = `${doc.title} ${tmp} ${taskText} ${secText}`.trim();
    const words = full ? full.split(/\s+/).filter(Boolean).length : 0;
    return { words, chars: full.length };
  }, [doc.title, doc.noteHtml, doc.tasks, doc.sections]);

  const sortedTasks = useMemo(() => {
    if (!doc.autoSortTasks) return doc.tasks;
    return [...doc.tasks].sort((a, b) => Number(a.checked) - Number(b.checked));
  }, [doc.tasks, doc.autoSortTasks]);

  const linkCandidates = useMemo(() => {
    const q = linkQuery.trim().toLowerCase();
    return allDocs
      .filter((d) => d.id !== doc.id && !d.deletedAt)
      .filter((d) => !q || d.title.toLowerCase().includes(q))
      .slice(0, 6);
  }, [allDocs, doc.id, linkQuery]);

  const syncEditorHtml = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const plain = `${doc.title} ${editorRef.current.innerText}`;
    const detectedTags = extractTagsFromText(plain);

    onChange((prev) => {
      const mergedTags = Array.from(
        new Set([
          ...prev.tags.filter((t) => ['docx', 'impor', 'markdown'].includes(t)),
          ...detectedTags,
        ])
      );
      return {
        ...prev,
        noteHtml: html,
        tags: mergedTags,
        updatedAt: Date.now(),
      };
    });
  };

  const execFormat = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditorHtml();
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, html);
    syncEditorHtml();
  };

  const handleInsertTable = () => {
    insertHtmlAtCursor(
      `<table><thead><tr><th>Kolom 1</th><th>Kolom 2</th><th>Kolom 3</th></tr></thead><tbody><tr><td>Isi data</td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></tbody></table><p><br></p>`
    );
  };

  const handleTableAction = (action: 'addRow' | 'addCol') => {
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode) return;
    let el = sel.anchorNode.nodeType === Node.ELEMENT_NODE
      ? (sel.anchorNode as HTMLElement)
      : sel.anchorNode.parentElement;
    const table = el?.closest('table');
    if (!table) {
      handleInsertTable();
      return;
    }
    if (action === 'addRow') {
      const tbody = table.querySelector('tbody') || table;
      const colCount = table.rows[0]?.cells.length || 3;
      const row = document.createElement('tr');
      for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td');
        td.innerHTML = '<br>';
        row.appendChild(td);
      }
      tbody.appendChild(row);
    } else if (action === 'addCol') {
      Array.from(table.rows).forEach((row, rIdx) => {
        const cell = document.createElement(rIdx === 0 && row.parentElement?.tagName === 'THEAD' ? 'th' : 'td');
        cell.textContent = rIdx === 0 && row.parentElement?.tagName === 'THEAD' ? `Kolom ${row.cells.length + 1}` : '';
        row.appendChild(cell);
      });
    }
    syncEditorHtml();
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Tab inside table moves to next cell
    if (e.key === 'Tab') {
      const sel = window.getSelection();
      const cell = (
        sel?.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel?.anchorNode?.parentElement
      )?.closest('td, th') as HTMLTableCellElement | null;
      if (cell) {
        e.preventDefault();
        const table = cell.closest('table');
        if (table) {
          const allCells = Array.from(table.querySelectorAll('th, td'));
          const idx = allCells.indexOf(cell);
          const next = allCells[e.shiftKey ? idx - 1 : idx + 1];
          if (next) {
            const range = document.createRange();
            range.selectNodeContents(next);
            range.collapse(false);
            sel?.removeAllRanges();
            sel?.addRange(range);
          }
        }
      }
      return;
    }

    // Inline math auto-solve on Space or Enter right after "="
    if (e.key === ' ' || e.key === 'Enter') {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.anchorNode?.nodeType === Node.TEXT_NODE) {
        const textNode = sel.anchorNode as Text;
        const beforeCursor = textNode.data.slice(0, sel.anchorOffset);
        const match = beforeCursor.match(/([0-9][0-9+\-*/().^\s,]*[+\-*/^][0-9+\-*/().^\s,]*)\s*=$/);
        if (match) {
          const val = evaluateMathExpression(match[1]);
          if (val !== null) {
            e.preventDefault();
            const formatted = val.toLocaleString('id-ID', { maximumFractionDigits: 4 });
            const inserted = ` ${formatted} `;
            textNode.insertData(sel.anchorOffset, inserted);
            const range = document.createRange();
            range.setStart(textNode, sel.anchorOffset + inserted.length);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
            setMathHint(`${match[1].trim()} = ${formatted}`);
            setTimeout(() => setMathHint(null), 2600);
            syncEditorHtml();
            return;
          }
        }
      }
    }

    // Trigger [[ note link picker
    if (e.key === '[') {
      const sel = window.getSelection();
      if (sel && sel.anchorNode?.nodeType === Node.TEXT_NODE) {
        const before = (sel.anchorNode as Text).data.slice(0, sel.anchorOffset);
        if (before.endsWith('[')) {
          setShowLinkPicker(true);
          setLinkQuery('');
        }
      }
    }
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const linkEl = target.closest('[data-note-link]') as HTMLElement | null;
    if (linkEl) {
      const targetId = linkEl.getAttribute('data-note-link');
      if (targetId) {
        e.preventDefault();
        onNavigateDoc(targetId);
      }
    }
  };

  const handleInsertNoteLink = (target: WorkspaceDoc) => {
    setShowLinkPicker(false);
    // Clean up trailing "[[" if present
    const sel = window.getSelection();
    if (sel && sel.anchorNode?.nodeType === Node.TEXT_NODE) {
      const tn = sel.anchorNode as Text;
      const before = tn.data.slice(0, sel.anchorOffset);
      if (before.endsWith('[[')) {
        tn.deleteData(sel.anchorOffset - 2, 2);
      }
    }
    insertHtmlAtCursor(
      `<button type="button" data-note-link="${target.id}" contenteditable="false" class="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded bg-amber-100/90 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-sm font-medium hover:underline cursor-pointer">↗ ${target.title.replace(/</g, '&lt;')}</button>&nbsp;`
    );
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        insertHtmlAtCursor(`<img src="${reader.result}" alt="${file.name.replace(/"/g, '')}" /><p><br></p>`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addTask = () => {
    const text = newTaskText.trim();
    if (!text) return;
    const item: ChecklistTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      checked: false,
    };
    onChange((prev) => ({
      ...prev,
      tasks: [...prev.tasks, item],
      updatedAt: Date.now(),
    }));
    setNewTaskText('');
  };

  const toggleTask = (id: string) => {
    onChange((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, checked: !t.checked } : t)),
      updatedAt: Date.now(),
    }));
  };

  const updateTaskText = (id: string, text: string) => {
    onChange((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, text } : t)),
      updatedAt: Date.now(),
    }));
  };

  const deleteTask = (id: string) => {
    onChange((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
      updatedAt: Date.now(),
    }));
  };

  const addCollapsibleSection = () => {
    const sec: CollapsibleSection = {
      id: `sec-${Date.now()}`,
      heading: 'Bagian Baru (Klik panah untuk lipat)',
      content: '',
      collapsed: false,
    };
    onChange((prev) => ({
      ...prev,
      sections: [...prev.sections, sec],
      updatedAt: Date.now(),
    }));
  };

  const updateSection = (id: string, patch: Partial<CollapsibleSection>) => {
    onChange((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      updatedAt: Date.now(),
    }));
  };

  const deleteSection = (id: string) => {
    onChange((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== id),
      updatedAt: Date.now(),
    }));
  };

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(doc.updatedAt);

  const completedTasksCount = doc.tasks.filter((t) => t.checked).length;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#19191C]">
      {/* Contextual Formatting Toolbar (Apple Notes macOS style) */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#161619] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {/* Aa Style Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowFormatMenu((v) => !v);
                setShowHighlightMenu(false);
                setShowExportMenu(false);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
              title="Gaya Teks (Aa)"
            >
              <Type className="w-3.5 h-3.5" />
              <span>Aa</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showFormatMenu && (
              <div className="absolute left-0 top-full mt-1.5 w-48 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg p-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    execFormat('formatBlock', '<h1>');
                    setShowFormatMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-base font-bold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Heading1 className="w-4 h-4 text-zinc-500" /> Judul
                </button>
                <button
                  type="button"
                  onClick={() => {
                    execFormat('formatBlock', '<h2>');
                    setShowFormatMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Heading2 className="w-4 h-4 text-zinc-500" /> Subjudul
                </button>
                <button
                  type="button"
                  onClick={() => {
                    execFormat('formatBlock', '<p>');
                    setShowFormatMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <FileText className="w-4 h-4 text-zinc-500" /> Paragraf Biasa
                </button>
                <button
                  type="button"
                  onClick={() => {
                    execFormat('formatBlock', '<pre>');
                    setShowFormatMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-mono text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Code className="w-4 h-4 text-zinc-500" /> Monospaced
                </button>
                <button
                  type="button"
                  onClick={() => {
                    execFormat('formatBlock', '<blockquote>');
                    setShowFormatMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-sm italic text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Quote className="w-4 h-4 text-zinc-500" /> Kutipan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    insertHtmlAtCursor('<hr /><p><br></p>');
                    setShowFormatMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Minus className="w-4 h-4 text-zinc-500" /> Garis Pemisah
                </button>
              </div>
            )}
          </div>

          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700 mx-1" />

          <button
            type="button"
            onClick={() => execFormat('bold')}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Tebal (Ctrl+B)"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execFormat('italic')}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Miring (Ctrl+I)"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execFormat('underline')}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Garis Bawah"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execFormat('strikeThrough')}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Coret"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>

          {/* Highlight Swatch Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowHighlightMenu((v) => !v);
                setShowFormatMenu(false);
                setShowExportMenu(false);
              }}
              className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
              title="Stabilo Teks"
            >
              <Highlighter className="w-3.5 h-3.5" />
            </button>
            {showHighlightMenu && (
              <div className="absolute left-0 top-full mt-1.5 flex items-center gap-1.5 p-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg z-40">
                {HIGHLIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.label}
                    type="button"
                    onClick={() => {
                      execFormat('hiliteColor', sw.color);
                      setShowHighlightMenu(false);
                    }}
                    title={sw.label}
                    className="w-6 h-6 rounded-full border border-zinc-300 dark:border-zinc-600 transition-transform hover:scale-110 flex items-center justify-center text-[10px]"
                    style={{ backgroundColor: sw.color === 'transparent' ? undefined : sw.color }}
                  >
                    {sw.color === 'transparent' ? '×' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700 mx-1" />

          <button
            type="button"
            onClick={() => execFormat('insertUnorderedList')}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Daftar Poin"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => execFormat('insertOrderedList')}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Daftar Bernomor"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleInsertTable}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Sisipkan Tabel"
          >
            <Table className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleTableAction('addRow')}
            className="px-2 py-1 text-[11px] font-medium rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
            title="Tambah Baris Tabel"
          >
            +Baris
          </button>
          <button
            type="button"
            onClick={() => handleTableAction('addCol')}
            className="px-2 py-1 text-[11px] font-medium rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
            title="Tambah Kolom Tabel"
          >
            +Kolom
          </button>

          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700 mx-1" />

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="p-1.5 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
            title="Sisipkan Gambar"
          >
            <ImageIcon className="w-3.5 h-3.5" />
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadImage}
            className="hidden"
          />

          <button
            type="button"
            onClick={addCollapsibleSection}
            className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
            title="Tambah Bagian Bisa Dilipat"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Lipatan</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLinkPicker((v) => !v)}
            className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
            title="Tautkan ke Catatan Lain ([[)"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Tautan</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({ ...prev, serifFont: !prev.serifFont, updatedAt: Date.now() }))
            }
            className={`px-2 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
              doc.serifFont
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-serif'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
            title="Ganti Font Editorial Serif / Sans"
          >
            {doc.serifFont ? 'Serif' : 'Sans'}
          </button>

          <button
            type="button"
            onClick={() => onGenerateFlashcards(doc)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-500/15 transition-colors whitespace-nowrap"
            title="Buat Flashcard Belajar dari Catatan Ini"
          >
            + Flashcard
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({ ...prev, pinned: !prev.pinned, updatedAt: Date.now() }))
            }
            className={`p-1.5 rounded-md transition-colors ${
              doc.pinned
                ? 'text-amber-600 dark:text-amber-400 bg-amber-100/60 dark:bg-amber-500/15'
                : 'text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
            title={doc.pinned ? 'Lepas Sematan' : 'Sematkan Catatan'}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleLock}
            className={`p-1.5 rounded-md transition-colors ${
              doc.lockedPinHash
                ? 'text-amber-600 dark:text-amber-400 bg-amber-100/60 dark:bg-amber-500/15'
                : 'text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
            title={doc.lockedPinHash ? 'Kelola Kunci PIN' : 'Kunci Catatan dengan PIN'}
          >
            {doc.lockedPinHash ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>

          {/* Export Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowExportMenu((v) => !v);
                setShowFormatMenu(false);
                setShowHighlightMenu(false);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg p-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    exportRichDocToWord(doc);
                    setShowExportMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" /> Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportRichDocToMarkdown(doc);
                    setShowExportMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Code className="w-3.5 h-3.5 text-zinc-500" /> Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printRichDocToPdf(doc);
                    setShowExportMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-600" /> Cetak / Simpan PDF
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Wiki-Link Picker Bar */}
      {showLinkPicker && (
        <div className="px-6 py-2.5 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-800/40 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-amber-900 dark:text-amber-300">
            Tautkan ke dokumen:
          </span>
          <input
            type="text"
            value={linkQuery}
            onChange={(e) => setLinkQuery(e.target.value)}
            placeholder="Cari judul catatan atau notebook..."
            autoFocus
            className="px-2.5 py-1 text-xs rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <div className="flex items-center gap-1.5 flex-wrap">
            {linkCandidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => handleInsertNoteLink(cand)}
                className="px-2 py-1 text-xs rounded-md bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:border-amber-500 transition-colors"
              >
                {cand.title}
              </button>
            ))}
            {linkCandidates.length === 0 && (
              <span className="text-xs text-zinc-500">Tidak ditemukan</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowLinkPicker(false)}
            className="ml-auto text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Writing Surface */}
      <div className="flex-1 overflow-y-auto px-6 md:px-12 lg:px-20 py-7">
        <div className="max-w-[740px] mx-auto">
          {/* Apple Notes quiet centered metadata line */}
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-5 tabular-nums">
            <span>Diubah {formattedDate}</span>
            <span aria-hidden="true">·</span>
            <span>{wordStats.words} kata</span>
            {doc.sourceFileName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-600 dark:text-blue-400">
                  Sumber: {doc.sourceFileName}
                </span>
              </>
            )}
            {mathHint && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-700 dark:text-amber-400">
                  Terhitung: {mathHint}
                </span>
              </>
            )}
          </div>

          {/* Document Title */}
          <input
            type="text"
            value={doc.title}
            onChange={(e) => {
              const title = e.target.value;
              onChange((prev) => ({ ...prev, title, updatedAt: Date.now() }));
            }}
            placeholder="Judul catatan..."
            className={`w-full bg-transparent text-2xl md:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none mb-4 ${
              doc.serifFont ? 'font-serif' : ''
            }`}
          />

          {/* Quiet Inline Tag Line (Zero Pills) */}
          {doc.tags.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400 mb-5 font-medium">
              {doc.tags.map((t, i) => (
                <React.Fragment key={t}>
                  {i > 0 && <span className="text-zinc-400">·</span>}
                  <span>#{t}</span>
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Rich ContentEditable Surface */}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={syncEditorHtml}
            onKeyDown={handleEditorKeyDown}
            onClick={handleEditorClick}
            data-placeholder="Mulai menulis... Ketik #tag, [[tautan catatan]], atau rumus seperti 45000 * 3 ="
            className={`folio-editor min-h-[200px] text-zinc-800 dark:text-zinc-200 ${
              doc.serifFont ? 'font-serif text-[16px]' : ''
            }`}
          />

          {/* Smart Checklist Module (Apple Notes Auto-Sort) */}
          <div className="mt-10 pt-6 border-t border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Daftar Centang
                </h3>
                {doc.tasks.length > 0 && (
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    · {completedTasksCount}/{doc.tasks.length} selesai
                  </span>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={doc.autoSortTasks}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      autoSortTasks: e.target.checked,
                      updatedAt: Date.now(),
                    }))
                  }
                  className="rounded accent-amber-600"
                />
                <span>Turunkan yang selesai</span>
              </label>
            </div>

            <div className="space-y-1.5">
              {sortedTasks.map((task) => (
                <div
                  key={task.id}
                  className="group flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                      task.checked
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'border-zinc-300 dark:border-zinc-600 hover:border-amber-500'
                    }`}
                    aria-label="Tandai tugas"
                  >
                    {task.checked && (
                      <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none">
                        <path
                          d="M2.5 6.2L5 8.7L9.5 3.5"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                  <input
                    type="text"
                    value={task.text}
                    onChange={(e) => updateTaskText(task.id, e.target.value)}
                    className={`flex-1 bg-transparent text-sm focus:outline-none ${
                      task.checked
                        ? 'line-through text-zinc-400 dark:text-zinc-500'
                        : 'text-zinc-800 dark:text-zinc-200'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-opacity"
                    title="Hapus tugas"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 mt-2.5">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTask();
                  }
                }}
                placeholder="Tambah item checklist baru lalu tekan Enter..."
                className="flex-1 text-sm bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={addTask}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah
              </button>
            </div>
          </div>

          {/* Collapsible Sections (Apple Notes Folding Headers) */}
          {doc.sections.length > 0 && (
            <div className="mt-8 pt-6 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
              {doc.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 overflow-hidden"
                >
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => updateSection(sec.id, { collapsed: !sec.collapsed })}
                      className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                      aria-label="Lipat atau buka bagian"
                    >
                      {sec.collapsed ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="text"
                      value={sec.heading}
                      onChange={(e) => updateSection(sec.id, { heading: e.target.value })}
                      className="flex-1 bg-transparent text-sm font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => deleteSection(sec.id)}
                      className="p-1 text-zinc-400 hover:text-red-500 transition-colors"
                      title="Hapus bagian"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {!sec.collapsed && (
                    <div className="px-4 pb-3 pt-1 border-t border-zinc-200/60 dark:border-zinc-800/70">
                      <textarea
                        value={sec.content}
                        onChange={(e) => updateSection(sec.id, { content: e.target.value })}
                        rows={4}
                        placeholder="Tulis isi bagian yang dapat dilipat di sini..."
                        className="w-full bg-transparent text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed resize-y focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Quiet Footer Hint */}
          <div className="mt-12 pt-4 border-t border-zinc-100 dark:border-zinc-800/70 text-[12px] text-zinc-400 dark:text-zinc-500 flex flex-wrap items-center justify-between gap-2">
            <span>Tip: Ketik rumus seperti 25000 * 3 = lalu Spasi untuk hitung otomatis · Ketik [[ untuk tautan catatan</span>
            <span className="tabular-nums">{wordStats.chars} karakter</span>
          </div>
        </div>
      </div>
    </div>
  );
};
