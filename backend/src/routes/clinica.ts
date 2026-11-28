import { Router } from 'express';
import { z } from 'zod';
import {
  CATALOGO_EXAMENES, Cita, Consulta, Examen, HistoriaClinica, Medico, Paciente, Pago, Usuario, sequelize,
} from '../models';
import { auth, requireRol } from '../middleware';
import { HttpError, audit, wrap } from '../utils';
import { pacienteAsignado } from './pacientes';

export const router = Router();
router.use(auth);

router.get('/catalogo-examenes', (_req, res) => { res.json(CATALOGO_EXAMENES); });

const consultaSchema = z.object({
  idCita: z.number().int(),
  motivo: z.string().trim().min(3).max(255),
  diagnostico: z.string().trim().min(3),
  tratamiento: z.string().trim().min(3),
  observaciones: z.string().trim().optional(),
  examenes: z.array(z.string()).default([]),
});

/**
 * CUS05 Registrar consulta. RB-05: solo el médico responsable de la cita registra el diagnóstico.
 * Al guardar: la cita pasa a ATENDIDA, se vincula a la historia clínica y se genera el pago pendiente (RN004).
 */
router.post('/consultas', requireRol('MEDICO'), wrap(async (req, res) => {
  const data = consultaSchema.parse(req.body);
  const result = await sequelize.transaction(async (t) => {
    const cita = await Cita.findByPk(data.idCita, { transaction: t, lock: t.LOCK.UPDATE });
    if (!cita) throw new HttpError(404, 'Cita no encontrada');
    if (cita.idMedico !== req.user!.idMedico) throw new HttpError(403, 'Solo el médico asignado puede registrar esta consulta');
    // RB-03: una cita cancelada (o ya atendida) no pasa a atendida
    if (!['PROGRAMADA', 'CONFIRMADA'].includes(cita.estado)) throw new HttpError(409, `No se puede atender una cita ${cita.estado.toLowerCase()}`);

    const historia = await HistoriaClinica.findOne({ where: { idPaciente: cita.idPaciente }, transaction: t });
    if (!historia) throw new HttpError(409, 'El paciente no tiene historia clínica');
    const medico = await Medico.findByPk(cita.idMedico, { transaction: t });

    const consulta = await Consulta.create({
      idCita: cita.id, idHistoria: historia.id, idMedico: medico.id,
      motivo: data.motivo, diagnostico: data.diagnostico, tratamiento: data.tratamiento, observaciones: data.observaciones || null,
    }, { transaction: t });

    let total = Number(medico.tarifa);
    const conceptos = [`Consulta ${medico.especialidad}`];
    for (const tipo of data.examenes) {
      const item = CATALOGO_EXAMENES.find((e) => e.tipoExamen === tipo);
      if (!item) throw new HttpError(400, `Examen no reconocido: ${tipo}`);
      await Examen.create({ idConsulta: consulta.id, tipoExamen: item.tipoExamen, precio: item.precio }, { transaction: t });
      total += item.precio;
      conceptos.push(item.tipoExamen);
    }

    await cita.update({ estado: 'ATENDIDA' }, { transaction: t });
    const pago = await Pago.create({
      idCita: cita.id, idConsulta: consulta.id, idPaciente: cita.idPaciente,
      concepto: conceptos.join(' + '), monto: total, estado: 'PENDIENTE',
    }, { transaction: t });
    await audit(req, 'REGISTRAR_CONSULTA', 'Consulta', consulta.id, `Cita ${cita.id}`, t);
    return { consulta, pago };
  });
  res.status(201).json(result);
}));

const historiaInclude = (idHistoria: number) => ({
  where: { idHistoria },
  order: [['createdAt', 'DESC']] as any,
  include: [
    { model: Examen, as: 'examenes' },
    { model: Medico, as: 'medico', attributes: ['id', 'especialidad'], include: [{ model: Usuario, as: 'usuario', attributes: ['nombre'] }] },
    { model: Cita, as: 'cita', attributes: ['id', 'fechaHora'] },
  ],
});

// RB-04 / RN007 / RF-10: la historia clínica solo es accesible para el personal médico autorizado.
router.get('/historias/paciente/:idPaciente', requireRol('MEDICO'), wrap(async (req, res) => {
  const paciente = await Paciente.findByPk(req.params.idPaciente);
  if (!paciente) throw new HttpError(404, 'Paciente no encontrado');
  if (!(await pacienteAsignado(req.user!.idMedico, paciente.id))) throw new HttpError(403, 'El paciente no está asignado a usted');
  const historia = await HistoriaClinica.findOne({ where: { idPaciente: paciente.id } });
  if (!historia) throw new HttpError(404, 'Historia clínica no encontrada');
  const consultas = await Consulta.findAll(historiaInclude(historia.id));
  await audit(req, 'CONSULTAR_HISTORIA', 'HistoriaClinica', historia.id, `Paciente ${paciente.id}`);
  res.json({ paciente, historia, consultas });
}));

router.put('/historias/paciente/:idPaciente/antecedentes', requireRol('MEDICO'), wrap(async (req, res) => {
  const { antecedentes } = z.object({ antecedentes: z.string().max(5000) }).parse(req.body);
  if (!(await pacienteAsignado(req.user!.idMedico, req.params.idPaciente))) throw new HttpError(403, 'El paciente no está asignado a usted');
  const historia = await HistoriaClinica.findOne({ where: { idPaciente: req.params.idPaciente } });
  if (!historia) throw new HttpError(404, 'Historia clínica no encontrada');
  await historia.update({ antecedentes });
  await audit(req, 'ACTUALIZAR_ANTECEDENTES', 'HistoriaClinica', historia.id);
  res.json(historia);
}));

// Exámenes: el médico registra el resultado devuelto por el laboratorio.
router.get('/examenes/pendientes', requireRol('MEDICO'), wrap(async (req, res) => {
  const examenes = await Examen.findAll({
    where: { estado: 'SOLICITADO' },
    include: [{
      model: Consulta, as: 'consulta', where: { idMedico: req.user!.idMedico }, required: true,
      include: [{ model: Cita, as: 'cita', include: [{ model: Paciente, as: 'paciente', attributes: ['nombre', 'apellido', 'dni'] }] }],
    }],
    order: [['createdAt', 'ASC']],
  });
  res.json(examenes);
}));

router.patch('/examenes/:id/resultado', requireRol('MEDICO'), wrap(async (req, res) => {
  const { resultado } = z.object({ resultado: z.string().trim().min(2) }).parse(req.body);
  const ex = await Examen.findByPk(req.params.id, { include: [{ model: Consulta, as: 'consulta' }] });
  if (!ex) throw new HttpError(404, 'Examen no encontrado');
  if (ex.consulta.idMedico !== req.user!.idMedico) throw new HttpError(403, 'El examen pertenece a otro médico');
  await ex.update({ resultado, estado: 'COMPLETADO' });
  await audit(req, 'REGISTRAR_RESULTADO', 'Examen', ex.id);
  res.json(ex);
}));
