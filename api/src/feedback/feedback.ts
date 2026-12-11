import { Body, Controller, Get, HttpException, HttpStatus, Injectable, Logger, NotFoundException, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiExcludeController } from '@nestjs/swagger';
import { Feedback, Role } from '@prisma/client';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { clientIp } from '../integrations/api-keys';

class FeedbackDto {
  @IsIn(['BUG', 'IDEA', 'OTHER']) kind: string;
  @IsString() @MinLength(5) @MaxLength(4000) message: string;
  @IsOptional() @IsString() @MaxLength(300) page?: string;
  @IsOptional() @IsString() @MaxLength(40) appVersion?: string;
  @IsOptional() @IsIn(['web', 'android', 'ios']) platform?: string;
  @IsOptional() @IsString() @MaxLength(300) device?: string;
  @IsOptional() @IsString() @MaxLength(200) screenshot?: string;
}
class FeedbackStatusDto { @IsIn(['NEW', 'TRIAGED', 'FIXED', 'CLOSED']) status: string; }

/** Removes personal data before anything leaves for GitHub (PDPL): phones, emails, tokens, keys, long digit runs. */
export function redact(s: string) {
  return s
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]')
    .replace(/rhl_live_[\w-]+/g, '[api-key]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\+?\d[\d\s-]{7,}\d/g, '[number]');
}

@Injectable()
export class FeedbackService {
  private log = new Logger('Feedback');
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  /** Opens a GitHub issue for a bug report. Never throws; the error is saved on the report. */
  async toGitHub(f: Feedback) {
    if (f.kind !== 'BUG' || (await this.settings.get('GITHUB_ISSUES')) !== 'on') return f;
    const token = await this.settings.get('GITHUB_TOKEN'), repo = (await this.settings.get('GITHUB_REPO')) ?? 'kims480/rahela';
    if (!token) return this.prisma.feedback.update({ where: { id: f.id }, data: { issueError: 'No GitHub token in Settings' } });
    const msg = redact(f.message);
    const title = `[app bug] ${msg.split('\n')[0].slice(0, 80)}`;
    const area = f.platform === 'web' ? (f.page?.startsWith('/ops') ? 'web/app/ops' : f.page?.startsWith('/carrier') ? 'web/app/carrier' : f.page?.startsWith('/app') ? 'web/app/app' : 'web/app') : 'mobile/lib';
    const body = [
      '### What the user reported', '', msg, '',
      '### Context', '',
      `| | |`, `|---|---|`,
      `| Where | \`${redact(f.page ?? 'unknown')}\` |`, `| Platform | ${f.platform ?? 'unknown'} |`, `| App version | ${f.appVersion ?? 'unknown'} |`,
      `| Device | ${redact(f.device ?? 'unknown').slice(0, 160)} |`, `| User role | ${f.role ?? 'visitor'} |`, `| Reported | ${f.createdAt.toISOString()} |`,
      `| Report id | \`${f.id}\` (screenshot, if any, is in Ops > Feedback; not attached here for privacy) |`, '',
      '### For the coding agent', '',
      `- Likely area: \`${area}\` (API in \`api/src\`, NestJS + Prisma; web in \`web/\`, Next.js 15; mobile in \`mobile/\`, Flutter).`,
      '- Reproduce first, add or extend a test (`api/test/*.spec.ts` or the web build), then fix.',
      '- Keep English and Arabic (`web/lib/ar.ts`) strings in step.',
      '- Open a pull request for human review. Do not merge to `main`; merging deploys to production.',
      '', '_Personal data (names, phone numbers, emails, tokens) was removed automatically before this issue was created._',
    ].join('\n');
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'rahelah-feedback' },
        body: JSON.stringify({ title, body, labels: ((await this.settings.get('GITHUB_LABELS')) ?? 'bug,from-app').split(',').map((x) => x.trim()).filter(Boolean) }),
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? `GitHub answered ${r.status}`);
      return this.prisma.feedback.update({ where: { id: f.id }, data: { issueNumber: j.number, issueUrl: j.html_url, issueError: null } });
    } catch (e: any) {
      this.log.warn(`GitHub issue failed: ${e.message}`);
      return this.prisma.feedback.update({ where: { id: f.id }, data: { issueError: String(e.message).slice(0, 300) } });
    }
  }
}

@ApiExcludeController()
@Controller()
export class FeedbackController {
  constructor(private prisma: PrismaService, private svc: FeedbackService, private jwt: JwtService, private cache: CacheService, private audit: AuditService) {}

  /** Anyone can send feedback (signed-in users are linked to it). Limited to 10 per hour per user or address. */
  @Public()
  @Post('feedback')
  async create(@Body() dto: FeedbackDto, @Req() req: any) {
    let u: AuthUser | null = null;
    const h: string | undefined = req.headers.authorization;
    if (h?.startsWith('Bearer ')) { try { u = this.jwt.verify<AuthUser>(h.slice(7)); } catch { /* treated as visitor */ } }
    if ((await this.cache.hit(`fb:${u?.sub ?? clientIp(req)}`, 3600)) > 10) throw new HttpException('Too many reports. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    const screenshot = dto.screenshot && /^\/uploads\/[\w-]+\.(png|jpe?g|webp)$/.test(dto.screenshot) ? dto.screenshot : null;
    const f = await this.prisma.feedback.create({ data: { ...dto, screenshot, userId: u?.sub ?? null, role: u?.role ?? null } });
    const done = await this.svc.toGitHub(f);
    return { id: f.id, issue: done.issueNumber ? { number: done.issueNumber, url: done.issueUrl } : null };
  }

  @Roles(Role.DISPATCHER)
  @Get('ops/feedback')
  async list(@Query('status') status?: string, @Query('kind') kind?: string) {
    const rows = await this.prisma.feedback.findMany({ where: { ...(status ? { status } : {}), ...(kind ? { kind } : {}) }, orderBy: { createdAt: 'desc' }, take: 300 });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
    const n = new Map(users.map((x) => [x.id, x.name]));
    return rows.map((r) => ({ ...r, userName: r.userId ? n.get(r.userId) ?? null : null }));
  }

  @Roles(Role.DISPATCHER)
  @Patch('ops/feedback/:id')
  async status(@Param('id') id: string, @Body() dto: FeedbackStatusDto, @CurrentUser() u: AuthUser) {
    const f = await this.prisma.feedback.update({ where: { id }, data: { status: dto.status } }).catch(() => { throw new NotFoundException(); });
    await this.audit.log(u.sub, `feedback:${dto.status}`, 'Feedback', id);
    return f;
  }

  /** Send (or resend) a report to GitHub, e.g. after the token was added, or an idea worth tracking. */
  @Roles(Role.ADMIN)
  @Post('ops/feedback/:id/github')
  async github(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const f = await this.prisma.feedback.findUnique({ where: { id } });
    if (!f) throw new NotFoundException();
    const r = await this.svc.toGitHub({ ...f, kind: 'BUG' });
    await this.audit.log(u.sub, 'feedback.github', 'Feedback', id, { issue: r.issueNumber });
    return r;
  }
}
