import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { get, patch, post } from '../api';
import { useAuth } from '../auth';
import { Alert, Badge, Field, Modal, PageTitle, fmtFechaHora, hoyLima, sumarDias, useLoad } from '../ui';
import SlotPicker from './SlotPicker';

export default function Agenda() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const esPaciente = user!.rol === 'PACIENTE';
  const medicos = useLoad(() => get('/medicos'));
  const [idMedico, setIdMedico] = useState<number | null>(null);
  const [fecha, setFecha] = useState(sumarDias(hoyLima(), 1));
  const [slot, setSlot] = useState('');
  const [motivo, setMotivo] = useState('');
  const [dni, setDni] = useState(params.get('dni') ?? '');
  const [paciente, setPaciente] = useState<any | null | undefined>(undefined);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [reprog, setReprog] = useState<any | null>(null);
  const [rFecha, setRFecha] = useState(hoyLima());
  const [rSlot, setRSlot] = useState('');

  const citas = useLoad(() => get(esPaciente ? '/citas' : `/citas?fecha=${fecha}${idMedico ? `&idMedico=${idMedico}` : ''}`), [fecha, idMedico]);

  useEffect(() => { if (!idMedico && medicos.data?.length) setIdMedico(medicos.data[0].id); }, [medicos.data, idMedico]);
  useEffect(() => { setSlot(''); }, [idMedico, fecha]);

  // RB-01: la cita requiere un paciente identificado (búsqueda por DNI)
  useEffect(() => {
    if (esPaciente) return;
    if (!/^\d{8}$/.test(dni)) { setPaciente(undefined); return; }
    get(`/pacientes?q=${dni}`).then((r) => setPaciente(r.data.find((p: any) => p.dni === dni) ?? null)).catch(() => setPaciente(null));
  }, [dni, esPaciente]);

  const run = async (fn: () => Promise<any>, okText: string) => {
    setMsg(null);
    try { await fn(); setMsg({ kind: 'ok', text: okText }); citas.reload(); } catch (e: any) { setMsg({ kind: 'error', text: e.message }); }
  };

  const programar = () => run(async () => {
    await post('/citas', { idPaciente: paciente?.id, idMedico, fechaHora: slot, motivo });
    setSlot(''); setMotivo(''); setDni('');
  }, 'Cita programada correctamente');

  const puedeProgramar = !!idMedico && !!slot && (esPaciente || !!paciente);

  return (
    <>
      <PageTitle>{esPaciente ? 'Mis citas' : 'Agenda y citas'}</PageTitle>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="mb-3 font-semibold">{esPaciente ? 'Solicitar cita' : 'Disponibilidad'}</h2>
          <Field label="Médico">
            <select className="input mb-3 max-w-sm" value={idMedico ?? ''} onChange={(e) => setIdMedico(Number(e.target.value))}>
              {medicos.data?.map((m: any) => <option key={m.id} value={m.id}>{m.usuario.nombre} — {m.especialidad}</option>)}
            </select>
          </Field>
          <SlotPicker idMedico={idMedico} fecha={fecha} onFecha={setFecha} value={slot} onChange={setSlot} />
        </div>

        <div className="card space-y-3">
          <h2 className="font-semibold">Programar cita</h2>
          {!esPaciente && (
            <>
          <Field label="DNI del paciente"><input className="input" maxLength={8} inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value)} placeholder="8 dígitos" /></Field>
          {paciente && <p className="rounded bg-emerald-50 px-2 py-1 text-sm text-emerald-800">{paciente.nombre} {paciente.apellido} · {paciente.historia?.numeroHistoria}</p>}
          {paciente === null && <p className="rounded bg-red-50 px-2 py-1 text-sm text-red-700">Paciente no registrado. Regístrelo primero en Pacientes.</p>}
            </>
          )}
          <p className="text-sm text-slate-600">Horario: <b>{slot ? fmtFechaHora(slot) : 'elija un bloque libre'}</b></p>
          <Field label="Motivo"><input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={255} /></Field>
          <button className="btn-primary w-full" disabled={!puedeProgramar} onClick={programar}>Programar</button>
        </div>
      </div>

      <div className="card mt-4 overflow-x-auto p-0">
        <div className="border-b px-4 py-2 font-semibold">{esPaciente ? 'Historial de citas' : `Citas del ${fecha}`}</div>
        <table className="w-full">
          <thead className="bg-slate-50"><tr><th className="th">Fecha y hora</th><th className="th">Paciente</th><th className="th">Médico</th><th className="th">Estado</th><th className="th" /></tr></thead>
          <tbody className="divide-y">
            {citas.data?.map((c: any) => {
              const activa = ['PROGRAMADA', 'CONFIRMADA'].includes(c.estado);
              return (
                <tr key={c.id}>
                  <td className="td whitespace-nowrap">{fmtFechaHora(c.fechaHora)}</td>
                  <td className="td">{c.paciente.nombre} {c.paciente.apellido}</td>
                  <td className="td">{c.medico.usuario.nombre}</td>
                  <td className="td"><Badge>{c.estado}</Badge></td>
                  <td className="td space-x-3 whitespace-nowrap text-right">
                    {!esPaciente && c.estado === 'PROGRAMADA' && <button className="text-emerald-700 hover:underline" onClick={() => run(() => patch(`/citas/${c.id}/confirmar`), 'Asistencia confirmada')}>Confirmar</button>}
                    {activa && <button className="text-brand-600 hover:underline" onClick={() => { setReprog(c); setRSlot(''); setRFecha(hoyLima()); }}>Reprogramar</button>}
                    {activa && <button className="text-red-600 hover:underline" onClick={() => confirm('¿Cancelar esta cita?') && run(() => patch(`/citas/${c.id}/cancelar`), 'Cita cancelada')}>Cancelar</button>}
                  </td>
                </tr>
              );
            })}
            {citas.data?.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No hay citas.</td></tr>}
          </tbody>
        </table>
      </div>

      {reprog && (
        <Modal title="Reprogramar cita" onClose={() => setReprog(null)}>
          <p className="mb-3 text-sm text-slate-600">{reprog.paciente.nombre} {reprog.paciente.apellido} con {reprog.medico.usuario.nombre}. Actual: {fmtFechaHora(reprog.fechaHora)}</p>
          <SlotPicker idMedico={reprog.idMedico} fecha={rFecha} onFecha={setRFecha} value={rSlot} onChange={setRSlot} />
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setReprog(null)}>Cerrar</button>
            <button className="btn-primary" disabled={!rSlot} onClick={() => run(async () => { await patch(`/citas/${reprog.id}/reprogramar`, { fechaHora: rSlot }); setReprog(null); }, 'Cita reprogramada')}>Reprogramar</button>
          </div>
        </Modal>
      )}
    </>
  );
}
