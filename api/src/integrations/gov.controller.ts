import { Controller, Get, Param, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ApiClient } from '@prisma/client';
import { Public } from '../common/auth';
import { ApiCallLogger, ApiKeyGuard, ApiScope, Client } from './api-keys';
import { GovService, ListQuery } from './gov.service';

const From = ApiQuery({ name: 'from', required: false, description: 'ISO date/time, inclusive (e.g. 2026-12-01)' });
const To = ApiQuery({ name: 'to', required: false, description: 'ISO date/time, inclusive' });
const Page = ApiQuery({ name: 'page', required: false, description: 'Page number, from 1' });
const Limit = ApiQuery({ name: 'limit', required: false, description: 'Rows per page, up to 500 (default 100)' });

/**
 * Read-only API for the Ministry of Transport, Communications and IT and other authorised bodies.
 * Authenticate with an API key issued in Ops > Integrations. Every request is logged.
 */
@ApiTags('Government data API')
@ApiSecurity('apiKey')
@ApiHeader({ name: 'X-API-Key', required: true, description: 'Your key, rhl_live_…' })
@Public()
@UseGuards(ApiKeyGuard)
@UseInterceptors(ApiCallLogger)
@Controller('gov')
export class GovController {
  constructor(private gov: GovService) {}

  @Get('trucks')
  @ApiScope('trucks')
  @ApiOperation({ summary: 'Registered trucks', description: 'Plate, type, capacity, owner company (CR), permits with expiry, and last known position.' })
  @ApiQuery({ name: 'plate', required: false, description: 'Filter by plate (contains)' }) @Page @Limit
  trucks(@Query() q: ListQuery) { return this.gov.trucks(q); }

  @Get('tracking')
  @ApiScope('tracking')
  @ApiOperation({ summary: 'Truck tracking logs', description: 'Every GPS point recorded while trucks are on Rahelah jobs, oldest first. Page with `after` = the `next` value of the previous response.' })
  @ApiQuery({ name: 'plate', required: false, description: 'One truck only (exact plate)' }) @From @To
  @ApiQuery({ name: 'after', required: false, description: 'Cursor: the `next` value from the previous page' })
  @ApiQuery({ name: 'limit', required: false, description: 'Points per page, up to 5000 (default 500)' })
  tracking(@Query() q: ListQuery) { return this.gov.tracking(q); }

  @Get('shipments')
  @ApiScope('shipments')
  @ApiOperation({ summary: 'All shipping requests', description: 'Every request in the platform with route, cargo, vehicle, carrier, status and invoice. Driver and contact details only for keys approved for personal data.' })
  @ApiQuery({ name: 'status', required: false, description: 'REQUESTED, QUOTED, NO_CARRIER, BOOKED, ASSIGNED, EN_ROUTE, AT_PICKUP, LOADED, IN_TRANSIT, AT_DROPOFF, DELIVERED, DISPUTED, CANCELLED, EXPIRED' })
  @From @To @Page @Limit
  shipments(@Query() q: ListQuery, @Client() c: ApiClient) { return this.gov.shipments(q, c); }

  @Get('shipments/:ref')
  @ApiScope('shipments')
  @ApiOperation({ summary: 'One shipment with all milestones', description: 'By reference, e.g. RHL-1042.' })
  shipment(@Param('ref') ref: string, @Client() c: ApiClient) { return this.gov.shipment(ref, c); }

  @Get('transport-documents')
  @ApiScope('shipments')
  @ApiOperation({ summary: 'Transport documents (Article 20 bis)', description: 'Every transport document (وثيقة النقل) issued at loading: place, date and time of issue, copies, sender, recipient, transporter and licence, delivery place and date, cargo type, weight, nature, marks, quantity and value, hazardous declaration, charges and payer, additional expenses, carrier reservations and authority notes. Frozen as issued.' })
  @ApiQuery({ name: 'plate', required: false, description: 'One truck only (exact plate)' }) @From @To @Page @Limit
  transportDocuments(@Query() q: ListQuery, @Client() c: ApiClient) { return this.gov.transportDocuments(q, c); }

  @Get('invoices')
  @ApiScope('invoices')
  @ApiOperation({ summary: 'Invoices', description: 'Number, shipment, shipper and carrier (company and CR), subtotal, VAT 5 %, total, status and dates. Amounts in OMR.' })
  @ApiQuery({ name: 'status', required: false, description: 'ISSUED, PAID, OVERDUE, VOID' }) @From @To @Page @Limit
  invoices(@Query() q: ListQuery) { return this.gov.invoices(q); }
}
