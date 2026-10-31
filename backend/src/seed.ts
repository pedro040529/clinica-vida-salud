import bcrypt from 'bcryptjs';
import { Cita, HistoriaClinica, Medico, Paciente, Usuario, sequelize } from './models';

const mk = (username: string, nombre: string, rol: string, password: string) =>
  bcrypt.hash(password, 10).then((passwordHash) => Usuario.create({ username, nombre, rol, passwordHash }));

/** Datos de demostración. Solo se ejecuta si la base está vacía (o con --force). */
export async function seed() {
  if ((await Usuario.count()) > 0) return false;

  await mk('admin', 'Administrador General', 'ADMIN', 'Admin123!');
  await mk('recepcion', 'Ana García', 'RECEPCIONISTA', 'Recep123!');
  await mk('cajero', 'Luis Campos', 'CAJERO', 'Cajero123!');

  const doctores = [
    ['dra.salazar', 'Dra. Carmen Salazar', 'Medicina General', 'CMP10234', 80],
    ['dr.rojas', 'Dr. Jorge Rojas', 'Pediatría', 'CMP20871', 100],
    ['dra.vega', 'Dra. Lucía Vega', 'Cardiología', 'CMP31455', 150],
  ] as const;
  const medicos: any[] = [];
  for (const [username, nombre, especialidad, cmp, tarifa] of doctores) {
    const u = await mk(username, nombre, 'MEDICO', 'Medico123!');
    medicos.push(await Medico.create({ idUsuario: u.id, cmp, especialidad, tarifa }));
  }

  const pacientes = [
    ['70123456', 'Marta', 'Quispe Huamán', '987654321', 'marta@correo.pe', '1985-03-14'],
    ['71234567', 'Diego', 'Torres Lima', '987111222', 'diego@correo.pe', '1992-11-02'],
    ['72345678', 'Rosa', 'Mendoza Paz', '986222333', null, '1970-07-25'],
  ] as const;
  const creados: any[] = [];
  for (const [dni, nombre, apellido, telefono, correo, fechaNacimiento] of pacientes) {
    const p = await Paciente.create({ dni, nombre, apellido, telefono, correo, fechaNacimiento });
    await HistoriaClinica.create({ idPaciente: p.id, numeroHistoria: `HC-${String(p.id).padStart(4, '0')}` });
    creados.push(p);
  }
  // Acceso de portal para la primera paciente (usuario = DNI)
  const portal = await mk('70123456', 'Marta Quispe Huamán', 'PACIENTE', 'Paciente123!');
  await creados[0].update({ idUsuario: portal.id });

  // Citas de ejemplo: mañana a las 09:00 y 10:00 (hora de Lima)
  const manana = new Date(Date.now() - 5 * 3600e3 + 24 * 3600e3).toISOString().slice(0, 10);
  const at = (h: string) => new Date(`${manana}T${h}:00-05:00`);
  await Cita.create({ idPaciente: creados[0].id, idMedico: medicos[0].id, fechaHora: at('09:00'), motivo: 'Dolor de cabeza persistente' });
  await Cita.create({ idPaciente: creados[1].id, idMedico: medicos[0].id, fechaHora: at('10:00'), motivo: 'Control general', estado: 'CONFIRMADA' });
  await Cita.create({ idPaciente: creados[2].id, idMedico: medicos[2].id, fechaHora: at('11:00'), motivo: 'Palpitaciones' });
  return true;
}

if (require.main === module) {
  (async () => {
    if (process.argv.includes('--force')) await sequelize.sync({ force: true });
    else await sequelize.sync();
    console.log((await seed()) ? 'Datos de demostración cargados' : 'La base ya tiene datos');
    await sequelize.close();
  })();
}
