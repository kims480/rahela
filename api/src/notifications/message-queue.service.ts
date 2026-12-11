import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { MessagingService } from './messaging.service';

type Job = { phone: string; ref: string; text: string; lang: string };

/**
 * Shipment updates by WhatsApp/SMS go through a Redis queue (BullMQ): if a provider is down,
 * the message is retried 5 times over about 15 minutes instead of being lost, and either
 * API copy can deliver it. Without REDIS_URL, messages are sent straight away as before.
 * Sign-in codes are not queued: the person is waiting and needs an answer now.
 */
@Injectable()
export class MessageQueue implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('MessageQueue');
  private queue?: Queue<Job>;
  private worker?: Worker<Job>;
  private conn?: Redis;

  constructor(private messaging: MessagingService) {}

  onModuleInit() {
    const url = process.env.REDIS_URL;
    if (!url) return;
    this.conn = new Redis(url, { maxRetriesPerRequest: null });
    this.conn.on('error', () => undefined);
    this.queue = new Queue<Job>('messages', {
      connection: this.conn,
      defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: 1000, removeOnFail: 5000 },
    });
    this.worker = new Worker<Job>('messages', async (job) => {
      const { phone, ref, text, lang } = job.data;
      const ch = await this.messaging.update(phone, ref, text, lang);
      if (!ch) throw new Error(`not delivered to ${phone}`);
      return ch;
    }, { connection: this.conn.duplicate({ maxRetriesPerRequest: null }), concurrency: 5 });
    this.worker.on('failed', (job, err) => this.log.warn(`attempt ${job?.attemptsMade} for ${job?.data.ref}: ${err.message}`));
  }

  async update(phone: string, ref: string, text: string, lang = 'en') {
    if (this.queue) {
      try { await this.queue.add('update', { phone, ref, text, lang }); return; } catch (e: any) { this.log.warn(`queue unavailable, sending now: ${e.message}`); }
    }
    await this.messaging.update(phone, ref, text, lang).catch(() => null);
  }

  /** Counts for the admin system page. */
  async stats() {
    if (!this.queue) return null;
    try { return await this.queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed'); } catch { return null; }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
    this.conn?.disconnect();
  }
}
