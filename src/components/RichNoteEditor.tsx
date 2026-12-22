import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code,
  Crop,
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
  Palette,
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
import { getTitleFontClass } from './BookCoverModal';
import { ImageEditorModal } from './ImageEditorModal';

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
  { label: 'Kuning Pastel', color: '#FEF08A' },
  { label: 'Peach Hangat', color: '#FED7AA' },
  { label: 'Hijau Sage', color: '#BBF7D0' },
  { label: 'Biru Awan', color: '#BAE6FD' },
  { label: 'Lavender', color: '#DDD6FE' },
  { label: 'Merah Muda', color: '#FECDD3' },
  { label: 'Hapus', color: 'transparent' },
];

const PAPER_STYLE_OPTIONS: { id: NonNullable<WorkspaceDoc['notePaperStyle']>; label: string }[] = [
  { id: 'plain', label: 'Polos' },
  { id: 'lined', label: 'Bergaris' },
  { id: 'dotted', label: 'Titik' },
  { id: 'grid', label: 'Kotak' },
  { id: 'cream', label: 'Krem' },
];

const TITLE_FONT_OPTIONS: { id: NonNullable<WorkspaceDoc['titleFont']>; label: string }[] = [
  { id: 'display', label: 'Modern' },
  { id: 'serif', label: 'Klasik' },
  { id: 'handwriting', label: 'Tangan' },
  { id: 'mono', label: 'Mono' },
];

const CALLOUT_TEMPLATES: { tone: 'info' | 'tip' | 'important' | 'definition'; label: string; emoji: string; hint: string }[] = [
  { tone: 'info', label: 'Info', emoji: '💡', hint: 'Tulis penjelasan tambahan atau konteks di sini...' },
  { tone: 'tip', label: 'Tips', emoji: '🌿', hint: 'Tulis trik cepat atau cara mudah mengingat...' },
  { tone: 'important', label: 'Penting', emoji: '🔥', hint: 'Bagian ini sering keluar saat ujian atau evaluasi...' },
  { tone: 'definition', label: 'Definisi', emoji: '📖', hint: 'Tulis definisi resmi atau rumus kunci di sini...' },
];

const WASHI_OPTIONS: { id: 'amber' | 'sage' | 'rose' | 'sky' | 'lavender'; label: string; color: string }[] = [
  { id: 'amber', label: 'Kuning Garis', color: '#FDE047' },
  { id: 'sage', label: 'Sage Daun', color: '#A7F3D0' },
  { id: 'rose', label: 'Mawar Pastel', color: '#FECDD3' },
  { id: 'sky', label: 'Biru Awan', color: '#BAE6FD' },
  { id: 'lavender', label: 'Lavender', color: '#DDD6FE' },
];

const STAMP_OPTIONS = [
  { label: 'PENTING', emoji: '⭐', color: '#B45309' },
  { label: 'UJIAN', emoji: '🎯', color: '#BE123C' },
  { label: 'RUMUS', emoji: '📐', color: '#1D4ED8' },
  { label: 'SELESAI', emoji: '✅', color: '#15803D' },
  { label: 'IDE', emoji: '💡', color: '#6D28D9' },
  { label: 'REVIEW', emoji: '🔁', color: '#0F766E' },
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
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const lastDocIdRef = useRef<string>(doc.id);

  // Active DOM elements for direct floating Table & Image controls
  const activeTableRef = useRef<HTMLTableElement | null>(null);
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);
  const selectedImgRef = useRef<HTMLImageElement | null>(null);

  const [showFormatMenu, setShowFormatMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [showDecorateMenu, setShowDecorateMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [linkQuery, setLinkQuery] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [mathHint, setMathHint] = useState<string | null>(null);

  const [tableOverlay, setTableOverlay] = useState<{ top: number; left: number } | null>(null);
  const [imgOverlay, setImgOverlay] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    align: 'left' | 'center' | 'right';
    pctWidth: number;
  } | null>(null);
  const [editingImgSrc, setEditingImgSrc] = useState<string | null>(null);

  const updateOverlays = () => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const sRect = scroller.getBoundingClientRect();

    if (activeTableRef.current && editorRef.current?.contains(activeTableRef.current)) {
      const tRect = activeTableRef.current.getBoundingClientRect();
      setTableOverlay({
        top: tRect.top - sRect.top + scroller.scrollTop - 42,
        left: Math.max(12, tRect.left - sRect.left + scroller.scrollLeft),
      });
    } else {
      activeTableRef.current = null;
      activeCellRef.current = null;
      setTableOverlay(null);
    }

    if (selectedImgRef.current && editorRef.current?.contains(selectedImgRef.current)) {
      const img = selectedImgRef.current;
      const iRect = img.getBoundingClientRect();
      const alignAttr = (img.getAttribute('data-align') as 'left' | 'center' | 'right') || 'left';
      const wStyle = img.style.width;
      const parentW = editorRef.current?.clientWidth || iRect.width || 1;
      const pct = wStyle.endsWith('%')
        ? parseInt(wStyle, 10)
        : Math.min(100, Math.round((iRect.width / parentW) * 100));
      setImgOverlay({
        top: iRect.top - sRect.top + scroller.scrollTop,
        left: iRect.left - sRect.left + scroller.scrollLeft,
        width: iRect.width,
        height: iRect.height,
        align: alignAttr,
        pctWidth: Number.isFinite(pct) ? pct : 100,
      });
    } else {
      selectedImgRef.current = null;
      setImgOverlay(null);
    }
  };

  // Sync contentEditable DOM only when switching documents
  useEffect(() => {
    if (editorRef.current && lastDocIdRef.current !== doc.id) {
      editorRef.current.innerHTML = doc.noteHtml || '';
      lastDocIdRef.current = doc.id;
      activeTableRef.current = null;
      activeCellRef.current = null;
      selectedImgRef.current = null;
      setTableOverlay(null);
      setImgOverlay(null);
    }
  }, [doc.id, doc.noteHtml]);

  // Initial mount hydration
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML === '' && doc.noteHtml) {
      editorRef.current.innerHTML = doc.noteHtml;
    }
  }, []);

  // Re-sync overlay positions on window resize
  useEffect(() => {
    const onResize = () => updateOverlays();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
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

  const focusCell = (cell: HTMLTableCellElement | null) => {
    if (!cell) return;
    activeCellRef.current = cell;
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    requestAnimationFrame(updateOverlays);
  };

  const handleInsertTable = () => {
    const id = `tbl-${Date.now()}`;
    insertHtmlAtCursor(
      `<table data-table-id="${id}"><thead><tr><th>Kolom 1</th><th>Kolom 2</th><th>Kolom 3</th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>`
    );
    requestAnimationFrame(() => {
      const tbl = editorRef.current?.querySelector(`table[data-table-id="${id}"]`) as HTMLTableElement | null;
      if (tbl) {
        activeTableRef.current = tbl;
        const firstCell = tbl.querySelector('th, td') as HTMLTableCellElement | null;
        focusCell(firstCell);
      }
    });
  };

  const handleTableAction = (
    action: 'addRow' | 'delRow' | 'addCol' | 'delCol' | 'toggleHeader' | 'deleteTable'
  ) => {
    const table = activeTableRef.current;
    if (!table || !editorRef.current?.contains(table)) return;
    const cell = activeCellRef.current && table.contains(activeCellRef.current)
      ? activeCellRef.current
      : (table.querySelector('td, th') as HTMLTableCellElement | null);
    const row = cell?.parentElement as HTMLTableRowElement | null;
    const colIdx = cell ? cell.cellIndex : 0;

    if (action === 'deleteTable') {
      table.remove();
      activeTableRef.current = null;
      activeCellRef.current = null;
      setTableOverlay(null);
      syncEditorHtml();
      return;
    }

    if (action === 'addRow') {
      const colCount = table.rows[0]?.cells.length || 3;
      const newRow = document.createElement('tr');
      for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td');
        td.innerHTML = '<br>';
        newRow.appendChild(td);
      }
      if (row && row.parentElement?.tagName === 'TBODY') {
        row.insertAdjacentElement('afterend', newRow);
      } else {
        const tbody = table.querySelector('tbody') || table;
        tbody.appendChild(newRow);
      }
      syncEditorHtml();
      focusCell(newRow.cells[Math.min(colIdx, newRow.cells.length - 1)] as HTMLTableCellElement);
      return;
    }

    if (action === 'delRow') {
      const allRows = Array.from(table.rows);
      if (allRows.length <= 1) {
        table.remove();
        activeTableRef.current = null;
        activeCellRef.current = null;
        setTableOverlay(null);
      } else if (row) {
        const nextFocus = (row.nextElementSibling || row.previousElementSibling) as HTMLTableRowElement | null;
        row.remove();
        if (nextFocus?.cells[0]) focusCell(nextFocus.cells[0] as HTMLTableCellElement);
      }
      syncEditorHtml();
      requestAnimationFrame(updateOverlays);
      return;
    }

    if (action === 'addCol') {
      const insertAt = colIdx + 1;
      Array.from(table.rows).forEach((r, rIdx) => {
        const isHeader = r.parentElement?.tagName === 'THEAD' || (rIdx === 0 && r.cells[0]?.tagName === 'TH');
        const newCell = document.createElement(isHeader ? 'th' : 'td');
        newCell.innerHTML = isHeader ? `Kolom ${r.cells.length + 1}` : '<br>';
        const refCell = r.cells[insertAt];
        if (refCell) r.insertBefore(newCell, refCell);
        else r.appendChild(newCell);
      });
      syncEditorHtml();
      requestAnimationFrame(updateOverlays);
      return;
    }

    if (action === 'delCol') {
      const colCount = table.rows[0]?.cells.length || 0;
      if (colCount <= 1) {
        table.remove();
        activeTableRef.current = null;
        activeCellRef.current = null;
        setTableOverlay(null);
      } else {
        Array.from(table.rows).forEach((r) => {
          if (r.cells[colIdx]) r.deleteCell(colIdx);
        });
        activeCellRef.current = (table.rows[0]?.cells[Math.max(0, colIdx - 1)] as HTMLTableCellElement) || null;
      }
      syncEditorHtml();
      requestAnimationFrame(updateOverlays);
      return;
    }

    if (action === 'toggleHeader') {
      const firstRow = table.rows[0];
      if (!firstRow) return;
      const currentlyHeader = firstRow.cells[0]?.tagName === 'TH';
      const nextTag = currentlyHeader ? 'td' : 'th';
      Array.from(firstRow.cells).forEach((c) => {
        const replacement = document.createElement(nextTag);
        replacement.innerHTML = c.innerHTML;
        c.replaceWith(replacement);
      });
      syncEditorHtml();
      requestAnimationFrame(updateOverlays);
    }
  };

  const handleImageAlign = (align: 'left' | 'center' | 'right') => {
    const img = selectedImgRef.current;
    if (!img) return;
    img.setAttribute('data-align', align);
    img.style.display = 'block';
    if (align === 'left') {
      img.style.marginLeft = '0';
      img.style.marginRight = 'auto';
    } else if (align === 'center') {
      img.style.marginLeft = 'auto';
      img.style.marginRight = 'auto';
    } else {
      img.style.marginLeft = 'auto';
      img.style.marginRight = '0';
    }
    syncEditorHtml();
    requestAnimationFrame(updateOverlays);
  };

  const handleImageWidthPct = (pct: number) => {
    const img = selectedImgRef.current;
    if (!img) return;
    img.style.width = `${pct}%`;
    img.style.height = 'auto';
    syncEditorHtml();
    requestAnimationFrame(updateOverlays);
  };

  const handleImageMoveBlock = (dir: -1 | 1) => {
    const img = selectedImgRef.current;
    const editor = editorRef.current;
    if (!img || !editor) return;
    // Find direct block child inside editor containing img
    let node: HTMLElement | null = img;
    while (node && node.parentElement && node.parentElement !== editor) {
      node = node.parentElement;
    }
    if (!node || !editor.contains(node)) return;
    if (dir === -1 && node.previousElementSibling) {
      editor.insertBefore(node, node.previousElementSibling);
    } else if (dir === 1 && node.nextElementSibling) {
      editor.insertBefore(node.nextElementSibling, node);
    }
    syncEditorHtml();
    requestAnimationFrame(updateOverlays);
  };

  const handleDeleteSelectedImage = () => {
    const img = selectedImgRef.current;
    if (!img) return;
    img.remove();
    selectedImgRef.current = null;
    setImgOverlay(null);
    syncEditorHtml();
  };

  const startImageResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const img = selectedImgRef.current;
    const editor = editorRef.current;
    if (!img || !editor) return;
    const startX = e.clientX;
    const initWidth = img.getBoundingClientRect().width;
    const maxWidth = editor.clientWidth;

    const onMove = (me: PointerEvent) => {
      const nextPx = Math.max(80, Math.min(maxWidth, initWidth + (me.clientX - startX)));
      img.style.width = `${Math.round(nextPx)}px`;
      img.style.height = 'auto';
      updateOverlays();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      syncEditorHtml();
      updateOverlays();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Tab inside table moves to next cell (auto-adds row at end!)
    if (e.key === 'Tab') {
      const sel = window.getSelection();
      const cell = (
        sel?.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel?.anchorNode?.parentElement
      )?.closest('td, th') as HTMLTableCellElement | null;
      if (cell) {
        e.preventDefault();
        const table = cell.closest('table') as HTMLTableElement | null;
        if (table) {
          activeTableRef.current = table;
          const allCells = Array.from(table.querySelectorAll('th, td')) as HTMLTableCellElement[];
          const idx = allCells.indexOf(cell);
          const next = allCells[e.shiftKey ? idx - 1 : idx + 1];
          if (next) {
            focusCell(next);
          } else if (!e.shiftKey) {
            activeCellRef.current = cell;
            handleTableAction('addRow');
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
      return;
    }

    if (target.tagName === 'IMG') {
      selectedImgRef.current = target as HTMLImageElement;
      activeTableRef.current = null;
      activeCellRef.current = null;
      updateOverlays();
      return;
    } else {
      selectedImgRef.current = null;
      setImgOverlay(null);
    }

    const cell = target.closest('td, th') as HTMLTableCellElement | null;
    const table = target.closest('table') as HTMLTableElement | null;
    if (table && editorRef.current?.contains(table)) {
      activeTableRef.current = table;
      activeCellRef.current = cell;
      updateOverlays();
    } else {
      activeTableRef.current = null;
      activeCellRef.current = null;
      setTableOverlay(null);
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
        const imgId = `img-${Date.now()}`;
        insertHtmlAtCursor(
          `<p><img data-img-id="${imgId}" src="${reader.result}" alt="${file.name.replace(/"/g, '')}" style="width: 100%; height: auto; display: block;" /></p><p><br></p>`
        );
        requestAnimationFrame(() => {
          const inserted = editorRef.current?.querySelector(`img[data-img-id="${imgId}"]`) as HTMLImageElement | null;
          if (inserted) {
            selectedImgRef.current = inserted;
            updateOverlays();
          }
        });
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
    <div className="relative flex flex-col h-full bg-transparent overflow-hidden">
      {/* Contextual Floating Refractive Glass Formatting Toolbar */}
      <div className="sticky top-0 z-30 px-3 sm:px-4 pt-3 pb-1 pointer-events-none shrink-0">
        <div className="pointer-events-auto relative">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5 rounded-2xl glass-refractive overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 shrink-0">
              {/* Aa Style Toggle */}
              <button
                type="button"
                onClick={() => {
                  setShowFormatMenu((v) => !v);
                  setShowHighlightMenu(false);
                  setShowDecorateMenu(false);
                  setShowExportMenu(false);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                  showFormatMenu
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                    : 'text-zinc-700 dark:text-zinc-200 hover:bg-white/60 dark:hover:bg-white/10'
                }`}
                title="Gaya Teks (Aa)"
              >
                <Type className="w-3.5 h-3.5" />
                <span>Aa</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>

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

          {/* Highlight Swatch Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowHighlightMenu((v) => !v);
              setShowFormatMenu(false);
              setShowDecorateMenu(false);
              setShowExportMenu(false);
            }}
            className={`p-1.5 rounded-xl transition-colors ${
              showHighlightMenu
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10'
            }`}
            title="Stabilo Teks"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>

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
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            title="Sisipkan Tabel (klik sel untuk menu Baris/Kolom)"
          >
            <Table className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-xs font-medium">Tabel</span>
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

          <button
            type="button"
            onClick={() => {
              setShowDecorateMenu((v) => !v);
              setShowFormatMenu(false);
              setShowHighlightMenu(false);
              setShowExportMenu(false);
            }}
            className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
              showDecorateMenu
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                : 'text-amber-700 dark:text-amber-300 hover:bg-amber-500/12'
            }`}
            title="Hias Catatan: Kertas, Font, Callout, Washi Tape & Stempel"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Hias</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({ ...prev, serifFont: !prev.serifFont, updatedAt: Date.now() }))
            }
            className={`px-2 py-1 text-xs rounded-lg transition-colors whitespace-nowrap ${
              doc.serifFont
                ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/30 font-serif'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-white/50 dark:hover:bg-white/10'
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

          {/* Export Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((v) => !v);
              setShowFormatMenu(false);
              setShowHighlightMenu(false);
              setShowDecorateMenu(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
              showExportMenu
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                : 'glass-tile text-zinc-800 dark:text-zinc-100'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor</span>
          </button>
        </div>
          </div>

          {/* Unclipped Popovers anchored to toolbar wrapper */}
          {showFormatMenu && (
            <div className="absolute left-0 top-full mt-2 w-52 rounded-2xl glass-float p-2 z-40">
              <button
                type="button"
                onClick={() => {
                  execFormat('formatBlock', '<h1>');
                  setShowFormatMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-base font-bold text-zinc-900 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Heading1 className="w-4 h-4 text-zinc-500" /> Judul
              </button>
              <button
                type="button"
                onClick={() => {
                  execFormat('formatBlock', '<h2>');
                  setShowFormatMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Heading2 className="w-4 h-4 text-zinc-500" /> Subjudul
              </button>
              <button
                type="button"
                onClick={() => {
                  execFormat('formatBlock', '<p>');
                  setShowFormatMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-sm text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <FileText className="w-4 h-4 text-zinc-500" /> Paragraf Biasa
              </button>
              <button
                type="button"
                onClick={() => {
                  execFormat('formatBlock', '<pre>');
                  setShowFormatMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-mono text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Code className="w-4 h-4 text-zinc-500" /> Monospaced
              </button>
              <button
                type="button"
                onClick={() => {
                  execFormat('formatBlock', '<blockquote>');
                  setShowFormatMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-sm italic text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Quote className="w-4 h-4 text-zinc-500" /> Kutipan
              </button>
              <button
                type="button"
                onClick={() => {
                  insertHtmlAtCursor('<hr /><p><br></p>');
                  setShowFormatMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-sm text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Minus className="w-4 h-4 text-zinc-500" /> Garis Pemisah
              </button>
            </div>
          )}

          {showHighlightMenu && (
            <div className="absolute left-24 sm:left-32 top-full mt-2 flex items-center gap-2 p-2.5 rounded-2xl glass-float z-40">
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  onClick={() => {
                    execFormat('hiliteColor', sw.color);
                    setShowHighlightMenu(false);
                  }}
                  title={sw.label}
                  className="w-6 h-6 rounded-full border border-zinc-300 dark:border-zinc-600 transition-transform hover:scale-110 flex items-center justify-center text-[10px] cursor-pointer"
                  style={{ backgroundColor: sw.color === 'transparent' ? undefined : sw.color }}
                >
                  {sw.color === 'transparent' ? '×' : ''}
                </button>
              ))}
            </div>
          )}

          {showDecorateMenu && (
            <div className="absolute left-2 right-2 sm:left-auto sm:right-24 top-full mt-2 w-auto sm:w-[340px] max-w-[92vw] rounded-3xl glass-float p-4 z-40 space-y-4">
              {/* Paper Style */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Gaya Kertas Catatan
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PAPER_STYLE_OPTIONS.map((opt) => {
                    const active = (doc.notePaperStyle || 'plain') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            notePaperStyle: opt.id,
                            updatedAt: Date.now(),
                          }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                          active
                            ? 'bg-amber-600 text-white'
                            : 'glass-tile text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title Font */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Font Judul
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {TITLE_FONT_OPTIONS.map((f) => {
                    const active = (doc.titleFont || (doc.serifFont ? 'serif' : 'display')) === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            titleFont: f.id,
                            serifFont: f.id === 'serif',
                            updatedAt: Date.now(),
                          }))
                        }
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                          active
                            ? 'bg-amber-600 text-white'
                            : 'glass-tile text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Aesthetic Callouts */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Blok Callout Estetik
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CALLOUT_TEMPLATES.map((c) => (
                    <button
                      key={c.tone}
                      type="button"
                      onClick={() => {
                        insertHtmlAtCursor(
                          `<div class="folio-callout" data-tone="${c.tone}"><div class="folio-callout-title">${c.emoji} ${c.label}</div><p>${c.hint}</p></div><p><br></p>`
                        );
                        setShowDecorateMenu(false);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl glass-tile text-xs font-medium text-zinc-800 dark:text-zinc-100 cursor-pointer"
                    >
                      <span>{c.emoji}</span>
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Washi Tape */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Washi Tape Pembatas
                </div>
                <div className="flex items-center gap-1.5">
                  {WASHI_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      title={w.label}
                      onClick={() => {
                        insertHtmlAtCursor(
                          `<div class="folio-washi" data-washi="${w.id}">✦ Catatan Penting ✦</div><p><br></p>`
                        );
                        setShowDecorateMenu(false);
                      }}
                      className="flex-1 h-6 rounded-sm border border-black/10 hover:scale-105 transition-transform cursor-pointer"
                      style={{ backgroundColor: w.color }}
                    />
                  ))}
                </div>
              </div>

              {/* Cute Study Stamps */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Stempel & Stiker
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STAMP_OPTIONS.map((st) => (
                    <button
                      key={st.label}
                      type="button"
                      onClick={() => {
                        insertHtmlAtCursor(
                          `<span class="folio-stamp" style="color:${st.color}">${st.emoji} ${st.label}</span>&nbsp;`
                        );
                        setShowDecorateMenu(false);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold border border-dashed hover:scale-105 transition-transform cursor-pointer"
                      style={{ color: st.color, borderColor: st.color }}
                    >
                      <span>{st.emoji}</span>
                      <span>{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {showExportMenu && (
            <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl glass-float p-2 z-40">
              <button
                type="button"
                onClick={() => {
                  exportRichDocToWord(doc);
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Word (.doc)
              </button>
              <button
                type="button"
                onClick={() => {
                  exportRichDocToMarkdown(doc);
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Code className="w-3.5 h-3.5 text-zinc-500" /> Markdown (.md)
              </button>
              <button
                type="button"
                onClick={() => {
                  printRichDocToPdf(doc);
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Printer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Cetak / Simpan PDF
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Wiki-Link Picker Bar */}
      {showLinkPicker && (
        <div className="mx-3 sm:mx-4 mt-2 px-4 py-2.5 rounded-2xl glass-float flex flex-wrap items-center gap-2.5 z-10">
          <span className="text-xs font-semibold text-amber-900 dark:text-amber-300">
            Tautkan ke dokumen:
          </span>
          <input
            type="text"
            value={linkQuery}
            onChange={(e) => setLinkQuery(e.target.value)}
            placeholder="Cari judul catatan atau notebook..."
            autoFocus
            className="px-3 py-1.5 text-xs rounded-xl glass-input text-zinc-900 dark:text-zinc-100"
          />
          <div className="flex items-center gap-1.5 flex-wrap">
            {linkCandidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => handleInsertNoteLink(cand)}
                className="px-2.5 py-1 text-xs rounded-xl glass-tile text-zinc-800 dark:text-zinc-200 transition-colors"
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
            className="ml-auto text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Airy Writing Surface (pulls up under floating refractive glass bar) */}
      <div
        ref={scrollContainerRef}
        onScroll={updateOverlays}
        className={`relative flex-1 overflow-y-auto px-5 sm:px-10 lg:px-16 -mt-[56px] pt-[88px] pb-24 transition-colors ${
          doc.notePaperStyle === 'lined'
            ? 'note-paper-lined'
            : doc.notePaperStyle === 'dotted'
              ? 'note-paper-dotted'
              : doc.notePaperStyle === 'grid'
                ? 'note-paper-grid'
                : doc.notePaperStyle === 'cream'
                  ? 'note-paper-cream'
                  : ''
        }`}
      >
        {/* Floating Contextual Table Bar (never steals focus!) */}
        {tableOverlay && (
          <div
            onMouseDown={(e) => e.preventDefault()}
            className="absolute z-20 flex items-center gap-1 p-1 rounded-xl glass-float text-[11px] font-medium whitespace-nowrap"
            style={{ top: Math.max(76, tableOverlay.top), left: tableOverlay.left }}
          >
            <button
              type="button"
              onClick={() => handleTableAction('addRow')}
              className="px-2 py-1 rounded-lg hover:bg-amber-500/15 text-zinc-800 dark:text-zinc-100 cursor-pointer"
              title="Tambah baris di bawah"
            >
              + Baris
            </button>
            <button
              type="button"
              onClick={() => handleTableAction('delRow')}
              className="px-2 py-1 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 cursor-pointer"
              title="Hapus baris aktif"
            >
              − Baris
            </button>
            <div className="w-px h-4 bg-zinc-300/60 dark:bg-white/15" />
            <button
              type="button"
              onClick={() => handleTableAction('addCol')}
              className="px-2 py-1 rounded-lg hover:bg-amber-500/15 text-zinc-800 dark:text-zinc-100 cursor-pointer"
              title="Tambah kolom di kanan"
            >
              + Kolom
            </button>
            <button
              type="button"
              onClick={() => handleTableAction('delCol')}
              className="px-2 py-1 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 cursor-pointer"
              title="Hapus kolom aktif"
            >
              − Kolom
            </button>
            <div className="w-px h-4 bg-zinc-300/60 dark:bg-white/15" />
            <button
              type="button"
              onClick={() => handleTableAction('toggleHeader')}
              className="px-2 py-1 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              title="Toggle baris header"
            >
              Header
            </button>
            <button
              type="button"
              onClick={() => handleTableAction('deleteTable')}
              className="p-1 rounded-lg text-zinc-500 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
              title="Hapus tabel"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Floating Contextual Image Selection Frame + Resize Handle + Edit/Crop Bar */}
        {imgOverlay && (
          <div
            className="pointer-events-none absolute z-20 rounded-[0.9rem] ring-2 ring-amber-500"
            style={{
              top: imgOverlay.top,
              left: imgOverlay.left,
              width: imgOverlay.width,
              height: imgOverlay.height,
            }}
          >
            {/* Top floating image action bar */}
            <div
              onMouseDown={(e) => e.preventDefault()}
              className="pointer-events-auto absolute -top-11 left-0 flex items-center gap-0.5 p-1 rounded-xl glass-float text-[11px] font-medium whitespace-nowrap"
            >
              {[50, 75, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => handleImageWidthPct(pct)}
                  className={`px-1.5 py-1 rounded-lg cursor-pointer ${
                    Math.abs(imgOverlay.pctWidth - pct) < 6
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/10'
                  }`}
                >
                  {pct}%
                </button>
              ))}
              <div className="w-px h-4 bg-zinc-300/60 dark:bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() => handleImageAlign('left')}
                className={`p-1 rounded-lg cursor-pointer ${imgOverlay.align === 'left' ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200' : 'text-zinc-600 dark:text-zinc-300'}`}
                title="Rata Kiri"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleImageAlign('center')}
                className={`p-1 rounded-lg cursor-pointer ${imgOverlay.align === 'center' ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200' : 'text-zinc-600 dark:text-zinc-300'}`}
                title="Rata Tengah"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleImageAlign('right')}
                className={`p-1 rounded-lg cursor-pointer ${imgOverlay.align === 'right' ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200' : 'text-zinc-600 dark:text-zinc-300'}`}
                title="Rata Kanan"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-zinc-300/60 dark:bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() => handleImageMoveBlock(-1)}
                className="p-1 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
                title="Geser ke Atas"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleImageMoveBlock(1)}
                className="p-1 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
                title="Geser ke Bawah"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-zinc-300/60 dark:bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() => {
                  if (selectedImgRef.current) setEditingImgSrc(selectedImgRef.current.src);
                }}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                title="Crop, Putar & Edit Warna"
              >
                <Crop className="w-3 h-3" /> Edit
              </button>
              <button
                type="button"
                onClick={handleDeleteSelectedImage}
                className="p-1 rounded-lg text-zinc-500 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                title="Hapus Gambar"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Bottom-right direct drag-to-resize handle */}
            <div
              onPointerDown={startImageResize}
              className="pointer-events-auto absolute -right-2 -bottom-2 w-4 h-4 rounded-full bg-amber-600 border-2 border-white shadow-md cursor-nwse-resize"
              title="Seret untuk ubah ukuran"
            />
          </div>
        )}

        <div className="max-w-[760px] mx-auto">
          {/* Quiet centered metadata line */}
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-6 tabular-nums">
            <span>Diubah {formattedDate}</span>
            <span aria-hidden="true">·</span>
            <span>{wordStats.words} kata</span>
            {doc.sourceFileName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400">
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
            className={`w-full bg-transparent font-bold tracking-tight text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none mb-4 ${getTitleFontClass(
              doc.titleFont || (doc.serifFont ? 'serif' : 'display')
            )} ${doc.titleFont === 'handwriting' ? 'text-4xl md:text-5xl' : 'text-2xl md:text-3xl'}`}
          />

          {/* Quiet Inline Tag Line (Zero Pills) */}
          {doc.tags.length > 0 && (
            <div
              className="flex items-center gap-2 text-xs mb-5 font-medium"
              style={{ color: doc.themeAccent || undefined }}
            >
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

          {/* Smart Checklist Module */}
          <div className="mt-12 pt-8 border-t glass-divider">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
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
                className="flex-1 text-sm glass-input rounded-xl px-3.5 py-2.5 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400"
              />
              <button
                type="button"
                onClick={addTask}
                className="px-4 py-2.5 text-xs font-semibold rounded-xl glass-tile text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah
              </button>
            </div>
          </div>

          {/* Collapsible Sections (Apple Notes Folding Headers) */}
          {doc.sections.length > 0 && (
            <div className="mt-10 pt-8 border-t glass-divider space-y-3.5">
              {doc.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-2xl glass-tile overflow-hidden"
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

      {/* Image Crop, Rotate & Filter Editor Modal */}
      {editingImgSrc && (
        <ImageEditorModal
          src={editingImgSrc}
          title="Edit & Crop Gambar"
          onClose={() => setEditingImgSrc(null)}
          onSave={({ dataUrl }) => {
            if (selectedImgRef.current) {
              selectedImgRef.current.src = dataUrl;
              syncEditorHtml();
              requestAnimationFrame(updateOverlays);
            }
            setEditingImgSrc(null);
          }}
        />
      )}
    </div>
  );
};
