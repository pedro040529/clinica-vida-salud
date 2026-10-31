import { FormEvent, useState } from 'react';
import { get, post, put } from '../api';
import { Alert, Field, Modal, PageTitle, useLoad } from '../ui';

const vacio = { dni: '', nombre: '', apellido: '', telefono: '', correo: '', fechaNacimiento: '', password: '' };

export default function Pacientes() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const lista = useLoad(() => get(`/pacientes?q=${encodeURIComponent(q)}&page=${page}&limit=10`), [q, page]);
  const [edit, setEdit] = useState<any | null>(null);
  const [form, setForm] = useState<any>(vacio);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const abrir = (p?: any) => {
    setError('');
    setForm(p ? { ...vacio, ...p, correo: p.correo ?? '', fechaNacimiento: p.fechaNacimiento ?? '' } : vacio);
    setEdit(p ?? {});
  };
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const { id, historia, createdAt, updatedAt, idUsuario, ...datos } = form;
      if (edit?.id) await put(`/pacientes/${edit.id}`, datos);
      else await post('/pacientes', datos);
      setOk(edit?.id ? 'Paciente actualizado' : 'Paciente registrado con su historia clínica');
      setEdit(null);
      lista.reload();
    } catch (err: any) { setError(err.message); }
  };

  const total = lista.data?.total ?? 0;
  return (
    <>
      <PageTitle actions={<button className="btn-primary" onClick={() => abrir()}>+ Nuevo paciente</button>}>Pacientes</PageTitle>
      {ok && <Alert kind="ok">{ok}</Alert>}
      {lista.error && <Alert>{lista.error}</Alert>}
      <input className="input mb-3 max-w-md" placeholder="Buscar por nombre o DNI" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50"><tr><th className="th">DNI</th><th className="th">Paciente</th><th className="th">Teléfono</th><th className="th">H. clínica</th><th className="th" /></tr></thead>
          <tbody className="divide-y">
            {lista.data?.data.map((p: any) => (
              <tr key={p.id}>
                <td className="td">{p.dni}</td><td className="td">{p.apellido}, {p.nombre}</td><td className="td">{p.telefono}</td>
                <td className="td">{p.historia?.numeroHistoria}</td>
                <td className="td text-right"><button className="text-brand-600 hover:underline" onClick={() => abrir(p)}>Editar</button></td>
              </tr>
            ))}
            {lista.data?.data.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>Sin resultados</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
        <span>{total} paciente(s)</span>
        <div className="flex gap-2">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
          <button className="btn-secondary" disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Siguiente</button>
        </div>
      </div>

      {edit && (
        <Modal title={edit.id ? 'Editar paciente' : 'Nuevo paciente'} onClose={() => setEdit(null)}>
          <form onSubmit={guardar} className="space-y-3">
            {error && <Alert>{error}</Alert>}
            <Field label="DNI"><input className="input" required maxLength={8} inputMode="numeric" value={form.dni} onChange={set('dni')} placeholder="8 dígitos" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nombres"><input className="input" required value={form.nombre} onChange={set('nombre')} /></Field>
              <Field label="Apellidos"><input className="input" required value={form.apellido} onChange={set('apellido')} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Teléfono"><input className="input" required maxLength={9} inputMode="numeric" value={form.telefono} onChange={set('telefono')} placeholder="9 dígitos" /></Field>
              <Field label="Fecha de nacimiento"><input className="input" type="date" value={form.fechaNacimiento} onChange={set('fechaNacimiento')} /></Field>
            </div>
            <Field label="Correo"><input className="input" type="email" value={form.correo} onChange={set('correo')} /></Field>
            {!edit.id && (
              <Field label="Contraseña de portal (opcional, usuario = DNI)">
                <input className="input" type="password" minLength={8} value={form.password} onChange={set('password')} placeholder="mínimo 8 caracteres" />
              </Field>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEdit(null)}>Cancelar</button>
              <button className="btn-primary">Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
