import React, { useEffect, useState } from 'react';
import { Clock, Pause, Play, RotateCcw } from 'lucide-react';

type TimerPreset = 'focus' | 'short' | 'long';

const PRESETS: Record<TimerPreset, { label: string; seconds: number }> = {
  focus: { label: 'Fokus 25m', seconds: 25 * 60 },
  short: { label: 'Istirahat 5m', seconds: 5 * 60 },
  long: { label: 'Jeda 15m', seconds: 15 * 60 },
};

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.72);
  } catch {
    // ignore audio block
  }
}

export const PomodoroTimer: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<TimerPreset>('focus');
  const [remaining, setRemaining] = useState(PRESETS.focus.seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');

  const selectPreset = (p: TimerPreset) => {
    setPreset(p);
    setRunning(false);
    setRemaining(PRESETS[p].seconds);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums whitespace-nowrap ${
          running
            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
        }`}
        title="Time Keeper / Pomodoro Belajar"
      >
        <Clock className="w-3.5 h-3.5" />
        <span className="font-mono">{mins}:{secs}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl p-4 z-50">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Time Keeper Belajar
            </span>
            <span className="text-[11px] text-zinc-500">{PRESETS[preset].label}</span>
          </div>

          <div className="text-center font-mono text-3xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums py-2">
            {mins}:{secs}
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 my-3">
            {(['focus', 'short', 'long'] as TimerPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => selectPreset(p)}
                className={`py-1 text-[11px] font-medium rounded-md transition-colors ${
                  preset === p
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {p === 'focus' ? '25m' : p === 'short' ? '5m' : '15m'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition-opacity"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'Jeda' : 'Mulai'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemaining(PRESETS[preset].seconds);
              }}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              title="Reset Timer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
