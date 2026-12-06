import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller';
import { AuditService } from './common/audit.service';
import { AuthGuard } from './common/auth';
import { PrismaModule } from './common/prisma.service';
import { DriverController } from './driver/driver.controller';
import { FilesController } from './files/files.controller';
import { InvoicesController, OpsController } from './ops/ops.controller';
import { ShipmentsController } from './shipments/shipments.controller';
import { ShipmentsService } from './shipments/shipments.service';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ global: true, secret: process.env.JWT_SECRET ?? 'dev-secret', signOptions: { expiresIn: '30d' } }),
  ],
  controllers: [AuthController, ShipmentsController, OpsController, InvoicesController, DriverController, FilesController],
  providers: [ShipmentsService, AuditService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
