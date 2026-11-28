import { FormEvent, useState } from 'react';
import { get, patch, post } from '../api';
import { useAuth } from '../auth';
import { Alert, Field, Modal, PageTitle, useLoad } from '../ui';

const vacio = { username: '', nombre: '', password: '', rol: 'RECEPCIONISTA', cmp: '', especialidad: '', tarifa: '80' };

export default function Usuarios() {
  const { user } = useAuth();
  const lista = useLoad(() => get('/usuarios'));
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>(vacio);
  const [error, setError] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const body: any = { username: f.username, nombre: f.nombre, password: f.password, rol: f.rol };
      if (f.rol === 'MEDICO') Object.assign(body, { cmp: f.cmp, especialidad: f.especialidad, tarifa: Number(f.tarifa) });
      await post('/usuarios', body);
      setOpen(false); setF(vacio); lista.reload();
    } catch (err: any) { setError(err.message); }
  };
  const toggle = async (u: any) => {
    try { await patch(`/usuarios/${u.id}`, { activo: !u.activo }); lista.reload(); } catch (e: any) { alert(e.message); }
  };
  const resetPass = async (u: any) => {
    const password = prompt(`Nueva contraseña para ${u.username} (mínimo 8 caracteres):`);
    if (!password) return;
    try { await patch(`/usuarios/${u.id}`, { password }); alert('Contraseña actualizada'); } catch (e: any) { alert(e.message); }
  };

  return (
    <>
      <PageTitle actions={<button className="btn-primary" onClick={() => { setOpen(true); setError(''); }}>+ Nuevo usuario</button>}>Usuarios</PageTitle>
      {lista.error && <Alert>{lista.error}</Alert>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="bg-slate-50"><tr><th className="th">Usuario</th><th className="th">Nombre</th><th className="th">Rol</th><th className="th">Estado</th><th className="th" /></tr></thead>
          <tbody className="divide-y">
            {lista.data?.map((u: any) => (
              <tr key={u.id}>
                <td className="td">{u.username}</td>
                <td className="td">{u.nombre}{u.medico && <div className="text-xs text-slate-500">{u.medico.especialidad} · {u.medico.cmp}</div>}</td>
                <td className="td">{u.rol}</td>
                <td className="td">{u.activo ? 'Activo' : <span className="text-red-600">Inactivo</span>}</td>
                <td className="td space-x-3 text-right">
                  <button className="text-brand-600 hover:underline" onClick={() => resetPass(u)}>Cambiar contraseña</button>
                  {u.id !== user!.id && <button className="text-red-600 hover:underline" onClick={() => toggle(u)}>{u.activo ? 'Desactivar' : 'Activar'}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <Modal title="Nuevo usuario" onClose={() => setOpen(false)}>
          <form onSubmit={crear} className="space-y-3">
            {error && <Alert>{error}</Alert>}
            <Field label="Usuario"><input className="input" required minLength={3} value={f.username} onChange={set('username')} /></Field>
            <Field label="Nombre completo"><input className="input" required minLength={3} value={f.nombre} onChange={set('nombre')} /></Field>
            <Field label="Contraseña"><input className="input" type="password" required minLength={8} value={f.password} onChange={set('password')} /></Field>
            <Field label="Rol">
              <select className="input" value={f.rol} onChange={set('rol')}>
                {['ADMIN', 'RECEPCIONISTA', 'MEDICO', 'CAJERO'].map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
            {f.rol === 'MEDICO' && (
              <div className="grid grid-cols-3 gap-3">
                <Field label="CMP"><input className="input" required value={f.cmp} onChange={set('cmp')} /></Field>
                <Field label="Especialidad"><input className="input" required value={f.especialidad} onChange={set('especialidad')} /></Field>
                <Field label="Tarifa (S/)"><input className="input" type="number" min="1" required value={f.tarifa} onChange={set('tarifa')} /></Field>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
              <button className="btn-primary">Crear</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
