import { FormEvent, useState } from 'react';
import { useAuth } from '../auth';
import { Alert, Field } from '../ui';

type Acceso = 'PERSONAL' | 'PACIENTE';

export default function Login() {
  const { login } = useAuth();
  const [acceso, setAcceso] = useState<Acceso>('PERSONAL');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const esPaciente = acceso === 'PACIENTE';

  const cambiar = (a: Acceso) => { setAcceso(a); setUsername(''); setPassword(''); setError(''); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await login(username.trim(), password, acceso); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const tab = (a: Acceso, texto: string) => (
    <button type="button" onClick={() => cambiar(a)}
      className={`flex-1 rounded-md px-3 py-2 text-sm font-medium ${acceso === a ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
      {texto}
    </button>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-brand-600 text-xl font-bold text-white">VS</div>
          <h1 className="text-xl font-semibold">Clínica Vida Salud</h1>
          <p className="text-sm text-slate-500">{esPaciente ? 'Acceso para pacientes' : 'Acceso para personal de la clínica'}</p>
        </div>
        <div className="flex gap-1 rounded-lg border bg-white p-1">
          {tab('PERSONAL', 'Personal')}
          {tab('PACIENTE', 'Paciente')}
        </div>
        {error && <Alert>{error}</Alert>}
        <Field label={esPaciente ? 'DNI' : 'Usuario'}>
          <input className="input" autoFocus key={acceso} value={username} onChange={(e) => setUsername(e.target.value)}
            maxLength={esPaciente ? 8 : undefined} inputMode={esPaciente ? 'numeric' : undefined}
            placeholder={esPaciente ? '8 dígitos' : 'usuario'} />
        </Field>
        <Field label="Contraseña"><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn-primary w-full" disabled={busy || !username || !password}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </div>
  );
}
