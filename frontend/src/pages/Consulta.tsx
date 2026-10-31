import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { get, post } from '../api';
import { Alert, Field, PageTitle, fmtFecha, fmtFechaHora, soles, useLoad } from '../ui';

export default function Consulta() {
  const [params] = useSearchParams();
  const pendientes = useLoad(async () => {
    const a: any[] = await get('/citas?estado=PROGRAMADA');
    const b: any[] = await get('/citas?estado=CONFIRMADA');
    return [...a, ...b].sort((x, y) => x.fechaHora.localeCompare(y.fechaHora));
  });
  const catalogo = useLoad(() => get('/catalogo-examenes'));
  const [idCita, setIdCita] = useState(params.get('cita') ?? '');
  const [f, setF] = useState({ motivo: '', diagnostico: '', tratamiento: '', observaciones: '' });
  const [examenes, setExamenes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const cita = pendientes.data?.find((c: any) => String(c.id) === idCita);
  const historia = useLoad(() => (cita ? get(`/historias/paciente/${cita.paciente.id}`) : Promise.resolve(null)), [cita?.paciente.id]);

  useEffect(() => { if (cita) setF((x) => ({ ...x, motivo: x.motivo || cita.motivo || '' })); }, [cita?.id]);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await post('/consultas', { idCita: Number(idCita), ...f, observaciones: f.observaciones || undefined, examenes });
      setResultado(r);
      setF({ motivo: '', diagnostico: '', tratamiento: '', observaciones: '' });
      setExamenes([]); setIdCita('');
      pendientes.reload();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageTitle>Registrar consulta</PageTitle>
      {resultado && (
        <Alert kind="ok">
          Consulta guardada. La cita pasó a ATENDIDA y se generó el pago pendiente <b>{soles(resultado.pago.monto)}</b> ({resultado.pago.concepto}).
        </Alert>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={guardar} className="card space-y-3 lg:col-span-2">
          {error && <Alert>{error}</Alert>}
          <Field label="Cita a atender">
            <select className="input" required value={idCita} onChange={(e) => { setIdCita(e.target.value); setResultado(null); }}>
              <option value="">Seleccione…</option>
              {pendientes.data?.map((c: any) => <option key={c.id} value={c.id}>#{c.id} · {fmtFechaHora(c.fechaHora)} · {c.paciente.nombre} {c.paciente.apellido}</option>)}
            </select>
          </Field>
          <Field label="Motivo de consulta"><input className="input" required minLength={3} value={f.motivo} onChange={set('motivo')} /></Field>
          <Field label="Diagnóstico"><textarea className="input" rows={3} required minLength={3} value={f.diagnostico} onChange={set('diagnostico')} /></Field>
          <Field label="Tratamiento e indicaciones"><textarea className="input" rows={3} required minLength={3} value={f.tratamiento} onChange={set('tratamiento')} /></Field>
          <Field label="Observaciones (opcional)"><textarea className="input" rows={2} value={f.observaciones} onChange={set('observaciones')} /></Field>
          <fieldset>
            <legend className="label">Exámenes de laboratorio (opcional)</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {catalogo.data?.map((x: any) => (
                <label key={x.tipoExamen} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={examenes.includes(x.tipoExamen)}
                    onChange={(e) => setExamenes(e.target.checked ? [...examenes, x.tipoExamen] : examenes.filter((t) => t !== x.tipoExamen))} />
                  {x.tipoExamen} <span className="text-slate-400">({soles(x.precio)})</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primary" disabled={!idCita || busy}>{busy ? 'Guardando…' : 'Guardar consulta'}</button>
        </form>

        <div className="card">
          <h2 className="mb-2 font-semibold">Paciente</h2>
          {!cita && <p className="text-sm text-slate-500">Seleccione una cita para ver los antecedentes.</p>}
          {cita && historia.data && (
            <div className="space-y-2 text-sm">
              <p className="font-medium">{cita.paciente.nombre} {cita.paciente.apellido}</p>
              <p className="text-slate-500">DNI {cita.paciente.dni} · {historia.data.historia.numeroHistoria}</p>
              <div><span className="label">Antecedentes</span>{historia.data.historia.antecedentes || <em className="text-slate-400">Sin registrar</em>}</div>
              <div>
                <span className="label">Últimas consultas</span>
                {historia.data.consultas.length === 0 && <em className="text-slate-400">Sin consultas previas</em>}
                <ul className="space-y-1">
                  {historia.data.consultas.slice(0, 3).map((c: any) => <li key={c.id}>{fmtFecha(c.createdAt)} — {c.diagnostico}</li>)}
                </ul>
              </div>
              <Link className="text-brand-600 hover:underline" to={`/historia?paciente=${cita.paciente.id}`}>Ver historia completa</Link>
            </div>
          )}
          {historia.error && <Alert>{historia.error}</Alert>}
        </div>
      </div>
    </>
  );
}
