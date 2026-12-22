export type DocKind = 'note' | 'notebook' | 'whiteboard' | 'pdf' | 'pptx' | 'docx';

export type PaperTemplate =
  | 'blank'
  | 'ruled'
  | 'grid'
  | 'dotted'
  | 'cornell'
  | 'planner'
  | 'checklist';

export type PaperTone = 'white' | 'cream' | 'dark';

export type PenStyle = 'fountain' | 'ballpoint' | 'brush' | 'pencil' | 'highlighter';

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle';

export type CanvasTool =
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'eraser'
  | 'shape'
  | 'lasso'
  | 'tape'
  | 'text'
  | 'sticky'
  | 'sticker'
  | 'laser'
  | 'pan';

export interface Folder {
  id: string;
  name: string;
  color: string;
  parentId: string | null;
  createdAt: number;
}

export interface SmartFolder {
  id: string;
  name: string;
  color: string;
  rules: {
    tags?: string[];
    kinds?: DocKind[];
    hasUncheckedTasks?: boolean;
    importedOnly?: boolean;
    pinnedOnly?: boolean;
  };
}

export interface InkPoint {
  x: number;
  y: number;
  p: number; // pressure 0..1
}

export interface CanvasLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export interface StrokeItem {
  id: string;
  layerId: string;
  style: PenStyle;
  color: string;
  size: number;
  opacity: number;
  points: InkPoint[];
  straightLine?: boolean;
}

export interface ShapeItem {
  id: string;
  layerId: string;
  kind: ShapeKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeColor: string;
  fillColor: string; // 'transparent' or hex
  strokeWidth: number;
}

export interface CanvasTextBox {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic?: boolean;
  align: 'left' | 'center' | 'right';
  bgColor?: string;
}

export interface StickyNoteItem {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: 'yellow' | 'mint' | 'sky' | 'rose';
}

export interface TapeStrip {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  pattern: 'stripes' | 'dots' | 'solid';
  revealed: boolean;
  label?: string;
}

export interface CanvasImageItem {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  src: string; // data URL
  alt?: string;
}

export interface StickerItem {
  id: string;
  layerId: string;
  stickerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasPage {
  id: string;
  width: number;
  height: number;
  template: PaperTemplate;
  tone: PaperTone;
  backgroundImage?: string; // Rendered PDF page or slide backdrop
  extractedText?: string; // Searchable text extracted from PDF/PPTX
  bookmarked: boolean;
  layers: CanvasLayer[];
  strokes: StrokeItem[];
  shapes: ShapeItem[];
  textBoxes: CanvasTextBox[];
  stickyNotes: StickyNoteItem[];
  tapeStrips: TapeStrip[];
  images: CanvasImageItem[];
  stickers: StickerItem[];
}

export interface OutlineItem {
  id: string;
  title: string;
  pageIndex: number;
}

export interface ChecklistTask {
  id: string;
  text: string;
  checked: boolean;
}

export interface CollapsibleSection {
  id: string;
  heading: string;
  content: string;
  collapsed: boolean;
}

export interface WorkspaceDoc {
  id: string;
  title: string;
  kind: DocKind;
  folderId: string | null;
  pinned: boolean;
  isQuickNote: boolean;
  lockedPinHash: string | null; // SHA-256 hex of 4-digit PIN
  tags: string[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null; // 30-day trash TTL
  coverColor: string;
  coverPattern: 'minimal' | 'linen' | 'grid' | 'arch' | 'stripe';
  coverImage?: string; // Custom uploaded book cover image (data URL)
  coverIcon?: string; // Optional decorative emoji/icon badge on cover
  themeAccent?: string; // Custom per-book accent color hex
  titleFont?: 'display' | 'serif' | 'handwriting' | 'mono';
  notePaperStyle?: 'plain' | 'lined' | 'dotted' | 'grid' | 'cream';
  sourceFileName?: string;
  // Apple Notes / DOCX rich fields
  noteHtml: string;
  tasks: ChecklistTask[];
  autoSortTasks: boolean;
  sections: CollapsibleSection[];
  serifFont: boolean;
  // Goodnotes / PDF / PPTX / Whiteboard canvas fields
  pages: CanvasPage[];
  outlines: OutlineItem[];
  activePageIndex: number;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  status: 'new' | 'learning' | 'mastered';
  lastReviewedAt?: number;
}

export interface StudyDeck {
  id: string;
  title: string;
  color: string;
  sourceDocId?: string;
  cards: Flashcard[];
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceState {
  docs: WorkspaceDoc[];
  folders: Folder[];
  smartFolders: SmartFolder[];
  decks: StudyDeck[];
}
