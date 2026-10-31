import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api';
import { Alert, Badge, PageTitle, fmtHora, hoyLima, sumarDias, useLoad } from '../ui';

export default function MiAgenda() {
  const [fecha, setFecha] = useState(hoyLima());
  const citas = useLoad(() => get(`/citas?fecha=${fecha}`), [fecha]);
  return (
    <>
      <PageTitle actions={
        <>
          <button className="btn-secondary" onClick={() => setFecha(sumarDias(fecha, -1))}>←</button>
          <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <button className="btn-secondary" onClick={() => setFecha(sumarDias(fecha, 1))}>→</button>
        </>
      }>Mi agenda</PageTitle>
      {citas.error && <Alert>{citas.error}</Alert>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="bg-slate-50"><tr><th className="th">Hora</th><th className="th">Paciente</th><th className="th">Motivo</th><th className="th">Estado</th><th className="th" /></tr></thead>
          <tbody className="divide-y">
            {citas.data?.map((c: any) => (
              <tr key={c.id}>
                <td className="td font-medium">{fmtHora(c.fechaHora)}</td>
                <td className="td">{c.paciente.nombre} {c.paciente.apellido}<div className="text-xs text-slate-500">DNI {c.paciente.dni}</div></td>
                <td className="td">{c.motivo}</td>
                <td className="td"><Badge>{c.estado}</Badge></td>
                <td className="td space-x-3 text-right">
                  {['PROGRAMADA', 'CONFIRMADA'].includes(c.estado) && <Link className="btn-primary" to={`/consulta?cita=${c.id}`}>Atender</Link>}
                  <Link className="text-brand-600 hover:underline" to={`/historia?paciente=${c.paciente.id}`}>Historia</Link>
                </td>
              </tr>
            ))}
            {citas.data?.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>Sin citas para este día.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
