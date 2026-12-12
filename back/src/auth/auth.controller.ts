/**
 * Inicio de sesión de cocina con un usuario de demo (STAFF_EMAIL / STAFF_PASSWORD).
 * ponytail: usar la tabla users de Zuorden si la demo pasa a producción.
 */
import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'crypto';
import { LoginDto } from '../orders/orders.dto';

/** Comparación en tiempo constante (el hash iguala las longitudes). */
const same = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

@Controller('auth')
export class AuthController {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() dto: LoginDto) {
    const email = this.config.getOrThrow<string>('STAFF_EMAIL');
    const okEmail = same(dto.email.trim().toLowerCase(), email.trim().toLowerCase());
    const okPass = same(dto.password, this.config.getOrThrow<string>('STAFF_PASSWORD'));
    if (!okEmail || !okPass) throw new UnauthorizedException('Correo o contraseña incorrectos.');
    return { token: this.jwt.sign({ role: 'staff', email }), email };
  }
}
