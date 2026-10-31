# Clínica Vida Salud — Sistema de Gestión Integral de Citas y Atención Médica

Implementación de la arquitectura del documento (3 capas, API REST, MVC):

| Capa | Tecnología |
|---|---|
| Presentación | React 18 + TypeScript + Tailwind CSS (SPA responsiva) — `frontend/` |
| Lógica de negocio | Node.js 20 + Express + JWT/refresh + RBAC + Zod — `backend/` |
| Datos | PostgreSQL 15 + ORM Sequelize — modelos en `backend/src/models.ts` |
| Despliegue | Docker / docker-compose |

## Ejecutar (Docker)

```bash
docker compose up -d --build
```

Abrir http://localhost:8080 (API en http://localhost:4000/api). La primera vez se cargan datos de demostración.

## Ejecutar en desarrollo

```bash
docker compose up -d db
cd backend && npm install && npm run dev      # API en :4000
cd frontend && npm install && npm run dev     # web en :5173 (proxy a :4000)
```

Pruebas end-to-end de reglas de negocio (reinicia la base apuntada por `DATABASE_URL`): `cd backend && npm test`.

## Usuarios de demostración

| Rol | Usuario | Contraseña |
|---|---|---|
| Administrador | `admin` | `Admin123!` |
| Recepcionista | `recepcion` | `Recep123!` |
| Cajero | `cajero` | `Cajero123!` |
| Médico | `dra.salazar`, `dr.rojas`, `dra.vega` | `Medico123!` |
| Paciente | `70123456` (DNI) | `Paciente123!` |

Cambie estas contraseñas y los secretos `JWT_SECRET` / `JWT_REFRESH_SECRET` antes de cualquier uso real.

## Trazabilidad con el documento

| Caso de uso | Pantalla | Reglas implementadas |
|---|---|---|
| CUS01 Iniciar sesión | Login | RF-01/02, JWT + refresh, hash bcrypt, menú por rol (RBAC) |
| CUS02 Registrar paciente | Pacientes | RN001, RN003 (historia única), RN005 (validación DNI/teléfono) |
| CUS03 Gestionar citas | Agenda y citas | RB-01, RB-02/RN006 (índice único parcial en BD), RB-03, reprogramar/cancelar/confirmar |
| CUS04 Consultar agenda | Agenda / Mi agenda | RF-04, RF-08 (bloques de 30 min) |
| CUS05 Registrar consulta | Consulta | RB-05 (solo el médico asignado), cita → ATENDIDA, exámenes opcionales |
| CUS06 Gestionar historia | Historia clínica | RB-04/RN007 (solo médicos), antecedentes, resultados de exámenes |
| CUS07 Registrar pago | Pagos | RB-06/RN008 (pago ligado a una cita), RN004 (tarifa + exámenes), comprobante |
| CUS08 Reportar indicadores | Reportes / Inicio | RF-12, exportación CSV e impresión |
| Auditoría / Usuarios | Auditoría, Usuarios | RF-13, RB-07/08, RF-14 |

## Notas de alcance

- Fuera del alcance, como indica el documento: hospitalización, emergencias, farmacia, imágenes, integración con aseguradoras y facturación electrónica.
- Recordatorios por correo (SMTP) están marcados como opcionales en el documento y no se implementaron.
- La clínica opera en hora de Lima (UTC-5); las fechas se guardan en UTC.
