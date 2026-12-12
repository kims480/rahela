import { CargoType, IncidentStatus, IncidentType, ShipmentStatus, TruckType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString,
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
  @IsOptional() @IsString() @MaxLength(30) promoCode?: string;
  // Transport document (Article 20 bis) details; required before loading, optional at request time.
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
  @IsIn([ShipmentStatus.EN_ROUTE, ShipmentStatus.AT_PICKUP, ShipmentStatus.LOADED, ShipmentStatus.IN_TRANSIT, ShipmentStatus.AT_DROPOFF])
  status: ShipmentStatus;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) photoUrls?: string[];
  /** At loading: the carrier's reservations or objections about the goods, with reasons (printed on the transport document). */
  @IsOptional() @IsString() @MaxLength(1000) reservations?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) reservationPhotos?: string[];
}

export class DeclineJobDto {
  @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

export class IncidentDto {
  @IsEnum(IncidentType) type: IncidentType;
  @IsString() @MinLength(5) @MaxLength(1000) description: string;
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH']) severity?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) photoUrls?: string[];
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
}

export class IncidentUpdateDto {
  @IsOptional() @IsEnum(IncidentStatus) status?: IncidentStatus;
  @IsOptional() @IsString() ownerId?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsOptional() @IsIn(['NO_FAULT', 'CARRIER', 'SHIPPER', 'SHARED', 'THIRD_PARTY']) outcome?: string;
  @IsOptional() @IsString() @MaxLength(1000) resolution?: string;
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH']) severity?: string;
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
