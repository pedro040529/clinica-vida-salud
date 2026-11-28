import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { get, post, setOnUnauthorized, tokens, User } from './api';

interface Ctx {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string, acceso?: 'PERSONAL' | 'PACIENTE') => Promise<void>;
  logout: () => void;
}
const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = () => { tokens.clear(); setUser(null); };

  useEffect(() => {
    setOnUnauthorized(() => setUser(null));
    if (!tokens.access) { setLoading(false); return; }
    get('/auth/me').then((d) => setUser(d.user)).catch(() => tokens.clear()).finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string, acceso?: 'PERSONAL' | 'PACIENTE') => {
    const d = await post('/auth/login', { username, password });
    // Separación de accesos: el rol debe corresponder al módulo elegido en el login.
    if (acceso === 'PACIENTE' && d.user.rol !== 'PACIENTE') throw new Error('Este acceso es solo para pacientes. Use el acceso de Personal.');
    if (acceso === 'PERSONAL' && d.user.rol === 'PACIENTE') throw new Error('Este acceso es solo para personal. Use el acceso de Paciente.');
    tokens.set(d.accessToken, d.refreshToken);
    setUser(d.user);
  };

  return <AuthCtx.Provider value={{ user, loading, login, logout }}>{children}</AuthCtx.Provider>;
}
