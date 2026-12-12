import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

/** Solo deja pasar el JWT de la sesión de cocina (Authorization: Bearer …). */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(ctx: ExecutionContext) {
    const header = ctx.switchToHttp().getRequest<Request>().headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    try {
      if (this.jwt.verify<{ role?: string }>(token).role === 'staff') return true;
    } catch {
      /* firma inválida o vencido */
    }
    throw new UnauthorizedException('Inicia sesión en cocina.');
  }
}
