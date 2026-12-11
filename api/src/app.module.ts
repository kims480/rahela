import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller';
import { AuditService } from './common/audit.service';
import { AuthGuard } from './common/auth';
import { PrismaModule } from './common/prisma.service';
import { DriverController } from './driver/driver.controller';
import { FilesController } from './files/files.controller';
import { InvoicesController, OpsController, PublicController } from './ops/ops.controller';
import { CarrierController } from './carrier/carrier.controller';
import { NotificationsController } from './notifications/notifications.controller';
import { NotificationsService } from './notifications/notifications.service';
import { MessagingService } from './notifications/messaging.service';
import { SettingsController } from './settings/settings.controller';
import { SettingsService } from './settings/settings.service';
import { PaymentProvider, PaymentsController, PaymentsService } from './payments/payments';
import { ShipmentsController } from './shipments/shipments.controller';
import { ShipmentsService } from './shipments/shipments.service';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ global: true, secret: process.env.JWT_SECRET ?? 'dev-secret', signOptions: { expiresIn: '30d' } }),
  ],
  controllers: [AuthController, ShipmentsController, OpsController, InvoicesController, PaymentsController, DriverController, CarrierController, NotificationsController, PublicController, FilesController, SettingsController],
  providers: [ShipmentsService, AuditService, NotificationsService, MessagingService, SettingsService, PaymentProvider, PaymentsService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
