import React, { useState } from 'react';
import { Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import { hashPin } from '../lib/storage';

interface PinLockModalProps {
  mode: 'set' | 'unlock' | 'remove';
  docTitle: string;
  expectedHash?: string | null;
  onSuccess: (newHash: string | null) => void;
  onClose: () => void;
}

export const PinLockModal: React.FC<PinLockModalProps> = ({
  mode,
  docTitle,
  expectedHash,
  onSuccess,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!/^\d{4}$/.test(pin)) {
      setError('Masukkan tepat 4 angka PIN.');
      return;
    }

    const hashed = await hashPin(pin);

    if (mode === 'set') {
      if (pin !== confirmPin) {
        setError('Konfirmasi PIN tidak cocok.');
        return;
      }
      onSuccess(hashed);
    } else if (mode === 'unlock') {
      if (hashed !== expectedHash) {
        setError('PIN salah. Coba lagi.');
        return;
      }
      onSuccess(hashed);
    } else if (mode === 'remove') {
      if (hashed !== expectedHash) {
        setError('PIN lama salah.');
        return;
      }
      onSuccess(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            {mode === 'remove' ? (
              <Unlock className="w-4 h-4 text-amber-600" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600" />
            )}
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {mode === 'set'
                ? 'Kunci Dokumen'
                : mode === 'unlock'
                  ? 'Buka Kunci Dokumen'
                  : 'Hapus Kunci PIN'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 truncate">
          {docTitle}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              {mode === 'set' ? 'Buat PIN 4 Digit' : 'Masukkan PIN 4 Digit'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              autoFocus
              placeholder="••••"
              className="w-full px-3 py-2.5 text-center tracking-[0.5em] font-mono text-lg rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          {mode === 'set' && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Ulangi PIN 4 Digit
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full px-3 py-2.5 text-center tracking-[0.5em] font-mono text-lg rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {mode === 'set' ? 'Simpan Kunci' : mode === 'unlock' ? 'Buka' : 'Hapus Kunci'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
