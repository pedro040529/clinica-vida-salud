import { FormEvent, useState } from 'react';
import { useAuth } from '../auth';
import { Alert, Field } from '../ui';

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await login(username.trim(), password); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-brand-600 text-xl font-bold text-white">VS</div>
          <h1 className="text-xl font-semibold">Clínica Vida Salud</h1>
          <p className="text-sm text-slate-500">Iniciar sesión</p>
        </div>
        {error && <Alert>{error}</Alert>}
        <Field label="Usuario"><input className="input" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="usuario o DNI" /></Field>
        <Field label="Contraseña"><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn-primary w-full" disabled={busy || !username || !password}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </div>
  );
}
