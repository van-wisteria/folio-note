import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  CanvasImageItem,
  CanvasPage,
  CanvasTextBox,
  OutlineItem,
  WorkspaceDoc,
} from '../types/workspace';
import { renderFullPageToCanvas } from './canvasRenderer';
import { createBlankPage } from './storage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '');
}

/**
 * Sanitizes HTML produced from external DOCX/HTML imports before rendering inside editor.
 */
export function sanitizeImportedHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const blockedTags = ['script', 'iframe', 'object', 'embed', 'style', 'link', 'meta', 'form'];
  for (const tag of blockedTags) {
    doc.querySelectorAll(tag).forEach((el) => el.remove());
  }
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

/**
 * Import a real PDF file using pdfjs-dist.
 * Renders each page to a crisp annotatable CanvasPage and extracts searchable text.
 */
export async function importPdfFile(
  file: File,
  folderId: string | null,
  onProgress?: (label: string) => void
): Promise<WorkspaceDoc> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const maxPages = Math.min(pdf.numPages, 40);
  const pages: CanvasPage[] = [];
  const outlines: OutlineItem[] = [];

  for (let i = 1; i <= maxPages; i++) {
    onProgress?.(`Merender halaman PDF ${i} dari ${maxPages}...`);
    const pdfPage = await pdf.getPage(i);
    const baseViewport = pdfPage.getViewport({ scale: 1 });
    // Normalize display width around 860px (portrait) or 1060px (landscape)
    const isLandscape = baseViewport.width > baseViewport.height;
    const targetDisplayWidth = isLandscape ? 1040 : 840;
    const displayScale = targetDisplayWidth / baseViewport.width;
    const displayHeight = Math.round(baseViewport.height * displayScale);

    // Render at ~1.75x pixel density for sharp zooming
    const renderScale = displayScale * 1.75;
    const renderViewport = pdfPage.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(renderViewport.width);
    canvas.height = Math.round(renderViewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await pdfPage.render({
      canvas,
      canvasContext: ctx,
      viewport: renderViewport,
    }).promise;

    const bgDataUrl = canvas.toDataURL('image/jpeg', 0.88);

    // Extract text for search
    let extractedText = '';
    try {
      const textContent = await pdfPage.getTextContent();
      extractedText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    } catch {
      extractedText = '';
    }

    const page = createBlankPage('blank', 'white', targetDisplayWidth, displayHeight);
    page.backgroundImage = bgDataUrl;
    page.extractedText = extractedText;
    pages.push(page);

    outlines.push({
      id: `out-pdf-${i}`,
      title: `Halaman ${i}`,
      pageIndex: i - 1,
    });
  }

  const now = Date.now();
  return {
    id: `doc-pdf-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: stripFileExtension(file.name),
    kind: 'pdf',
    folderId,
    pinned: false,
    isQuickNote: false,
    lockedPinHash: null,
    tags: ['pdf', 'impor'],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    coverColor: '#BE123C',
    coverPattern: 'stripe',
    sourceFileName: file.name,
    noteHtml: '',
    tasks: [],
    autoSortTasks: true,
    sections: [],
    serifFont: false,
    pages,
    outlines,
    activePageIndex: 0,
  };
}

/**
 * Import a real PPTX file using JSZip + XML parsing.
 * Converts each slide into a 16:9 editable slide canvas with real movable/editable TextBoxes and Images!
 */
export async function importPptxFile(
  file: File,
  folderId: string | null,
  onProgress?: (label: string) => void
): Promise<WorkspaceDoc> {
  const lower = file.name.toLowerCase();
  const arrayBuffer = await file.arrayBuffer();

  // Handle legacy binary .ppt gracefully
  if (lower.endsWith('.ppt') && !lower.endsWith('.pptx')) {
    const text = extractReadableTextFromBinary(arrayBuffer);
    const slidePage = createBlankPage('blank', 'white', 1080, 608);
    const layerId = slidePage.layers[0].id;
    slidePage.textBoxes.push({
      id: `tb-ppt-legacy-${Date.now()}`,
      layerId,
      x: 56,
      y: 52,
      width: 960,
      height: 500,
      text:
        text ||
        'File .ppt (format biner lama) berhasil dimuat. Untuk tata letak slide lengkap beserta gambar, simpan presentasi sebagai .pptx atau .pdf lalu impor kembali.',
      fontSize: 16,
      color: '#18181B',
      bold: false,
      align: 'left',
    });
    const now = Date.now();
    return {
      id: `doc-ppt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: stripFileExtension(file.name),
      kind: 'pptx',
      folderId,
      pinned: false,
      isQuickNote: false,
      lockedPinHash: null,
      tags: ['ppt', 'presentasi', 'impor'],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      coverColor: '#B45309',
      coverPattern: 'linen',
      sourceFileName: file.name,
      noteHtml: '',
      tasks: [],
      autoSortTasks: true,
      sections: [],
      serifFont: false,
      pages: [slidePage],
      outlines: [{ id: 'out-ppt-1', title: 'Slide 1', pageIndex: 0 }],
      activePageIndex: 0,
    };
  }

  const zip = await JSZip.loadAsync(arrayBuffer);
  const parser = new DOMParser();

  // Read slide dimensions in EMUs (default widescreen 16:9: 12192000 x 6858000 or 9144000 x 5143500)
  let slideCx = 12192000;
  let slideCy = 6858000;
  const presFile = zip.file('ppt/presentation.xml');
  if (presFile) {
    const presXml = await presFile.async('string');
    const presDoc = parser.parseFromString(presXml, 'application/xml');
    const sldSz = presDoc.getElementsByTagName('p:sldSz')[0] || presDoc.getElementsByTagName('sldSz')[0];
    if (sldSz) {
      const cx = parseInt(sldSz.getAttribute('cx') || '', 10);
      const cy = parseInt(sldSz.getAttribute('cy') || '', 10);
      if (cx > 0 && cy > 0) {
        slideCx = cx;
        slideCy = cy;
      }
    }
  }

  const canvasW = 1080;
  const canvasH = Math.round((slideCy / slideCx) * canvasW);

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  const pages: CanvasPage[] = [];
  const outlines: OutlineItem[] = [];

  for (let idx = 0; idx < slidePaths.length; idx++) {
    onProgress?.(`Memproses slide PPTX ${idx + 1} dari ${slidePaths.length}...`);
    const slidePath = slidePaths[idx];
    const slideNum = slidePath.match(/slide(\d+)\.xml/i)?.[1] || String(idx + 1);
    const slideXml = await zip.file(slidePath)!.async('string');
    const xmlDoc = parser.parseFromString(slideXml, 'application/xml');

    const page = createBlankPage('blank', 'white', canvasW, canvasH);
    const layerId = page.layers[0].id;

    // Load relationship map for embedded images
    const relMap = new Map<string, string>();
    const relsPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    const relsFile = zip.file(relsPath);
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      const relsDoc = parser.parseFromString(relsXml, 'application/xml');
      const relEls = relsDoc.getElementsByTagName('Relationship');
      for (let r = 0; r < relEls.length; r++) {
        const id = relEls[r].getAttribute('Id');
        const target = relEls[r].getAttribute('Target');
        if (id && target) {
          relMap.set(id, target);
        }
      }
    }

    // Extract images (<p:pic>)
    const pics = xmlDoc.getElementsByTagName('p:pic');
    for (let p = 0; p < pics.length; p++) {
      const pic = pics[p];
      const blip = pic.getElementsByTagName('a:blip')[0];
      const embedId = blip?.getAttribute('r:embed');
      if (!embedId) continue;
      const relTarget = relMap.get(embedId);
      if (!relTarget) continue;

      const normalizedMedia = relTarget.replace(/^\.\.\//, 'ppt/');
      const mediaFile = zip.file(normalizedMedia);
      if (!mediaFile) continue;

      const base64 = await mediaFile.async('base64');
      const ext = normalizedMedia.split('.').pop()?.toLowerCase() || 'png';
      const mime =
        ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'webp'
              ? 'image/webp'
              : ext === 'svg'
                ? 'image/svg+xml'
                : 'image/png';

      const off = pic.getElementsByTagName('a:off')[0];
      const extEl = pic.getElementsByTagName('a:ext')[0];
      const xEmu = parseInt(off?.getAttribute('x') || '0', 10);
      const yEmu = parseInt(off?.getAttribute('y') || '0', 10);
      const wEmu = parseInt(extEl?.getAttribute('cx') || String(slideCx * 0.35), 10);
      const hEmu = parseInt(extEl?.getAttribute('cy') || String(slideCy * 0.35), 10);

      const imgItem: CanvasImageItem = {
        id: `pptx-img-${idx}-${p}`,
        layerId,
        x: Math.max(0, Math.round((xEmu / slideCx) * canvasW)),
        y: Math.max(0, Math.round((yEmu / slideCy) * canvasH)),
        width: Math.max(60, Math.round((wEmu / slideCx) * canvasW)),
        height: Math.max(60, Math.round((hEmu / slideCy) * canvasH)),
        src: `data:${mime};base64,${base64}`,
        alt: `Slide ${idx + 1} visual`,
      };
      page.images.push(imgItem);
    }

    // Extract text shapes (<p:sp>)
    const shapes = xmlDoc.getElementsByTagName('p:sp');
    let fallbackY = 54;
    let firstTitle = '';
    const extractedLines: string[] = [];

    for (let s = 0; s < shapes.length; s++) {
      const sp = shapes[s];
      const txBody = sp.getElementsByTagName('p:txBody')[0];
      if (!txBody) continue;

      const paragraphs = txBody.getElementsByTagName('a:p');
      const paraTexts: string[] = [];
      let detectedSize = 0;
      let detectedBold = false;
      let detectedColor = '#18181B';

      for (let pi = 0; pi < paragraphs.length; pi++) {
        const pEl = paragraphs[pi];
        const runs = pEl.getElementsByTagName('a:r');
        let line = '';
        for (let ri = 0; ri < runs.length; ri++) {
          const rEl = runs[ri];
          const tEl = rEl.getElementsByTagName('a:t')[0];
          if (tEl?.textContent) {
            line += tEl.textContent;
          }
          const rPr = rEl.getElementsByTagName('a:rPr')[0];
          if (rPr) {
            const szAttr = parseInt(rPr.getAttribute('sz') || '0', 10);
            if (szAttr > detectedSize) detectedSize = szAttr;
            if (rPr.getAttribute('b') === '1') detectedBold = true;
            const srgb = rPr.getElementsByTagName('a:srgbClr')[0]?.getAttribute('val');
            if (srgb && /^[0-9A-Fa-f]{6}$/.test(srgb)) {
              // Avoid invisible white text on white slide backdrop
              if (srgb.toUpperCase() !== 'FFFFFF') {
                detectedColor = `#${srgb}`;
              }
            }
          }
        }
        if (line.trim()) {
          paraTexts.push(line.trim());
        }
      }

      const fullText = paraTexts.join('\n').trim();
      if (!fullText) continue;

      extractedLines.push(fullText);
      if (!firstTitle) {
        firstTitle = fullText.split('\n')[0].slice(0, 48);
      }

      const ph = sp.getElementsByTagName('p:ph')[0];
      const phType = ph?.getAttribute('type') || '';
      const isTitlePh = phType === 'title' || phType === 'ctrTitle';

      const off = sp.getElementsByTagName('a:off')[0];
      const extEl = sp.getElementsByTagName('a:ext')[0];
      const hasCoords = Boolean(off && extEl);

      const x = hasCoords
        ? Math.max(24, Math.min(canvasW - 140, Math.round((parseInt(off.getAttribute('x') || '0', 10) / slideCx) * canvasW)))
        : 64;
      const y = hasCoords
        ? Math.max(20, Math.min(canvasH - 60, Math.round((parseInt(off.getAttribute('y') || '0', 10) / slideCy) * canvasH)))
        : fallbackY;
      const w = hasCoords
        ? Math.max(160, Math.min(canvasW - x - 20, Math.round((parseInt(extEl.getAttribute('cx') || '0', 10) / slideCx) * canvasW)))
        : canvasW - 128;
      const h = hasCoords
        ? Math.max(44, Math.round((parseInt(extEl.getAttribute('cy') || '0', 10) / slideCy) * canvasH))
        : isTitlePh
          ? 74
          : Math.min(340, Math.max(70, paraTexts.length * 34 + 24));

      if (!hasCoords) {
        fallbackY += h + 18;
      }

      const fontSize = detectedSize
        ? Math.max(13, Math.min(38, Math.round((detectedSize / 100) * 0.95)))
        : isTitlePh
          ? 30
          : 17;

      const textBox: CanvasTextBox = {
        id: `pptx-tb-${idx}-${s}`,
        layerId,
        x,
        y,
        width: w,
        height: h,
        text: fullText,
        fontSize,
        color: detectedColor,
        bold: detectedBold || isTitlePh,
        align: phType === 'ctrTitle' ? 'center' : 'left',
      };
      page.textBoxes.push(textBox);
    }

    page.extractedText = extractedLines.join(' ');
    pages.push(page);
    outlines.push({
      id: `out-pptx-${idx + 1}`,
      title: firstTitle ? `Slide ${idx + 1}: ${firstTitle}` : `Slide ${idx + 1}`,
      pageIndex: idx,
    });
  }

  if (pages.length === 0) {
    pages.push(createBlankPage('blank', 'white', canvasW, canvasH));
  }

  const now = Date.now();
  return {
    id: `doc-pptx-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: stripFileExtension(file.name),
    kind: 'pptx',
    folderId,
    pinned: false,
    isQuickNote: false,
    lockedPinHash: null,
    tags: ['pptx', 'presentasi', 'impor'],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    coverColor: '#B45309',
    coverPattern: 'linen',
    sourceFileName: file.name,
    noteHtml: '',
    tasks: [],
    autoSortTasks: true,
    sections: [],
    serifFont: false,
    pages,
    outlines,
    activePageIndex: 0,
  };
}

function extractReadableTextFromBinary(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let asciiRuns: string[] = [];
  let current = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 24) {
        asciiRuns.push(current.trim());
      }
      current = '';
    }
  }
  if (current.trim().length >= 24) asciiRuns.push(current.trim());
  // Filter out common binary headers
  asciiRuns = asciiRuns.filter(
    (r) => !/Microsoft Word|Root Entry|WordDocument|Calibri|Times New Roman|Content_Types/i.test(r)
  );
  return asciiRuns.slice(0, 60).join('\n\n');
}

/**
 * Import DOCX, DOC, Markdown, or TXT into an editable Apple-Notes style document.
 */
export async function importWordOrTextFile(
  file: File,
  folderId: string | null,
  onProgress?: (label: string) => void
): Promise<WorkspaceDoc> {
  const lower = file.name.toLowerCase();
  let html = '';

  if (lower.endsWith('.docx')) {
    onProgress?.('Mengonversi dokumen DOCX ke editor...');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    html = sanitizeImportedHtml(result.value || '<p></p>');
  } else if (lower.endsWith('.doc')) {
    onProgress?.('Membaca dokumen DOC...');
    const text = await file.text();
    if (/<html|<body|<p/i.test(text)) {
      html = sanitizeImportedHtml(text);
    } else {
      const arrayBuffer = await file.arrayBuffer();
      const extracted = extractReadableTextFromBinary(arrayBuffer);
      html = extracted
        ? extracted
            .split(/\n{2,}/)
            .map((p) => `<p>${escapeHtml(p)}</p>`)
            .join('')
        : '<p>Dokumen .doc berhasil dibuka. Kamu bisa langsung mengetik atau mengedit isinya di sini.</p>';
    }
  } else {
    onProgress?.('Membaca file teks / Markdown...');
    const text = await file.text();
    html = markdownToBasicHtml(text);
  }

  const now = Date.now();
  return {
    id: `doc-word-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: stripFileExtension(file.name),
    kind: lower.endsWith('.docx') || lower.endsWith('.doc') ? 'docx' : 'note',
    folderId,
    pinned: false,
    isQuickNote: false,
    lockedPinHash: null,
    tags: lower.endsWith('.docx') || lower.endsWith('.doc') ? ['docx', 'impor'] : ['markdown'],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    coverColor: '#1D4ED8',
    coverPattern: 'minimal',
    sourceFileName: file.name,
    noteHtml: html,
    tasks: [],
    autoSortTasks: true,
    sections: [],
    serifFont: false,
    pages: [],
    outlines: [],
    activePageIndex: 0,
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function markdownToBasicHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('### ')) {
      out.push(`<h3>${escapeHtml(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      out.push(`<h2>${escapeHtml(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      out.push(`<h1>${escapeHtml(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('> ')) {
      out.push(`<blockquote>${escapeHtml(trimmed.slice(2))}</blockquote>`);
    } else if (/^[-*] /.test(trimmed)) {
      out.push(`<ul><li>${escapeHtml(trimmed.slice(2))}</li></ul>`);
    } else {
      const formatted = escapeHtml(trimmed)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`(.+?)`/g, '<code>$1</code>');
      out.push(`<p>${formatted}</p>`);
    }
  }
  return out.join('') || '<p></p>';
}

/**
 * Exports all pages of a Notebook / PDF / PPTX / Whiteboard into a real downloadable PDF using pdf-lib.
 */
export async function exportCanvasDocToPdf(doc: WorkspaceDoc): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  for (const page of doc.pages) {
    const renderedCanvas = await renderFullPageToCanvas(page, 1.5);
    const dataUrl = renderedCanvas.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.split(',')[1];
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const embeddedImg = await pdfDoc.embedJpg(bytes);
    const pdfPage = pdfDoc.addPage([page.width * 0.75, page.height * 0.75]);
    pdfPage.drawImage(embeddedImg, {
      x: 0,
      y: 0,
      width: page.width * 0.75,
      height: page.height * 0.75,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  triggerDownload(blob, `${safeFilename(doc.title)}.pdf`);
}

export async function exportSinglePageToPng(page: CanvasPage, title: string, pageNum: number): Promise<void> {
  const canvas = await renderFullPageToCanvas(page, 2);
  canvas.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, `${safeFilename(title)}-hal-${pageNum}.png`);
  }, 'image/png');
}

export function exportRichDocToMarkdown(doc: WorkspaceDoc): void {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(doc.noteHtml || '', 'text/html');
  const lines: string[] = [`# ${doc.title}`, ''];

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner: string = Array.from(el.childNodes).map(walk).join('');
    if (tag === 'h1') return `# ${inner}\n\n`;
    if (tag === 'h2') return `## ${inner}\n\n`;
    if (tag === 'h3') return `### ${inner}\n\n`;
    if (tag === 'p') return `${inner}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${inner}**`;
    if (tag === 'em' || tag === 'i') return `*${inner}*`;
    if (tag === 'code') return `\`${inner}\``;
    if (tag === 'blockquote') return `> ${inner}\n\n`;
    if (tag === 'li') return `- ${inner}\n`;
    if (tag === 'ul' || tag === 'ol') return `${inner}\n`;
    if (tag === 'hr') return `---\n\n`;
    if (tag === 'br') return `\n`;
    return inner;
  };

  lines.push(Array.from(parsed.body.childNodes).map(walk).join('').trim());

  if (doc.tasks.length > 0) {
    lines.push('', '## Checklist');
    for (const t of doc.tasks) {
      lines.push(`- [${t.checked ? 'x' : ' '}] ${t.text}`);
    }
  }

  if (doc.sections.length > 0) {
    for (const s of doc.sections) {
      lines.push('', `## ${s.heading}`, '', s.content);
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${safeFilename(doc.title)}.md`);
}

export function exportRichDocToWord(doc: WorkspaceDoc): void {
  const tasksHtml = doc.tasks.length
    ? `<h2>Checklist</h2><ul>${doc.tasks
        .map((t) => `<li>${t.checked ? '&#9745;' : '&#9744;'} ${escapeHtml(t.text)}</li>`)
        .join('')}</ul>`
    : '';
  const sectionsHtml = doc.sections
    .map(
      (s) =>
        `<h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.content).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const wordHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; line-height: 1.6; color: #18181B; max-width: 740px; margin: 32px auto; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; }
  th, td { border: 1px solid #D4D4D8; padding: 8px 10px; text-align: left; }
  th { background: #F4F4F5; }
  blockquote { border-left: 3px solid #D97706; padding-left: 12px; color: #52525B; }
</style></head>
<body>
  <h1>${escapeHtml(doc.title)}</h1>
  ${doc.noteHtml}
  ${tasksHtml}
  ${sectionsHtml}
</body></html>`;

  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
  triggerDownload(blob, `${safeFilename(doc.title)}.doc`);
}

export function printRichDocToPdf(doc: WorkspaceDoc): void {
  // Uses a hidden iframe (avoids window.open inside iframe sandboxes)
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const tasksHtml = doc.tasks.length
    ? `<h2>Checklist</h2><ul>${doc.tasks
        .map((t) => `<li>${t.checked ? '☑' : '☐'} ${escapeHtml(t.text)}</li>`)
        .join('')}</ul>`
    : '';
  const sectionsHtml = doc.sections
    .map(
      (s) =>
        `<h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.content).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const content = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title>
    <style>
      body { font-family: "DM Sans", -apple-system, sans-serif; color: #18181B; line-height: 1.65; padding: 32px; }
      h1 { font-size: 24px; margin-bottom: 16px; }
      table { width: 100%; border-collapse: collapse; margin: 14px 0; }
      th, td { border: 1px solid #D4D4D8; padding: 8px 10px; }
      th { background: #F4F4F5; }
      img { max-width: 100%; }
    </style></head><body>
    <h1>${escapeHtml(doc.title)}</h1>
    ${doc.noteHtml}
    ${tasksHtml}
    ${sectionsHtml}
    </body></html>`;

  const frameDoc = iframe.contentWindow?.document;
  if (frameDoc) {
    frameDoc.open();
    frameDoc.write(content);
    frameDoc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1200);
    }, 200);
  } else {
    iframe.remove();
  }
}

function safeFilename(name: string): string {
  return (name || 'dokumen-folionote')
    .replace(/[^a-zA-Z0-9\u00C0-\u024F _-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64) || 'dokumen-folionote';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
