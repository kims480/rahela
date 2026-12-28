import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { SignFileLinks } from './common/file-links';
import { RateLimitGuard } from './common/rate-limit';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller';
import { SessionsService } from './auth/sessions.service';
import { AccountDeletionService } from './auth/account-deletion.service';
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
import { MessageQueue } from './notifications/message-queue.service';
import { MailService } from './notifications/mail.service';
import { CacheService } from './common/cache.service';
import { AdminController } from './admin/admin.controller';
import { DataController } from './admin/data.controller';
import { FeedbackController, FeedbackService } from './feedback/feedback';
import { InvoiceDocService } from './admin/invoice-doc.service';
import { ApiCallLogger, ApiKeyGuard, ApiKeyService } from './integrations/api-keys';
import { ApiClientsController } from './integrations/api-clients.controller';
import { GovController } from './integrations/gov.controller';
import { GovService } from './integrations/gov.service';
import { McpController } from './integrations/mcp.controller';
import { WaybillController } from './waybill/waybill.controller';
import { WaybillService } from './waybill/waybill.service';
import { ComplianceController } from './compliance/compliance.controller';
import { ComplianceService } from './compliance/compliance.service';
import { SettingsController } from './settings/settings.controller';
import { SettingsService } from './settings/settings.service';
import { PaymentProvider, PaymentsController, PaymentsService } from './payments/payments';
import { ShipmentsController } from './shipments/shipments.controller';
import { ShipmentsService } from './shipments/shipments.service';
import { IncidentsService } from './shipments/incidents.service';
import { InsightsService } from './ops/insights';
import { MarketingController, MarketingPublicController } from './marketing/marketing.controller';
import { PromotionsService } from './marketing/promotions';
import { SocialService } from './marketing/social.service';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ global: true, secret: process.env.JWT_SECRET ?? 'dev-secret', signOptions: { expiresIn: '30d' } }),
  ],
  controllers: [MarketingController, MarketingPublicController, AuthController, ShipmentsController, OpsController, InvoicesController, PaymentsController, DriverController, CarrierController, NotificationsController, PublicController, FilesController, SettingsController, AdminController, DataController, FeedbackController, ApiClientsController, GovController, McpController, WaybillController, ComplianceController],
  providers: [IncidentsService, InsightsService, SessionsService, AccountDeletionService, PromotionsService, SocialService, CacheService, WaybillService, ComplianceService, FeedbackService, InvoiceDocService, ApiKeyService, ApiKeyGuard, ApiCallLogger, GovService, MessageQueue, MailService, ShipmentsService, AuditService, NotificationsService, MessagingService, SettingsService, PaymentProvider, PaymentsService, { provide: APP_GUARD, useClass: RateLimitGuard }, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_INTERCEPTOR, useClass: SignFileLinks }],
})
export class AppModule {}
