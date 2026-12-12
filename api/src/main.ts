import './env';
import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { uploadDir } from './files/files.controller';
import { serveUploads } from './common/file-links';
import { PrismaErrors } from './common/prisma-errors';

// Tracking log and API call ids are BIGINT; send them as strings in JSON.
(BigInt.prototype as any).toJSON = function () { return this.toString(); };

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'] });
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true });
  app.useGlobalFilters(new PrismaErrors());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.use('/uploads', serveUploads(uploadDir())); // signed, expiring links only (see common/file-links.ts)
  app.set('trust proxy', 1); // behind Caddy: real client IP for API-key allow-lists and audit
  docs(app);
  return app;
}

/** Public OpenAPI docs for the government data API and the MCP endpoint: /api/v1/docs (JSON at /api/v1/docs-json). */
function docs(app: NestExpressApplication) {
  const config = new DocumentBuilder()
    .setTitle('Rahelah API for government and partners')
    .setDescription('Read-only access to registered trucks, truck tracking logs, shipping requests and invoices in the Rahelah freight marketplace (Oman), plus an MCP endpoint for AI agents.\n\n'
      + 'Authenticate with an API key in the `X-API-Key` header. Keys are issued, limited (scopes, IP allow-list, rate limit) and revoked by Rahelah administrators, and every request is logged.\n\n'
      + 'Personal data (driver and contact names and phone numbers) is returned only for keys approved for it, in line with the Oman Personal Data Protection Law (Royal Decree 6/2022). Amounts are in OMR; times are ISO 8601 in UTC.')
    .setVersion('1.0')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-API-Key' }, 'apiKey')
    .addServer('/')
    .build();
  const doc = SwaggerModule.createDocument(app, config);
  doc.paths = Object.fromEntries(Object.entries(doc.paths).filter(([p]) => /^\/api\/v1\/(gov|mcp)/.test(p)));
  SwaggerModule.setup('api/v1/docs', app, doc, { customSiteTitle: 'Rahelah API docs', swaggerOptions: { persistAuthorization: true } });
}

if (require.main === module) {
  createApp().then((app) => app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0'))
    .then(() => console.log(`Wasl API on :${process.env.PORT ?? 3000}/api/v1`));
}
