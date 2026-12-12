import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/** A record id that does not exist is a 404, not a server error (and says nothing about other records). */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaErrors implements ExceptionFilter {
  catch(e: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (e.code === 'P2025') return res.status(HttpStatus.NOT_FOUND).json({ statusCode: 404, message: 'Not found' });
    if (e.code === 'P2002') return res.status(HttpStatus.CONFLICT).json({ statusCode: 409, message: 'This value is already in use' });
    return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, message: 'Internal server error' });
  }
}
