import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileDown,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Lasso,
  Layers,
  ListTree,
  Lock,
  Minus,
  PanelLeft,
  PenTool,
  Pencil,
  Plus,
  Pointer,
  Redo2,
  ScanSearch,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
  Bandage,
} from 'lucide-react';
import type {
  CanvasImageItem,
  CanvasLayer,
  CanvasPage,
  CanvasTextBox,
  CanvasTool,
  InkPoint,
  PaperTemplate,
  PaperTone,
  PenStyle,
  ShapeItem,
  ShapeKind,
  StickerItem,
  StickyNoteItem,
  StrokeItem,
  TapeStrip,
  WorkspaceDoc,
} from '../types/workspace';
import { ImageEditorModal } from './ImageEditorModal';
import {
  drawShape,
  drawStroke,
  STICKY_PALETTE,
} from '../lib/canvasRenderer';
import { exportCanvasDocToPdf, exportSinglePageToPng } from '../lib/documentIO';
import {
  drawPaperTemplate,
  PAPER_TEMPLATE_LABELS,
  PAPER_TONES,
  STICKER_CATALOG,
} from '../lib/paperTemplates';
import { createBlankPage } from '../lib/storage';

interface CanvasWorkspaceProps {
  doc: WorkspaceDoc;
  onChange: (updater: (prev: WorkspaceDoc) => WorkspaceDoc) => void;
  onToggleLock: () => void;
}

const PEN_COLOR_PRESETS = ['#18181B', '#2563EB', '#DC2626', '#059669', '#D97706', '#7C3AED'];
const HIGHLIGHTER_COLORS = ['#FDE047', '#86EFAC', '#7DD3FC', '#FDA4AF', '#E9D5FF'];
const TAPE_COLORS = ['#F59E0B', '#3B82F6', '#10B981', '#EC4899'];

interface SelectionState {
  strokeIds: string[];
  shapeIds: string[];
  textBoxIds: string[];
  stickyIds: string[];
  imageIds: string[];
  stickerIds: string[];
  bounds: { x: number; y: number; w: number; h: number };
}

function pointInPolygon(x: number, y: number, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export const CanvasWorkspace: React.FC<CanvasWorkspaceProps> = ({
  doc,
  onChange,
  onToggleLock,
}) => {
  const isWhiteboard = doc.kind === 'whiteboard';
  const safePageIdx = Math.min(Math.max(0, doc.activePageIndex || 0), Math.max(0, doc.pages.length - 1));
  const activePage: CanvasPage | undefined = doc.pages[safePageIdx];

  // Tool states
  const [tool, setTool] = useState<CanvasTool>(doc.kind === 'pptx' ? 'text' : 'pen');
  const [penStyle, setPenStyle] = useState<PenStyle>('fountain');
  const [penColor, setPenColor] = useState('#18181B');
  const [penSize, setPenSize] = useState(3.5);
  const [highlighterColor, setHighlighterColor] = useState('#FDE047');
  const [highlighterSize, setHighlighterSize] = useState(20);
  const [highlighterStraight, setHighlighterStraight] = useState(false);
  const [eraserHighlighterOnly, setEraserHighlighterOnly] = useState(false);
  const [eraserSize, setEraserSize] = useState(18);
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [shapeFill, setShapeFill] = useState(true);
  const [stickyColor, setStickyColor] = useState<StickyNoteItem['color']>('yellow');
  const [tapeColor, setTapeColor] = useState(TAPE_COLORS[0]);

  // UI panels & responsive viewport
  const [zoom, setZoom] = useState(() => {
    if (isWhiteboard) return 0.85;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return 0.48;
    if (typeof window !== 'undefined' && window.innerWidth < 1200) return 0.72;
    return 0.92;
  });
  const [isWideCanvas, setIsWideCanvas] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [showNavigator, setShowNavigator] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1280 && doc.pages.length > 1 && !isWhiteboard
  );
  const [navTab, setNavTab] = useState<'pages' | 'bookmarks' | 'outline'>('pages');
  const [showLayers, setShowLayers] = useState(false);

  useEffect(() => {
    const onResize = () => setIsWideCanvas(window.innerWidth >= 1280);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [showStickers, setShowStickers] = useState(false);
  const [showToolOptions, setShowToolOptions] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showZoomWindow, setShowZoomWindow] = useState(false);
  const [zoomBox, setZoomBox] = useState({ x: 80, y: 120, w: 320, h: 110 });
  const [exporting, setExporting] = useState(false);
  const [newOutlineTitle, setNewOutlineTitle] = useState('');
  const [editingImageId, setEditingImageId] = useState<string | null>(null);

  // Active layer
  const [activeLayerId, setActiveLayerId] = useState<string>('');
  useEffect(() => {
    if (activePage && (!activeLayerId || !activePage.layers.some((l) => l.id === activeLayerId))) {
      setActiveLayerId(activePage.layers[0]?.id || '');
    }
  }, [activePage, activeLayerId]);

  // Undo / Redo history per page
  const [undoStack, setUndoStack] = useState<CanvasPage[]>([]);
  const [redoStack, setRedoStack] = useState<CanvasPage[]>([]);
  const lastPageIdRef = useRef<string>('');
  useEffect(() => {
    if (activePage && activePage.id !== lastPageIdRef.current) {
      lastPageIdRef.current = activePage.id;
      setUndoStack([]);
      setRedoStack([]);
      setSelection(null);
      setSelectedObjectId(null);
    }
  }, [activePage]);

  // Selected individual object (TextBox / Sticky / Image / Sticker)
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  // Lasso selection
  const [lassoPath, setLassoPath] = useState<{ x: number; y: number }[]>([]);
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [draggingSelection, setDraggingSelection] = useState<{ startX: number; startY: number } | null>(null);

  // Live drawing previews
  const [liveStroke, setLiveStroke] = useState<StrokeItem | null>(null);
  const [liveShape, setLiveShape] = useState<ShapeItem | null>(null);
  const [liveTape, setLiveTape] = useState<TapeStrip | null>(null);

  // Laser trail
  const laserTrailRef = useRef<{ x: number; y: number; time: number }[]>([]);
  const laserCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Refs
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const panStateRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const bgImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const mutateActivePage = useCallback(
    (mutator: (page: CanvasPage) => CanvasPage, recordUndo = true) => {
      if (!activePage) return;
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-29), activePage]);
        setRedoStack([]);
      }
      onChange((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        pages: prev.pages.map((p, idx) => (idx === safePageIdx ? mutator(p) : p)),
      }));
    },
    [activePage, onChange, safePageIdx]
  );

  const handleUndo = useCallback(() => {
    if (!activePage || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-29), activePage]);
    onChange((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      pages: prev.pages.map((p, idx) => (idx === safePageIdx ? previous : p)),
    }));
  }, [activePage, undoStack, onChange, safePageIdx]);

  const handleRedo = useCallback(() => {
    if (!activePage || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-29), activePage]);
    onChange((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      pages: prev.pages.map((p, idx) => (idx === safePageIdx ? next : p)),
    }));
  }, [activePage, redoStack, onChange, safePageIdx]);

  // Keyboard shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        deleteLassoSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selection]);

  // Render main HTML5 canvas (paper + background image + shapes + highlighters + strokes + live previews)
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas || !activePage) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(activePage.width * dpr);
    canvas.height = Math.round(activePage.height * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawAll = (bgImg?: HTMLImageElement) => {
      drawPaperTemplate(ctx, activePage.width, activePage.height, activePage.template, activePage.tone);
      if (bgImg) {
        ctx.drawImage(bgImg, 0, 0, activePage.width, activePage.height);
      }

      const visibleLayers = new Set(activePage.layers.filter((l) => l.visible).map((l) => l.id));

      // Shapes
      for (const s of activePage.shapes) {
        if (visibleLayers.has(s.layerId)) drawShape(ctx, s);
      }
      if (liveShape) drawShape(ctx, liveShape);

      // Highlighters behind normal ink
      for (const st of activePage.strokes) {
        if (visibleLayers.has(st.layerId) && st.style === 'highlighter') drawStroke(ctx, st);
      }
      if (liveStroke && liveStroke.style === 'highlighter') drawStroke(ctx, liveStroke);

      // Pen / Pencil / Brush strokes
      for (const st of activePage.strokes) {
        if (visibleLayers.has(st.layerId) && st.style !== 'highlighter') drawStroke(ctx, st);
      }
      if (liveStroke && liveStroke.style !== 'highlighter') drawStroke(ctx, liveStroke);

      // Lasso active drawing path
      if (lassoPath.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#2563EB';
        ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(lassoPath[0].x, lassoPath[0].y);
        for (let i = 1; i < lassoPath.length; i++) ctx.lineTo(lassoPath[i].x, lassoPath[i].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Live tape preview
      if (liveTape) {
        ctx.save();
        ctx.fillStyle = liveTape.color;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.roundRect(liveTape.x, liveTape.y, liveTape.width, liveTape.height, 5);
        ctx.fill();
        ctx.restore();
      }
    };

    if (activePage.backgroundImage) {
      const cached = bgImageCacheRef.current.get(activePage.backgroundImage);
      if (cached && cached.complete) {
        drawAll(cached);
      } else {
        drawAll();
        const img = new Image();
        img.onload = () => {
          bgImageCacheRef.current.set(activePage.backgroundImage!, img);
          drawAll(img);
        };
        img.src = activePage.backgroundImage;
      }
    } else {
      drawAll();
    }
  }, [activePage, liveStroke, liveShape, liveTape, lassoPath]);

  // Sync Zoom Window mirror canvas
  useEffect(() => {
    if (!showZoomWindow || !zoomCanvasRef.current || !mainCanvasRef.current || !activePage) return;
    const zc = zoomCanvasRef.current;
    const mc = mainCanvasRef.current;
    const ctx = zc.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.clearRect(0, 0, zc.width, zc.height);
    ctx.drawImage(
      mc,
      zoomBox.x * dpr,
      zoomBox.y * dpr,
      zoomBox.w * dpr,
      zoomBox.h * dpr,
      0,
      0,
      zc.width,
      zc.height
    );
  }, [showZoomWindow, zoomBox, activePage, liveStroke, liveShape]);

  // Laser pointer smooth fading animation loop
  useEffect(() => {
    let rafId = 0;
    const renderLaser = () => {
      const lc = laserCanvasRef.current;
      if (lc && activePage) {
        const ctx = lc.getContext('2d')!;
        ctx.clearRect(0, 0, lc.width, lc.height);
        const now = performance.now();
        const trail = laserTrailRef.current.filter((pt) => now - pt.time < 1100);
        laserTrailRef.current = trail;

        if (trail.length > 0) {
          for (let i = 1; i < trail.length; i++) {
            const age = (now - trail[i].time) / 1100;
            const alpha = Math.max(0, 1 - age);
            ctx.save();
            ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.85})`;
            ctx.lineWidth = Math.max(1.5, (1 - age) * 7);
            ctx.lineCap = 'round';
            ctx.shadowColor = 'rgba(239, 68, 68, 0.8)';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
            ctx.lineTo(trail[i].x, trail[i].y);
            ctx.stroke();
            ctx.restore();
          }
          const head = trail[trail.length - 1];
          const headAge = (now - head.time) / 1100;
          if (headAge < 0.85) {
            ctx.save();
            ctx.fillStyle = '#EF4444';
            ctx.shadowColor = '#EF4444';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(head.x, head.y, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(renderLaser);
    };
    rafId = requestAnimationFrame(renderLaser);
    return () => cancelAnimationFrame(rafId);
  }, [activePage]);

  const activeLayerObj = useMemo(
    () => activePage?.layers.find((l) => l.id === activeLayerId) || activePage?.layers[0],
    [activePage, activeLayerId]
  );

  const getCanvasPoint = (e: React.PointerEvent, targetEl: HTMLElement): InkPoint => {
    const rect = targetEl.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
      p: e.pressure && e.pressure > 0 ? e.pressure : 0.5,
    };
  };

  const eraseAtPoint = (pt: InkPoint) => {
    if (!activePage) return;
    const hitRadius = eraserSize;
    const unlockedIds = new Set(activePage.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));

    const hitStrokeIds = new Set<string>();
    for (const s of activePage.strokes) {
      if (!unlockedIds.has(s.layerId)) continue;
      if (eraserHighlighterOnly && s.style !== 'highlighter') continue;
      for (let i = 0; i < s.points.length; i++) {
        const p = s.points[i];
        if (Math.hypot(p.x - pt.x, p.y - pt.y) <= hitRadius + s.size / 2) {
          hitStrokeIds.add(s.id);
          break;
        }
        if (i > 0) {
          const prev = s.points[i - 1];
          if (distToSegment(pt.x, pt.y, prev.x, prev.y, p.x, p.y) <= hitRadius + s.size / 2) {
            hitStrokeIds.add(s.id);
            break;
          }
        }
      }
    }

    const hitShapeIds = new Set<string>();
    if (!eraserHighlighterOnly) {
      for (const sh of activePage.shapes) {
        if (!unlockedIds.has(sh.layerId)) continue;
        const minX = Math.min(sh.x1, sh.x2) - hitRadius;
        const maxX = Math.max(sh.x1, sh.x2) + hitRadius;
        const minY = Math.min(sh.y1, sh.y2) - hitRadius;
        const maxY = Math.max(sh.y1, sh.y2) + hitRadius;
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) {
          hitShapeIds.add(sh.id);
        }
      }
    }

    if (hitStrokeIds.size > 0 || hitShapeIds.size > 0) {
      mutateActivePage((p) => ({
        ...p,
        strokes: p.strokes.filter((s) => !hitStrokeIds.has(s.id)),
        shapes: p.shapes.filter((sh) => !hitShapeIds.has(sh.id)),
      }));
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePage || !activeLayerObj) return;
    if (e.button === 1 || tool === 'pan') {
      if (viewportRef.current) {
        panStateRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          scrollLeft: viewportRef.current.scrollLeft,
          scrollTop: viewportRef.current.scrollTop,
        };
      }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    setSelectedObjectId(null);
    const pt = getCanvasPoint(e, e.currentTarget);

    if (tool === 'laser') {
      laserTrailRef.current.push({ x: pt.x, y: pt.y, time: performance.now() });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeLayerObj.locked) return;

    if (tool === 'text') {
      const newBox: CanvasTextBox = {
        id: `tb-${Date.now()}`,
        layerId: activeLayerObj.id,
        x: Math.max(12, Math.min(activePage.width - 220, pt.x - 10)),
        y: Math.max(12, Math.min(activePage.height - 60, pt.y - 16)),
        width: 240,
        height: 70,
        text: 'Ketik teks di sini...',
        fontSize: 16,
        color: activePage.tone === 'dark' ? '#F4F4F5' : '#18181B',
        bold: false,
        align: 'left',
      };
      mutateActivePage((p) => ({ ...p, textBoxes: [...p.textBoxes, newBox] }));
      setSelectedObjectId(newBox.id);
      return;
    }

    if (tool === 'sticky') {
      const newSticky: StickyNoteItem = {
        id: `sticky-${Date.now()}`,
        layerId: activeLayerObj.id,
        x: Math.max(12, Math.min(activePage.width - 210, pt.x - 95)),
        y: Math.max(12, Math.min(activePage.height - 150, pt.y - 20)),
        width: 200,
        height: 145,
        text: 'Catatan tempel baru...',
        color: stickyColor,
      };
      mutateActivePage((p) => ({ ...p, stickyNotes: [...p.stickyNotes, newSticky] }));
      setSelectedObjectId(newSticky.id);
      return;
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    if (tool === 'pen' || tool === 'pencil' || tool === 'highlighter') {
      const style: PenStyle =
        tool === 'pencil' ? 'pencil' : tool === 'highlighter' ? 'highlighter' : penStyle;
      setLiveStroke({
        id: `str-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        layerId: activeLayerObj.id,
        style,
        color: tool === 'highlighter' ? highlighterColor : penColor,
        size: tool === 'highlighter' ? highlighterSize : tool === 'pencil' ? Math.max(2, penSize) : penSize,
        opacity: tool === 'highlighter' ? 0.36 : tool === 'pencil' ? 0.8 : 1,
        points: [pt],
        straightLine: tool === 'highlighter' && highlighterStraight,
      });
    } else if (tool === 'eraser') {
      eraseAtPoint(pt);
    } else if (tool === 'shape') {
      setLiveShape({
        id: `shp-${Date.now()}`,
        layerId: activeLayerObj.id,
        kind: shapeKind,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        strokeColor: penColor,
        fillColor: shapeFill ? `${penColor}18` : 'transparent',
        strokeWidth: Math.max(2, penSize * 0.75),
      });
    } else if (tool === 'tape') {
      setLiveTape({
        id: `tape-${Date.now()}`,
        layerId: activeLayerObj.id,
        x: pt.x,
        y: pt.y,
        width: 4,
        height: 28,
        color: tapeColor,
        pattern: 'stripes',
        revealed: false,
      });
    } else if (tool === 'lasso') {
      setSelection(null);
      setLassoPath([{ x: pt.x, y: pt.y }]);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePage) return;

    if (panStateRef.current && viewportRef.current) {
      const dx = e.clientX - panStateRef.current.startX;
      const dy = e.clientY - panStateRef.current.startY;
      viewportRef.current.scrollLeft = panStateRef.current.scrollLeft - dx;
      viewportRef.current.scrollTop = panStateRef.current.scrollTop - dy;
      return;
    }

    if (e.buttons === 0) return;
    const pt = getCanvasPoint(e, e.currentTarget);

    if (tool === 'laser') {
      laserTrailRef.current.push({ x: pt.x, y: pt.y, time: performance.now() });
      return;
    }

    if (liveStroke) {
      setLiveStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
    } else if (tool === 'eraser') {
      eraseAtPoint(pt);
    } else if (liveShape) {
      setLiveShape((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
    } else if (liveTape) {
      setLiveTape((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          width: Math.max(28, Math.abs(pt.x - prev.x)),
          height: Math.max(24, Math.abs(pt.y - prev.y)),
        };
      });
    } else if (tool === 'lasso' && lassoPath.length > 0) {
      setLassoPath((prev) => [...prev, { x: pt.x, y: pt.y }]);
    }
  };

  const handleCanvasPointerUp = () => {
    panStateRef.current = null;

    if (liveStroke) {
      const finished = liveStroke;
      setLiveStroke(null);
      mutateActivePage((p) => ({ ...p, strokes: [...p.strokes, finished] }));
    }

    if (liveShape) {
      const finished = liveShape;
      setLiveShape(null);
      if (Math.hypot(finished.x2 - finished.x1, finished.y2 - finished.y1) > 8) {
        mutateActivePage((p) => ({ ...p, shapes: [...p.shapes, finished] }));
      }
    }

    if (liveTape) {
      const finished = liveTape;
      setLiveTape(null);
      if (finished.width >= 24) {
        mutateActivePage((p) => ({ ...p, tapeStrips: [...p.tapeStrips, finished] }));
      }
    }

    if (tool === 'lasso' && lassoPath.length > 3 && activePage) {
      computeLassoSelection(lassoPath);
      setLassoPath([]);
    } else if (lassoPath.length > 0) {
      setLassoPath([]);
    }
  };

  const computeLassoSelection = (poly: { x: number; y: number }[]) => {
    if (!activePage) return;
    const unlocked = new Set(activePage.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));

    const strokeIds: string[] = [];
    const shapeIds: string[] = [];
    const textBoxIds: string[] = [];
    const stickyIds: string[] = [];
    const imageIds: string[] = [];
    const stickerIds: string[] = [];

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const expand = (x: number, y: number) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    };

    for (const s of activePage.strokes) {
      if (!unlocked.has(s.layerId)) continue;
      if (s.points.some((pt) => pointInPolygon(pt.x, pt.y, poly))) {
        strokeIds.push(s.id);
        s.points.forEach((pt) => expand(pt.x, pt.y));
      }
    }

    for (const sh of activePage.shapes) {
      if (!unlocked.has(sh.layerId)) continue;
      const cx = (sh.x1 + sh.x2) / 2;
      const cy = (sh.y1 + sh.y2) / 2;
      if (pointInPolygon(cx, cy, poly) || pointInPolygon(sh.x1, sh.y1, poly)) {
        shapeIds.push(sh.id);
        expand(sh.x1, sh.y1);
        expand(sh.x2, sh.y2);
      }
    }

    for (const tb of activePage.textBoxes) {
      if (!unlocked.has(tb.layerId)) continue;
      if (pointInPolygon(tb.x + tb.width / 2, tb.y + tb.height / 2, poly)) {
        textBoxIds.push(tb.id);
        expand(tb.x, tb.y);
        expand(tb.x + tb.width, tb.y + tb.height);
      }
    }

    for (const st of activePage.stickyNotes) {
      if (!unlocked.has(st.layerId)) continue;
      if (pointInPolygon(st.x + st.width / 2, st.y + st.height / 2, poly)) {
        stickyIds.push(st.id);
        expand(st.x, st.y);
        expand(st.x + st.width, st.y + st.height);
      }
    }

    for (const im of activePage.images) {
      if (!unlocked.has(im.layerId)) continue;
      if (pointInPolygon(im.x + im.width / 2, im.y + im.height / 2, poly)) {
        imageIds.push(im.id);
        expand(im.x, im.y);
        expand(im.x + im.width, im.y + im.height);
      }
    }

    for (const sk of activePage.stickers) {
      if (!unlocked.has(sk.layerId)) continue;
      if (pointInPolygon(sk.x + sk.width / 2, sk.y + sk.height / 2, poly)) {
        stickerIds.push(sk.id);
        expand(sk.x, sk.y);
        expand(sk.x + sk.width, sk.y + sk.height);
      }
    }

    const total =
      strokeIds.length +
      shapeIds.length +
      textBoxIds.length +
      stickyIds.length +
      imageIds.length +
      stickerIds.length;

    if (total > 0 && Number.isFinite(minX)) {
      setSelection({
        strokeIds,
        shapeIds,
        textBoxIds,
        stickyIds,
        imageIds,
        stickerIds,
        bounds: { x: minX - 8, y: minY - 8, w: Math.max(40, maxX - minX + 16), h: Math.max(40, maxY - minY + 16) },
      });
    }
  };

  const translateLassoSelection = (dx: number, dy: number) => {
    if (!selection) return;
    const sSet = new Set(selection.strokeIds);
    const shSet = new Set(selection.shapeIds);
    const tbSet = new Set(selection.textBoxIds);
    const stSet = new Set(selection.stickyIds);
    const imSet = new Set(selection.imageIds);
    const skSet = new Set(selection.stickerIds);

    mutateActivePage(
      (p) => ({
        ...p,
        strokes: p.strokes.map((s) =>
          sSet.has(s.id) ? { ...s, points: s.points.map((pt) => ({ ...pt, x: pt.x + dx, y: pt.y + dy })) } : s
        ),
        shapes: p.shapes.map((sh) =>
          shSet.has(sh.id)
            ? { ...sh, x1: sh.x1 + dx, y1: sh.y1 + dy, x2: sh.x2 + dx, y2: sh.y2 + dy }
            : sh
        ),
        textBoxes: p.textBoxes.map((tb) => (tbSet.has(tb.id) ? { ...tb, x: tb.x + dx, y: tb.y + dy } : tb)),
        stickyNotes: p.stickyNotes.map((st) => (stSet.has(st.id) ? { ...st, x: st.x + dx, y: st.y + dy } : st)),
        images: p.images.map((im) => (imSet.has(im.id) ? { ...im, x: im.x + dx, y: im.y + dy } : im)),
        stickers: p.stickers.map((sk) => (skSet.has(sk.id) ? { ...sk, x: sk.x + dx, y: sk.y + dy } : sk)),
      }),
      false
    );

    setSelection((prev) =>
      prev
        ? { ...prev, bounds: { ...prev.bounds, x: prev.bounds.x + dx, y: prev.bounds.y + dy } }
        : null
    );
  };

  const recolorLassoSelection = (color: string) => {
    if (!selection) return;
    const sSet = new Set(selection.strokeIds);
    const shSet = new Set(selection.shapeIds);
    const tbSet = new Set(selection.textBoxIds);
    mutateActivePage((p) => ({
      ...p,
      strokes: p.strokes.map((s) => (sSet.has(s.id) ? { ...s, color } : s)),
      shapes: p.shapes.map((sh) => (shSet.has(sh.id) ? { ...sh, strokeColor: color } : sh)),
      textBoxes: p.textBoxes.map((tb) => (tbSet.has(tb.id) ? { ...tb, color } : tb)),
    }));
  };

  const duplicateLassoSelection = () => {
    if (!selection) return;
    const offset = 28;
    const sSet = new Set(selection.strokeIds);
    const shSet = new Set(selection.shapeIds);
    const tbSet = new Set(selection.textBoxIds);
    const stSet = new Set(selection.stickyIds);

    mutateActivePage((p) => ({
      ...p,
      strokes: [
        ...p.strokes,
        ...p.strokes
          .filter((s) => sSet.has(s.id))
          .map((s) => ({
            ...s,
            id: `str-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            points: s.points.map((pt) => ({ ...pt, x: pt.x + offset, y: pt.y + offset })),
          })),
      ],
      shapes: [
        ...p.shapes,
        ...p.shapes
          .filter((sh) => shSet.has(sh.id))
          .map((sh) => ({
            ...sh,
            id: `shp-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            x1: sh.x1 + offset,
            y1: sh.y1 + offset,
            x2: sh.x2 + offset,
            y2: sh.y2 + offset,
          })),
      ],
      textBoxes: [
        ...p.textBoxes,
        ...p.textBoxes
          .filter((tb) => tbSet.has(tb.id))
          .map((tb) => ({
            ...tb,
            id: `tb-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            x: tb.x + offset,
            y: tb.y + offset,
          })),
      ],
      stickyNotes: [
        ...p.stickyNotes,
        ...p.stickyNotes
          .filter((st) => stSet.has(st.id))
          .map((st) => ({
            ...st,
            id: `st-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            x: st.x + offset,
            y: st.y + offset,
          })),
      ],
    }));
    setSelection(null);
  };

  const deleteLassoSelection = () => {
    if (!selection) return;
    const sSet = new Set(selection.strokeIds);
    const shSet = new Set(selection.shapeIds);
    const tbSet = new Set(selection.textBoxIds);
    const stSet = new Set(selection.stickyIds);
    const imSet = new Set(selection.imageIds);
    const skSet = new Set(selection.stickerIds);

    mutateActivePage((p) => ({
      ...p,
      strokes: p.strokes.filter((s) => !sSet.has(s.id)),
      shapes: p.shapes.filter((sh) => !shSet.has(sh.id)),
      textBoxes: p.textBoxes.filter((tb) => !tbSet.has(tb.id)),
      stickyNotes: p.stickyNotes.filter((st) => !stSet.has(st.id)),
      images: p.images.filter((im) => !imSet.has(im.id)),
      stickers: p.stickers.filter((sk) => !skSet.has(sk.id)),
    }));
    setSelection(null);
  };

  // Zoom Window drawing handler (maps magnified bottom strip back into page coordinates)
  const handleZoomCanvasPointer = (
    phase: 'down' | 'move' | 'up',
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!activeLayerObj || activeLayerObj.locked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const pt: InkPoint = {
      x: zoomBox.x + relX * zoomBox.w,
      y: zoomBox.y + relY * zoomBox.h,
      p: e.pressure > 0 ? e.pressure : 0.5,
    };

    if (phase === 'down') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setLiveStroke({
        id: `str-z-${Date.now()}`,
        layerId: activeLayerObj.id,
        style: tool === 'highlighter' ? 'highlighter' : tool === 'pencil' ? 'pencil' : penStyle,
        color: tool === 'highlighter' ? highlighterColor : penColor,
        size: tool === 'highlighter' ? highlighterSize : penSize,
        opacity: tool === 'highlighter' ? 0.36 : 1,
        points: [pt],
      });
    } else if (phase === 'move' && e.buttons > 0 && liveStroke) {
      setLiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
    } else if (phase === 'up' && liveStroke) {
      const done = liveStroke;
      setLiveStroke(null);
      mutateActivePage((p) => ({ ...p, strokes: [...p.strokes, done] }));
    }
  };

  // Insert Sticker
  const insertSticker = (stickerId: string) => {
    if (!activePage || !activeLayerObj) return;
    const item: StickerItem = {
      id: `sk-${Date.now()}`,
      layerId: activeLayerObj.id,
      stickerId,
      x: Math.round(activePage.width / 2 - 80),
      y: 160,
      width: 160,
      height: 70,
    };
    mutateActivePage((p) => ({ ...p, stickers: [...p.stickers, item] }));
    setSelectedObjectId(item.id);
    setShowStickers(false);
  };

  // Upload Image onto Canvas
  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activePage || !activeLayerObj) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxW = 340;
        const ratio = img.width > 0 ? img.height / img.width : 0.75;
        const w = Math.min(maxW, img.width || 280);
        const h = Math.round(w * ratio);
        const item: CanvasImageItem = {
          id: `img-${Date.now()}`,
          layerId: activeLayerObj.id,
          x: Math.round((activePage.width - w) / 2),
          y: 140,
          width: w,
          height: h,
          src: reader.result as string,
          alt: file.name,
        };
        mutateActivePage((p) => ({ ...p, images: [...p.images, item] }));
        setSelectedObjectId(item.id);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Page management
  const addPage = (template?: PaperTemplate) => {
    const base = activePage;
    const page = createBlankPage(
      template || base?.template || 'ruled',
      base?.tone || 'white',
      base?.width || 820,
      base?.height || 1080
    );
    onChange((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      pages: [...prev.pages, page],
      activePageIndex: prev.pages.length,
    }));
  };

  const duplicatePage = (idx: number) => {
    const source = doc.pages[idx];
    if (!source) return;
    const clone: CanvasPage = JSON.parse(JSON.stringify(source));
    clone.id = `page-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    onChange((prev) => {
      const nextPages = [...prev.pages];
      nextPages.splice(idx + 1, 0, clone);
      return { ...prev, pages: nextPages, activePageIndex: idx + 1, updatedAt: Date.now() };
    });
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= doc.pages.length) return;
    onChange((prev) => {
      const next = [...prev.pages];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, pages: next, activePageIndex: target, updatedAt: Date.now() };
    });
  };

  const deletePage = (idx: number) => {
    if (doc.pages.length <= 1) return;
    onChange((prev) => {
      const next = prev.pages.filter((_, i) => i !== idx);
      return {
        ...prev,
        pages: next,
        activePageIndex: Math.min(safePageIdx, next.length - 1),
        updatedAt: Date.now(),
      };
    });
  };

  // Layer management
  const addLayer = () => {
    if (!activePage) return;
    const newLayer: CanvasLayer = {
      id: `layer-${Date.now()}`,
      name: `Lapisan ${activePage.layers.length + 1}`,
      visible: true,
      locked: false,
    };
    mutateActivePage((p) => ({ ...p, layers: [...p.layers, newLayer] }));
    setActiveLayerId(newLayer.id);
  };

  const toggleLayerVisibility = (layerId: string) => {
    mutateActivePage((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)),
    }));
  };

  const toggleLayerLock = (layerId: string) => {
    mutateActivePage((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === layerId ? { ...l, locked: !l.locked } : l)),
    }));
  };

  const deleteLayer = (layerId: string) => {
    if (!activePage || activePage.layers.length <= 1) return;
    mutateActivePage((p) => ({
      ...p,
      layers: p.layers.filter((l) => l.id !== layerId),
      strokes: p.strokes.filter((s) => s.layerId !== layerId),
      shapes: p.shapes.filter((sh) => sh.layerId !== layerId),
      textBoxes: p.textBoxes.filter((tb) => tb.layerId !== layerId),
      stickyNotes: p.stickyNotes.filter((st) => st.layerId !== layerId),
      tapeStrips: p.tapeStrips.filter((tp) => tp.layerId !== layerId),
      images: p.images.filter((im) => im.layerId !== layerId),
      stickers: p.stickers.filter((sk) => sk.layerId !== layerId),
    }));
  };

  // Export handlers
  const handleExportPdf = async () => {
    setShowExportMenu(false);
    setExporting(true);
    try {
      await exportCanvasDocToPdf(doc);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPng = async () => {
    if (!activePage) return;
    setShowExportMenu(false);
    setExporting(true);
    try {
      await exportSinglePageToPng(activePage, doc.title, safePageIdx + 1);
    } finally {
      setExporting(false);
    }
  };

  if (!activePage) {
    return null;
  }

  const visibleLayerSet = new Set(activePage.layers.filter((l) => l.visible).map((l) => l.id));

  const toolItems: { id: CanvasTool; label: string; icon: React.ReactNode }[] = [
    { id: 'pen', label: 'Pena', icon: <PenTool className="w-4 h-4" /> },
    { id: 'pencil', label: 'Pensil', icon: <Pencil className="w-4 h-4" /> },
    { id: 'highlighter', label: 'Stabilo', icon: <Highlighter className="w-4 h-4" /> },
    { id: 'eraser', label: 'Penghapus', icon: <Eraser className="w-4 h-4" /> },
    { id: 'shape', label: 'Bentuk', icon: <Shapes className="w-4 h-4" /> },
    { id: 'lasso', label: 'Lasso', icon: <Lasso className="w-4 h-4" /> },
    { id: 'tape', label: 'Tape', icon: <Bandage className="w-4 h-4" /> },
    { id: 'text', label: 'Teks', icon: <Type className="w-4 h-4" /> },
    { id: 'sticky', label: 'Sticky', icon: <StickyNote className="w-4 h-4" /> },
    { id: 'laser', label: 'Laser', icon: <Pointer className="w-4 h-4" /> },
    { id: 'pan', label: 'Geser', icon: <Hand className="w-4 h-4" /> },
  ];

  const hasToolOptions =
    tool === 'pen' ||
    tool === 'pencil' ||
    tool === 'highlighter' ||
    tool === 'eraser' ||
    tool === 'shape' ||
    tool === 'tape' ||
    tool === 'sticky';

  const activeSwatchColor =
    tool === 'highlighter'
      ? highlighterColor
      : tool === 'tape'
        ? tapeColor
        : tool === 'sticky'
          ? STICKY_PALETTE[stickyColor].bg
          : penColor;

  return (
    <div className="flex flex-col h-full bg-transparent overflow-hidden">
      {/* Slim Translucent Top Utility Bar */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-white/25 dark:bg-white/[0.025] border-b glass-divider shrink-0">
        {/* Left Navigation & Undo/Redo */}
        <div className="flex items-center gap-1 shrink-0">
          {!isWhiteboard && (
            <button
              type="button"
              onClick={() => setShowNavigator((v) => !v)}
              className={`p-2 rounded-xl transition-colors ${
                showNavigator
                  ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/30'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10'
              }`}
              title="Panel Halaman, Bookmark & Outline"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10 disabled:opacity-30 transition-colors"
            title="Urungkan (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10 disabled:opacity-30 transition-colors"
            title="Ulangi (Ctrl+Shift+Z)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Center Quiet Page & Source Indicator */}
        <div className="flex items-center gap-2 min-w-0 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
          {doc.sourceFileName && (
            <>
              <span className="hidden md:inline truncate max-w-[180px]">{doc.sourceFileName}</span>
              <span className="hidden md:inline" aria-hidden="true">·</span>
            </>
          )}
          {!isWhiteboard ? (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-xl bg-black/[0.035] dark:bg-white/[0.05]">
              <button
                type="button"
                disabled={safePageIdx === 0}
                onClick={() =>
                  onChange((prev) => ({ ...prev, activePageIndex: Math.max(0, safePageIdx - 1) }))
                }
                className="p-1 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 disabled:opacity-30 transition-colors"
                title="Halaman Sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1 font-medium text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                Hal {safePageIdx + 1} / {doc.pages.length}
              </span>
              <button
                type="button"
                disabled={safePageIdx >= doc.pages.length - 1}
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    activePageIndex: Math.min(prev.pages.length - 1, safePageIdx + 1),
                  }))
                }
                className="p-1 rounded-lg hover:bg-white/60 dark:hover:bg-white/10 disabled:opacity-30 transition-colors"
                title="Halaman Berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="truncate font-medium text-zinc-600 dark:text-zinc-300">
              Whiteboard · {activePage.width}×{activePage.height}
            </span>
          )}
        </div>

        {/* Right Utilities: Zoom Window, Layers, Bookmark, Lock, Zoom, Export */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowZoomWindow((v) => !v)}
            className={`p-1.5 rounded-xl transition-colors ${
              showZoomWindow
                ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/30'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10'
            }`}
            title="Jendela Pembesar Menulis (Zoom Window)"
          >
            <ScanSearch className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowLayers((v) => !v)}
            className={`p-1.5 rounded-xl transition-colors ${
              showLayers
                ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/30'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10'
            }`}
            title="Lapisan (Layers)"
          >
            <Layers className="w-4 h-4" />
          </button>

          {!isWhiteboard && (
            <button
              type="button"
              onClick={() => mutateActivePage((p) => ({ ...p, bookmarked: !p.bookmarked }), false)}
              className={`hidden sm:inline-flex p-1.5 rounded-xl transition-colors ${
                activePage.bookmarked
                  ? 'text-amber-600 dark:text-amber-400 bg-amber-500/15'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10'
              }`}
              title="Bookmark Halaman Ini"
            >
              <Bookmark className="w-4 h-4" fill={activePage.bookmarked ? 'currentColor' : 'none'} />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLock}
            className={`hidden sm:inline-flex p-1.5 rounded-xl transition-colors ${
              doc.lockedPinHash
                ? 'text-amber-600 dark:text-amber-400 bg-amber-500/15'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/10'
            }`}
            title={doc.lockedPinHash ? 'Kelola Kunci PIN' : 'Kunci Dokumen'}
          >
            {doc.lockedPinHash ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>

          <div className="hidden md:flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-200">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.35, Math.round((z - 0.1) * 100) / 100))}
              className="p-0.5 hover:text-zinc-950 dark:hover:text-white"
              title="Perkecil"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-10 text-center text-[11px]">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.1) * 100) / 100))}
              className="p-0.5 hover:text-zinc-950 dark:hover:text-white"
              title="Perbesar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setShowExportMenu((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium glass-tile text-zinc-800 dark:text-zinc-100 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{exporting ? 'Mengekspor...' : 'Ekspor'}</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl glass-float p-2 z-50">
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-white/60 dark:hover:bg-white/10"
                >
                  <FileDown className="w-3.5 h-3.5 text-rose-600" /> Semua Halaman (.pdf)
                </button>
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-white/60 dark:hover:bg-white/10"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Halaman Ini (.png)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden Image Upload Input */}
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/*"
        onChange={handleInsertImage}
        className="hidden"
      />

      {/* Main Workspace Body */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Left Collapsible Page Navigator / Bookmarks / Outlines (floating overlay on < xl) */}
        {showNavigator && !isWhiteboard && (
          <div
            className={`${
              isWideCanvas
                ? 'w-58 shrink-0 border-r glass-divider bg-white/25 dark:bg-white/[0.025]'
                : 'absolute left-3 top-3 bottom-3 z-30 w-60 rounded-2xl glass-float overflow-hidden'
            } flex flex-col`}
          >
            <div className="grid grid-cols-3 gap-1 p-2.5 border-b glass-divider">
              {(['pages', 'bookmarks', 'outline'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setNavTab(tab)}
                  className={`py-1.5 text-[11px] font-medium rounded-lg transition-colors ${
                    navTab === tab
                      ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/30'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-white/50 dark:hover:bg-white/10'
                  }`}
                >
                  {tab === 'pages' ? 'Halaman' : tab === 'bookmarks' ? 'Bookmark' : 'Outline'}
                </button>
              ))}
            </div>

            {navTab === 'pages' && (
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                {/* Quick Change Template for Current Page */}
                <div className="p-2 rounded-xl bg-white/40 dark:bg-white/[0.04] border glass-divider space-y-1.5">
                  <span className="block text-[11px] font-medium text-zinc-500">
                    Template Halaman Aktif
                  </span>
                  <select
                    value={activePage.template}
                    onChange={(e) =>
                      mutateActivePage((p) => ({ ...p, template: e.target.value as PaperTemplate }))
                    }
                    className="w-full px-2 py-1 text-xs rounded-md glass-input text-zinc-800 dark:text-zinc-200"
                  >
                    {(Object.keys(PAPER_TEMPLATE_LABELS) as PaperTemplate[]).map((tpl) => (
                      <option key={tpl} value={tpl}>
                        {PAPER_TEMPLATE_LABELS[tpl]}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 pt-0.5">
                    {(['white', 'cream', 'dark'] as PaperTone[]).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => mutateActivePage((p) => ({ ...p, tone }))}
                        className={`flex-1 py-1 text-[10px] rounded border transition-colors ${
                          activePage.tone === tone
                            ? 'border-amber-500 bg-amber-500/12 font-semibold text-amber-800 dark:text-amber-200'
                            : 'border-zinc-300/60 dark:border-zinc-700 text-zinc-500'
                        }`}
                      >
                        {tone === 'white' ? 'Putih' : tone === 'cream' ? 'Krem' : 'Gelap'}
                      </button>
                    ))}
                  </div>
                </div>

                {doc.pages.map((p, idx) => (
                  <div
                    key={p.id}
                    onClick={() => onChange((prev) => ({ ...prev, activePageIndex: idx }))}
                    className={`group rounded-xl border p-2 cursor-pointer transition-colors ${
                      idx === safePageIdx
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-zinc-300/50 dark:border-white/10 hover:bg-white/45 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div
                      className="h-24 rounded-lg border border-zinc-200/80 dark:border-zinc-700 overflow-hidden mb-1.5 relative flex items-center justify-center"
                      style={{ backgroundColor: PAPER_TONES[p.tone].bg }}
                    >
                      {p.backgroundImage ? (
                        <img
                          src={p.backgroundImage}
                          alt={`Halaman ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-zinc-400">
                          {PAPER_TEMPLATE_LABELS[p.template]}
                        </span>
                      )}
                      {p.bookmarked && (
                        <Bookmark
                          className="w-3.5 h-3.5 text-amber-500 absolute top-1.5 right-1.5"
                          fill="currentColor"
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                        Halaman {idx + 1}
                      </span>
                      <div
                        className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => movePage(idx, -1)}
                          disabled={idx === 0}
                          className="p-0.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-25"
                          title="Pindah Atas"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePage(idx, 1)}
                          disabled={idx === doc.pages.length - 1}
                          className="p-0.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-25"
                          title="Pindah Bawah"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicatePage(idx)}
                          className="p-0.5 text-zinc-500 hover:text-zinc-900"
                          title="Duplikat"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {doc.pages.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deletePage(idx)}
                            className="p-0.5 text-zinc-400 hover:text-red-500"
                            title="Hapus"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => addPage()}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-zinc-300/80 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Halaman
                </button>
              </div>
            )}

            {navTab === 'bookmarks' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {doc.pages.filter((p) => p.bookmarked).length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-8">
                    Belum ada halaman ditandai bookmark. Klik ikon bookmark di toolbar atas.
                  </p>
                ) : (
                  doc.pages.map((p, idx) =>
                    p.bookmarked ? (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onChange((prev) => ({ ...prev, activePageIndex: idx }))}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-amber-500 text-left text-xs"
                      >
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          Halaman {idx + 1}
                        </span>
                        <Bookmark className="w-3.5 h-3.5 text-amber-500" fill="currentColor" />
                      </button>
                    ) : null
                  )
                )}
              </div>
            )}

            {navTab === 'outline' && (
              <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={newOutlineTitle}
                    onChange={(e) => setNewOutlineTitle(e.target.value)}
                    placeholder={`Judul bab (Hal ${safePageIdx + 1})`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newOutlineTitle.trim()) {
                        onChange((prev) => ({
                          ...prev,
                          outlines: [
                            ...prev.outlines,
                            {
                              id: `out-${Date.now()}`,
                              title: newOutlineTitle.trim(),
                              pageIndex: safePageIdx,
                            },
                          ],
                          updatedAt: Date.now(),
                        }));
                        setNewOutlineTitle('');
                      }
                    }}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded-lg glass-input text-zinc-900 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newOutlineTitle.trim()) return;
                      onChange((prev) => ({
                        ...prev,
                        outlines: [
                          ...prev.outlines,
                          {
                            id: `out-${Date.now()}`,
                            title: newOutlineTitle.trim(),
                            pageIndex: safePageIdx,
                          },
                        ],
                        updatedAt: Date.now(),
                      }));
                      setNewOutlineTitle('');
                    }}
                    className="p-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {doc.outlines.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-8">
                    Tambahkan daftar isi (Outline) untuk lompat cepat antar bab.
                  </p>
                ) : (
                  doc.outlines.map((item) => (
                    <div
                      key={item.id}
                      className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      onClick={() =>
                        onChange((prev) => ({ ...prev, activePageIndex: item.pageIndex }))
                      }
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ListTree className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="text-xs text-zinc-800 dark:text-zinc-200 truncate">
                          {item.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                          p.{item.pageIndex + 1}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChange((prev) => ({
                              ...prev,
                              outlines: prev.outlines.filter((o) => o.id !== item.id),
                            }));
                          }}
                          className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Scrollable Canvas Stage */}
        <div
          ref={viewportRef}
          className={`flex-1 overflow-auto relative flex ${
            isWhiteboard
              ? 'items-start justify-start p-5 sm:p-8 pb-28'
              : 'items-start justify-center p-5 sm:p-8 lg:p-10 pb-28'
          }`}
        >
          <div
            className="relative shadow-2xl rounded-md shrink-0 select-none ring-1 ring-black/5 dark:ring-white/10"
            style={{
              width: activePage.width * zoom,
              height: activePage.height * zoom,
            }}
          >
            {/* Primary Vector Ink & Paper Canvas */}
            <canvas
              ref={mainCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="absolute inset-0 w-full h-full touch-none rounded-xs"
              style={{
                cursor:
                  tool === 'pan'
                    ? 'grab'
                    : tool === 'text'
                      ? 'text'
                      : tool === 'eraser'
                        ? 'cell'
                        : 'crosshair',
              }}
            />

            {/* Laser Pointer Overlay Canvas */}
            <canvas
              ref={laserCanvasRef}
              width={activePage.width}
              height={activePage.height}
              className="absolute inset-0 w-full h-full pointer-events-none z-30"
            />

            {/* Interactive Objects Layer (scaled identically to page coordinates) */}
            <div
              className="absolute inset-0 origin-top-left pointer-events-none z-10"
              style={{
                width: activePage.width,
                height: activePage.height,
                transform: `scale(${zoom})`,
              }}
            >
              {/* Embedded Images */}
              {activePage.images
                .filter((im) => visibleLayerSet.has(im.layerId))
                .map((im) => (
                  <DraggableBox
                    key={im.id}
                    x={im.x}
                    y={im.y}
                    width={im.width}
                    height={im.height}
                    zoom={zoom}
                    selected={selectedObjectId === im.id}
                    interactive={tool === 'text' || tool === 'lasso' || tool === 'pan'}
                    onSelect={() => setSelectedObjectId(im.id)}
                    onMove={(nx, ny) =>
                      mutateActivePage(
                        (p) => ({
                          ...p,
                          images: p.images.map((item) =>
                            item.id === im.id ? { ...item, x: nx, y: ny } : item
                          ),
                        }),
                        false
                      )
                    }
                    onResize={(nw, nh) =>
                      mutateActivePage(
                        (p) => ({
                          ...p,
                          images: p.images.map((item) =>
                            item.id === im.id ? { ...item, width: nw, height: nh } : item
                          ),
                        }),
                        false
                      )
                    }
                    onDelete={() =>
                      mutateActivePage((p) => ({
                        ...p,
                        images: p.images.filter((item) => item.id !== im.id),
                      }))
                    }
                    extraControls={
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingImageId(im.id);
                        }}
                        className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-white/95 dark:bg-zinc-900/95 text-zinc-800 dark:text-zinc-100 shadow-sm hover:bg-amber-50 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Crop, Putar & Edit Gambar"
                      >
                        <Crop className="w-3 h-3" /> Edit
                      </button>
                    }
                  >
                    <img
                      src={im.src}
                      alt={im.alt || 'Gambar'}
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none rounded-xs"
                    />
                  </DraggableBox>
                ))}

              {/* Stickers */}
              {activePage.stickers
                .filter((sk) => visibleLayerSet.has(sk.layerId))
                .map((sk) => {
                  const def = STICKER_CATALOG.find((s) => s.id === sk.stickerId);
                  if (!def) return null;
                  return (
                    <DraggableBox
                      key={sk.id}
                      x={sk.x}
                      y={sk.y}
                      width={sk.width}
                      height={sk.height}
                      zoom={zoom}
                      selected={selectedObjectId === sk.id}
                      interactive={tool === 'text' || tool === 'lasso' || tool === 'pan'}
                      onSelect={() => setSelectedObjectId(sk.id)}
                      onMove={(nx, ny) =>
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            stickers: p.stickers.map((item) =>
                              item.id === sk.id ? { ...item, x: nx, y: ny } : item
                            ),
                          }),
                          false
                        )
                      }
                      onResize={(nw, nh) =>
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            stickers: p.stickers.map((item) =>
                              item.id === sk.id ? { ...item, width: nw, height: nh } : item
                            ),
                          }),
                          false
                        )
                      }
                      onDelete={() =>
                        mutateActivePage((p) => ({
                          ...p,
                          stickers: p.stickers.filter((item) => item.id !== sk.id),
                        }))
                      }
                    >
                      <img
                        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(def.svg)}`}
                        alt={def.label}
                        draggable={false}
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    </DraggableBox>
                  );
                })}

              {/* Editable Text Boxes (also powers editable PPTX slide text!) */}
              {activePage.textBoxes
                .filter((tb) => visibleLayerSet.has(tb.layerId))
                .map((tb) => {
                  const isSelected = selectedObjectId === tb.id;
                  const canInteract = tool === 'text' || tool === 'lasso';
                  return (
                    <DraggableBox
                      key={tb.id}
                      x={tb.x}
                      y={tb.y}
                      width={tb.width}
                      height={tb.height}
                      zoom={zoom}
                      selected={isSelected}
                      interactive={canInteract}
                      onSelect={() => setSelectedObjectId(tb.id)}
                      onMove={(nx, ny) =>
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            textBoxes: p.textBoxes.map((item) =>
                              item.id === tb.id ? { ...item, x: nx, y: ny } : item
                            ),
                          }),
                          false
                        )
                      }
                      onResize={(nw, nh) =>
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            textBoxes: p.textBoxes.map((item) =>
                              item.id === tb.id ? { ...item, width: nw, height: nh } : item
                            ),
                          }),
                          false
                        )
                      }
                      onDelete={() =>
                        mutateActivePage((p) => ({
                          ...p,
                          textBoxes: p.textBoxes.filter((item) => item.id !== tb.id),
                        }))
                      }
                      extraControls={
                        isSelected ? (
                          <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-1.5 py-0.5 shadow-md">
                            <button
                              type="button"
                              onClick={() =>
                                mutateActivePage((p) => ({
                                  ...p,
                                  textBoxes: p.textBoxes.map((item) =>
                                    item.id === tb.id
                                      ? { ...item, fontSize: Math.max(11, item.fontSize - 2) }
                                      : item
                                  ),
                                }))
                              }
                              className="p-0.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950"
                              title="Perkecil huruf"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-[10px] font-mono tabular-nums text-zinc-500">
                              {tb.fontSize}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                mutateActivePage((p) => ({
                                  ...p,
                                  textBoxes: p.textBoxes.map((item) =>
                                    item.id === tb.id
                                      ? { ...item, fontSize: Math.min(48, item.fontSize + 2) }
                                      : item
                                  ),
                                }))
                              }
                              className="p-0.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950"
                              title="Perbesar huruf"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                mutateActivePage((p) => ({
                                  ...p,
                                  textBoxes: p.textBoxes.map((item) =>
                                    item.id === tb.id ? { ...item, bold: !item.bold } : item
                                  ),
                                }))
                              }
                              className={`px-1 text-[11px] font-bold rounded ${
                                tb.bold ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200' : 'text-zinc-600 dark:text-zinc-300'
                              }`}
                            >
                              B
                            </button>
                            <input
                              type="color"
                              value={tb.color}
                              onChange={(e) =>
                                mutateActivePage((p) => ({
                                  ...p,
                                  textBoxes: p.textBoxes.map((item) =>
                                    item.id === tb.id ? { ...item, color: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
                            />
                          </div>
                        ) : undefined
                      }
                    >
                      <textarea
                        value={tb.text}
                        onFocus={() => setSelectedObjectId(tb.id)}
                        onChange={(e) =>
                          mutateActivePage(
                            (p) => ({
                              ...p,
                              textBoxes: p.textBoxes.map((item) =>
                                item.id === tb.id ? { ...item, text: e.target.value } : item
                              ),
                            }),
                            false
                          )
                        }
                        style={{
                          fontSize: tb.fontSize,
                          color: tb.color,
                          fontWeight: tb.bold ? 700 : 400,
                          textAlign: tb.align,
                          backgroundColor: tb.bgColor || 'transparent',
                        }}
                        className="w-full h-full resize-none bg-transparent p-1.5 leading-snug focus:outline-none overflow-hidden"
                      />
                    </DraggableBox>
                  );
                })}

              {/* Sticky Notes */}
              {activePage.stickyNotes
                .filter((st) => visibleLayerSet.has(st.layerId))
                .map((st) => {
                  const pal = STICKY_PALETTE[st.color];
                  const isSelected = selectedObjectId === st.id;
                  return (
                    <DraggableBox
                      key={st.id}
                      x={st.x}
                      y={st.y}
                      width={st.width}
                      height={st.height}
                      zoom={zoom}
                      selected={isSelected}
                      interactive={tool === 'text' || tool === 'sticky' || tool === 'lasso' || tool === 'pan'}
                      onSelect={() => setSelectedObjectId(st.id)}
                      onMove={(nx, ny) =>
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            stickyNotes: p.stickyNotes.map((item) =>
                              item.id === st.id ? { ...item, x: nx, y: ny } : item
                            ),
                          }),
                          false
                        )
                      }
                      onResize={(nw, nh) =>
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            stickyNotes: p.stickyNotes.map((item) =>
                              item.id === st.id ? { ...item, width: nw, height: nh } : item
                            ),
                          }),
                          false
                        )
                      }
                      onDelete={() =>
                        mutateActivePage((p) => ({
                          ...p,
                          stickyNotes: p.stickyNotes.filter((item) => item.id !== st.id),
                        }))
                      }
                    >
                      <div
                        className="w-full h-full rounded-xl shadow-md flex flex-col overflow-hidden"
                        style={{
                          backgroundColor: pal.bg,
                          border: `1.5px solid ${pal.border}`,
                        }}
                      >
                        <div className="h-4 shrink-0" style={{ backgroundColor: pal.header }} />
                        <textarea
                          value={st.text}
                          onFocus={() => setSelectedObjectId(st.id)}
                          onChange={(e) =>
                            mutateActivePage(
                              (p) => ({
                                ...p,
                                stickyNotes: p.stickyNotes.map((item) =>
                                  item.id === st.id ? { ...item, text: e.target.value } : item
                                ),
                              }),
                              false
                            )
                          }
                          style={{ color: pal.text }}
                          className="flex-1 w-full p-2.5 text-[13px] font-medium leading-snug bg-transparent resize-none focus:outline-none"
                        />
                      </div>
                    </DraggableBox>
                  );
                })}

              {/* Active Recall Tape Strips (Click anytime to peel/reveal or cover back!) */}
              {activePage.tapeStrips
                .filter((tp) => visibleLayerSet.has(tp.layerId))
                .map((tp) => (
                  <div
                    key={tp.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (tool === 'eraser') {
                        mutateActivePage((p) => ({
                          ...p,
                          tapeStrips: p.tapeStrips.filter((item) => item.id !== tp.id),
                        }));
                      } else {
                        mutateActivePage(
                          (p) => ({
                            ...p,
                            tapeStrips: p.tapeStrips.map((item) =>
                              item.id === tp.id ? { ...item, revealed: !item.revealed } : item
                            ),
                          }),
                          false
                        );
                      }
                    }}
                    title={
                      tool === 'eraser'
                        ? 'Klik untuk hapus selotip'
                        : tp.revealed
                          ? 'Klik untuk menutup kembali (Active Recall)'
                          : 'Klik untuk mengintip jawaban'
                    }
                    className="group pointer-events-auto absolute rounded-md cursor-pointer transition-all duration-150 flex items-center justify-center"
                    style={{
                      left: tp.x,
                      top: tp.y,
                      width: tp.width,
                      height: tp.height,
                      backgroundColor: tp.revealed ? 'transparent' : tp.color,
                      backgroundImage: tp.revealed
                        ? 'none'
                        : 'repeating-linear-gradient(-45deg, rgba(255,255,255,0.22), rgba(255,255,255,0.22) 6px, transparent 6px, transparent 12px)',
                      border: tp.revealed
                        ? `1.5px dashed ${tp.color}`
                        : '1px solid rgba(0,0,0,0.08)',
                    }}
                  >
                    {!tp.revealed && tp.label && (
                      <span className="text-[11px] font-semibold text-white/95 px-2 truncate drop-shadow-xs">
                        {tp.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        mutateActivePage((p) => ({
                          ...p,
                          tapeStrips: p.tapeStrips.filter((item) => item.id !== tp.id),
                        }));
                      }}
                      className="opacity-0 group-hover:opacity-100 absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-zinc-900 text-white flex items-center justify-center shadow"
                      title="Hapus selotip"
                    >
                      ×
                    </button>
                  </div>
                ))}

              {/* Zoom Window Blue Viewport Box on Page */}
              {showZoomWindow && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const initX = zoomBox.x;
                    const initY = zoomBox.y;
                    const onMove = (me: PointerEvent) => {
                      const nx = Math.max(
                        0,
                        Math.min(activePage.width - zoomBox.w, initX + (me.clientX - startX) / zoom)
                      );
                      const ny = Math.max(
                        0,
                        Math.min(activePage.height - zoomBox.h, initY + (me.clientY - startY) / zoom)
                      );
                      setZoomBox((prev) => ({ ...prev, x: nx, y: ny }));
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  className="pointer-events-auto absolute border-2 border-amber-500 bg-amber-500/10 rounded-md cursor-move"
                  style={{
                    left: zoomBox.x,
                    top: zoomBox.y,
                    width: zoomBox.w,
                    height: zoomBox.h,
                  }}
                >
                  <span className="absolute -top-5 left-0 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-600 text-white rounded-t">
                    Area Zoom Window (Seret)
                  </span>
                </div>
              )}

              {/* Lasso Selection Box + Floating Universal Object Menu */}
              {selection && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingSelection({ startX: e.clientX, startY: e.clientY });
                    let lastX = e.clientX;
                    let lastY = e.clientY;
                    const onMove = (me: PointerEvent) => {
                      const dx = (me.clientX - lastX) / zoom;
                      const dy = (me.clientY - lastY) / zoom;
                      lastX = me.clientX;
                      lastY = me.clientY;
                      translateLassoSelection(dx, dy);
                    };
                    const onUp = () => {
                      setDraggingSelection(null);
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  className={`pointer-events-auto absolute border-2 border-dashed border-amber-500 bg-amber-500/10 rounded-lg ${
                    draggingSelection ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                  style={{
                    left: selection.bounds.x,
                    top: selection.bounds.y,
                    width: selection.bounds.w,
                    height: selection.bounds.h,
                  }}
                >
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute -top-11 left-0 flex items-center gap-1.5 px-2 py-1 rounded-xl bg-zinc-900 text-white shadow-xl whitespace-nowrap"
                  >
                    {PEN_COLOR_PRESETS.slice(0, 4).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => recolorLassoSelection(c)}
                        className="w-4 h-4 rounded-full border border-white/50"
                        style={{ backgroundColor: c }}
                        title="Ubah warna seleksi"
                      />
                    ))}
                    <div className="w-px h-3.5 bg-white/20 mx-0.5" />
                    <button
                      type="button"
                      onClick={duplicateLassoSelection}
                      className="text-[11px] px-1.5 py-0.5 rounded hover:bg-white/15"
                    >
                      Duplikat
                    </button>
                    <button
                      type="button"
                      onClick={deleteLassoSelection}
                      className="text-[11px] px-1.5 py-0.5 rounded text-rose-300 hover:bg-rose-500/20"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Floating Layers Panel (floating overlay on < xl) */}
        {showLayers && (
          <div
            className={`${
              isWideCanvas
                ? 'w-60 shrink-0 border-l glass-divider bg-white/25 dark:bg-white/[0.025]'
                : 'absolute right-3 top-3 bottom-3 z-30 w-64 rounded-2xl glass-float overflow-hidden'
            } flex flex-col p-3.5`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Lapisan (Layers)
              </span>
              <button
                type="button"
                onClick={addLayer}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition-colors"
              >
                <Plus className="w-3 h-3" /> Baru
              </button>
            </div>

            <div className="space-y-1.5 overflow-y-auto flex-1">
              {[...activePage.layers].reverse().map((layer) => (
                <div
                  key={layer.id}
                  onClick={() => setActiveLayerId(layer.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer transition-colors ${
                    activeLayerObj?.id === layer.id
                      ? 'border-amber-500 bg-amber-500/12'
                      : 'border-zinc-300/50 dark:border-white/10 hover:bg-white/45 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLayerVisibility(layer.id);
                    }}
                    className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    title="Tampilkan / Sembunyikan"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-45" />}
                  </button>
                  <span className="flex-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {layer.name}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLayerLock(layer.id);
                    }}
                    className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    title="Kunci Lapisan"
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5 opacity-45" />}
                  </button>
                  {activePage.layers.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLayer(layer.id);
                      }}
                      className="p-0.5 text-zinc-400 hover:text-red-500"
                      title="Hapus Lapisan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Floating Bottom-Center Refractive Tool Dock & Unclipped Popovers */}
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center max-w-[calc(100%-24px)]">
          {/* Dismissible Contextual Tool Options Popover */}
          {showToolOptions && hasToolOptions && (
            <div className="pointer-events-auto mb-2.5 flex items-center gap-3 flex-wrap justify-center max-w-[min(92vw,600px)] rounded-2xl glass-float px-3.5 py-2.5 text-xs">
              {(tool === 'pen' || tool === 'pencil' || tool === 'shape') && (
                <>
                  {tool === 'pen' && (
                    <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.07]">
                      {(['fountain', 'ballpoint', 'brush'] as PenStyle[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setPenStyle(st)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                            penStyle === st
                              ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                              : 'text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {st === 'fountain' ? 'Fountain' : st === 'ballpoint' ? 'Ballpoint' : 'Brush'}
                        </button>
                      ))}
                    </div>
                  )}

                  {tool === 'shape' && (
                    <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] flex-wrap">
                      {(['line', 'arrow', 'rect', 'ellipse', 'triangle'] as ShapeKind[]).map((sk) => (
                        <button
                          key={sk}
                          type="button"
                          onClick={() => setShapeKind(sk)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                            shapeKind === sk
                              ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                              : 'text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {sk === 'line'
                            ? 'Garis'
                            : sk === 'arrow'
                              ? 'Panah'
                              : sk === 'rect'
                                ? 'Kotak'
                                : sk === 'ellipse'
                                  ? 'Lingkaran'
                                  : 'Segitiga'}
                        </button>
                      ))}
                      <label className="flex items-center gap-1 px-2 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shapeFill}
                          onChange={(e) => setShapeFill(e.target.checked)}
                          className="accent-amber-600"
                        />
                        Isi
                      </label>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    {PEN_COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setPenColor(c)}
                        className={`w-5 h-5 rounded-full border-2 transition-transform ${
                          penColor === c
                            ? 'border-amber-500 scale-115'
                            : 'border-zinc-300/80 dark:border-zinc-600'
                        }`}
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                    <input
                      type="color"
                      value={penColor}
                      onChange={(e) => setPenColor(e.target.value)}
                      className="w-5 h-5 rounded-full cursor-pointer border-0 bg-transparent"
                      title="Warna Kustom"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    {[2, 4, 7].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPenSize(sz)}
                        className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                          Math.abs(penSize - sz) < 0.8
                            ? 'bg-amber-500/20 ring-1 ring-amber-500/35'
                            : 'hover:bg-white/50 dark:hover:bg-white/10'
                        }`}
                        title={`Ketebalan ${sz}px`}
                      >
                        <span
                          className="rounded-full bg-zinc-800 dark:bg-zinc-200"
                          style={{ width: sz + 2, height: sz + 2 }}
                        />
                      </button>
                    ))}
                  </div>
                </>
              )}

              {tool === 'highlighter' && (
                <>
                  <div className="flex items-center gap-1.5">
                    {HIGHLIGHTER_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setHighlighterColor(c)}
                        className={`w-5 h-5 rounded-full border-2 transition-transform ${
                          highlighterColor === c ? 'border-amber-500 scale-115' : 'border-zinc-300/80'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={34}
                    value={highlighterSize}
                    onChange={(e) => setHighlighterSize(Number(e.target.value))}
                    className="w-20 accent-amber-600"
                  />
                  <label className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={highlighterStraight}
                      onChange={(e) => setHighlighterStraight(e.target.checked)}
                      className="accent-amber-600"
                    />
                    Garis Lurus
                  </label>
                </>
              )}

              {tool === 'eraser' && (
                <>
                  <label className="flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={eraserHighlighterOnly}
                      onChange={(e) => setEraserHighlighterOnly(e.target.checked)}
                      className="accent-amber-600"
                    />
                    Hapus Stabilo Saja
                  </label>
                  <span className="text-zinc-400">·</span>
                  <span className="text-zinc-500">Ukuran</span>
                  <input
                    type="range"
                    min={8}
                    max={40}
                    value={eraserSize}
                    onChange={(e) => setEraserSize(Number(e.target.value))}
                    className="w-24 accent-amber-600"
                  />
                </>
              )}

              {tool === 'tape' && (
                <>
                  <span className="font-medium text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                    Active Recall Tape
                  </span>
                  <div className="flex items-center gap-1.5">
                    {TAPE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setTapeColor(c)}
                        className={`w-5 h-5 rounded-full border-2 transition-transform ${
                          tapeColor === c ? 'border-amber-500 scale-115' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      mutateActivePage((p) => ({
                        ...p,
                        tapeStrips: p.tapeStrips.map((t) => ({ ...t, revealed: true })),
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg glass-tile text-[11px] font-medium whitespace-nowrap"
                  >
                    Buka Semua
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      mutateActivePage((p) => ({
                        ...p,
                        tapeStrips: p.tapeStrips.map((t) => ({ ...t, revealed: false })),
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg glass-tile text-[11px] font-medium whitespace-nowrap"
                  >
                    Tutup Semua
                  </button>
                </>
              )}

              {tool === 'sticky' && (
                <div className="flex items-center gap-2">
                  <span className="text-zinc-600 dark:text-zinc-400 whitespace-nowrap">Warna Sticky:</span>
                  {(['yellow', 'mint', 'sky', 'rose'] as StickyNoteItem['color'][]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setStickyColor(c)}
                      className={`w-5 h-5 rounded-md border-2 transition-transform ${
                        stickyColor === c ? 'border-amber-500 scale-110' : 'border-zinc-300/80'
                      }`}
                      style={{ backgroundColor: STICKY_PALETTE[c].bg }}
                    />
                  ))}
                  <span className="hidden sm:inline text-zinc-500 whitespace-nowrap">Klik halaman untuk menempel</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowToolOptions(false)}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 transition-colors"
                title="Tutup Opsi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Unclipped Stickers Popover Above Dock */}
          {showStickers && (
            <div className="pointer-events-auto mb-2.5 w-72 max-w-[90vw] rounded-2xl glass-float p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Elemen & Stiker Belajar
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => imageUploadRef.current?.click()}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg glass-tile text-zinc-700 dark:text-zinc-200"
                  >
                    <ImageIcon className="w-3 h-3" /> Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStickers(false)}
                    className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    title="Tutup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {STICKER_CATALOG.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => insertSticker(st.id)}
                    className="flex flex-col items-center gap-1 p-2 rounded-xl border border-zinc-200/70 dark:border-white/10 hover:border-amber-500 bg-white/45 dark:bg-white/[0.04] transition-colors"
                  >
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(st.svg)}`}
                      alt={st.label}
                      className="h-10 w-auto object-contain"
                    />
                    <span className="text-[11px] text-zinc-600 dark:text-zinc-400">{st.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Main Floating Refractive Tool Dock */}
          <div className="pointer-events-auto flex items-center gap-0.5 p-1.5 rounded-2xl glass-refractive max-w-full">
            <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
              {toolItems.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const isSame = tool === t.id;
                    setTool(t.id);
                    if (t.id !== 'lasso') setSelection(null);
                    setShowStickers(false);
                    if (
                      t.id === 'pen' ||
                      t.id === 'pencil' ||
                      t.id === 'highlighter' ||
                      t.id === 'eraser' ||
                      t.id === 'shape' ||
                      t.id === 'tape' ||
                      t.id === 'sticky'
                    ) {
                      setShowToolOptions(isSame ? !showToolOptions : true);
                    } else {
                      setShowToolOptions(false);
                    }
                  }}
                  title={t.label}
                  className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    tool === t.id
                      ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-white/45 dark:hover:bg-white/10'
                  }`}
                >
                  {t.icon}
                  <span className="hidden 2xl:inline">{t.label}</span>
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-zinc-900/10 dark:bg-white/12 mx-1 shrink-0" />

            {hasToolOptions && (
              <button
                type="button"
                onClick={() => {
                  setShowStickers(false);
                  setShowToolOptions((v) => !v);
                }}
                title="Opsi Alat (Warna, Ukuran, Gaya)"
                className={`relative p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                  showToolOptions
                    ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                {tool !== 'eraser' && (
                  <span
                    className="absolute bottom-1 right-1 w-2 h-2 rounded-full ring-1 ring-white dark:ring-zinc-900"
                    style={{ backgroundColor: activeSwatchColor }}
                  />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowToolOptions(false);
                setShowStickers((v) => !v);
              }}
              title="Stiker & Elemen"
              className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                showStickers
                  ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-white/45 dark:hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => imageUploadRef.current?.click()}
              title="Sisipkan Gambar ke Halaman"
              className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-white/45 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Docked Liquid Glass Zoom Window Writing Deck */}
      {showZoomWindow && (
        <div className="h-44 shrink-0 glass-strong border-t border-amber-500/35 flex flex-col rounded-b-3xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 bg-amber-500/10 border-b glass-divider text-xs">
            <span className="font-semibold text-amber-800 dark:text-amber-200 truncate">
              Zoom Window — Tulis presisi di area diperbesar
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setZoomBox((prev) => ({
                    ...prev,
                    x: Math.min(activePage.width - prev.w, prev.x + 120),
                  }))
                }
                className="px-2.5 py-1 rounded-lg glass-tile text-[11px] font-medium"
              >
                Geser Kanan →
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoomBox((prev) => ({
                    ...prev,
                    x: 60,
                    y: Math.min(activePage.height - prev.h, prev.y + 60),
                  }))
                }
                className="px-2.5 py-1 rounded-lg glass-tile text-[11px] font-medium"
              >
                Baris Baru ↵
              </button>
              <button
                type="button"
                onClick={() => setShowZoomWindow(false)}
                className="text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white font-medium"
              >
                Tutup
              </button>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center p-3 overflow-hidden">
            <canvas
              ref={zoomCanvasRef}
              width={640}
              height={220}
              onPointerDown={(e) => handleZoomCanvasPointer('down', e)}
              onPointerMove={(e) => handleZoomCanvasPointer('move', e)}
              onPointerUp={(e) => handleZoomCanvasPointer('up', e)}
              className="h-full max-w-full rounded-xl border glass-divider bg-white shadow-inner touch-none cursor-crosshair"
            />
          </div>
        </div>
      )}

      {/* Image Crop, Rotate & Filter Editor Modal */}
      {editingImageId && (() => {
        const targetImg = activePage.images.find((im) => im.id === editingImageId);
        if (!targetImg) return null;
        return (
          <ImageEditorModal
            src={targetImg.src}
            title={targetImg.alt || 'Edit Gambar'}
            onClose={() => setEditingImageId(null)}
            onSave={({ dataUrl, width, height }) => {
              const ratio = width > 0 && height > 0 ? height / width : targetImg.height / targetImg.width;
              const newW = targetImg.width;
              const newH = Math.max(40, Math.round(newW * ratio));
              mutateActivePage((p) => ({
                ...p,
                images: p.images.map((im) =>
                  im.id === targetImg.id ? { ...im, src: dataUrl, width: newW, height: newH } : im
                ),
              }));
              setEditingImageId(null);
            }}
          />
        );
      })()}
    </div>
  );
};

interface DraggableBoxProps {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
  selected: boolean;
  interactive: boolean;
  onSelect: () => void;
  onMove: (nx: number, ny: number) => void;
  onResize: (nw: number, nh: number) => void;
  onDelete: () => void;
  extraControls?: React.ReactNode;
  children: React.ReactNode;
}

const DraggableBox: React.FC<DraggableBoxProps> = ({
  x,
  y,
  width,
  height,
  zoom,
  selected,
  interactive,
  onSelect,
  onMove,
  onResize,
  onDelete,
  extraControls,
  children,
}) => {
  const startDrag = (e: React.PointerEvent) => {
    e.stopPropagation();
    onSelect();
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = x;
    const initY = y;
    const onPointerMove = (me: PointerEvent) => {
      onMove(Math.round(initX + (me.clientX - startX) / zoom), Math.round(initY + (me.clientY - startY) / zoom));
    };
    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const initW = width;
    const initH = height;
    const onPointerMove = (me: PointerEvent) => {
      onResize(
        Math.max(72, Math.round(initW + (me.clientX - startX) / zoom)),
        Math.max(36, Math.round(initH + (me.clientY - startY) / zoom))
      );
    };
    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  return (
    <div
      onClick={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        onSelect();
      }}
      className={`absolute rounded-lg transition-shadow ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      } ${selected ? 'ring-2 ring-amber-500' : ''}`}
      style={{ left: x, top: y, width, height }}
    >
      {selected && interactive && (
        <div className="absolute -top-8 left-0 right-0 flex items-center justify-between gap-1 z-20">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onPointerDown={startDrag}
              className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-600 text-white cursor-move shadow-sm"
            >
              Geser
            </button>
            {extraControls}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="w-5 h-5 rounded-full bg-zinc-900 text-white flex items-center justify-center text-xs hover:bg-red-600 shadow"
            title="Hapus"
          >
            ×
          </button>
        </div>
      )}

      {children}

      {selected && interactive && (
        <div
          onPointerDown={startResize}
          className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-full bg-amber-600 border-2 border-white cursor-nwse-resize shadow"
          title="Ubah ukuran"
        />
      )}
    </div>
  );
};
