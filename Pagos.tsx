import { useState } from 'react';
import { get, patch } from '../api';
import { useAuth } from '../auth';
import { Alert, Badge, PageTitle, fmtFechaHora, soles, useLoad } from '../ui';

const MEDIOS = ['EFECTIVO', 'TARJETA', 'YAPE', 'PLIN'];

export default function Pagos() {
  const { user } = useAuth();
  const [tab, setTab] = useState('PENDIENTE');
  const lista = useLoad(() => get(`/pagos${tab ? `?estado=${tab}` : ''}`), [tab]);
  const [sel, setSel] = useState<any | null>(null);
  const [medio, setMedio] = useState('EFECTIVO');
  const [error, setError] = useState('');
  const [comprobante, setComprobante] = useState<any | null>(null);

  const accion = async (fn: () => Promise<any>) => {
    setError('');
    try { const r = await fn(); setSel(null); lista.reload(); return r; } catch (e: any) { setError(e.message); }
  };
  const cobrar = async () => {
    const r = await accion(() => patch(`/pagos/${sel.id}/pagar`, { medioPago: medio }));
    if (r) setComprobante(r);
  };
  const cajero = user!.rol === 'CAJERO';

  return (
    <>
      <PageTitle>Pagos</PageTitle>
      <div className="no-print mb-3 flex gap-2">
        {[['PENDIENTE', 'Pendientes'], ['PAGADO', 'Pagados'], ['', 'Todos']].map(([v, l]) => (
          <button key={v} className={tab === v ? 'btn-primary' : 'btn-secondary'} onClick={() => { setTab(v); setSel(null); }}>{l}</button>
        ))}
      </div>
      {error && <Alert>{error}</Alert>}
      {lista.error && <Alert>{lista.error}</Alert>}

      {comprobante && (
        <div className="card mb-4 max-w-md border-emerald-300">
          <h2 className="mb-1 font-semibold">Comprobante de pago N.º {String(comprobante.id).padStart(6, '0')}</h2>
          <div className="space-y-0.5 text-sm">
            <p>Clínica Vida Salud</p>
            <p>Paciente: {comprobante.paciente.nombre} {comprobante.paciente.apellido} (DNI {comprobante.paciente.dni})</p>
            <p>Concepto: {comprobante.concepto}</p>
            <p>Medio: {comprobante.medioPago} · Fecha: {fmtFechaHora(comprobante.fechaPago)}</p>
            <p className="text-lg font-semibold">Total: {soles(comprobante.monto)}</p>
          </div>
          <div className="no-print mt-3 flex gap-2">
            <button className="btn-primary" onClick={() => window.print()}>Imprimir</button>
            <button className="btn-secondary" onClick={() => setComprobante(null)}>Cerrar</button>
          </div>
        </div>
      )}

      <div className="no-print grid gap-4 lg:grid-cols-3">
        <div className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="w-full">
            <thead className="bg-slate-50"><tr><th className="th">N.º</th><th className="th">Paciente</th><th className="th">Concepto</th><th className="th">Monto</th><th className="th">Estado</th></tr></thead>
            <tbody className="divide-y">
              {lista.data?.map((p: any) => (
                <tr key={p.id} onClick={() => { setSel(p); setError(''); }} className={`cursor-pointer hover:bg-slate-50 ${sel?.id === p.id ? 'bg-brand-50' : ''}`}>
                  <td className="td">#{p.id}</td><td className="td">{p.paciente.nombre} {p.paciente.apellido}</td>
                  <td className="td">{p.concepto}</td><td className="td whitespace-nowrap">{soles(p.monto)}</td><td className="td"><Badge>{p.estado}</Badge></td>
                </tr>
              ))}
              {lista.data?.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No hay pagos.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2 className="mb-2 font-semibold">Registrar pago</h2>
          {!sel && <p className="text-sm text-slate-500">Seleccione un pago de la lista.</p>}
          {sel && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">Pago #{sel.id} · {sel.concepto}</p>
              <p className="text-3xl font-semibold">{soles(sel.monto)}</p>
              <Badge>{sel.estado}</Badge>
              {sel.estado === 'PENDIENTE' && cajero && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {MEDIOS.map((m) => <button key={m} className={medio === m ? 'btn-primary' : 'btn-secondary'} onClick={() => setMedio(m)}>{m[0] + m.slice(1).toLowerCase()}</button>)}
                  </div>
                  <button className="btn-primary w-full" onClick={cobrar}>Confirmar pago</button>
                </>
              )}
              {sel.estado === 'PAGADO' && <button className="btn-secondary w-full" onClick={() => setComprobante(sel)}>Ver comprobante</button>}
              {sel.estado !== 'ANULADO' && <button className="btn-danger w-full" onClick={() => confirm('¿Anular este pago?') && accion(() => patch(`/pagos/${sel.id}/anular`))}>Anular</button>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
