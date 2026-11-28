import { FormEvent, useState } from 'react';
import { post } from '../api';
import { useAuth } from '../auth';
import { Alert, Field, PageTitle } from '../ui';

export default function Perfil() {
  const { user } = useAuth();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    try { await post('/auth/cambiar-password', { actual, nueva }); setMsg({ kind: 'ok', text: 'Contraseña actualizada' }); setActual(''); setNueva(''); }
    catch (err: any) { setMsg({ kind: 'error', text: err.message }); }
  };
  return (
    <>
      <PageTitle>Mi perfil</PageTitle>
      <form onSubmit={enviar} className="card max-w-sm space-y-3">
        <p className="text-sm text-slate-600">{user!.nombre} · {user!.username} · {user!.rol}</p>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Field label="Contraseña actual"><input className="input" type="password" required value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
        <Field label="Nueva contraseña (mínimo 8)"><input className="input" type="password" required minLength={8} value={nueva} onChange={(e) => setNueva(e.target.value)} /></Field>
        <button className="btn-primary">Cambiar contraseña</button>
      </form>
    </>
  );
}
