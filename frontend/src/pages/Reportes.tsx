import { useState } from 'react';
import { get } from '../api';
import { Alert, PageTitle, downloadCsv, hoyLima, soles, useLoad } from '../ui';

export default function Reportes() {
  const [desde, setDesde] = useState(hoyLima().slice(0, 8) + '01');
  const [hasta, setHasta] = useState(hoyLima());
  const r = useLoad(() => get(`/reportes/resumen?desde=${desde}&hasta=${hasta}`), [desde, hasta]);
  const d = r.data;

  const exportar = () => {
    if (!d) return;
    downloadCsv(`reporte_${desde}_${hasta}.csv`, [
      ['Citas por estado'], ['Estado', 'Total'], ...d.citasPorEstado.map((x: any) => [x.estado, x.total]), [],
      ['Producción por médico'], ['Médico', 'Especialidad', 'Citas', 'Atendidas'], ...d.citasPorMedico.map((x: any) => [x.medico, x.especialidad, x.total, x.atendidas]), [],
      ['Ingresos por medio de pago'], ['Medio', 'Pagos', 'Total'], ...d.ingresosPorMedio.map((x: any) => [x.medioPago, x.cantidad, x.total]),
      ['Total ingresos', '', d.totalIngresos],
    ]);
  };

  return (
    <>
      <PageTitle actions={<><button className="btn-secondary" onClick={exportar}>Exportar CSV</button><button className="btn-secondary" onClick={() => window.print()}>Imprimir</button></>}>Reportes</PageTitle>
      <div className="no-print mb-4 flex flex-wrap gap-3">
        <label><span className="label">Desde</span><input type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label><span className="label">Hasta</span><input type="date" className="input" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      {r.error && <Alert>{r.error}</Alert>}
      {d && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card"><div className="text-xs text-slate-500">Ingresos cobrados</div><div className="text-3xl font-semibold">{soles(d.totalIngresos)}</div></div>
            <div className="card"><div className="text-xs text-slate-500">Pagos pendientes</div><div className="text-3xl font-semibold">{d.pagosPendientes.cantidad}</div><div className="text-sm text-slate-500">{soles(d.pagosPendientes.total)}</div></div>
            <div className="card"><div className="text-xs text-slate-500">Citas en el periodo</div><div className="text-3xl font-semibold">{d.citasPorEstado.reduce((s: number, x: any) => s + Number(x.total), 0)}</div></div>
          </div>
          <Tabla titulo="Citas por estado" cols={['Estado', 'Total']} filas={d.citasPorEstado.map((x: any) => [x.estado, x.total])} />
          <Tabla titulo="Producción por médico" cols={['Médico', 'Especialidad', 'Citas', 'Atendidas']} filas={d.citasPorMedico.map((x: any) => [x.medico, x.especialidad, x.total, x.atendidas])} />
          <Tabla titulo="Ingresos por medio de pago" cols={['Medio', 'Pagos', 'Total']} filas={d.ingresosPorMedio.map((x: any) => [x.medioPago, x.cantidad, soles(x.total)])} />
        </div>
      )}
    </>
  );
}

function Tabla({ titulo, cols, filas }: { titulo: string; cols: string[]; filas: (string | number)[][] }) {
  return (
    <div className="card overflow-x-auto p-0">
      <div className="border-b px-4 py-2 font-semibold">{titulo}</div>
      <table className="w-full">
        <thead className="bg-slate-50"><tr>{cols.map((c) => <th key={c} className="th">{c}</th>)}</tr></thead>
        <tbody className="divide-y">
          {filas.map((f, i) => <tr key={i}>{f.map((c, j) => <td key={j} className="td">{c}</td>)}</tr>)}
          {filas.length === 0 && <tr><td className="td text-slate-500" colSpan={cols.length}>Sin datos en el periodo.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
