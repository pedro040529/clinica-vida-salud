// Prueba de humo end-to-end de las reglas de negocio. Reinicia la base apuntada por DATABASE_URL.
import assert from 'node:assert/strict';
import { app } from './app';
import { sequelize } from './models';
import { seed } from './seed';

async function main() {
  await sequelize.sync({ force: true });
  await seed();
  const server = app.listen(0);
  const base = `http://localhost:${(server.address() as any).port}/api`;

  const call = async (method: string, path: string, token?: string, body?: any) => {
    const r = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, body: (await r.json().catch(() => null)) as any };
  };
  const login = async (username: string, password: string) => (await call('POST', '/auth/login', undefined, { username, password })).body.accessToken as string;
  const ok = (name: string) => console.log('  ✔', name);

  // Autenticación
  assert.equal((await call('POST', '/auth/login', undefined, { username: 'admin', password: 'mala' })).status, 401);
  assert.equal((await call('GET', '/pacientes')).status, 401);
  const admin = await login('admin', 'Admin123!');
  const recep = await login('recepcion', 'Recep123!');
  const medico = await login('dra.salazar', 'Medico123!');
  const cajero = await login('cajero', 'Cajero123!');
  const paciente = await login('70123456', 'Paciente123!'); // el paciente ingresa con su DNI
  assert.ok(paciente);
  assert.equal((await call('POST', '/usuarios', admin, { username: 'pac', password: 'Paciente123!', nombre: 'Paciente X', rol: 'PACIENTE' })).status, 400);
  ok('login de personal y de paciente (DNI); los pacientes no se crean como usuarios internos');

  // RBAC
  assert.equal((await call('GET', '/usuarios', recep)).status, 403);
  assert.equal((await call('GET', '/pagos', medico)).status, 403);
  assert.equal((await call('GET', '/historias/paciente/1', recep)).status, 403);
  assert.equal((await call('GET', '/pacientes', cajero)).status, 403);
  assert.equal((await call('GET', '/citas', cajero)).status, 403);
  assert.equal((await call('POST', '/pacientes', medico, { dni: '70000001', nombre: 'Aa', apellido: 'Bb', telefono: '999999999' })).status, 403);
  assert.equal((await call('POST', '/citas', medico, {})).status, 403);
  assert.equal((await call('GET', '/reportes/resumen', recep)).status, 403);
  for (const ruta of ['/pacientes', '/pagos', '/usuarios', '/auditoria', '/historias/paciente/1', '/examenes/pendientes', '/reportes/resumen']) {
    assert.equal((await call('GET', ruta, paciente)).status, 403, `paciente no debe acceder a ${ruta}`);
  }
  assert.equal((await call('POST', '/consultas', paciente, { idCita: 1, motivo: 'x', diagnostico: 'x', tratamiento: 'x' })).status, 403);
  ok('RBAC por rol (cajero sin pacientes/citas, médico sin altas, recepción sin reportes)');

  // Pacientes (RN001, RN003, RN005)
  assert.equal((await call('POST', '/pacientes', recep, { dni: '123', nombre: 'A', apellido: 'B', telefono: '1' })).status, 400);
  const nuevo = await call('POST', '/pacientes', recep, { dni: '73456789', nombre: 'Pedro', apellido: 'Ruiz Soto', telefono: '999888777' });
  assert.equal(nuevo.status, 201);
  assert.match(nuevo.body.historia.numeroHistoria, /^HC-\d{4}$/);
  assert.equal((await call('POST', '/pacientes', recep, { dni: '73456789', nombre: 'Pedro', apellido: 'Ruiz Soto', telefono: '999888777' })).status, 409);
  ok('registro de paciente con historia única, validaciones, DNI duplicado');

  // Citas (RB-01, RB-02)
  const medicos = (await call('GET', '/medicos', recep)).body;
  const idMedico = medicos[0].id;
  const manana = new Date(Date.now() - 5 * 3600e3 + 2 * 24 * 3600e3).toISOString().slice(0, 10);
  const disp = (await call('GET', `/medicos/${idMedico}/disponibilidad?fecha=${manana}`, recep)).body;
  const libre = disp.slots.find((s: any) => !s.ocupado && !s.pasado);
  assert.ok(libre);
  const cita = await call('POST', '/citas', recep, { idPaciente: nuevo.body.id, idMedico, fechaHora: libre.fechaHora, motivo: 'Fiebre' });
  assert.equal(cita.status, 201);
  assert.equal(cita.body.estado, 'PROGRAMADA');
  assert.equal((await call('POST', '/citas', recep, { idPaciente: 1, idMedico, fechaHora: libre.fechaHora })).status, 409);
  assert.equal((await call('POST', '/citas', recep, { idPaciente: 9999, idMedico, fechaHora: disp.slots[3].fechaHora })).status, 400);
  assert.equal((await call('POST', '/citas', recep, { idPaciente: 1, idMedico, fechaHora: new Date(Date.now() - 3600e3).toISOString() })).status, 400);
  ok('cita programada, cruce de horario (409), paciente inexistente y fecha pasada rechazados');

  // El médico solo ve a sus pacientes asignados y su propia agenda
  const mios = (await call('GET', '/pacientes?limit=100', medico)).body.data.map((p: any) => p.dni).sort();
  assert.deepEqual(mios, ['70123456', '71234567', '73456789']);
  assert.equal((await call('GET', '/pacientes/3', medico)).status, 403);
  assert.equal((await call('GET', '/historias/paciente/3', medico)).status, 403);
  assert.equal((await call('GET', '/pacientes/1', medico)).status, 200);
  assert.ok((await call('GET', '/citas', medico)).body.every((c: any) => c.medico.id === idMedico));
  assert.equal((await call('GET', '/pacientes?limit=100', recep)).body.total, 4);
  ok('médico limitado a pacientes asignados y a su agenda; recepción ve todos');

  // El paciente solo ve y opera sus propias citas
  const propias = (await call('GET', '/citas', paciente)).body;
  assert.ok(propias.length > 0 && propias.every((c: any) => c.paciente.dni === '70123456'));
  assert.equal((await call('PATCH', `/citas/${cita.body.id}/cancelar`, paciente)).status, 403); // cita de otro paciente
  const slotPac = disp.slots.filter((s: any) => !s.ocupado && !s.pasado)[5];
  const suya = await call('POST', '/citas', paciente, { idPaciente: 3, idMedico, fechaHora: slotPac.fechaHora, motivo: 'Control' });
  assert.equal(suya.status, 201);
  assert.equal(suya.body.paciente.dni, '70123456'); // ignora el idPaciente enviado: siempre es el suyo
  assert.equal((await call('PATCH', `/citas/${suya.body.id}/cancelar`, paciente)).body.estado, 'CANCELADA');
  ok('autoservicio del paciente limitado a sus propias citas');

  // Confirmar, cancelar libera horario, RB-03
  assert.equal((await call('PATCH', `/citas/${cita.body.id}/confirmar`, recep)).body.estado, 'CONFIRMADA');
  const extra = await call('POST', '/citas', recep, { idPaciente: nuevo.body.id, idMedico, fechaHora: disp.slots.filter((s: any) => !s.ocupado && !s.pasado)[3].fechaHora });
  assert.equal((await call('PATCH', `/citas/${extra.body.id}/cancelar`, recep)).body.estado, 'CANCELADA');
  assert.equal((await call('POST', '/citas', recep, { idPaciente: 1, idMedico, fechaHora: extra.body.fechaHora })).status, 201);
  assert.equal((await call('POST', '/consultas', medico, { idCita: extra.body.id, motivo: 'xxx', diagnostico: 'xxx', tratamiento: 'xxx' })).status, 409);
  ok('confirmar, cancelar libera el horario, cita cancelada no puede atenderse (RB-03)');

  // Consulta → cita ATENDIDA + pago pendiente con examen (RN004)
  const antes = (await call('GET', '/pagos?estado=PENDIENTE', cajero)).body.length;
  const consulta = await call('POST', '/consultas', medico, {
    idCita: cita.body.id, motivo: 'Fiebre', diagnostico: 'Faringitis', tratamiento: 'Paracetamol 500mg c/8h', examenes: ['Hemograma completo'],
  });
  assert.equal(consulta.status, 201);
  assert.equal(Number(consulta.body.pago.monto), 80 + 30);
  assert.equal((await call('POST', '/consultas', medico, { idCita: cita.body.id, motivo: 'otra', diagnostico: 'otra', tratamiento: 'otra' })).status, 409);
  const otroMedico = await login('dr.rojas', 'Medico123!');
  assert.equal((await call('POST', '/consultas', otroMedico, { idCita: 1, motivo: 'xxx', diagnostico: 'xxx', tratamiento: 'xxx' })).status, 403);
  ok('consulta registrada, pago pendiente S/110, doble atención y médico ajeno rechazados');

  // Historia clínica (RB-04)
  const hist = await call('GET', `/historias/paciente/${nuevo.body.id}`, medico);
  assert.equal(hist.body.consultas.length, 1);
  assert.equal(hist.body.consultas[0].examenes.length, 1);
  const pend = (await call('GET', '/examenes/pendientes', medico)).body;
  assert.equal(pend.length, 1);
  assert.equal((await call('PATCH', `/examenes/${pend[0].id}/resultado`, medico, { resultado: 'Normal' })).body.estado, 'COMPLETADO');
  ok('historia clínica con consulta y examen; resultado de examen');

  // Historial de atenciones del paciente (el diagnóstico solo lo ve el médico)
  const hRecep = (await call('GET', `/pacientes/${nuevo.body.id}/historial`, recep)).body;
  assert.equal(hRecep.atenciones.length, 2); // la atendida y la cancelada
  const atendida = hRecep.atenciones.find((a: any) => a.estado === 'ATENDIDA');
  assert.equal(atendida.pago.estado, 'PENDIENTE');
  assert.equal(atendida.consulta, undefined);
  assert.ok(hRecep.atenciones.some((a: any) => a.estado === 'CANCELADA'));
  const hMed = (await call('GET', `/pacientes/${nuevo.body.id}/historial`, medico)).body;
  assert.equal(hMed.atenciones.find((a: any) => a.estado === 'ATENDIDA').consulta.diagnostico, 'Faringitis');
  assert.equal((await call('GET', `/pacientes/${nuevo.body.id}/historial`, cajero)).status, 403);
  ok('historial de atenciones por paciente (con control de acceso clínico)');

  // Pagos (RB-06)
  const pagos = (await call('GET', '/pagos?estado=PENDIENTE', cajero)).body;
  assert.equal(pagos.length, antes + 1);
  assert.equal((await call('PATCH', `/pagos/${pagos[0].id}/pagar`, cajero, { medioPago: 'BITCOIN' })).status, 400);
  const pagado = await call('PATCH', `/pagos/${pagos[0].id}/pagar`, cajero, { medioPago: 'YAPE' });
  assert.equal(pagado.body.estado, 'PAGADO');
  assert.equal((await call('PATCH', `/pagos/${pagos[0].id}/pagar`, cajero, { medioPago: 'YAPE' })).status, 409);
  ok('pago registrado una sola vez');

  // Reportes y auditoría
  const rep = (await call('GET', '/reportes/resumen', admin)).body;
  assert.equal(rep.totalIngresos, 110);
  assert.equal((await call('GET', '/reportes/dashboard', medico)).status, 200);
  const aud = (await call('GET', '/auditoria', admin)).body;
  assert.ok(['LOGIN', 'CREAR', 'REGISTRAR_CONSULTA', 'REGISTRAR_PAGO', 'CONSULTAR_HISTORIA'].every((a) => aud.some((x: any) => x.accion === a)));
  ok('reportes e auditoría');

  // Usuarios (admin)
  const u = await call('POST', '/usuarios', admin, { username: 'dr.nuevo', password: 'Medico456!', nombre: 'Dr. Nuevo', rol: 'MEDICO', cmp: 'CMP99999', especialidad: 'Dermatología' });
  assert.equal(u.status, 201);
  await call('PATCH', `/usuarios/${u.body.id}`, admin, { activo: false });
  assert.equal((await call('POST', '/auth/login', undefined, { username: 'dr.nuevo', password: 'Medico456!' })).status, 401);
  ok('administración de usuarios');

  console.log('\nTodas las pruebas pasaron');
  server.close();
  await sequelize.close();
}

main().catch(async (e) => { console.error('\nFALLÓ:', e); await sequelize.close(); process.exit(1); });
