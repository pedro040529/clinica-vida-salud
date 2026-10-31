import { get } from '../api';
import { Alert, hoyLima, useLoad } from '../ui';

/** Selector de fecha + bloque horario libre de un médico (RF-04). Un horario ocupado no se puede elegir (RB-02). */
export default function SlotPicker({ idMedico, fecha, onFecha, value, onChange }: {
  idMedico: number | null; fecha: string; onFecha: (f: string) => void; value: string; onChange: (iso: string) => void;
}) {
  const disp = useLoad(() => (idMedico ? get(`/medicos/${idMedico}/disponibilidad?fecha=${fecha}`) : Promise.resolve(null)), [idMedico, fecha]);
  return (
    <div>
      <label className="block">
        <span className="label">Fecha</span>
        <input type="date" className="input max-w-[12rem]" min={hoyLima()} value={fecha} onChange={(e) => onFecha(e.target.value)} />
      </label>
      {disp.error && <Alert>{disp.error}</Alert>}
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {disp.data?.slots.map((s: any) => {
          const bloqueado = s.ocupado || s.pasado;
          const sel = value === s.fechaHora;
          return (
            <button key={s.hora} type="button" disabled={bloqueado} onClick={() => onChange(s.fechaHora)}
              className={`rounded-md border px-2 py-1.5 text-sm ${bloqueado ? 'cursor-not-allowed bg-slate-100 text-slate-400 line-through' : sel ? 'border-brand-600 bg-brand-600 text-white' : 'bg-white hover:border-brand-500'}`}>
              {s.hora}
            </button>
          );
        })}
      </div>
      {!idMedico && <p className="mt-2 text-sm text-slate-500">Seleccione un médico para ver su disponibilidad.</p>}
    </div>
  );
}
