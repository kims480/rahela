import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { IsIn, IsString, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';

class DeviceDto {
  @IsString() @MaxLength(400) token: string;
  @IsIn(['android', 'ios', 'web']) platform: string;
}

@Controller('notifications')
export class NotificationsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId: u.sub }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { userId: u.sub, readAt: null } }),
    ]);
    return { items, unread };
  }

  @Post('read-all')
  async readAll(@CurrentUser() u: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: u.sub, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Post(':id/read')
  async read(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    await this.prisma.notification.updateMany({ where: { id, userId: u.sub }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Post('devices')
  async device(@CurrentUser() u: AuthUser, @Body() dto: DeviceDto) {
    return this.prisma.device.upsert({ where: { token: dto.token }, create: { ...dto, userId: u.sub }, update: { userId: u.sub, platform: dto.platform } });
  }
}
