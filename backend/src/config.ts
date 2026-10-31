import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/vidasalud',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(','),
  accessTtl: '15m',
  refreshTtl: '7d',
};
