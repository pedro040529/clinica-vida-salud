import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { errorHandler } from './middleware';
import { router as authRouter } from './routes/auth';
import { router as pacientesRouter } from './routes/pacientes';
import { router as medicosRouter } from './routes/medicos';
import { router as citasRouter } from './routes/citas';
import { router as clinicaRouter } from './routes/clinica';
import { router as pagosRouter } from './routes/pagos';
import { router as adminRouter } from './routes/admin';

export const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => { res.json({ status: 'ok' }); });
app.use('/api/auth', authRouter);
app.use('/api/pacientes', pacientesRouter);
app.use('/api/medicos', medicosRouter);
app.use('/api/citas', citasRouter);
app.use('/api', clinicaRouter); // consultas, historias, examenes
app.use('/api/pagos', pagosRouter);
app.use('/api', adminRouter); // reportes, usuarios, auditoria

app.use((_req, res) => { res.status(404).json({ error: 'Ruta no encontrada' }); });
app.use(errorHandler);
