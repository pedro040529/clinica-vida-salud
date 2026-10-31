import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Op, fn, col, literal } from 'sequelize';
import { z } from 'zod';
import { Auditoria, Cita, Consulta, Medico, Pago, ROLES, Usuario, sequelize } from '../models';
import { auth, requireRol } from '../middleware';
import { HttpError, audit, limaDayRange, todayLima, wrap } from '../utils';

export const router = Router();
router.use(auth);

// ---------- Dashboard (todos los roles, con alcance por rol) ----------
router.get('/reportes/dashboard', wrap(async (req, res) => {
  const [ini, fin] = limaDayRange(todayLima());
  const u = req.user!;
  const scope: any = u.rol === 'MEDICO' ? { idMedico: u.idMedico } : u.rol === 'PACIENTE' ? { idPaciente: u.idPaciente } : {};
  const activas = { estado: { [Op.in]: ['PROGRAMADA', 'CONFIRMADA'] } };

  const citasHoy = await Cita.count({ where: { ...scope, fechaHora: { [Op.between]: [ini, fin] }, estado: { [Op.ne]: 'CANCELADA' } } });
  const citasActivas = await Cita.count({ where: { ...scope, ...activas, fechaHora: { [Op.gte]: new Date() } } });
  const consultas = u.rol === 'PACIENTE' ? 0 : await Consulta.count(u.rol === 'MEDICO' ? { where: { idMedico: u.idMedico } } : {});
  const pagosPendientes = ['ADMIN', 'CAJERO'].includes(u.rol) ? await Pago.count({ where: { estado: 'PENDIENTE' } }) : 0;

  res.json({ citasHoy, citasActivas, consultas, pagosPendientes });
}));

// ---------- Reportes (RF-12, administrador) ----------
router.get('/reportes/resumen', requireRol('ADMIN'), wrap(async (req, res) => {
  const desde = String(req.query.desde ?? todayLima().slice(0, 8) + '01');
  const hasta = String(req.query.hasta ?? todayLima());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) throw new HttpError(400, 'Rango de fechas inválido');
  const rango = [limaDayRange(desde)[0], limaDayRange(hasta)[1]];

  const citasPorEstado = await Cita.findAll({
    attributes: ['estado', [fn('COUNT', col('id')), 'total']],
    where: { fechaHora: { [Op.between]: rango } }, group: ['estado'], raw: true,
  });
  const citasPorMedico = await sequelize.query(
    `SELECT u.nombre AS medico, m.especialidad, COUNT(c.id)::int AS total,
            COUNT(c.id) FILTER (WHERE c.estado = 'ATENDIDA')::int AS atendidas
       FROM citas c JOIN medicos m ON m.id = c."idMedico" JOIN usuarios u ON u.id = m."idUsuario"
      WHERE c."fechaHora" BETWEEN :d AND :h GROUP BY u.nombre, m.especialidad ORDER BY total DESC`,
    { replacements: { d: rango[0], h: rango[1] }, type: 'SELECT' as any },
  );
  const ingresosPorMedio = await Pago.findAll({
    attributes: ['medioPago', [fn('COUNT', col('id')), 'cantidad'], [fn('SUM', col('monto')), 'total']],
    where: { estado: 'PAGADO', fechaPago: { [Op.between]: rango } }, group: ['medioPago'], raw: true,
  });
  const [pend] = await Pago.findAll({
    attributes: [[fn('COUNT', col('id')), 'cantidad'], [fn('COALESCE', fn('SUM', col('monto')), 0), 'total']],
    where: { estado: 'PENDIENTE' }, raw: true,
  });
  const totalIngresos = (ingresosPorMedio as any[]).reduce((s, r) => s + Number(r.total), 0);

  res.json({ desde, hasta, citasPorEstado, citasPorMedico, ingresosPorMedio, totalIngresos, pagosPendientes: pend });
}));

// ---------- Usuarios (RF-14, administrador) ----------
const publico = (u: any) => ({ id: u.id, username: u.username, nombre: u.nombre, rol: u.rol, activo: u.activo, medico: u.medico ?? null });

router.get('/usuarios', requireRol('ADMIN'), wrap(async (_req, res) => {
  const us = await Usuario.findAll({ include: [{ model: Medico, as: 'medico' }], order: [['id', 'ASC']] });
  res.json(us.map(publico));
}));

const nuevoUsuario = z.object({
  username: z.string().trim().min(3).max(50),
  password: z.string().min(8, 'mínimo 8 caracteres'),
  nombre: z.string().trim().min(3).max(120),
  rol: z.enum(ROLES).refine((r) => r !== 'PACIENTE', 'Los pacientes se crean desde Pacientes'),
  cmp: z.string().trim().min(3).max(10).optional(),
  especialidad: z.string().trim().min(3).optional(),
  tarifa: z.number().positive().optional(),
  horaInicio: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  horaFin: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

router.post('/usuarios', requireRol('ADMIN'), wrap(async (req, res) => {
  const d = nuevoUsuario.parse(req.body);
  if (d.rol === 'MEDICO' && (!d.cmp || !d.especialidad)) throw new HttpError(400, 'Un médico requiere CMP y especialidad');
  const u = await sequelize.transaction(async (t) => {
    const usuario = await Usuario.create({
      username: d.username, passwordHash: await bcrypt.hash(d.password, 10), nombre: d.nombre, rol: d.rol,
    }, { transaction: t });
    if (d.rol === 'MEDICO') {
      await Medico.create({
        idUsuario: usuario.id, cmp: d.cmp, especialidad: d.especialidad, tarifa: d.tarifa ?? 80,
        horaInicio: d.horaInicio ?? '08:00', horaFin: d.horaFin ?? '17:00',
      }, { transaction: t });
    }
    await audit(req, 'CREAR', 'Usuario', usuario.id, `${d.username} (${d.rol})`, t);
    return usuario;
  });
  res.status(201).json(publico(u));
}));

router.patch('/usuarios/:id', requireRol('ADMIN'), wrap(async (req, res) => {
  const d = z.object({
    activo: z.boolean().optional(),
    password: z.string().min(8).optional(),
    nombre: z.string().trim().min(3).optional(),
  }).parse(req.body);
  const u = await Usuario.findByPk(req.params.id);
  if (!u) throw new HttpError(404, 'Usuario no encontrado');
  if (d.activo === false && u.id === req.user!.id) throw new HttpError(400, 'No puede desactivar su propia cuenta');
  const cambios: any = {};
  if (d.activo !== undefined) cambios.activo = d.activo;
  if (d.nombre) cambios.nombre = d.nombre;
  if (d.password) cambios.passwordHash = await bcrypt.hash(d.password, 10);
  await u.update(cambios);
  await audit(req, 'ACTUALIZAR', 'Usuario', u.id, Object.keys(cambios).join(', '));
  res.json(publico(u));
}));

// ---------- Auditoría (RF-13) ----------
router.get('/auditoria', requireRol('ADMIN'), wrap(async (req, res) => {
  const where: any = {};
  if (req.query.entidad) where.entidad = String(req.query.entidad);
  if (req.query.usuario) where.usuario = String(req.query.usuario);
  const limit = Math.min(500, Number(req.query.limit) || 100);
  res.json(await Auditoria.findAll({ where, order: [['id', 'DESC']], limit }));
}));
