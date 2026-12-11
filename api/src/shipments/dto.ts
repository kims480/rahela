import { CargoType, ShipmentStatus, TruckType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsDateString, IsEnum, IsIn, IsNumber, IsOptional, IsString,
  Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';

export class CreateShipmentDto {
  @IsString() @MinLength(3) @MaxLength(200) pickupAddress: string;
  @IsString() @MaxLength(80) pickupCity: string;
  @IsOptional() @IsNumber() pickupLat?: number;
  @IsOptional() @IsNumber() pickupLng?: number;
  @IsString() @MinLength(3) @MaxLength(200) dropAddress: string;
  @IsString() @MaxLength(80) dropCity: string;
  @IsOptional() @IsNumber() dropLat?: number;
  @IsOptional() @IsNumber() dropLng?: number;
  @IsEnum(CargoType) cargoType: CargoType;
  @IsOptional() @IsString() @MaxLength(500) cargoNotes?: string;
  @Type(() => Number) @IsNumber() @Min(0.1) @Max(40) weightT: number;
  @IsEnum(TruckType) truckType: TruckType;
  @IsDateString() pickupAt: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) photoUrls?: string[];
  @IsOptional() @IsString() contactName?: string;
  @IsOptional() @Matches(/^\+968\d{8}$/) contactPhone?: string;
}

export class ReasonDto {
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class SendQuoteDto {
  @IsString() carrierId: string;
  @Type(() => Number) @IsNumber() @Min(1) carrierCost: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(0.4) takeRate: number;
  @IsDateString() arrivalFrom: string;
  @IsDateString() arrivalTo: string;
  @IsOptional() @IsNumber() @Min(1) @Max(72) validHours?: number;
}

export class AssignDto {
  @IsString() driverId: string;
  @IsString() vehicleId: string;
}

export class AcceptJobDto {
  @IsString() vehicleId: string;
}

export class MilestoneDto {
  @IsIn([ShipmentStatus.AT_PICKUP, ShipmentStatus.LOADED, ShipmentStatus.IN_TRANSIT, ShipmentStatus.AT_DROPOFF])
  status: ShipmentStatus;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) photoUrls?: string[];
}

export class PodDto {
  @IsString() @MinLength(2) @MaxLength(120) receivedBy: string;
  @IsOptional() @IsString() signatureUrl?: string;
  @IsOptional() @IsString() @MaxLength(300) quantityNote?: string;
  @IsOptional() @IsString() @MaxLength(300) damageNote?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) photoUrls?: string[];
}

export class RateDto {
  @Type(() => Number) @IsNumber() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

export class LocationDto {
  @Type(() => Number) @IsNumber() @Min(16) @Max(27) lat: number;
  @Type(() => Number) @IsNumber() @Min(51) @Max(60) lng: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(250) speedKmh?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(360) heading?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) accuracyM?: number;
}

export class OpsCreateShipmentDto extends CreateShipmentDto {
  @IsString() shipperId: string;
}
