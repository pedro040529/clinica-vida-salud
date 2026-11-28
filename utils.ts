import { NextFunction, Request, RequestHandler, Response } from 'express';
import { Auditoria } from './models';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const wrap = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res, next).catch(next); };

/** RF-13 / RB-07 / RB-08: bitácora de operaciones críticas (usuario, fecha, acción, entidad). */
export async function audit(req: Request, accion: string, entidad: string, idEntidad?: number | null, detalle?: string, t?: any) {
  await Auditoria.create({
    idUsuario: req.user?.id ?? null,
    usuario: req.user?.username ?? null,
    accion, entidad, idEntidad: idEntidad ?? null, detalle: detalle ?? null,
  }, { transaction: t });
}

// La clínica opera en hora de Lima (UTC-5, sin horario de verano).
const LIMA_MS = 5 * 3600 * 1000;
export const todayLima = () => new Date(Date.now() - LIMA_MS).toISOString().slice(0, 10);
export const limaDayRange = (fecha: string): [Date, Date] => [
  new Date(`${fecha}T00:00:00-05:00`),
  new Date(`${fecha}T23:59:59.999-05:00`),
];
export function limaParts(d: Date) {
  const l = new Date(d.getTime() - LIMA_MS);
  return { fecha: l.toISOString().slice(0, 10), h: l.getUTCHours(), m: l.getUTCMinutes() };
}
export const hhmmToMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
