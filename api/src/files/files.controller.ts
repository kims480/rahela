import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
export const uploadDir = () => process.env.UPLOAD_DIR ?? './uploads';

/**
 * Photo, signature and document uploads. Stored on local disk for the pilot;
 * swap for encrypted object storage (S3-compatible) with signed URLs in production.
 */
@Controller('files')
export class FilesController {
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('file is required');
    const ext = TYPES[file.mimetype];
    if (!ext) throw new BadRequestException('Only JPEG, PNG, WEBP or PDF');
    mkdirSync(uploadDir(), { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    writeFileSync(join(uploadDir(), name), file.buffer);
    return { url: `/uploads/${name}` };
  }
}
