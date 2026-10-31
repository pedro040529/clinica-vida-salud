import { useState } from 'react';
import { get } from '../api';
import { Alert, PageTitle, fmtFechaHora, useLoad } from '../ui';

export default function Auditoria() {
  const [entidad, setEntidad] = useState('');
  const lista = useLoad(() => get(`/auditoria?limit=200${entidad ? `&entidad=${entidad}` : ''}`), [entidad]);
  return (
    <>
      <PageTitle>Auditoría</PageTitle>
      <select className="input mb-3 max-w-xs" value={entidad} onChange={(e) => setEntidad(e.target.value)}>
        <option value="">Todas las entidades</option>
        {['Usuario', 'Paciente', 'Cita', 'Consulta', 'HistoriaClinica', 'Examen', 'Pago'].map((x) => <option key={x}>{x}</option>)}
      </select>
      {lista.error && <Alert>{lista.error}</Alert>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="bg-slate-50"><tr><th className="th">Fecha</th><th className="th">Usuario</th><th className="th">Acción</th><th className="th">Entidad</th><th className="th">Detalle</th></tr></thead>
          <tbody className="divide-y">
            {lista.data?.map((a: any) => (
              <tr key={a.id}>
                <td className="td whitespace-nowrap">{fmtFechaHora(a.createdAt)}</td><td className="td">{a.usuario}</td><td className="td">{a.accion}</td>
                <td className="td">{a.entidad}{a.idEntidad ? ` #${a.idEntidad}` : ''}</td><td className="td text-slate-500">{a.detalle}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
