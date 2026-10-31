import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { get, patch, put } from '../api';
import { Alert, Badge, Field, PageTitle, fmtFecha, fmtFechaHora, useLoad } from '../ui';

export default function Historia() {
  const [params, setParams] = useSearchParams();
  const [dni, setDni] = useState('');
  const idPaciente = params.get('paciente');
  const [msg, setMsg] = useState('');
  const [antecedentes, setAntecedentes] = useState('');
  const [resultados, setResultados] = useState<Record<number, string>>({});
  const [buscarError, setBuscarError] = useState('');

  const hc = useLoad(() => (idPaciente ? get(`/historias/paciente/${idPaciente}`) : Promise.resolve(null)), [idPaciente]);
  useEffect(() => { if (hc.data) setAntecedentes(hc.data.historia.antecedentes ?? ''); }, [hc.data]);

  const buscar = async () => {
    setBuscarError('');
    try {
      const r = await get(`/pacientes?q=${dni}`);
      const p = r.data.find((x: any) => x.dni === dni) ?? (r.data.length === 1 ? r.data[0] : null);
      if (!p) return setBuscarError('Paciente no encontrado');
      setParams({ paciente: String(p.id) });
    } catch (e: any) { setBuscarError(e.message); }
  };

  const guardarAnt = async () => {
    await put(`/historias/paciente/${idPaciente}/antecedentes`, { antecedentes });
    setMsg('Antecedentes actualizados');
  };
  const guardarRes = async (id: number) => {
    await patch(`/examenes/${id}/resultado`, { resultado: resultados[id] });
    setMsg('Resultado registrado');
    hc.reload();
  };

  const d = hc.data;
  return (
    <>
      <PageTitle>Historia clínica</PageTitle>
      <div className="mb-4 flex max-w-md gap-2">
        <input className="input" placeholder="DNI o apellido del paciente" value={dni} onChange={(e) => setDni(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && buscar()} />
        <button className="btn-primary" onClick={buscar}>Buscar</button>
      </div>
      {buscarError && <Alert>{buscarError}</Alert>}
      {hc.error && <Alert>{hc.error}</Alert>}
      {msg && <Alert kind="ok">{msg}</Alert>}
      {d && (
        <div className="space-y-4">
          <div className="card">
            <h2 className="text-lg font-semibold">{d.paciente.nombre} {d.paciente.apellido}</h2>
            <p className="text-sm text-slate-500">DNI {d.paciente.dni} · {d.historia.numeroHistoria} · Tel. {d.paciente.telefono}{d.paciente.fechaNacimiento && ` · Nac. ${fmtFecha(d.paciente.fechaNacimiento + 'T12:00:00Z')}`}</p>
            <div className="mt-3">
              <Field label="Antecedentes">
                <textarea className="input" rows={3} value={antecedentes} onChange={(e) => setAntecedentes(e.target.value)} />
              </Field>
              <button className="btn-secondary mt-2" onClick={guardarAnt}>Guardar antecedentes</button>
            </div>
          </div>
          <h2 className="font-semibold">Consultas ({d.consultas.length})</h2>
          {d.consultas.length === 0 && <p className="text-sm text-slate-500">Aún no hay consultas registradas.</p>}
          {d.consultas.map((c: any) => (
            <div key={c.id} className="card text-sm">
              <div className="mb-1 flex justify-between text-slate-500"><span>{fmtFechaHora(c.createdAt)}</span><span>{c.medico.usuario.nombre} · {c.medico.especialidad}</span></div>
              <p><b>Motivo:</b> {c.motivo}</p>
              <p><b>Diagnóstico:</b> {c.diagnostico}</p>
              <p><b>Tratamiento:</b> {c.tratamiento}</p>
              {c.observaciones && <p><b>Observaciones:</b> {c.observaciones}</p>}
              {c.examenes.length > 0 && (
                <div className="mt-2 space-y-2 border-t pt-2">
                  {c.examenes.map((x: any) => (
                    <div key={x.id} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{x.tipoExamen}</span><Badge>{x.estado}</Badge>
                      {x.estado === 'COMPLETADO' ? <span className="text-slate-600">{x.resultado}</span> : (
                        <>
                          <input className="input max-w-xs" placeholder="Resultado del laboratorio" value={resultados[x.id] ?? ''} onChange={(e) => setResultados({ ...resultados, [x.id]: e.target.value })} />
                          <button className="btn-secondary" disabled={!(resultados[x.id] ?? '').trim()} onClick={() => guardarRes(x.id)}>Registrar</button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
