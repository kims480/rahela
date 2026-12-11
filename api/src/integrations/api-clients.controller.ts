import { Body, Controller, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { SCOPES, SCOPE_INFO, newKey } from './api-keys';

class ClientDto {
  @IsString() @MaxLength(80) name: string;
  @IsString() @MaxLength(120) organization: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsArray() @IsIn(SCOPES as unknown as string[], { each: true }) scopes: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) ipAllowList?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(6000) rateLimit?: number;
  @IsOptional() @IsBoolean() personalData?: boolean;
}
class UpdateClientDto {
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(120) organization?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @IsArray() @IsIn(SCOPES as unknown as string[], { each: true }) scopes?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) ipAllowList?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(6000) rateLimit?: number;
  @IsOptional() @IsBoolean() personalData?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
}

const view = ({ keyHash, ...c }: any) => c;

/** Admin console: issue, limit, rotate and revoke API keys; see every call made with them. */
@ApiExcludeController()
@Roles(Role.ADMIN)
@Controller('ops/api-clients')
export class ApiClientsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get()
  async list() {
    const since = new Date(Date.now() - 864e5);
    const [clients, day, errors] = await Promise.all([
      this.prisma.apiClient.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.apiCall.groupBy({ by: ['clientId'], where: { at: { gte: since } }, _count: true }),
      this.prisma.apiCall.groupBy({ by: ['clientId'], where: { at: { gte: since }, status: { gte: 400 } }, _count: true }),
    ]);
    const n = new Map(day.map((d) => [d.clientId, d._count])), e = new Map(errors.map((d) => [d.clientId, d._count]));
    return { scopes: SCOPES.map((s) => ({ id: s, label: SCOPE_INFO[s] })),
      clients: clients.map((c) => ({ ...view(c), calls24h: n.get(c.id) ?? 0, errors24h: e.get(c.id) ?? 0 })) };
  }

  /** The key is returned once, here; only its hash is stored. */
  @Post()
  async create(@Body() dto: ClientDto, @CurrentUser() u: AuthUser) {
    const k = newKey();
    const c = await this.prisma.apiClient.create({ data: { ...dto, ipAllowList: dto.ipAllowList ?? [], keyPrefix: k.prefix, keyHash: k.hash, createdById: u.sub } });
    await this.audit.log(u.sub, 'api_client.create', 'ApiClient', c.id, { name: c.name, organization: c.organization, scopes: c.scopes });
    return { client: view(c), key: k.key };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateClientDto, @CurrentUser() u: AuthUser) {
    const c = await this.prisma.apiClient.update({ where: { id }, data: dto }).catch(() => { throw new NotFoundException(); });
    await this.audit.log(u.sub, 'api_client.update', 'ApiClient', id, dto);
    return view(c);
  }

  @Post(':id/rotate')
  async rotate(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const k = newKey();
    const c = await this.prisma.apiClient.update({ where: { id }, data: { keyPrefix: k.prefix, keyHash: k.hash, active: true, revokedAt: null } })
      .catch(() => { throw new NotFoundException(); });
    await this.audit.log(u.sub, 'api_client.rotate', 'ApiClient', id);
    return { client: view(c), key: k.key };
  }

  @Post(':id/revoke')
  async revoke(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const c = await this.prisma.apiClient.update({ where: { id }, data: { active: false, revokedAt: new Date() } })
      .catch(() => { throw new NotFoundException(); });
    await this.audit.log(u.sub, 'api_client.revoke', 'ApiClient', id);
    return view(c);
  }

  @Get('calls')
  async calls(@Query('clientId') clientId?: string, @Query('errors') errors?: string, @Query('limit') limit?: string) {
    const rows = await this.prisma.apiCall.findMany({
      where: { ...(clientId ? { clientId } : {}), ...(errors === '1' ? { status: { gte: 400 } } : {}) },
      orderBy: { at: 'desc' }, take: Math.min(Number(limit) || 200, 1000),
      include: { client: { select: { name: true, organization: true } } },
    });
    return rows;
  }
}
