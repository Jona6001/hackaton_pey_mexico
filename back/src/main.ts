import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Request, Response } from 'express';
import { AppModule } from './app.module'; // al importarse, ConfigModule carga back/.env

const REQUIRED = ['DATABASE_URL', 'BUSINESS_ID', 'PEY_API_KEY', 'JWT_SECRET', 'STAFF_EMAIL', 'STAFF_PASSWORD'];

async function bootstrap() {
  const missing = REQUIRED.filter((k) => !process.env[k]?.trim());
  if (missing.length) {
    console.error(`Faltan variables en back/.env (o en Railway): ${missing.join(', ')}`);
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule);
  const http = app.getHttpAdapter().getInstance();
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
