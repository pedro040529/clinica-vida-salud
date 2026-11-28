import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { z } from 'zod';
import { Cita, Consulta, HistoriaClinica, Medico, Paciente, Pago, Usuario, sequelize } from '../models';
import { auth, requireRol } from '../middleware';
import { HttpError, audit, wrap } from '../utils';

export const router = Router();
router.use(auth);

/** Un paciente está "asignado" a un médico si tiene o tuvo alguna cita con él. */
export async function pacienteAsignado(idMedico: number | undefined, idPaciente: number | string) {
  if (!idMedico) return false;
  return !!(await Cita.findOne({ where: { idMedico, idPaciente }, attributes: ['id'] }));
}

// RN005: validaciones de datos personales
const datos = z.object({
  dni: z.string().regex(/^\d{8}$/, 'debe tener 8 dígitos'),
  nombre: z.string().trim().min(2).max(80),
  apellido: z.string().trim().min(2).max(80),
  telefono: z.string().regex(/^\d{9}$/, 'debe tener 9 dígitos'),
  correo: z.string().email().optional().or(z.literal('')),
  fechaNacimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
});

const crear = datos.extend({ password: z.string().min(8).optional().or(z.literal('')) });

const clean = (o: any) => ({ ...o, correo: o.correo || null, fechaNacimiento: o.fechaNacimiento || null });
const LECTURA = requireRol('ADMIN', 'RECEPCIONISTA', 'MEDICO');
const ESCRITURA = requireRol('ADMIN', 'RECEPCIONISTA');

router.get('/', LECTURA, wrap(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Number(req.query.limit) || 10);
  const filtros: any[] = [];
  if (q) {
    filtros.push({ [Op.or]: [{ dni: { [Op.iLike]: `%${q}%` } }, { nombre: { [Op.iLike]: `%${q}%` } }, { apellido: { [Op.iLike]: `%${q}%` } }] });
  }
  // El médico solo consulta a los pacientes que tiene asignados.
  if (req.user!.rol === 'MEDICO') {
    const citas = await Cita.findAll({ where: { idMedico: req.user!.idMedico }, attributes: ['idPaciente'], group: ['idPaciente'], raw: true });
    filtros.push({ id: { [Op.in]: citas.map((c: any) => c.idPaciente) } });
  }
  const { rows, count } = await Paciente.findAndCountAll({
    where: { [Op.and]: filtros }, order: [['apellido', 'ASC'], ['nombre', 'ASC']], limit, offset: (page - 1) * limit,
    include: [{ model: HistoriaClinica, as: 'historia', attributes: ['id', 'numeroHistoria'] }],
  });
  res.json({ data: rows, total: count, page, limit });
}));

async function cargarPaciente(req: any) {
  const p = await Paciente.findByPk(req.params.id, { include: [{ model: HistoriaClinica, as: 'historia', attributes: ['id', 'numeroHistoria'] }] });
  if (!p) throw new HttpError(404, 'Paciente no encontrado');
  if (req.user.rol === 'MEDICO' && !(await pacienteAsignado(req.user.idMedico, p.id))) {
    throw new HttpError(403, 'El paciente no está asignado a usted');
  }
  return p;
}

router.get('/:id', LECTURA, wrap(async (req, res) => {
  res.json(await cargarPaciente(req));
}));

/** Historial de atenciones: citas del paciente con su médico y estado de pago. El diagnóstico solo se muestra a médicos (RB-04). */
router.get('/:id/historial', LECTURA, wrap(async (req, res) => {
  const p = await cargarPaciente(req);
  const esMedico = req.user!.rol === 'MEDICO';
  const atenciones = await Cita.findAll({
    where: { idPaciente: p.id },
    order: [['fechaHora', 'DESC']],
    include: [
      { model: Medico, as: 'medico', attributes: ['id', 'especialidad'], include: [{ model: Usuario, as: 'usuario', attributes: ['nombre'] }] },
      { model: Pago, as: 'pago', attributes: ['id', 'estado', 'monto'] },
      ...(esMedico ? [{ model: Consulta, as: 'consulta', attributes: ['id', 'motivo', 'diagnostico', 'tratamiento'] }] : []),
    ],
  });
  res.json({ paciente: p, atenciones });
}));

router.post('/', ESCRITURA, wrap(async (req, res) => {
  const { password, ...data } = crear.parse(req.body);
  if (await Paciente.findOne({ where: { dni: data.dni } })) throw new HttpError(409, 'Ya existe un paciente con ese DNI');

  const result = await sequelize.transaction(async (t) => {
    let idUsuario: number | null = null;
    if (password) {
      const u = await Usuario.create({
        username: data.dni, passwordHash: await bcrypt.hash(password, 10),
        nombre: `${data.nombre} ${data.apellido}`, rol: 'PACIENTE',
      }, { transaction: t });
      idUsuario = u.id;
    }
    const p = await Paciente.create({ ...clean(data), idUsuario }, { transaction: t });
    // RN001/RN003: al registrar al paciente se crea su historia clínica única.
    const h = await HistoriaClinica.create({
      idPaciente: p.id, numeroHistoria: `HC-${String(p.id).padStart(4, '0')}`,
    }, { transaction: t });
    await audit(req, 'CREAR', 'Paciente', p.id, `DNI ${p.dni}`, t);
    return { ...p.toJSON(), historia: { id: h.id, numeroHistoria: h.numeroHistoria } };
  });
  res.status(201).json(result);
}));

router.put('/:id', ESCRITURA, wrap(async (req, res) => {
  const data = datos.parse(req.body);
  const p = await Paciente.findByPk(req.params.id);
  if (!p) throw new HttpError(404, 'Paciente no encontrado');
  if (data.dni !== p.dni && (await Paciente.findOne({ where: { dni: data.dni } }))) throw new HttpError(409, 'Ya existe un paciente con ese DNI');
  await p.update(clean(data));
  await audit(req, 'ACTUALIZAR', 'Paciente', p.id);
  res.json(p);
}));
