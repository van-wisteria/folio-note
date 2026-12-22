import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface ImageEditorModalProps {
  src: string;
  title?: string;
  onSave: (result: { dataUrl: string; width: number; height: number }) => void;
  onClose: () => void;
}

interface CropRect {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  w: number; // 0..1 normalized
  h: number; // 0..1 normalized
}

type AspectPreset = 'free' | '1:1' | '4:3' | '16:9' | '3:4';

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  src,
  title = 'Edit Gambar',
  onSave,
  onClose,
}) => {
  const [tab, setTab] = useState<'crop' | 'adjust'>('crop');
  const [rotation, setRotation] = useState(0); // degrees: 0, 90, 180, 270
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [aspect, setAspect] = useState<AspectPreset>('free');
  const [saving, setSaving] = useState(false);

  // Loaded natural dimensions after rotation/flip are baked onto an intermediate canvas
  const sourceImgRef = useRef<HTMLImageElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [transformedUrl, setTransformedUrl] = useState<string>(src);
  const [transformedSize, setTransformedSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

  // Load image once
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      sourceImgRef.current = img;
      setTransformedSize({ w: img.naturalWidth || 800, h: img.naturalHeight || 600 });
    };
    img.src = src;
  }, [src]);

  // Re-render rotated & flipped base image so crop handles always match visual orientation
  useEffect(() => {
    const img = sourceImgRef.current;
    if (!img) return;
    const isSwapped = Math.abs(rotation) % 180 === 90;
    const nw = img.naturalWidth || 800;
    const nh = img.naturalHeight || 600;
    const cw = isSwapped ? nh : nw;
    const ch = isSwapped ? nw : nh;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, -nw / 2, -nh / 2, nw, nh);
    setTransformedUrl(c.toDataURL('image/png'));
    setTransformedSize({ w: cw, h: ch });
  }, [rotation, flipH, flipV]);

  const applyAspectPreset = (preset: AspectPreset) => {
    setAspect(preset);
    if (preset === 'free') return;
    const ratioMap: Record<Exclude<AspectPreset, 'free'>, number> = {
      '1:1': 1,
      '4:3': 4 / 3,
      '16:9': 16 / 9,
      '3:4': 3 / 4,
    };
    const targetRatio = ratioMap[preset];
    const imgRatio = transformedSize.w / transformedSize.h;
    let w = 0.9;
    let h = (w * imgRatio) / targetRatio;
    if (h > 0.9) {
      h = 0.9;
      w = (h * targetRatio) / imgRatio;
    }
    setCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };

  const startCropDrag = (
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se',
    e: React.PointerEvent
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const box = previewContainerRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const init = { ...crop };
    const minSize = 0.1;

    const onMove = (me: PointerEvent) => {
      const dx = (me.clientX - startX) / box.width;
      const dy = (me.clientY - startY) / box.height;
      setCrop(() => {
        if (mode === 'move') {
          const nx = Math.max(0, Math.min(1 - init.w, init.x + dx));
          const ny = Math.max(0, Math.min(1 - init.h, init.y + dy));
          return { ...init, x: nx, y: ny };
        }
        let x1 = init.x;
        let y1 = init.y;
        let x2 = init.x + init.w;
        let y2 = init.y + init.h;
        if (mode === 'nw' || mode === 'sw') x1 = Math.max(0, Math.min(x2 - minSize, init.x + dx));
        if (mode === 'ne' || mode === 'se') x2 = Math.min(1, Math.max(x1 + minSize, init.x + init.w + dx));
        if (mode === 'nw' || mode === 'ne') y1 = Math.max(0, Math.min(y2 - minSize, init.y + dy));
        if (mode === 'sw' || mode === 'se') y2 = Math.min(1, Math.max(y1 + minSize, init.y + init.h + dy));
        return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const resetAll = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
    setAspect('free');
  };

  const handleSave = () => {
    setSaving(true);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const sx = Math.round(crop.x * img.naturalWidth);
      const sy = Math.round(crop.y * img.naturalHeight);
      const sw = Math.max(16, Math.round(crop.w * img.naturalWidth));
      const sh = Math.max(16, Math.round(crop.h * img.naturalHeight));

      // Keep output crisp but reasonably sized for IndexedDB
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const dw = Math.max(16, Math.round(sw * scale));
      const dh = Math.max(16, Math.round(sh * scale));

      const out = document.createElement('canvas');
      out.width = dw;
      out.height = dh;
      const ctx = out.getContext('2d');
      if (ctx) {
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
      }
      onSave({ dataUrl: out.toDataURL('image/png'), width: dw, height: dh });
      setSaving(false);
    };
    img.onerror = () => setSaving(false);
    img.src = transformedUrl;
  };

  const filterCss = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-black/65 backdrop-blur-md p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] rounded-3xl glass-float flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b glass-divider shrink-0">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">{title}</h3>
            <div className="flex items-center p-0.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-xs">
              <button
                type="button"
                onClick={() => setTab('crop')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                  tab === 'crop'
                    ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Crop className="w-3.5 h-3.5" /> Crop & Putar
              </button>
              <button
                type="button"
                onClick={() => setTab('adjust')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                  tab === 'adjust'
                    ? 'bg-white/90 dark:bg-white/15 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> Warna
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Preview Stage */}
        <div className="flex-1 min-h-[260px] flex items-center justify-center p-5 sm:p-8 bg-black/[0.06] dark:bg-black/30 overflow-hidden select-none">
          <div
            ref={previewContainerRef}
            className="relative inline-block max-w-full max-h-[50vh] rounded-xl overflow-hidden shadow-2xl"
          >
            <img
              src={transformedUrl}
              alt={title}
              draggable={false}
              className="block max-w-full max-h-[50vh] w-auto h-auto object-contain pointer-events-none"
              style={{ filter: filterCss }}
            />

            {/* Interactive Crop Overlay */}
            {tab === 'crop' && (
              <>
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: 'rgba(10, 12, 18, 0.45)',
                    clipPath: `polygon(
                      0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%,
                      ${crop.x * 100}% ${crop.y * 100}%,
                      ${crop.x * 100}% ${(crop.y + crop.h) * 100}%,
                      ${(crop.x + crop.w) * 100}% ${(crop.y + crop.h) * 100}%,
                      ${(crop.x + crop.w) * 100}% ${crop.y * 100}%,
                      ${crop.x * 100}% ${crop.y * 100}%
                    )`,
                  }}
                />
                <div
                  onPointerDown={(e) => startCropDrag('move', e)}
                  className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.25)] cursor-move"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                  }}
                >
                  {/* Subtle Rule-of-thirds guides */}
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/35 pointer-events-none" />

                  {/* Corner Handles */}
                  {(
                    [
                      { k: 'nw', cls: '-top-2 -left-2 cursor-nwse-resize' },
                      { k: 'ne', cls: '-top-2 -right-2 cursor-nesw-resize' },
                      { k: 'sw', cls: '-bottom-2 -left-2 cursor-nesw-resize' },
                      { k: 'se', cls: '-bottom-2 -right-2 cursor-nwse-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.k}
                      onPointerDown={(e) => startCropDrag(h.k, e)}
                      className={`absolute w-4 h-4 rounded-full bg-amber-500 border-2 border-white shadow-md ${h.cls}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="px-5 py-4 border-t glass-divider space-y-4 shrink-0">
          {tab === 'crop' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Aspect Ratio Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'free', label: 'Bebas' },
                    { id: '1:1', label: '1:1' },
                    { id: '4:3', label: '4:3' },
                    { id: '16:9', label: '16:9' },
                    { id: '3:4', label: '3:4' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyAspectPreset(p.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      aspect === p.id
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35'
                        : 'glass-tile text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Rotate & Flip */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                  className="p-2 rounded-xl glass-tile text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  title="Putar Kiri 90°"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-2 rounded-xl glass-tile text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  title="Putar Kanan 90°"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${
                    flipH
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35'
                      : 'glass-tile text-zinc-700 dark:text-zinc-200'
                  }`}
                  title="Balik Horizontal"
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV((v) => !v)}
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${
                    flipV
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/35'
                      : 'glass-tile text-zinc-700 dark:text-zinc-200'
                  }`}
                  title="Balik Vertikal"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Quick Filter Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { label: 'Asli', b: 100, c: 100, s: 100 },
                  { label: 'Cerah', b: 118, c: 106, s: 108 },
                  { label: 'Tegas', b: 102, c: 128, s: 112 },
                  { label: 'Monokrom', b: 105, c: 118, s: 0 },
                  { label: 'Pudarkan', b: 108, c: 88, s: 78 },
                ].map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => {
                      setBrightness(pr.b);
                      setContrast(pr.c);
                      setSaturation(pr.s);
                    }}
                    className="px-2.5 py-1 rounded-xl glass-tile text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              {/* Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-300 tabular-nums">
                    <span>Kecerahan</span>
                    <span>{brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={160}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-amber-600"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-300 tabular-nums">
                    <span>Kontras</span>
                    <span>{contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={160}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-amber-600"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-300 tabular-nums">
                    <span>Saturasi</span>
                    <span>{saturation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-amber-600"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex items-center justify-between pt-2 border-t glass-divider">
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Reset
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Terapkan'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
