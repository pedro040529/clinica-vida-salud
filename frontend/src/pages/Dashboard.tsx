import { Link } from 'react-router-dom';
import { get } from '../api';
import { useAuth } from '../auth';
import { Alert, Badge, PageTitle, fmtFechaHora, hoyLima, useLoad } from '../ui';

export default function Dashboard() {
  const { user } = useAuth();
  const stats = useLoad(() => get('/reportes/dashboard'));
  const puedeVerCitas = user!.rol !== 'CAJERO';
  const proximas = useLoad(async () => {
    if (!puedeVerCitas) return [];
    const hoy = hoyLima();
    const todas: any[] = await get('/citas?estado=PROGRAMADA');
    const conf: any[] = await get('/citas?estado=CONFIRMADA');
    return [...todas, ...conf].filter((c) => c.fechaHora >= new Date(hoy + 'T00:00:00-05:00').toISOString())
      .sort((a, b) => a.fechaHora.localeCompare(b.fechaHora)).slice(0, 6);
  });
  const s = stats.data;
  const tarjetas = [
    ['Citas de hoy', s?.citasHoy], ['Citas activas', s?.citasActivas],
    ...(user!.rol !== 'PACIENTE' ? [['Consultas registradas', s?.consultas]] : []),
    ...(['ADMIN', 'CAJERO'].includes(user!.rol) ? [['Pagos pendientes', s?.pagosPendientes]] : []),
  ];
  const acciones: Record<string, [string, string][]> = {
    RECEPCIONISTA: [['/pacientes', '+ Registrar paciente'], ['/agenda', '+ Programar cita']],
    ADMIN: [['/reportes', 'Ver reportes'], ['/usuarios', 'Gestionar usuarios']],
    MEDICO: [['/mi-agenda', 'Ver mi agenda'], ['/consulta', 'Registrar consulta'], ['/pacientes', 'Mis pacientes']],
    CAJERO: [['/pagos', 'Registrar pagos']],
    PACIENTE: [['/agenda', 'Solicitar o ver mis citas']],
  };

  return (
    <>
      <PageTitle>Panel principal</PageTitle>
      {stats.error && <Alert>{stats.error}</Alert>}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjetas.map(([t, v]) => (
          <div key={t as string} className="card"><div className="text-xs text-slate-500">{t}</div><div className="text-3xl font-semibold">{v ?? '–'}</div></div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {puedeVerCitas && (
          <div className="card lg:col-span-2">
            <h2 className="mb-2 font-semibold">Próximas citas</h2>
            {proximas.data?.length === 0 && <p className="text-sm text-slate-500">No hay citas próximas.</p>}
            <table className="w-full">
              <tbody className="divide-y">
                {proximas.data?.map((c: any) => (
                  <tr key={c.id}>
                    <td className="td whitespace-nowrap">{fmtFechaHora(c.fechaHora)}</td>
                    <td className="td">{c.paciente.nombre} {c.paciente.apellido}</td>
                    <td className="td text-slate-500">{c.medico.usuario.nombre}</td>
                    <td className="td"><Badge>{c.estado}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="card">
          <h2 className="mb-2 font-semibold">Accesos rápidos</h2>
          <div className="space-y-2">
            {(acciones[user!.rol] ?? []).map(([to, l]) => <Link key={to} to={to} className="btn-secondary w-full">{l}</Link>)}
          </div>
        </div>
      </div>
    </>
  );
}
