import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ORDER_STATUSES, OrderStatus, PEY_METHODS, PeyMethod } from '../entities/pey-order.entity';

export class OrderItemDto {
  @IsUUID()
  variantId: string;

  @IsInt()
  @Min(1)
  @Max(20)
  qty: number;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  notes?: string;
}

/** Lo que manda el comensal desde el menú. Sin precios: el servidor los calcula. */
export class CreateOrderDto {
  @IsOptional()
  @IsString()
  @Matches(/^[0-9A-Za-z-]{1,10}$/, { message: 'Mesa inválida' })
  mesa?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  customerName?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'El pedido está vacío' })
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}

export class PagoDto {
  @IsIn(PEY_METHODS)
  method: PeyMethod;

  @ValidateIf((o: PagoDto) => o.method === 'push')
  @Matches(/^[0-9]{10}$/, { message: 'El celular debe tener 10 dígitos' })
  phone?: string;
}

export class StatusDto {
  @IsIn(ORDER_STATUSES)
  status: OrderStatus;
}

export class LoginDto {
  @IsString()
  @MaxLength(120)
  email: string;

  @IsString()
  @MaxLength(120)
  password: string;
}
