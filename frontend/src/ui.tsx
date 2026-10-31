import { ReactNode, useCallback, useEffect, useState } from 'react';

export const TZ = 'America/Lima';
export const fmtFechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-PE', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-PE', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
export const fmtHora = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const soles = (n: number | string) => `S/ ${Number(n).toFixed(2)}`;
export const hoyLima = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
export const sumarDias = (fecha: string, d: number) => new Date(new Date(fecha + 'T00:00:00Z').getTime() + d * 86400e3).toISOString().slice(0, 10);

const BADGE: Record<string, string> = {
  PROGRAMADA: 'bg-blue-100 text-blue-800', CONFIRMADA: 'bg-emerald-100 text-emerald-800',
  ATENDIDA: 'bg-slate-200 text-slate-700', CANCELADA: 'bg-red-100 text-red-700',
  PENDIENTE: 'bg-amber-100 text-amber-800', PAGADO: 'bg-emerald-100 text-emerald-800', ANULADO: 'bg-red-100 text-red-700',
  SOLICITADO: 'bg-amber-100 text-amber-800', COMPLETADO: 'bg-emerald-100 text-emerald-800',
};
export const Badge = ({ children }: { children: string }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[children] ?? 'bg-slate-100 text-slate-700'}`}>{children}</span>
);

export const PageTitle = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
    <h1 className="text-2xl font-semibold text-slate-900">{children}</h1>
    <div className="no-print flex gap-2">{actions}</div>
  </div>
);

export const Alert = ({ kind = 'error', children }: { kind?: 'error' | 'ok'; children: ReactNode }) => (
  <div role="alert" className={`mb-3 rounded-md px-3 py-2 text-sm ${kind === 'error' ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'}`}>{children}</div>
);

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block"><span className="label">{label}</span>{children}</label>
);

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label={title} className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Carga de datos con estado de carga/error y recarga manual. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    setLoading(true);
    fn().then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, deps);
  useEffect(run, [run]);
  return { data, error, loading, reload: run, setData };
}

export function downloadCsv(nombre: string, filas: (string | number)[][]) {
  const csv = filas.map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}
