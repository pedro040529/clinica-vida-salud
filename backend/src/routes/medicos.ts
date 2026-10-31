import { Router } from 'express';
import { Op } from 'sequelize';
import { Cita, Medico, Usuario } from '../models';
import { auth } from '../middleware';
import { HttpError, hhmmToMin, limaDayRange, wrap } from '../utils';

export const router = Router();
router.use(auth);

export const SLOT_MIN = 30;

router.get('/', wrap(async (_req, res) => {
  const medicos = await Medico.findAll({
    include: [{ model: Usuario, as: 'usuario', attributes: ['nombre', 'activo'] }],
    order: [['id', 'ASC']],
  });
  res.json(medicos.filter((m: any) => m.usuario?.activo));
}));

/** RF-04: disponibilidad de un médico en un día (bloques de 30 minutos). */
router.get('/:id/disponibilidad', wrap(async (req, res) => {
  const fecha = String(req.query.fecha ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new HttpError(400, 'Parámetro fecha inválido (AAAA-MM-DD)');
  const m = await Medico.findByPk(req.params.id);
  if (!m) throw new HttpError(404, 'Médico no encontrado');

  const [desde, hasta] = limaDayRange(fecha);
  const ocupadas = await Cita.findAll({
    where: { idMedico: m.id, estado: { [Op.ne]: 'CANCELADA' }, fechaHora: { [Op.between]: [desde, hasta] } },
    attributes: ['fechaHora'],
  });
  const ocupadasSet = new Set(ocupadas.map((c: any) => new Date(c.fechaHora).getTime()));

  const slots = [];
  for (let min = hhmmToMin(m.horaInicio); min + SLOT_MIN <= hhmmToMin(m.horaFin); min += SLOT_MIN) {
    const hora = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    const fechaHora = new Date(`${fecha}T${hora}:00-05:00`);
    slots.push({
      hora,
      fechaHora: fechaHora.toISOString(),
      ocupado: ocupadasSet.has(fechaHora.getTime()),
      pasado: fechaHora.getTime() <= Date.now(),
    });
  }
  res.json({ idMedico: m.id, fecha, slots });
}));
