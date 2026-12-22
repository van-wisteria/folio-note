import type { PaperTemplate, PaperTone } from '../types/workspace';

export interface CoverPreset {
  id: string;
  name: string;
  color: string;
  accent: string;
  pattern: 'minimal' | 'linen' | 'grid' | 'arch' | 'stripe';
}

export const COVER_PRESETS: CoverPreset[] = [
  { id: 'amber', name: 'Saffron Linen', color: '#D97706', accent: '#FEF3C7', pattern: 'linen' },
  { id: 'cobalt', name: 'Studio Cobalt', color: '#1D4ED8', accent: '#DBEAFE', pattern: 'grid' },
  { id: 'slate', name: 'Graphite Mono', color: '#27272A', accent: '#E4E4E7', pattern: 'minimal' },
  { id: 'sage', name: 'Botanical Sage', color: '#15803D', accent: '#DCFCE7', pattern: 'arch' },
  { id: 'terracotta', name: 'Editorial Clay', color: '#B45309', accent: '#FFEDD5', pattern: 'stripe' },
  { id: 'plum', name: 'Ink Plum', color: '#6D28D9', accent: '#EDE9FE', pattern: 'linen' },
  { id: 'teal', name: 'Nordic Teal', color: '#0F766E', accent: '#CCFBF1', pattern: 'grid' },
  { id: 'crimson', name: 'Cinnabar Folio', color: '#BE123C', accent: '#FFE4E6', pattern: 'stripe' },
];

export const FOLDER_COLORS = [
  '#D97706',
  '#2563EB',
  '#16A34A',
  '#DC2626',
  '#7C3AED',
  '#0D9488',
  '#52525B',
];

export const PAPER_TONES: Record<PaperTone, { bg: string; line: string; margin: string; text: string; label: string }> = {
  white: {
    bg: '#FFFFFF',
    line: 'rgba(148, 163, 184, 0.34)',
    margin: 'rgba(239, 68, 68, 0.32)',
    text: '#18181B',
    label: 'Putih Bersih',
  },
  cream: {
    bg: '#FAF6EC',
    line: 'rgba(161, 138, 102, 0.3)',
    margin: 'rgba(217, 119, 6, 0.32)',
    text: '#292524',
    label: 'Kertas Krem',
  },
  dark: {
    bg: '#1C1C20',
    line: 'rgba(161, 161, 170, 0.18)',
    margin: 'rgba(245, 158, 11, 0.3)',
    text: '#F4F4F5',
    label: 'Kertas Gelap',
  },
};

export const PAPER_TEMPLATE_LABELS: Record<PaperTemplate, string> = {
  blank: 'Polos (Blank)',
  ruled: 'Bergaris (Ruled)',
  grid: 'Kotak (Grid)',
  dotted: 'Titik (Dotted)',
  cornell: 'Cornell Notes',
  planner: 'Weekly Planner',
  checklist: 'Checklist',
};

export interface StickerDef {
  id: string;
  label: string;
  category: 'study' | 'callout' | 'diagram';
  svg: string;
}

export const STICKER_CATALOG: StickerDef[] = [
  {
    id: 'important-ribbon',
    label: 'Penting',
    category: 'callout',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 56"><rect x="4" y="6" width="172" height="44" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/><text x="90" y="34" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="16" fill="#92400E">PENTING</text></svg>`,
  },
  {
    id: 'exam-focus',
    label: 'Ujian',
    category: 'study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 56"><rect x="4" y="6" width="172" height="44" rx="10" fill="#FFE4E6" stroke="#E11D48" stroke-width="2.5"/><text x="90" y="34" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="15" fill="#9F1239">MATERI UJIAN</text></svg>`,
  },
  {
    id: 'formula-box',
    label: 'Rumus',
    category: 'study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 96"><rect x="4" y="14" width="212" height="78" rx="10" fill="#EFF6FF" stroke="#2563EB" stroke-width="2" stroke-dasharray="6 4"/><rect x="18" y="3" width="76" height="22" rx="6" fill="#2563EB"/><text x="56" y="18" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="11" fill="#FFFFFF">RUMUS</text></svg>`,
  },
  {
    id: 'key-takeaway',
    label: 'Ringkasan',
    category: 'study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 96"><rect x="4" y="14" width="212" height="78" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="2"/><rect x="18" y="3" width="98" height="22" rx="6" fill="#059669"/><text x="67" y="18" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="11" fill="#FFFFFF">RINGKASAN</text></svg>`,
  },
  {
    id: 'curved-arrow',
    label: 'Panah Lengkung',
    category: 'diagram',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 80"><path d="M12 64 Q 60 6, 122 28" fill="none" stroke="#D97706" stroke-width="4" stroke-linecap="round"/><path d="M108 16 L126 29 L106 39" fill="none" stroke="#D97706" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'check-badge',
    label: 'Selesai',
    category: 'callout',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="#DCFCE7" stroke="#16A34A" stroke-width="3"/><path d="M25 41 L35 51 L56 30" fill="none" stroke="#15803D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'star-stamp',
    label: 'Bintang',
    category: 'callout',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><polygon points="40,8 49,28 71,30 54,45 59,67 40,55 21,67 26,45 9,30 31,28" fill="#FEF08A" stroke="#CA8A04" stroke-width="3" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'process-node',
    label: 'Blok Diagram',
    category: 'diagram',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 72"><rect x="4" y="4" width="192" height="64" rx="14" fill="#F4F4F5" stroke="#3F3F46" stroke-width="2.5"/></svg>`,
  },
];

export function drawPaperTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: PaperTemplate,
  tone: PaperTone
) {
  const palette = PAPER_TONES[tone];
  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  if (template === 'blank') {
    ctx.restore();
    return;
  }

  ctx.strokeStyle = palette.line;
  ctx.fillStyle = palette.line;
  ctx.lineWidth = 1;

  if (template === 'ruled') {
    const startY = 88;
    const step = 34;
    ctx.beginPath();
    for (let y = startY; y < height - 40; y += step) {
      ctx.moveTo(40, y);
      ctx.lineTo(width - 40, y);
    }
    ctx.stroke();

    // Vertical left margin rule
    ctx.strokeStyle = palette.margin;
    ctx.beginPath();
    ctx.moveTo(96, 0);
    ctx.lineTo(96, height);
    ctx.stroke();
  } else if (template === 'grid') {
    const step = 28;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  } else if (template === 'dotted') {
    const step = 28;
    for (let x = step; x < width; x += step) {
      for (let y = step; y < height; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (template === 'cornell') {
    const headerY = 104;
    const cueX = Math.round(width * 0.28);
    const summaryY = height - 180;

    // Ruled lines inside main notes area
    const step = 32;
    ctx.beginPath();
    for (let y = headerY + step; y < summaryY - 12; y += step) {
      ctx.moveTo(cueX + 16, y);
      ctx.lineTo(width - 36, y);
    }
    for (let y = summaryY + step; y < height - 24; y += step) {
      ctx.moveTo(36, y);
      ctx.lineTo(width - 36, y);
    }
    ctx.stroke();

    // Structural dividers
    ctx.strokeStyle = palette.margin;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(36, headerY);
    ctx.lineTo(width - 36, headerY);
    ctx.moveTo(cueX, headerY);
    ctx.lineTo(cueX, summaryY);
    ctx.moveTo(36, summaryY);
    ctx.lineTo(width - 36, summaryY);
    ctx.stroke();

    // Quiet editorial section labels
    ctx.fillStyle = tone === 'dark' ? 'rgba(244,244,245,0.4)' : 'rgba(113,113,122,0.58)';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('TOPIK & TANGGAL', 36, 44);
    ctx.fillText('KATA KUNCI / PERTANYAAN', 36, headerY + 24);
    ctx.fillText('CATATAN UTAMA', cueX + 18, headerY + 24);
    ctx.fillText('RINGKASAN', 36, summaryY + 24);
  } else if (template === 'planner') {
    const days = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU / MINGGU'];
    const padX = 38;
    const startY = 96;
    const cols = 2;
    const rows = 3;
    const gap = 18;
    const cellW = (width - padX * 2 - gap) / cols;
    const cellH = (height - startY - 42 - gap * (rows - 1)) / rows;

    ctx.fillStyle = tone === 'dark' ? 'rgba(244,244,245,0.55)' : 'rgba(24,24,27,0.72)';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('RENCANA MINGGUAN', padX, 56);

    days.forEach((day, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = padX + c * (cellW + gap);
      const y = startY + r * (cellH + gap);

      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, cellW, cellH);

      ctx.fillStyle = tone === 'dark' ? 'rgba(245,158,11,0.14)' : 'rgba(217,119,6,0.08)';
      ctx.fillRect(x, y, cellW, 30);

      ctx.fillStyle = tone === 'dark' ? '#FCD34D' : '#92400E';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(day, x + 12, y + 19);

      // Subtle inner lines
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let ly = y + 58; ly < y + cellH - 12; ly += 28) {
        ctx.moveTo(x + 12, ly);
        ctx.lineTo(x + cellW - 12, ly);
      }
      ctx.stroke();
    });
  } else if (template === 'checklist') {
    const startY = 96;
    const step = 38;
    ctx.fillStyle = tone === 'dark' ? 'rgba(244,244,245,0.55)' : 'rgba(24,24,27,0.7)';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DAFTAR TUGAS & TARGET', 48, 56);

    for (let y = startY; y < height - 48; y += step) {
      ctx.strokeStyle = palette.margin;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(48, y - 14, 16, 16);

      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(76, y + 2);
      ctx.lineTo(width - 48, y + 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}
