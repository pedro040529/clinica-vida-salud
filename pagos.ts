import { Router } from 'express';
import { z } from 'zod';
import { Cita, Medico, MEDIOS_PAGO, Paciente, Pago, Usuario } from '../models';
import { auth, requireRol } from '../middleware';
import { HttpError, audit, wrap } from '../utils';

export const router = Router();
router.use(auth, requireRol('ADMIN', 'CAJERO'));

const include = [
  { model: Paciente, as: 'paciente', attributes: ['id', 'dni', 'nombre', 'apellido'] },
  { model: Cita, as: 'cita', attributes: ['id', 'fechaHora'], include: [{ model: Medico, as: 'medico', attributes: ['id', 'especialidad'], include: [{ model: Usuario, as: 'usuario', attributes: ['nombre'] }] }] },
];

router.get('/', wrap(async (req, res) => {
  const where: any = {};
  if (req.query.estado) where.estado = String(req.query.estado);
  res.json(await Pago.findAll({ where, include, order: [['createdAt', 'DESC']], limit: 300 }));
}));

router.get('/:id', wrap(async (req, res) => {
  const p = await Pago.findByPk(req.params.id, { include });
  if (!p) throw new HttpError(404, 'Pago no encontrado');
  res.json(p);
}));

// RF-11 / RB-06: el pago siempre corresponde a una atención (idCita obligatorio en el modelo).
router.patch('/:id/pagar', requireRol('CAJERO'), wrap(async (req, res) => {
  const { medioPago } = z.object({ medioPago: z.enum(MEDIOS_PAGO) }).parse(req.body);
  const p = await Pago.findByPk(req.params.id);
  if (!p) throw new HttpError(404, 'Pago no encontrado');
  if (p.estado !== 'PENDIENTE') throw new HttpError(409, `El pago ya está ${p.estado.toLowerCase()}`);
  await p.update({ estado: 'PAGADO', medioPago, fechaPago: new Date() });
  await audit(req, 'REGISTRAR_PAGO', 'Pago', p.id, `${medioPago} S/ ${p.monto}`);
  res.json(await Pago.findByPk(p.id, { include }));
}));

router.patch('/:id/anular', wrap(async (req, res) => {
  const p = await Pago.findByPk(req.params.id);
  if (!p) throw new HttpError(404, 'Pago no encontrado');
  if (p.estado === 'ANULADO') throw new HttpError(409, 'El pago ya está anulado');
  await p.update({ estado: 'ANULADO' });
  await audit(req, 'ANULAR_PAGO', 'Pago', p.id);
  res.json(await Pago.findByPk(p.id, { include }));
}));
