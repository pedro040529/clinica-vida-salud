import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config';
import { Usuario } from '../models';
import { auth } from '../middleware';
import { HttpError, audit, wrap } from '../utils';

export const router = Router();

const sign = (u: any) => ({
  accessToken: jwt.sign({ sub: u.id, rol: u.rol }, config.jwtSecret, { expiresIn: config.accessTtl as any }),
  refreshToken: jwt.sign({ sub: u.id }, config.jwtRefreshSecret, { expiresIn: config.refreshTtl as any }),
});

// Limitador simple de intentos fallidos por usuario+IP (protección básica contra fuerza bruta).
const fallos = new Map<string, { n: number; hasta: number }>();

router.post('/login', wrap(async (req, res) => {
  const { username, password } = z.object({ username: z.string().min(1), password: z.string().min(1) }).parse(req.body);
  const key = `${username}|${req.ip}`;
  const f = fallos.get(key);
  if (f && f.n >= 5 && f.hasta > Date.now()) throw new HttpError(429, 'Demasiados intentos. Intente en unos minutos');

  const u = await Usuario.findOne({ where: { username } });
  const ok = u && u.activo && (await bcrypt.compare(password, u.passwordHash));
  if (!ok) {
    fallos.set(key, { n: (f?.n ?? 0) + 1, hasta: Date.now() + 5 * 60_000 });
    throw new HttpError(401, 'Usuario o contraseña incorrectos');
  }
  fallos.delete(key);
  req.user = { id: u.id, username: u.username, nombre: u.nombre, rol: u.rol };
  await audit(req, 'LOGIN', 'Usuario', u.id);
  res.json({ ...sign(u), user: { id: u.id, username: u.username, nombre: u.nombre, rol: u.rol } });
}));

router.post('/refresh', wrap(async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
  let payload: any;
  try {
    payload = jwt.verify(refreshToken, config.jwtRefreshSecret);
  } catch {
    throw new HttpError(401, 'Sesión expirada');
  }
  const u = await Usuario.findByPk(payload.sub);
  if (!u || !u.activo) throw new HttpError(401, 'Usuario inactivo');
  res.json(sign(u));
}));

router.get('/me', auth, wrap(async (req, res) => {
  res.json({ user: req.user });
}));

router.post('/cambiar-password', auth, wrap(async (req, res) => {
  const { actual, nueva } = z.object({ actual: z.string(), nueva: z.string().min(8) }).parse(req.body);
  const u = await Usuario.findByPk(req.user!.id);
  if (!(await bcrypt.compare(actual, u.passwordHash))) throw new HttpError(400, 'La contraseña actual es incorrecta');
  await u.update({ passwordHash: await bcrypt.hash(nueva, 10) });
  await audit(req, 'CAMBIO_PASSWORD', 'Usuario', u.id);
  res.json({ ok: true });
}));
