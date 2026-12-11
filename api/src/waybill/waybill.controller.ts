import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { WaybillService } from './waybill.service';

export class ConsignmentDto {
  @IsOptional() @IsString() @MaxLength(120) consigneeName?: string;
  @IsOptional() @Matches(/^\+\d{8,15}$/) consigneePhone?: string;
  @IsOptional() @IsDateString() expectedDeliveryAt?: string;
  @IsOptional() @IsString() @MaxLength(300) cargoDescription?: string;
  @IsOptional() @IsString() @MaxLength(300) cargoMarks?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) packages?: number;
  @IsOptional() @IsString() @MaxLength(40) packageType?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) declaredValue?: number;
  @IsOptional() @IsBoolean() hazardous?: boolean;
  @IsOptional() @Matches(/^(UN)?\d{4}$/i) unNumber?: string;
  @IsOptional() @IsString() @MaxLength(10) hazardClass?: string;
  @IsOptional() @IsIn(['SENDER', 'RECIPIENT']) payer?: string;
  @IsOptional() @IsString() @MaxLength(500) authorityNotes?: string;
}
class ChargeDto {
  @IsString() @MaxLength(80) label: string;
  @Type(() => Number) @IsNumber() @Min(0.001) @Max(100000) amount: number;
}

@ApiExcludeController()
@Controller()
export class WaybillController {
  constructor(private svc: WaybillService) {}

  @Get('shipments/:id/waybill')
  view(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.svc.view(id, u); }

  @Patch('shipments/:id/consignment')
  update(@Param('id') id: string, @Body() dto: ConsignmentDto, @CurrentUser() u: AuthUser) { return this.svc.updateDetails(id, u, dto as any); }

  @Roles(Role.DISPATCHER)
  @Post('ops/shipments/:id/charges')
  charge(@Param('id') id: string, @Body() dto: ChargeDto, @CurrentUser() u: AuthUser) { return this.svc.addCharge(id, u, dto.label, dto.amount); }

  @Roles(Role.DISPATCHER)
  @Delete('ops/shipments/:id/charges/:chargeId')
  uncharge(@Param('id') id: string, @Param('chargeId') c: string, @CurrentUser() u: AuthUser) { return this.svc.removeCharge(id, c, u); }
}
