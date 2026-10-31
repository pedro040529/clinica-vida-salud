import { Router } from 'express';
import { Op } from 'sequelize';
import { z } from 'zod';
import { Cita, Medico, Paciente, Pago, Usuario } from '../models';
import { auth, requireRol } from '../middleware';
import { HttpError, audit, hhmmToMin, limaDayRange, limaParts, wrap } from '../utils';
import { SLOT_MIN } from './medicos';

export const router = Router();
router.use(auth);

const include = [
  { model: Paciente, as: 'paciente', attributes: ['id', 'dni', 'nombre', 'apellido', 'telefono'] },
  { model: Medico, as: 'medico', attributes: ['id', 'especialidad', 'cmp'], include: [{ model: Usuario, as: 'usuario', attributes: ['nombre'] }] },
  { model: Pago, as: 'pago', attributes: ['id', 'estado', 'monto'] },
];

async function validarHorario(idMedico: number, fechaHora: Date, ignorarCita?: number) {
  const medico = await Medico.findByPk(idMedico);
  if (!medico) throw new HttpError(404, 'Médico no encontrado');
  if (fechaHora.getTime() <= Date.now()) throw new HttpError(400, 'La fecha y hora debe ser futura');

  const { h, m } = limaParts(fechaHora);
  const min = h * 60 + m;
  if (min < hhmmToMin(medico.horaInicio) || min + SLOT_MIN > hhmmToMin(medico.horaFin) || m % SLOT_MIN !== 0) {
    throw new HttpError(400, `Horario fuera de la agenda del médico (${medico.horaInicio}–${medico.horaFin}, bloques de ${SLOT_MIN} min)`);
  }
  // RB-02 / RN006: sin cruce de horarios (el índice único parcial lo garantiza también a nivel de BD)
  const cruce = await Cita.findOne({
    where: { idMedico, fechaHora, estado: { [Op.ne]: 'CANCELADA' }, ...(ignorarCita ? { id: { [Op.ne]: ignorarCita } } : {}) },
  });
  if (cruce) throw new HttpError(409, 'El médico ya tiene una cita activa en ese horario');
}

async function cargarCitaAutorizada(req: any) {
  const cita = await Cita.findByPk(req.params.id);
  if (!cita) throw new HttpError(404, 'Cita no encontrada');
  if (req.user.rol === 'PACIENTE' && cita.idPaciente !== req.user.idPaciente) throw new HttpError(403, 'No puede operar citas de otro paciente');
  return cita;
}

router.get('/', wrap(async (req, res) => {
  const where: any = {};
  const { fecha, estado, idMedico, idPaciente } = req.query as Record<string, string>;
  if (fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new HttpError(400, 'Fecha inválida');
    where.fechaHora = { [Op.between]: limaDayRange(fecha) };
  }
  if (estado) where.estado = estado;
  if (idMedico) where.idMedico = Number(idMedico);
  if (idPaciente) where.idPaciente = Number(idPaciente);
  // Alcance por rol: el médico ve su agenda y el paciente sus citas.
  if (req.user!.rol === 'MEDICO') where.idMedico = req.user!.idMedico;
  if (req.user!.rol === 'PACIENTE') where.idPaciente = req.user!.idPaciente;
  if (req.user!.rol === 'CAJERO') throw new HttpError(403, 'No tiene permisos para esta operación');

  const citas = await Cita.findAll({ where, include, order: [['fechaHora', 'ASC']], limit: 500 });
  res.json(citas);
}));

const crear = z.object({
  idPaciente: z.number().int().optional(),
  idMedico: z.number().int(),
  fechaHora: z.string().datetime({ offset: true }),
  motivo: z.string().trim().max(255).optional(),
});

router.post('/', requireRol('ADMIN', 'RECEPCIONISTA', 'PACIENTE'), wrap(async (req, res) => {
  const data = crear.parse(req.body);
  const idPaciente = req.user!.rol === 'PACIENTE' ? req.user!.idPaciente : data.idPaciente;
  // RB-01: no registrar cita sin paciente identificado
  if (!idPaciente || !(await Paciente.findByPk(idPaciente))) throw new HttpError(400, 'Debe identificar a un paciente registrado');
  const fechaHora = new Date(data.fechaHora);
  await validarHorario(data.idMedico, fechaHora);

  const cita = await Cita.create({ idPaciente, idMedico: data.idMedico, fechaHora, motivo: data.motivo || null, estado: 'PROGRAMADA' });
  await audit(req, 'CREAR', 'Cita', cita.id, fechaHora.toISOString());
  res.status(201).json(await Cita.findByPk(cita.id, { include }));
}));

router.patch('/:id/reprogramar', requireRol('ADMIN', 'RECEPCIONISTA', 'PACIENTE'), wrap(async (req, res) => {
  const { fechaHora } = z.object({ fechaHora: z.string().datetime({ offset: true }) }).parse(req.body);
  const cita = await cargarCitaAutorizada(req);
  if (!['PROGRAMADA', 'CONFIRMADA'].includes(cita.estado)) throw new HttpError(409, `No se puede reprogramar una cita ${cita.estado.toLowerCase()}`);
  const nueva = new Date(fechaHora);
  await validarHorario(cita.idMedico, nueva, cita.id);
  await cita.update({ fechaHora: nueva, estado: 'PROGRAMADA' });
  await audit(req, 'REPROGRAMAR', 'Cita', cita.id, nueva.toISOString());
  res.json(await Cita.findByPk(cita.id, { include }));
}));

router.patch('/:id/cancelar', requireRol('ADMIN', 'RECEPCIONISTA', 'PACIENTE'), wrap(async (req, res) => {
  const cita = await cargarCitaAutorizada(req);
  if (!['PROGRAMADA', 'CONFIRMADA'].includes(cita.estado)) throw new HttpError(409, `No se puede cancelar una cita ${cita.estado.toLowerCase()}`);
  await cita.update({ estado: 'CANCELADA' });
  await audit(req, 'CANCELAR', 'Cita', cita.id);
  res.json(await Cita.findByPk(cita.id, { include }));
}));

// RF-07: confirmar asistencia. RB-03: una cita cancelada no puede avanzar a atendida.
router.patch('/:id/confirmar', requireRol('ADMIN', 'RECEPCIONISTA'), wrap(async (req, res) => {
  const cita = await cargarCitaAutorizada(req);
  if (cita.estado !== 'PROGRAMADA') throw new HttpError(409, `Solo se puede confirmar una cita programada (estado actual: ${cita.estado})`);
  await cita.update({ estado: 'CONFIRMADA' });
  await audit(req, 'CONFIRMAR', 'Cita', cita.id);
  res.json(await Cita.findByPk(cita.id, { include }));
}));
