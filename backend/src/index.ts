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

(async () => {
  await conectar();
  await sequelize.sync();
  if (await seed()) console.log('Datos de demostración cargados');
  app.listen(config.port, () => console.log(`API Clínica Vida Salud en http://localhost:${config.port}`));
})().catch((e) => { console.error(e); process.exit(1); });
