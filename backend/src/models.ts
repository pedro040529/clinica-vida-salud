import { Sequelize, DataTypes, Op } from 'sequelize';
import { config } from './config';

// DB_SSL=true para bases gestionadas que exigen conexión cifrada (Neon, Supabase, etc.)
export const sequelize = new Sequelize(config.databaseUrl, {
  logging: false,
  dialectOptions: process.env.DB_SSL === 'true' ? { ssl: { require: true, rejectUnauthorized: false } } : {},
});

export const ROLES = ['ADMIN', 'RECEPCIONISTA', 'MEDICO', 'CAJERO', 'PACIENTE'] as const;
export type Rol = (typeof ROLES)[number];
export const ESTADOS_CITA = ['PROGRAMADA', 'CONFIRMADA', 'ATENDIDA', 'CANCELADA'] as const;
export const MEDIOS_PAGO = ['EFECTIVO', 'TARJETA', 'YAPE', 'PLIN'] as const;

export const Usuario: any = sequelize.define('Usuario', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  nombre: { type: DataTypes.STRING(120), allowNull: false },
  rol: { type: DataTypes.ENUM(...ROLES), allowNull: false },
  activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'usuarios' });

export const Paciente: any = sequelize.define('Paciente', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  dni: { type: DataTypes.STRING(8), allowNull: false, unique: true },
  nombre: { type: DataTypes.STRING(80), allowNull: false },
  apellido: { type: DataTypes.STRING(80), allowNull: false },
  telefono: { type: DataTypes.STRING(20), allowNull: false },
  correo: { type: DataTypes.STRING(120) },
  fechaNacimiento: { type: DataTypes.DATEONLY },
}, { tableName: 'pacientes' });

export const Medico: any = sequelize.define('Medico', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  cmp: { type: DataTypes.STRING(10), allowNull: false, unique: true },
  especialidad: { type: DataTypes.STRING(80), allowNull: false },
  horaInicio: { type: DataTypes.STRING(5), allowNull: false, defaultValue: '08:00' },
  horaFin: { type: DataTypes.STRING(5), allowNull: false, defaultValue: '17:00' },
  tarifa: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 80 },
}, { tableName: 'medicos' });

export const Cita: any = sequelize.define('Cita', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  fechaHora: { type: DataTypes.DATE, allowNull: false },
  estado: { type: DataTypes.ENUM(...ESTADOS_CITA), allowNull: false, defaultValue: 'PROGRAMADA' },
  motivo: { type: DataTypes.STRING(255) },
}, {
  tableName: 'citas',
  // RB-02 / RN006: un médico no puede tener dos citas activas en el mismo horario.
  indexes: [{
    unique: true,
    name: 'citas_medico_horario_activa',
    fields: ['idMedico', 'fechaHora'],
    where: { estado: { [Op.ne]: 'CANCELADA' } },
  }],
});

export const HistoriaClinica: any = sequelize.define('HistoriaClinica', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  numeroHistoria: { type: DataTypes.STRING(12), unique: true },
  antecedentes: { type: DataTypes.TEXT, defaultValue: '' },
}, { tableName: 'historias_clinicas' });

export const Consulta: any = sequelize.define('Consulta', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  motivo: { type: DataTypes.STRING(255), allowNull: false },
  diagnostico: { type: DataTypes.TEXT, allowNull: false },
  tratamiento: { type: DataTypes.TEXT, allowNull: false },
  observaciones: { type: DataTypes.TEXT },
}, { tableName: 'consultas' });

export const Examen: any = sequelize.define('Examen', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  tipoExamen: { type: DataTypes.STRING(80), allowNull: false },
  precio: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  resultado: { type: DataTypes.TEXT },
  estado: { type: DataTypes.ENUM('SOLICITADO', 'COMPLETADO'), allowNull: false, defaultValue: 'SOLICITADO' },
}, { tableName: 'examenes' });

export const Pago: any = sequelize.define('Pago', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  concepto: { type: DataTypes.STRING(255), allowNull: false },
  monto: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  fechaPago: { type: DataTypes.DATE },
  medioPago: { type: DataTypes.ENUM(...MEDIOS_PAGO) },
  estado: { type: DataTypes.ENUM('PENDIENTE', 'PAGADO', 'ANULADO'), allowNull: false, defaultValue: 'PENDIENTE' },
}, { tableName: 'pagos' });

export const Auditoria: any = sequelize.define('Auditoria', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  idUsuario: { type: DataTypes.INTEGER },
  usuario: { type: DataTypes.STRING(50) },
  accion: { type: DataTypes.STRING(60), allowNull: false },
  entidad: { type: DataTypes.STRING(60), allowNull: false },
  idEntidad: { type: DataTypes.INTEGER },
  detalle: { type: DataTypes.TEXT },
}, { tableName: 'auditoria', updatedAt: false });

const restrict = { onDelete: 'RESTRICT', onUpdate: 'CASCADE' } as const;

Usuario.hasOne(Medico, { foreignKey: { name: 'idUsuario', allowNull: false }, as: 'medico', ...restrict });
Medico.belongsTo(Usuario, { foreignKey: 'idUsuario', as: 'usuario' });
// Acceso opcional del paciente: cuenta de usuario (usuario = DNI) vinculada a su registro.
Usuario.hasOne(Paciente, { foreignKey: { name: 'idUsuario', allowNull: true }, as: 'paciente', onDelete: 'SET NULL' });
Paciente.belongsTo(Usuario, { foreignKey: 'idUsuario', as: 'usuario' });

Paciente.hasMany(Cita, { foreignKey: { name: 'idPaciente', allowNull: false }, as: 'citas', ...restrict });
Cita.belongsTo(Paciente, { foreignKey: 'idPaciente', as: 'paciente' });
Medico.hasMany(Cita, { foreignKey: { name: 'idMedico', allowNull: false }, as: 'citas', ...restrict });
Cita.belongsTo(Medico, { foreignKey: 'idMedico', as: 'medico' });

// RN003: historia clínica única por paciente
Paciente.hasOne(HistoriaClinica, { foreignKey: { name: 'idPaciente', allowNull: false, unique: true }, as: 'historia', ...restrict });
HistoriaClinica.belongsTo(Paciente, { foreignKey: 'idPaciente', as: 'paciente' });

Cita.hasOne(Consulta, { foreignKey: { name: 'idCita', allowNull: false, unique: true }, as: 'consulta', ...restrict });
Consulta.belongsTo(Cita, { foreignKey: 'idCita', as: 'cita' });
HistoriaClinica.hasMany(Consulta, { foreignKey: { name: 'idHistoria', allowNull: false }, as: 'consultas', ...restrict });
Consulta.belongsTo(HistoriaClinica, { foreignKey: 'idHistoria', as: 'historia' });
Medico.hasMany(Consulta, { foreignKey: { name: 'idMedico', allowNull: false }, as: 'consultas', ...restrict });
Consulta.belongsTo(Medico, { foreignKey: 'idMedico', as: 'medico' });

Consulta.hasMany(Examen, { foreignKey: { name: 'idConsulta', allowNull: false }, as: 'examenes', ...restrict });
Examen.belongsTo(Consulta, { foreignKey: 'idConsulta', as: 'consulta' });

// RB-06 / RN008: todo pago asociado a una atención válida
Cita.hasOne(Pago, { foreignKey: { name: 'idCita', allowNull: false, unique: true }, as: 'pago', ...restrict });
Pago.belongsTo(Cita, { foreignKey: 'idCita', as: 'cita' });
Paciente.hasMany(Pago, { foreignKey: { name: 'idPaciente', allowNull: false }, as: 'pagos', ...restrict });
Pago.belongsTo(Paciente, { foreignKey: 'idPaciente', as: 'paciente' });
Consulta.hasOne(Pago, { foreignKey: { name: 'idConsulta', allowNull: true, unique: true }, as: 'pago', ...restrict });
Pago.belongsTo(Consulta, { foreignKey: 'idConsulta', as: 'consulta' });

export const CATALOGO_EXAMENES = [
  { tipoExamen: 'Hemograma completo', precio: 30 },
  { tipoExamen: 'Glucosa en ayunas', precio: 15 },
  { tipoExamen: 'Perfil lipídico', precio: 45 },
  { tipoExamen: 'Examen de orina', precio: 20 },
  { tipoExamen: 'Radiografía de tórax', precio: 60 },
];
