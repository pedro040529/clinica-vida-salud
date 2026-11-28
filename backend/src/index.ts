import { app } from './app';
import { config } from './config';
import { sequelize } from './models';
import { seed } from './seed';

async function conectar(intentos = 30) {
  for (let i = 1; i <= intentos; i++) {
    try {
      await sequelize.authenticate();
      return;
    } catch (e) {
      console.log(`Esperando base de datos (${i}/${intentos})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('No se pudo conectar a la base de datos');
}

/** Bases ya creadas: agrega el rol y la columna de acceso de pacientes si faltan (no borra nada). */
async function migrarAccesoPacientes() {
  await sequelize.query(`ALTER TYPE enum_usuarios_rol ADD VALUE IF NOT EXISTS 'PACIENTE'`);
  await sequelize.query('ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS "idUsuario" INTEGER REFERENCES usuarios(id) ON DELETE SET NULL');
}

(async () => {
  await conectar();
  await sequelize.sync();
  await migrarAccesoPacientes();
  if (await seed()) console.log('Datos de demostración cargados');
  app.listen(config.port, () => console.log(`API Clínica Vida Salud en http://localhost:${config.port}`));
})().catch((e) => { console.error(e); process.exit(1); });
