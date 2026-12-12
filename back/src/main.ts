import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Request, Response } from 'express';
import { AppModule } from './app.module'; // al importarse, ConfigModule carga back/.env

const PROD = process.env.NODE_ENV === 'production' || !!process.env.RAILWAY_ENVIRONMENT_ID;
const REQUIRED = ['DATABASE_URL', 'BUSINESS_ID', 'STAFF_EMAIL', 'STAFF_PASSWORD'];
// En local la demo arranca sin Pey (los cobros dan error) y con un JWT_SECRET
// aleatorio (app.module.ts), para que back/.env.example no traiga secretos.
if (PROD) REQUIRED.push('PEY_API_KEY', 'JWT_SECRET', 'CORS_ORIGIN');

function checkEnv() {
  const missing = REQUIRED.filter((k) => !process.env[k]?.trim());
  if (missing.length) return `Faltan variables en back/.env (o en Railway): ${missing.join(', ')}`;
  if (!PROD) return null;
  const weak: string[] = [];
  if (process.env.STAFF_PASSWORD!.length < 10) weak.push('STAFF_PASSWORD (mínimo 10 caracteres)');
  if (process.env.JWT_SECRET!.length < 32) weak.push('JWT_SECRET (mínimo 32 caracteres)');
  return weak.length ? `En producción no se aceptan valores débiles: ${weak.join('; ')}` : null;
}

async function bootstrap() {
  const problem = checkEnv();
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  if (!process.env.PEY_API_KEY?.trim()) {
    console.warn('Sin PEY_API_KEY: el menú, los pedidos y la cocina funcionan, pero los cobros responden con error.');
  }

  const app = await NestFactory.create(AppModule);
  const http = app.getHttpAdapter().getInstance();
  http.disable('x-powered-by'); // no anunciar Express
  http.set('trust proxy', 1); // IP real detrás del proxy de Railway, para el límite por IP
  http.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok' }));

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableCors({
    // Varias URLs separadas por coma (p. ej. Vercel + localhost).
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:7001').split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const port = Number(process.env.PORT) || 4001;
  await app.listen(port, '0.0.0.0');
  console.log(`Zuorden × Pey API en http://localhost:${port}/api`);
}
bootstrap();
