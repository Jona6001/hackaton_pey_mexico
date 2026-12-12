import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth/auth.controller';
import { StaffGuard } from './auth/staff.guard';
import { PeyOrder } from './entities/pey-order.entity';
import { Business, Category, Product, ProductVariant } from './entities/zuorden.entities';
import { OrdersController, StaffOrdersController } from './orders/orders.controller';
import { OrdersGateway } from './orders/orders.gateway';
import { OrdersService } from './orders/orders.service';
import { PeyPoller } from './pey/pey.poller';
import { PeyService } from './pey/pey.service';

const ENTITIES = [Business, Category, Product, ProductVariant, PeyOrder];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    // Límite global por IP; las rutas de pedido, cobro y login tienen el suyo más bajo.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '12h' },
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.getOrThrow<string>('DATABASE_URL');
        const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
        return {
          type: 'postgres' as const,
          url,
          entities: ENTITIES,
          // ⚠️ Siempre false, sin variable que lo cambie: las entidades de Zuorden
          // están recortadas y apuntan a tablas de producción; synchronize borraría
          // sus columnas. pey_orders se crea con sql/001_pey_orders.sql.
          synchronize: false,
          migrationsRun: false,
          ssl: local ? false : { rejectUnauthorized: false },
          // La base es compartida con Zuorden: pocas conexiones.
          extra: { max: 2, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000, keepAlive: true },
        };
      },
    }),
    TypeOrmModule.forFeature(ENTITIES),
  ],
  controllers: [OrdersController, StaffOrdersController, AuthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }, StaffGuard, OrdersService, OrdersGateway, PeyService, PeyPoller],
})
export class AppModule {}
