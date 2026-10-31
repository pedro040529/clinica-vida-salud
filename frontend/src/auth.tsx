import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { get, post, setOnUnauthorized, tokens, User } from './api';

interface Ctx {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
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

  const login = async (username: string, password: string) => {
    const d = await post('/auth/login', { username, password });
    tokens.set(d.accessToken, d.refreshToken);
    setUser(d.user);
  };

  return <AuthCtx.Provider value={{ user, loading, login, logout }}>{children}</AuthCtx.Provider>;
}
