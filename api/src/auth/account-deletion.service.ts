import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, Role, ShipmentStatus as S } from '@prisma/client';
import { rmSync } from 'fs';
import { basename, join } from 'path';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { uploadDir } from '../files/files.controller';
import { SessionsService } from './sessions.service';

/** A shipment in one of these states needs nobody any more. */
const CLOSED: S[] = [S.DELIVERED, S.CANCELLED, S.EXPIRED];

/**
 * "Delete my account" (Google Play user data policy, Oman PDPL).
 * Everything that identifies the person is erased. The User row stays as an empty shell because
 * consignment notes, invoices and the audit chain point at it and must be kept by law.
 * What is erased and kept is described to users on /delete-account and /privacy: keep them in step.
 */
@Injectable()
export class AccountDeletionService {
  constructor(private prisma: PrismaService, private sessions: SessionsService, private audit: AuditService) {}

  async deleteMe(u: AuthUser) {
    if (u.role === Role.ADMIN || u.role === Role.DISPATCHER) throw new ForbiddenException('Staff accounts are removed by an admin.');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.sub }, include: { documents: { select: { fileUrl: true } } } });
    const companyId = user.companyId;
    const files = user.documents.map((d) => d.fileUrl);

    await this.prisma.$transaction(async (tx) => {
      const lastInCompany = !!companyId && (await tx.user.count({ where: { companyId, active: true, id: { not: user.id } } })) === 0;
      // A load on the road still needs its driver, and a company its contact.
      const open: Prisma.ShipmentWhereInput[] = [{ driverId: user.id }];
      if (lastInCompany) open.push({ shipperId: companyId }, { carrierId: companyId });
      if (await tx.shipment.count({ where: { status: { notIn: CLOSED }, OR: open } })) {
        throw new BadRequestException('You still have open shipments. Finish or cancel them first, then delete your account.');
      }

      await tx.document.deleteMany({ where: { userId: user.id } });
      await tx.notification.deleteMany({ where: { userId: user.id } });
      await tx.device.deleteMany({ where: { userId: user.id } });
      await tx.broadcastMessage.deleteMany({ where: { userId: user.id } });
      await tx.credential.deleteMany({ where: { userId: user.id } });
      await tx.mfaFactor.deleteMany({ where: { userId: user.id } });
      await tx.otpCode.deleteMany({ where: { phone: user.phone } });
      await tx.messageLog.deleteMany({ where: { phone: user.phone } });
      await tx.locationPing.deleteMany({ where: { driverId: user.id, shipmentId: null } });
      await tx.feedback.updateMany({ where: { userId: user.id }, data: { userId: null } });
      await tx.user.update({
        where: { id: user.id },
        data: {
          phone: `deleted-${user.id}`, username: null, email: null, name: 'Deleted user', active: false,
          messaging: false, marketingOptIn: false, marketingOptInAt: null, trainingRef: null,
        },
      });

      if (lastInCompany) {
        const docs = await tx.document.findMany({ where: { OR: [{ companyId }, { vehicle: { carrierId: companyId } }] }, select: { id: true, fileUrl: true } });
        files.push(...docs.map((d) => d.fileUrl));
        await tx.document.deleteMany({ where: { id: { in: docs.map((d) => d.id) } } });
        // Trading records name the company, so it keeps its name and CR once it has any.
        const traded = await tx.shipment.count({ where: { OR: [{ shipperId: companyId }, { carrierId: companyId }] } });
        await tx.company.update({
          where: { id: companyId },
          data: { status: 'SUSPENDED', ...(traded ? {} : { name: 'Deleted company', crNumber: null, city: null, licenseNo: null, contractNo: null }) },
        });
      }
    });

    for (const f of files) if (f?.startsWith('/uploads/')) rmSync(join(uploadDir(), basename(f)), { force: true });
    await this.sessions.revokeUser(user.id);
    await this.prisma.refreshToken.deleteMany({ where: { userId: user.id } });
    await this.audit.log(user.id, 'account.deleted', 'User', user.id, { role: user.role });
    return { deleted: true };
  }
}
