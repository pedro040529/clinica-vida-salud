import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ReactNode } from 'react';
import { useAuth } from './auth';
import { Rol } from './api';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Pacientes from './pages/Pacientes';
import Agenda from './pages/Agenda';
import MiAgenda from './pages/MiAgenda';
import Consulta from './pages/Consulta';
import Historia from './pages/Historia';
import Pagos from './pages/Pagos';
import Reportes from './pages/Reportes';
import Usuarios from './pages/Usuarios';
import Auditoria from './pages/Auditoria';
import Perfil from './pages/Perfil';

interface Item { to: string; label: string; roles: Rol[]; el: ReactNode }

// Menú según permisos (RBAC): lo que no corresponde al rol no se muestra ni se puede abrir.
const ITEMS: Item[] = [
  { to: '/', label: 'Inicio', roles: ['ADMIN', 'RECEPCIONISTA', 'MEDICO', 'CAJERO', 'PACIENTE'], el: <Dashboard /> },
  { to: '/pacientes', label: 'Pacientes', roles: ['ADMIN', 'RECEPCIONISTA', 'MEDICO'], el: <Pacientes /> },
  { to: '/agenda', label: 'Agenda y citas', roles: ['ADMIN', 'RECEPCIONISTA', 'PACIENTE'], el: <Agenda /> },
  { to: '/mi-agenda', label: 'Mi agenda', roles: ['MEDICO'], el: <MiAgenda /> },
  { to: '/consulta', label: 'Consulta', roles: ['MEDICO'], el: <Consulta /> },
  { to: '/historia', label: 'Historia clínica', roles: ['MEDICO'], el: <Historia /> },
  { to: '/pagos', label: 'Pagos', roles: ['ADMIN', 'CAJERO'], el: <Pagos /> },
  { to: '/reportes', label: 'Reportes', roles: ['ADMIN'], el: <Reportes /> },
  { to: '/usuarios', label: 'Usuarios', roles: ['ADMIN'], el: <Usuarios /> },
  { to: '/auditoria', label: 'Auditoría', roles: ['ADMIN'], el: <Auditoria /> },
];

export default function App() {
  const { user, loading, logout } = useAuth();
  if (loading) return <div className="p-8 text-slate-500">Cargando…</div>;
  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  const items = ITEMS.filter((i) => i.roles.includes(user.rol));
  return (
    <div className="min-h-screen md:flex">
      <aside className="no-print bg-brand-900 text-white md:w-56 md:shrink-0">
        <div className="px-4 py-4 text-lg font-semibold">Clínica Vida Salud</div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:block md:space-y-1">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'}
              className={({ isActive }) => `block whitespace-nowrap rounded-md px-3 py-2 text-sm ${isActive ? 'bg-white/20 font-medium' : 'text-blue-100 hover:bg-white/10'}`}>
              {i.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="no-print flex items-center justify-end gap-3 border-b bg-white px-4 py-2 text-sm">
          <NavLink to="/perfil" className="text-slate-600 hover:underline">{user.nombre} · {user.rol.toLowerCase()}</NavLink>
          <button className="btn-secondary" onClick={logout}>Salir</button>
        </header>
        <main className="p-4 md:p-6">
          <Routes>
            {items.map((i) => <Route key={i.to} path={i.to} element={i.el} />)}
            <Route path="/perfil" element={<Perfil />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
