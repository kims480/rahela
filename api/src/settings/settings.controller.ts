import { BadRequestException, Body, Controller, Get, Post, Put } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsEmail, IsIn, IsObject, IsOptional, Matches } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { MailService } from '../notifications/mail.service';
import { MessagingService } from '../notifications/messaging.service';
import { SettingsService } from './settings.service';

class SaveDto {
  @IsObject() values: Record<string, string | boolean | null>;
}
class TestEmailDto {
  @IsEmail() to: string;
}
class TestMessageDto {
  @Matches(/^\+\d{8,15}$/, { message: 'phone must be in international format, e.g. +96891234567' }) phone: string;
  @IsOptional() @IsIn(['whatsapp', 'sms']) channel?: 'whatsapp' | 'sms';
}

/** Admin-only: manage integrations (WhatsApp/SMS, sign-in codes, payments, push). */
@Roles(Role.ADMIN)
@Controller('admin/settings')
export class SettingsController {
  constructor(private settings: SettingsService, private messaging: MessagingService, private audit: AuditService, private mail: MailService) {}

  @Post('test/email')
  async testEmail(@CurrentUser() u: AuthUser, @Body() dto: TestEmailDto) {
    const r = await this.mail.send({ to: dto.to, subject: 'Rahelah test email', html: '<p>Your Rahelah email settings work. Invoices will be sent from this account.</p>' });
    await this.audit.log(u.sub, 'settings.test_email', 'Setting', 'email', { to: dto.to });
    return r;
  }

  @Get()
  async list() {
    return { groups: await this.settings.view(), status: await this.status() };
  }

  @Put()
  async save(@CurrentUser() u: AuthUser, @Body() dto: SaveDto) {
    const changed = await this.settings.save(dto.values, u.sub);
    // Record which settings changed, never their values.
    if (changed.length) await this.audit.log(u.sub, 'settings.updated', 'Setting', changed.join(','), { keys: changed });
    return { changed, groups: await this.settings.view(), status: await this.status() };
  }

  @Post('test/messaging')
  async testMessage(@CurrentUser() u: AuthUser, @Body() dto: TestMessageDto) {
    const r = await this.messaging.test(dto.phone, dto.channel);
    await this.audit.log(u.sub, 'settings.test_message', 'Setting', 'messaging', { channel: r.channel, ok: r.ok });
    if (!r.ok) throw new BadRequestException(r.error ?? 'Not sent');
    return r;
  }

  /** One-line state per integration for the page header. */
  private async status() {
    const s = (k: string) => this.settings.get(k);
    const { providers } = await this.messaging.current();
    const real = (['whatsapp', 'sms'] as const).filter((ch) => providers[ch].name !== 'log');
    const working = real.filter((ch) => providers[ch].supports(ch));
    const pay = await s('PAYMENT_PROVIDER');
    return {
      messaging: real.length === 0 ? 'off' : working.length === real.length ? 'connected' : 'incomplete',
      signin: (await s('OTP_DEV_MODE')) === 'true' ? 'demo' : 'live',
      payments: pay === 'thawani' ? ((await s('THAWANI_SECRET_KEY')) ? 'saved' : 'incomplete') : 'demo',
      email: (await this.mail.ready()) ? 'ready' : 'off',
      naql: (await s('NAQL_MODE')) === 'on' ? ((await s('NAQL_API_URL')) && (await s('NAQL_API_KEY')) ? 'on' : 'incomplete') : 'off',
      github: (await s('GITHUB_ISSUES')) !== 'on' ? 'off' : (await s('GITHUB_TOKEN')) ? 'on' : 'incomplete',
      mtcit: (await s('MTCIT_ENFORCEMENT')) ?? 'warn',
      push: (await s('FCM_PROJECT_ID')) && (await s('FCM_SERVICE_ACCOUNT')) ? 'saved' : 'off',
    };
  }
}
