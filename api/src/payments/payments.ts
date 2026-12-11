import { BadRequestException, Body, Controller, ForbiddenException, Injectable, Param, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsIn } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';

/**
 * Payment provider seam. "bank_transfer" records a pending payment that operations
 * confirms when the money arrives. "card" uses a hosted checkout: in development it
 * succeeds at once; in production implement createCheckout() with a licensed provider
 * (for example Thawani) and confirm via its webhook.
 */
export interface CheckoutResult { status: 'SUCCEEDED' | 'PENDING'; redirectUrl?: string; providerRef?: string }

@Injectable()
export class PaymentProvider {
  constructor(private settings: SettingsService) {}
  /** Chosen by admins under Settings > Payments (falls back to PAYMENT_PROVIDER). */
  async name() { return (await this.settings.get('PAYMENT_PROVIDER')) ?? 'demo'; }
  async createCheckout(invoiceNumber: string, amount: number): Promise<CheckoutResult & { provider: string }> {
    const provider = await this.name();
    if (provider === 'demo') return { provider, status: 'SUCCEEDED', providerRef: `demo_${invoiceNumber}_${Date.now()}` };
    throw new BadRequestException('Card payments are not available yet. Please pay by bank transfer.');
  }
}

class PayDto {
  @IsIn(['card', 'bank_transfer']) method: 'card' | 'bank_transfer';
}

@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService, private provider: PaymentProvider, private audit: AuditService, private settings: SettingsService) {}

  async markInvoicePaid(invoiceId: string, actorId: string, ref?: string) {
    const inv = await this.prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    if (inv.status === 'PAID') return inv;
    await this.prisma.payment.updateMany({ where: { invoiceId, status: 'PENDING' }, data: { status: 'SUCCEEDED', completedAt: new Date(), providerRef: ref } });
    const updated = await this.prisma.invoice.update({ where: { id: invoiceId }, data: { status: 'PAID', paidAt: new Date() } });
    await this.audit.log(actorId, 'paid', 'Invoice', invoiceId, { ref });
    return updated;
  }

  async pay(invoiceId: string, u: AuthUser, method: 'card' | 'bank_transfer') {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId }, include: { shipment: true } });
    if (!inv || inv.shipment.shipperId !== u.companyId) throw new ForbiddenException();
    if (inv.status === 'PAID' || inv.status === 'VOID') throw new BadRequestException(`Invoice is ${inv.status.toLowerCase()}`);
    if (method === 'bank_transfer') {
      await this.prisma.payment.create({ data: { invoiceId, provider: 'bank', amount: inv.total, method, status: 'PENDING' } });
      const [bank, name, iban] = await Promise.all(['BANK_NAME', 'BANK_ACCOUNT_NAME', 'BANK_IBAN'].map((k) => this.settings.get(k)));
      const to = iban ? ` to ${name ?? 'Rahelah'}, ${bank ?? ''} IBAN ${iban}`.replace(' ,', ',') : '';
      return { status: 'PENDING', instructions: `Transfer ${inv.total} OMR${to}, quoting ${inv.number}. Operations confirms receipt.` };
    }
    const r = await this.provider.createCheckout(inv.number, Number(inv.total));
    await this.prisma.payment.create({ data: { invoiceId, provider: r.provider, providerRef: r.providerRef, amount: inv.total, method, status: r.status === 'SUCCEEDED' ? 'SUCCEEDED' : 'PENDING', completedAt: r.status === 'SUCCEEDED' ? new Date() : null } });
    if (r.status === 'SUCCEEDED') await this.markInvoicePaid(invoiceId, u.sub, r.providerRef);
    return r;
  }
}

@Controller('invoices')
export class PaymentsController {
  constructor(private payments: PaymentsService) {}

  @Roles(Role.SHIPPER)
  @Post(':id/pay')
  pay(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body() dto: PayDto) {
    return this.payments.pay(id, u, dto.method);
  }
}
