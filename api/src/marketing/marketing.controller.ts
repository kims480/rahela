import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiExcludeController } from '@nestjs/swagger';
import { Prisma, Role, SocialNetwork } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { randomUUID } from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { AuditService } from '../common/audit.service';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { uploadDir } from '../files/files.controller';
import { normCode, PromotionsService } from './promotions';
import { AudienceFilters, NETWORKS, SocialService } from './social.service';

const LANGS = ['ar', 'en', 'ur', 'ar+en', 'all'];
const MEDIA = ['NONE', 'IMAGE', 'VIDEO'];

class PostDto {
  @IsString() @MinLength(2) @MaxLength(120) title: string;
  @IsOptional() @IsString() campaignId?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) textEn?: string;
  @IsOptional() @IsString() @MaxLength(5000) textAr?: string;
  @IsOptional() @IsString() @MaxLength(5000) textUr?: string;
  @IsOptional() @IsIn(LANGS) primaryLang?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) mediaUrls?: string[];
  @IsOptional() @IsIn(MEDIA) mediaType?: string;
  @IsOptional() @IsBoolean() addLink?: boolean;
  @IsOptional() @IsArray() @IsIn(NETWORKS, { each: true }) networks?: SocialNetwork[];
  @IsOptional() @IsString() audienceId?: string | null;
  @IsOptional() @IsString() @MaxLength(120) waTemplate?: string | null;
}
class UpdatePostDto extends PostDto { @IsOptional() @IsString() @MinLength(2) @MaxLength(120) declare title: string }
class ScheduleDto { @IsDateString() at: string }

class CampaignDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsOptional() @Matches(/^[a-z0-9-]{2,40}$/, { message: 'Link name: 2–40 lower-case letters, numbers or dashes' }) slug?: string;
  @IsOptional() @IsIn(['AWARENESS', 'SIGNUPS', 'BOOKINGS', 'REACTIVATION']) objective?: string;
  @IsOptional() @Matches(/^\/[\w\-/?=&]*$/, { message: 'Landing page must start with /' }) landing?: string;
  @IsOptional() @IsDateString() startsAt?: string | null;
  @IsOptional() @IsDateString() endsAt?: string | null;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) budget?: number | null;
  @IsOptional() @IsString() @MaxLength(500) notes?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}
class UpdateCampaignDto extends CampaignDto { @IsOptional() @IsString() @MinLength(2) @MaxLength(80) declare name: string }

class PromoDto {
  @Matches(/^[A-Za-z0-9_-]{3,20}$/, { message: 'Code: 3–20 letters, numbers, dash or underscore' }) code: string;
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @IsIn(['PERCENT', 'FIXED']) kind: 'PERCENT' | 'FIXED';
  @Type(() => Number) @IsNumber() value: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxDiscount?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minSubtotal?: number | null;
  @IsOptional() @IsDateString() startsAt?: string | null;
  @IsOptional() @IsDateString() endsAt?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxUses?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) perCustomer?: number;
  @IsOptional() @IsArray() @IsIn(['PICKUP', 'DYNA', 'CAR_CARRIER'], { each: true }) truckTypes?: any[];
  @IsOptional() @IsArray() @ArrayMaxSize(30) @Matches(/^[^>]{2,40}>[^>]{2,40}$/, { each: true, message: 'Lanes look like Muscat>Sohar' }) lanes?: string[];
  @IsOptional() @IsBoolean() newCustomersOnly?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() campaignId?: string | null;
}
class UpdatePromoDto extends PromoDto {
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{3,20}$/) declare code: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) declare name: string;
  @IsOptional() @IsIn(['PERCENT', 'FIXED']) declare kind: 'PERCENT' | 'FIXED';
  @IsOptional() @Type(() => Number) @IsNumber() declare value: number;
}

class AudienceDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @IsObject() filters: AudienceFilters;
}
class FiltersDto { @IsObject() filters: AudienceFilters }

class BroadcastDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsString() audienceId: string;
  @IsOptional() @IsString() campaignId?: string | null;
  @IsString() @MinLength(2) @MaxLength(120) template: string;
  @IsOptional() @IsString() @MaxLength(120) templateAr?: string | null;
  @IsOptional() @IsString() @MaxLength(120) templateUr?: string | null;
  @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(900, { each: true }) params: string[];
}

class PromoCheckDto {
  @IsString() @MaxLength(30) code: string;
  @IsOptional() @IsString() truckType?: string;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
}
class TokenDto { @IsString() @MaxLength(80) token: string }

const date = (v?: string | null) => (v ? new Date(v) : v === null ? null : undefined);
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'campaign';
const MEDIA_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };

/** Admin: Social media, campaigns, promotions, audiences and WhatsApp broadcasts. */
@ApiExcludeController()
@Roles(Role.ADMIN)
@Controller('ops/social')
export class MarketingController {
  constructor(private prisma: PrismaService, private social: SocialService, private promos: PromotionsService, private audit: AuditService) {}

  @Get('overview') overview() { return this.social.overview(); }
  @Get('connections') connections() { return this.social.connections(); }
  @Post('connections/:network/test') test(@Param('network') n: string) { return this.social.test(n.toUpperCase()); }

  /** Pictures and videos for posts (videos up to 200 MB). Served publicly so the networks can download them. */
  @Post('media')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 200 * 1024 * 1024 } }))
  media(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('file is required');
    const ext = MEDIA_TYPES[file.mimetype];
    if (!ext) throw new BadRequestException('Only JPEG, PNG, WEBP, MP4 or MOV');
    mkdirSync(uploadDir(), { recursive: true });
    const name = `social-${randomUUID()}.${ext}`;
    writeFileSync(join(uploadDir(), name), file.buffer);
    return { url: `/uploads/${name}`, type: file.mimetype.startsWith('video') ? 'VIDEO' : 'IMAGE', size: file.size };
  }

  // ---------- posts ----------
  @Get('posts')
  posts(@Query('status') status?: string) {
    return this.prisma.socialPost.findMany({ where: status ? { status: status as any } : {}, orderBy: { updatedAt: 'desc' }, take: 200,
      include: { deliveries: true, campaign: { select: { id: true, name: true, slug: true } } } });
  }
  @Get('posts/:id')
  async post(@Param('id') id: string) {
    const p = await this.prisma.socialPost.findUnique({ where: { id }, include: { deliveries: true, campaign: true, broadcasts: true } });
    if (!p) throw new NotFoundException('Post not found');
    return { ...p, caption: this.social.caption(p), checks: await this.social.preflight(p) };
  }
  @Post('posts/preflight')
  async preflight(@Body() dto: PostDto) {
    const p = this.postData(dto) as any;
    return { caption: this.social.caption({ textEn: p.textEn ?? '', textAr: p.textAr ?? '', textUr: p.textUr ?? '', primaryLang: p.primaryLang ?? 'ar+en' }),
      checks: await this.social.preflight({ title: dto.title, textEn: '', textAr: '', textUr: '', primaryLang: 'ar+en', mediaType: 'NONE', mediaUrls: [], networks: [], audienceId: null, waTemplate: null, addLink: true, ...p }),
      link: await this.social.trackedLink(dto.campaignId ? await this.prisma.campaign.findUnique({ where: { id: dto.campaignId } }) : null, 'facebook') };
  }
  private postData(dto: Partial<PostDto>) {
    const media = dto.mediaUrls ?? undefined;
    return {
      title: dto.title, campaignId: dto.campaignId === undefined ? undefined : dto.campaignId || null,
      textEn: dto.textEn, textAr: dto.textAr, textUr: dto.textUr, primaryLang: dto.primaryLang,
      mediaUrls: media, mediaType: media && !media.length ? 'NONE' : dto.mediaType, addLink: dto.addLink, networks: dto.networks,
      audienceId: dto.audienceId === undefined ? undefined : dto.audienceId || null, waTemplate: dto.waTemplate === undefined ? undefined : dto.waTemplate || null,
    };
  }
  @Post('posts')
  async createPost(@Body() dto: PostDto, @CurrentUser() u: AuthUser) {
    const p = await this.prisma.socialPost.create({ data: { ...(this.postData(dto) as any), createdById: u.sub } });
    await this.audit.log(u.sub, 'social.post.create', 'SocialPost', p.id);
    return p;
  }
  @Patch('posts/:id')
  async updatePost(@Param('id') id: string, @Body() dto: UpdatePostDto, @CurrentUser() u: AuthUser) {
    const p = await this.prisma.socialPost.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Post not found');
    if (p.status === 'PUBLISHING' || p.status === 'PUBLISHED') throw new BadRequestException('A published post cannot be changed');
    const r = await this.prisma.socialPost.update({ where: { id }, data: this.postData(dto) as any });
    await this.audit.log(u.sub, 'social.post.update', 'SocialPost', id);
    return r;
  }
  @Delete('posts/:id')
  async deletePost(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const p = await this.prisma.socialPost.findUnique({ where: { id }, include: { deliveries: { where: { status: 'PUBLISHED' } } } });
    if (!p) throw new NotFoundException('Post not found');
    if (p.deliveries.length) throw new BadRequestException('This post is live on a network. Delete it there; we keep the record.');
    await this.prisma.$transaction([this.prisma.broadcast.updateMany({ where: { postId: id }, data: { postId: null } }), this.prisma.socialPost.delete({ where: { id } })]);
    await this.audit.log(u.sub, 'social.post.delete', 'SocialPost', id);
    return { ok: true };
  }
  @Post('posts/:id/publish')
  async publish(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const r = await this.social.publish(id, u.sub);
    await this.audit.log(u.sub, 'social.post.publish', 'SocialPost', id, { status: r.status });
    return r;
  }
  @Post('posts/:id/schedule')
  async schedule(@Param('id') id: string, @Body() dto: ScheduleDto, @CurrentUser() u: AuthUser) {
    const r = await this.social.schedule(id, new Date(dto.at));
    await this.audit.log(u.sub, 'social.post.schedule', 'SocialPost', id, { at: dto.at });
    return r;
  }
  @Post('posts/:id/unschedule')
  async unschedule(@Param('id') id: string) {
    const r = await this.prisma.socialPost.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'DRAFT', scheduledAt: null } });
    if (!r.count) throw new BadRequestException('This post is not scheduled');
    return { ok: true };
  }
  @Post('posts/:id/refresh')
  async refresh(@Param('id') id: string) {
    await this.social.refreshInsights({ postId: id });
    return this.prisma.socialPost.findUnique({ where: { id }, include: { deliveries: true } });
  }

  // ---------- campaigns ----------
  @Get('campaigns') campaigns() { return this.social.campaignResults(); }
  @Post('campaigns')
  async createCampaign(@Body() dto: CampaignDto, @CurrentUser() u: AuthUser) {
    let slug = dto.slug || slugify(dto.name);
    for (let i = 2; await this.prisma.campaign.findUnique({ where: { slug } }); i++) slug = `${dto.slug || slugify(dto.name)}-${i}`;
    const c = await this.prisma.campaign.create({ data: { name: dto.name, slug, objective: dto.objective, landing: dto.landing, startsAt: date(dto.startsAt), endsAt: date(dto.endsAt), budget: dto.budget ?? null, notes: dto.notes ?? null, active: dto.active ?? true } });
    await this.audit.log(u.sub, 'campaign.create', 'Campaign', c.id);
    return c;
  }
  @Patch('campaigns/:id')
  async updateCampaign(@Param('id') id: string, @Body() dto: UpdateCampaignDto, @CurrentUser() u: AuthUser) {
    if (dto.slug && (await this.prisma.campaign.findFirst({ where: { slug: dto.slug, NOT: { id } } }))) throw new BadRequestException('Another campaign uses this link name');
    const c = await this.prisma.campaign.update({ where: { id }, data: { name: dto.name, slug: dto.slug, objective: dto.objective, landing: dto.landing, startsAt: date(dto.startsAt), endsAt: date(dto.endsAt), budget: dto.budget, notes: dto.notes, active: dto.active } });
    await this.audit.log(u.sub, 'campaign.update', 'Campaign', id);
    return c;
  }
  @Delete('campaigns/:id')
  async deleteCampaign(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const c = await this.prisma.campaign.findUnique({ where: { id }, include: { _count: { select: { posts: true, promotions: true, broadcasts: true, clicks: true, companies: true } } } });
    if (!c) throw new NotFoundException('Campaign not found');
    const used = Object.values(c._count).some((n) => n > 0);
    if (used) await this.prisma.campaign.update({ where: { id }, data: { active: false } });
    else await this.prisma.campaign.delete({ where: { id } });
    await this.audit.log(u.sub, used ? 'campaign.archive' : 'campaign.delete', 'Campaign', id);
    return { ok: true, archived: used };
  }

  // ---------- promotions ----------
  @Get('promotions')
  async promotions() {
    const ps = await this.prisma.promotion.findMany({ orderBy: { createdAt: 'desc' }, include: { campaign: { select: { id: true, name: true } } } });
    const sums = await this.prisma.promotionRedemption.groupBy({ by: ['promotionId'], _sum: { discount: true }, _count: true });
    return ps.map((p) => { const s = sums.find((x) => x.promotionId === p.id); return { ...p, redemptions: s?._count ?? 0, discountGiven: Number(s?._sum.discount ?? 0) }; });
  }
  private promoData(dto: Partial<PromoDto>) {
    return {
      code: dto.code ? normCode(dto.code) : undefined, name: dto.name, description: dto.description, kind: dto.kind, value: dto.value,
      maxDiscount: dto.maxDiscount, minSubtotal: dto.minSubtotal, startsAt: date(dto.startsAt), endsAt: date(dto.endsAt),
      maxUses: dto.maxUses, perCustomer: dto.perCustomer, truckTypes: dto.truckTypes, lanes: dto.lanes?.map((l) => l.split('>').map((x) => x.trim()).join('>')),
      newCustomersOnly: dto.newCustomersOnly, active: dto.active, campaignId: dto.campaignId === undefined ? undefined : dto.campaignId || null,
    };
  }
  @Post('promotions')
  async createPromo(@Body() dto: PromoDto, @CurrentUser() u: AuthUser) {
    this.promos.validate(dto);
    if (await this.prisma.promotion.findUnique({ where: { code: normCode(dto.code) } })) throw new BadRequestException('This code already exists');
    const p = await this.prisma.promotion.create({ data: this.promoData(dto) as Prisma.PromotionUncheckedCreateInput });
    await this.audit.log(u.sub, 'promotion.create', 'Promotion', p.id, { code: p.code });
    return p;
  }
  @Patch('promotions/:id')
  async updatePromo(@Param('id') id: string, @Body() dto: UpdatePromoDto, @CurrentUser() u: AuthUser) {
    const cur = await this.prisma.promotion.findUnique({ where: { id }, include: { _count: { select: { redemptions: true } } } });
    if (!cur) throw new NotFoundException('Promotion not found');
    if (cur._count.redemptions && ((dto.code && normCode(dto.code) !== cur.code) || (dto.kind && dto.kind !== cur.kind) || (dto.value != null && dto.value !== Number(cur.value)))) {
      throw new BadRequestException('This code has been used: its code and discount cannot change. End it and create a new one.');
    }
    this.promos.validate({ kind: dto.kind ?? cur.kind, value: dto.value ?? Number(cur.value) });
    const p = await this.prisma.promotion.update({ where: { id }, data: this.promoData(dto) as Prisma.PromotionUncheckedUpdateInput });
    await this.audit.log(u.sub, 'promotion.update', 'Promotion', id);
    return p;
  }
  @Delete('promotions/:id')
  async deletePromo(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const used = await this.prisma.promotionRedemption.count({ where: { promotionId: id } });
    if (used) await this.prisma.promotion.update({ where: { id }, data: { active: false } });
    else await this.prisma.promotion.delete({ where: { id } });
    await this.audit.log(u.sub, used ? 'promotion.end' : 'promotion.delete', 'Promotion', id);
    return { ok: true, ended: !!used };
  }

  // ---------- audiences ----------
  @Get('audiences')
  async audiences() {
    const as = await this.prisma.audience.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { broadcasts: true } } } });
    return Promise.all(as.map(async (a) => ({ ...a, size: await this.social.audienceSize(a.filters as AudienceFilters) })));
  }
  @Post('audiences/preview') preview(@Body() dto: FiltersDto) { return this.social.audienceSize(dto.filters); }
  @Post('audiences')
  async createAudience(@Body() dto: AudienceDto) { return this.prisma.audience.create({ data: { name: dto.name, description: dto.description ?? null, filters: dto.filters as any } }); }
  @Patch('audiences/:id')
  async updateAudience(@Param('id') id: string, @Body() dto: AudienceDto) { return this.prisma.audience.update({ where: { id }, data: { name: dto.name, description: dto.description ?? null, filters: dto.filters as any } }); }
  @Delete('audiences/:id')
  async deleteAudience(@Param('id') id: string) {
    if (await this.prisma.broadcast.count({ where: { audienceId: id } })) throw new BadRequestException('This audience has broadcasts and is kept for the record');
    await this.prisma.audience.delete({ where: { id } });
    return { ok: true };
  }

  // ---------- broadcasts ----------
  @Get('broadcasts')
  broadcasts() {
    return this.prisma.broadcast.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { audience: { select: { id: true, name: true } }, campaign: { select: { id: true, name: true } } } });
  }
  @Post('broadcasts')
  async createBroadcast(@Body() dto: BroadcastDto, @CurrentUser() u: AuthUser) {
    return this.prisma.broadcast.create({ data: { name: dto.name, audienceId: dto.audienceId, campaignId: dto.campaignId || null, template: dto.template.trim(),
      templateAr: dto.templateAr?.trim() || null, templateUr: dto.templateUr?.trim() || null, params: dto.params, createdById: u.sub } });
  }
  @Post('broadcasts/:id/send')
  async sendBroadcast(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    const r = await this.social.sendBroadcast(id);
    await this.audit.log(u.sub, 'broadcast.send', 'Broadcast', id, { sent: r.sent, failed: r.failed });
    return r;
  }
  @Post('broadcasts/:id/schedule')
  async scheduleBroadcast(@Param('id') id: string, @Body() dto: ScheduleDto) {
    const at = new Date(dto.at);
    if (!(at.getTime() > Date.now() + 30_000)) throw new BadRequestException('Pick a time in the future');
    const r = await this.prisma.broadcast.updateMany({ where: { id, status: { in: ['DRAFT', 'SCHEDULED'] } }, data: { status: 'SCHEDULED', scheduledAt: at } });
    if (!r.count) throw new BadRequestException('Only drafts can be scheduled');
    return { ok: true };
  }
  @Delete('broadcasts/:id')
  async deleteBroadcast(@Param('id') id: string) {
    const r = await this.prisma.broadcast.deleteMany({ where: { id, status: { in: ['DRAFT', 'SCHEDULED'] } } });
    if (!r.count) throw new BadRequestException('A sent broadcast is kept for the record');
    return { ok: true };
  }
}

/** Shipper promo check, tracked links and opt-out links. */
@ApiExcludeController()
@Controller()
export class MarketingPublicController {
  constructor(private social: SocialService, private promos: PromotionsService) {}

  @Post('promotions/check')
  check(@Body() dto: PromoCheckDto, @CurrentUser() u: AuthUser) {
    return this.promos.check(dto.code, { companyId: u.companyId, truckType: dto.truckType, from: dto.from, to: dto.to });
  }

  @Public()
  @Get('public/go/:slug')
  go(@Param('slug') slug: string, @Query('s') s?: string) { return this.social.click(slug, s); }

  @Public()
  @Post('public/unsubscribe')
  unsubscribe(@Body() dto: TokenDto) { return this.social.unsubscribe(dto.token); }
}
