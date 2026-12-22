import type {
  CanvasPage,
  ShapeItem,
  StrokeItem,
  StickyNoteItem,
  CanvasTextBox,
  TapeStrip,
} from '../types/workspace';
import { drawPaperTemplate, STICKER_CATALOG } from './paperTemplates';

export const STICKY_PALETTE: Record<
  StickyNoteItem['color'],
  { bg: string; border: string; header: string; text: string }
> = {
  yellow: { bg: '#FEF9C3', border: '#EAB308', header: '#FEF08A', text: '#422006' },
  mint: { bg: '#DCFCE7', border: '#22C55E', header: '#BBF7D0', text: '#052E16' },
  sky: { bg: '#E0F2FE', border: '#0EA5E9', header: '#BAE6FD', text: '#082F49' },
  rose: { bg: '#FFE4E6', border: '#F43F5E', header: '#FECDD3', text: '#4C0519' },
};

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: StrokeItem) {
  const pts = stroke.points;
  if (!pts.length) return;

  ctx.save();
  ctx.lineCap = stroke.style === 'highlighter' ? 'butt' : 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;

  if (stroke.style === 'highlighter') {
    ctx.globalAlpha = stroke.opacity ?? 0.34;
    ctx.globalCompositeOperation = 'multiply';
    ctx.lineWidth = stroke.size;
    ctx.beginPath();
    if (stroke.straightLine && pts.length >= 2) {
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (stroke.style === 'pencil') {
    ctx.globalAlpha = (stroke.opacity ?? 0.78) * 0.85;
    ctx.lineWidth = stroke.size;
    // Slight grain effect using two micro-offset passes
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      const offset = pass === 0 ? 0 : 0.45;
      ctx.moveTo(pts[0].x + offset, pts[0].y - offset);
      for (let i = 1; i < pts.length; i++) {
        const midX = (pts[i - 1].x + pts[i].x) / 2 + offset;
        const midY = (pts[i - 1].y + pts[i].y) / 2 - offset;
        ctx.quadraticCurveTo(pts[i - 1].x + offset, pts[i - 1].y - offset, midX, midY);
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.globalAlpha = stroke.opacity ?? 1;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(1, stroke.size / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (stroke.style === 'fountain' || stroke.style === 'brush') {
    const sensitivity = stroke.style === 'brush' ? 0.85 : 0.55;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      const velocityFactor = Math.max(0.45, Math.min(1.25, 1.12 - dist * 0.015));
      const pressureFactor = curr.p > 0 && curr.p !== 0.5 ? 0.55 + curr.p * 0.9 : velocityFactor;
      const width = Math.max(
        1,
        stroke.size * (1 - sensitivity + sensitivity * pressureFactor)
      );
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Ballpoint: smooth quadratic curve with consistent width
  ctx.lineWidth = stroke.size;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeItem) {
  ctx.save();
  ctx.strokeStyle = shape.strokeColor;
  ctx.lineWidth = shape.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const hasFill = shape.fillColor && shape.fillColor !== 'transparent';
  if (hasFill) {
    ctx.fillStyle = shape.fillColor;
  }

  const x = Math.min(shape.x1, shape.x2);
  const y = Math.min(shape.y1, shape.y2);
  const w = Math.abs(shape.x2 - shape.x1);
  const h = Math.abs(shape.y2 - shape.y1);

  ctx.beginPath();
  if (shape.kind === 'line') {
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();
  } else if (shape.kind === 'arrow') {
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();

    const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
    const headLen = Math.max(12, shape.strokeWidth * 4.2);
    ctx.beginPath();
    ctx.moveTo(shape.x2, shape.y2);
    ctx.lineTo(
      shape.x2 - headLen * Math.cos(angle - Math.PI / 6),
      shape.y2 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(shape.x2, shape.y2);
    ctx.lineTo(
      shape.x2 - headLen * Math.cos(angle + Math.PI / 6),
      shape.y2 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  } else if (shape.kind === 'rect') {
    const r = Math.min(10, w / 6, h / 6);
    ctx.roundRect(x, y, w, h, r);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shape.kind === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (shape.kind === 'triangle') {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    if (hasFill) ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: 'left' | 'center' | 'right' = 'left'
) {
  const paragraphs = text.split('\n');
  let cursorY = y;
  for (const para of paragraphs) {
    const words = para.split(' ');
    let line = '';
    for (let n = 0; n < words.length; n++) {
      const testLine = line ? `${line} ${words[n]}` : words[n];
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && line) {
        drawAlignedLine(ctx, line, x, cursorY, maxWidth, align);
        line = words[n];
        cursorY += lineHeight;
      } else {
        line = testLine;
      }
    }
    drawAlignedLine(ctx, line, x, cursorY, maxWidth, align);
    cursorY += lineHeight;
  }
}

function drawAlignedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  maxWidth: number,
  align: 'left' | 'center' | 'right'
) {
  ctx.textAlign = align;
  const drawX = align === 'center' ? x + maxWidth / 2 : align === 'right' ? x + maxWidth : x;
  ctx.fillText(line, drawX, y);
}

export function drawTextBoxToCanvas(ctx: CanvasRenderingContext2D, tb: CanvasTextBox) {
  ctx.save();
  if (tb.bgColor && tb.bgColor !== 'transparent') {
    ctx.fillStyle = tb.bgColor;
    ctx.beginPath();
    ctx.roundRect(tb.x, tb.y, tb.width, tb.height, 6);
    ctx.fill();
  }
  ctx.fillStyle = tb.color;
  ctx.font = `${tb.italic ? 'italic ' : ''}${tb.bold ? '700' : '400'} ${tb.fontSize}px "DM Sans", sans-serif`;
  ctx.textBaseline = 'top';
  wrapCanvasText(ctx, tb.text, tb.x + 6, tb.y + 6, Math.max(24, tb.width - 12), tb.fontSize * 1.42, tb.align);
  ctx.restore();
}

export function drawStickyToCanvas(ctx: CanvasRenderingContext2D, st: StickyNoteItem) {
  const pal = STICKY_PALETTE[st.color];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.08)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = pal.bg;
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(st.x, st.y, st.width, st.height, 10);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  ctx.fillStyle = pal.header;
  ctx.beginPath();
  ctx.roundRect(st.x + 1, st.y + 1, st.width - 2, 16, [9, 9, 0, 0]);
  ctx.fill();

  ctx.fillStyle = pal.text;
  ctx.font = '500 13px "DM Sans", sans-serif';
  ctx.textBaseline = 'top';
  wrapCanvasText(ctx, st.text, st.x + 12, st.y + 24, Math.max(24, st.width - 24), 19, 'left');
  ctx.restore();
}

export function drawTapeToCanvas(ctx: CanvasRenderingContext2D, tape: TapeStrip) {
  if (tape.revealed) return;
  ctx.save();
  ctx.fillStyle = tape.color;
  ctx.beginPath();
  ctx.roundRect(tape.x, tape.y, tape.width, tape.height, 5);
  ctx.fill();

  // Subtle diagonal hatch pattern
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.save();
  ctx.clip();
  for (let gx = tape.x - tape.height; gx < tape.x + tape.width + tape.height; gx += 12) {
    ctx.beginPath();
    ctx.moveTo(gx, tape.y);
    ctx.lineTo(gx + tape.height, tape.y + tape.height);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Renders a complete CanvasPage (paper/PDF backdrop + all visible layers) onto a target canvas.
 * Used for PDF export, PNG export, and gallery thumbnails.
 */
export async function renderFullPageToCanvas(
  page: CanvasPage,
  scale = 1.5
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(page.width * scale);
  canvas.height = Math.round(page.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // 1. Paper backdrop
  drawPaperTemplate(ctx, page.width, page.height, page.template, page.tone);

  // 2. Imported PDF/slide backdrop image
  if (page.backgroundImage) {
    try {
      const bg = await loadImage(page.backgroundImage);
      ctx.drawImage(bg, 0, 0, page.width, page.height);
    } catch {
      // keep paper backdrop
    }
  }

  const visibleLayerIds = new Set(page.layers.filter((l) => l.visible).map((l) => l.id));

  // 3. Images
  for (const item of page.images) {
    if (!visibleLayerIds.has(item.layerId)) continue;
    try {
      const img = await loadImage(item.src);
      ctx.drawImage(img, item.x, item.y, item.width, item.height);
    } catch {
      // skip broken image
    }
  }

  // 4. Stickers
  for (const st of page.stickers) {
    if (!visibleLayerIds.has(st.layerId)) continue;
    const def = STICKER_CATALOG.find((s) => s.id === st.stickerId);
    if (!def) continue;
    try {
      const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(def.svg)}`;
      const img = await loadImage(svgUrl);
      ctx.drawImage(img, st.x, st.y, st.width, st.height);
    } catch {
      // skip
    }
  }

  // 5. Shapes
  for (const shape of page.shapes) {
    if (!visibleLayerIds.has(shape.layerId)) continue;
    drawShape(ctx, shape);
  }

  // 6. Highlighters first (behind regular ink)
  for (const stroke of page.strokes) {
    if (!visibleLayerIds.has(stroke.layerId)) continue;
    if (stroke.style === 'highlighter') drawStroke(ctx, stroke);
  }

  // 7. Pen / Pencil / Brush strokes
  for (const stroke of page.strokes) {
    if (!visibleLayerIds.has(stroke.layerId)) continue;
    if (stroke.style !== 'highlighter') drawStroke(ctx, stroke);
  }

  // 8. Text boxes
  for (const tb of page.textBoxes) {
    if (!visibleLayerIds.has(tb.layerId)) continue;
    drawTextBoxToCanvas(ctx, tb);
  }

  // 9. Sticky notes
  for (const sticky of page.stickyNotes) {
    if (!visibleLayerIds.has(sticky.layerId)) continue;
    drawStickyToCanvas(ctx, sticky);
  }

  // 10. Active recall tape strips
  for (const tape of page.tapeStrips) {
    if (!visibleLayerIds.has(tape.layerId)) continue;
    drawTapeToCanvas(ctx, tape);
  }

  return canvas;
}
