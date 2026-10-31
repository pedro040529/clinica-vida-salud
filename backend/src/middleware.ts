import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import { UniqueConstraintError, ForeignKeyConstraintError } from 'sequelize';
import { config } from './config';
import { Medico, Paciente, Rol, Usuario } from './models';
import { HttpError } from './utils';

export interface AuthUser {
  id: number;
  username: string;
  nombre: string;
  rol: Rol;
  idMedico?: number;
  idPaciente?: number;
}

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

/** Autenticación JWT: valida el token y recarga el usuario (si se desactiva, pierde acceso de inmediato). */
export async function auth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'No autenticado');
    let payload: any;
    try {
      payload = jwt.verify(header.slice(7), config.jwtSecret);
    } catch {
      throw new HttpError(401, 'Sesión expirada o token inválido');
    }
    const u = await Usuario.findByPk(payload.sub);
    if (!u || !u.activo) throw new HttpError(401, 'Usuario inactivo o inexistente');
    const user: AuthUser = { id: u.id, username: u.username, nombre: u.nombre, rol: u.rol };
    if (u.rol === 'MEDICO') user.idMedico = (await Medico.findOne({ where: { idUsuario: u.id } }))?.id;
    if (u.rol === 'PACIENTE') user.idPaciente = (await Paciente.findOne({ where: { idUsuario: u.id } }))?.id;
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

/** Autorización RBAC. */
export const requireRol = (...roles: Rol[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.rol)) return next(new HttpError(403, 'No tiene permisos para esta operación'));
  next();
};

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Datos inválidos: ' + err.issues.map((i) => `${i.path.join('.')} (${i.message})`).join(', '),
      detalles: err.issues,
    });
  }
  if (err instanceof UniqueConstraintError) return res.status(409).json({ error: 'Ya existe un registro con esos datos (duplicado)' });
  if (err instanceof ForeignKeyConstraintError) return res.status(409).json({ error: 'No se puede completar: hay registros relacionados' });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
}
