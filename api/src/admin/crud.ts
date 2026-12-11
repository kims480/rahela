import { CompanyType, InvoiceStatus, PaymentStatus, PayoutStatus, QuoteStatus, Role, ShipmentStatus, TruckType, CargoType, VerificationStatus } from '@prisma/client';

export type FieldType = 'string' | 'text' | 'number' | 'decimal' | 'int' | 'bool' | 'date' | 'enum' | 'ref' | 'phone' | 'email';
export interface Field {
  key: string; label: string; type: FieldType;
  options?: string[];            // enum values
  ref?: string;                  // entity id for type 'ref'
  required?: boolean;            // on create
  create?: boolean;              // shown on create (default true)
  edit?: boolean;                // editable (default true)
  list?: boolean;                // column in the table
}
/**
 * How "delete" behaves. hard = remove the row (only when nothing depends on it);
 * otherwise the record is kept and set to the given state, so books and history stay intact.
 */
export interface Entity {
  id: string; model: string; label: string; plural: string; icon: string;
  search: string[]; orderBy: Record<string, 'asc' | 'desc'>;
  fields: Field[];
  include?: Record<string, unknown>;
  display: (r: any) => string;
  canCreate: boolean;
  remove: { mode: 'hard' } | { mode: 'soft'; data: Record<string, unknown>; label: string } | { mode: 'none' };
  /** Relations that block a hard delete (model counts). */
  blockers?: string[];
  /** When blockers exist, keep the record and set this instead. */
  blockedSoft?: { data: Record<string, unknown>; label: string };
}

const E = (o: Record<string, string>) => Object.values(o);

export const ENTITIES: Entity[] = [
  { id: 'companies', model: 'company', label: 'Company', plural: 'Companies', icon: 'domain', canCreate: true,
    search: ['name', 'crNumber', 'city'], orderBy: { createdAt: 'desc' }, display: (r) => r.name,
    blockers: ['users', 'vehicles', 'shipments', 'carrierJobs', 'quotes', 'payouts', 'documents'],
    remove: { mode: 'hard' }, blockedSoft: { data: { status: 'SUSPENDED' }, label: 'Suspended' },
    fields: [
      { key: 'name', label: 'Name', type: 'string', required: true, list: true },
      { key: 'type', label: 'Type', type: 'enum', options: E(CompanyType), required: true, list: true, edit: false },
      { key: 'crNumber', label: 'CR number', type: 'string', list: true },
      { key: 'city', label: 'City', type: 'string', list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(VerificationStatus), list: true },
      { key: 'rating', label: 'Rating', type: 'decimal' },
      { key: 'creditLimit', label: 'Credit limit (OMR)', type: 'decimal' },
      { key: 'licenseNo', label: 'Transport licence no.', type: 'string' },
      { key: 'licenseExpiry', label: 'Licence expiry', type: 'date' },
      { key: 'createdAt', label: 'Created', type: 'date', create: false, edit: false, list: true },
    ] },
  { id: 'users', model: 'user', label: 'User', plural: 'Users', icon: 'group', canCreate: true,
    search: ['name', 'phone', 'email', 'username'], orderBy: { createdAt: 'desc' }, display: (r) => `${r.name} · ${r.phone}`,
    include: { company: { select: { name: true } } },
    blockers: ['driverJobs', 'dispatched', 'events'],
    remove: { mode: 'soft', data: { active: false }, label: 'Deactivated' },
    fields: [
      { key: 'name', label: 'Name', type: 'string', required: true, list: true },
      { key: 'phone', label: 'Phone', type: 'phone', required: true, list: true },
      { key: 'email', label: 'Email', type: 'email', list: true },
      { key: 'username', label: 'Username', type: 'string' },
      { key: 'role', label: 'Role', type: 'enum', options: E(Role), required: true, list: true },
      { key: 'companyId', label: 'Company', type: 'ref', ref: 'companies', list: true },
      { key: 'language', label: 'Language', type: 'enum', options: ['en', 'ar'] },
      { key: 'messaging', label: 'WhatsApp/SMS updates', type: 'bool' },
      { key: 'active', label: 'Active', type: 'bool', list: true },
    ] },
  { id: 'vehicles', model: 'vehicle', label: 'Vehicle', plural: 'Vehicles', icon: 'local_shipping', canCreate: true,
    search: ['plate'], orderBy: { plate: 'asc' }, display: (r) => r.plate,
    include: { carrier: { select: { name: true } } },
    blockers: ['shipments'],
    remove: { mode: 'soft', data: { active: false }, label: 'Deactivated' },
    fields: [
      { key: 'plate', label: 'Plate', type: 'string', required: true, list: true },
      { key: 'truckType', label: 'Vehicle', type: 'enum', options: E(TruckType), required: true, list: true },
      { key: 'capacityT', label: 'Capacity (t)', type: 'decimal', required: true, list: true },
      { key: 'carrierId', label: 'Carrier', type: 'ref', ref: 'companies', required: true, list: true },
      { key: 'active', label: 'Active', type: 'bool', list: true },
    ] },
  { id: 'documents', model: 'document', label: 'Document', plural: 'Documents', icon: 'description', canCreate: true,
    search: ['kind', 'number'], orderBy: { createdAt: 'desc' }, display: (r) => `${r.kind} ${r.number ?? ''}`,
    include: { company: { select: { name: true } }, vehicle: { select: { plate: true } } },
    remove: { mode: 'hard' },
    fields: [
      { key: 'kind', label: 'Kind', type: 'enum', options: ['CR', 'NAQL_CARD', 'VEHICLE_REG', 'INSURANCE', 'DRIVER_LICENSE', 'ID'], required: true, list: true },
      { key: 'number', label: 'Number', type: 'string', list: true },
      { key: 'expiresAt', label: 'Expires', type: 'date', list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(VerificationStatus), list: true },
      { key: 'fileUrl', label: 'File', type: 'string' },
      { key: 'companyId', label: 'Company', type: 'ref', ref: 'companies', list: true },
      { key: 'vehicleId', label: 'Vehicle', type: 'ref', ref: 'vehicles', list: true },
    ] },
  { id: 'shipments', model: 'shipment', label: 'Shipment', plural: 'Shipments', icon: 'package_2', canCreate: false,
    search: ['ref', 'pickupCity', 'dropCity', 'pickupAddress', 'dropAddress'], orderBy: { createdAt: 'desc' }, display: (r) => r.ref,
    include: { shipper: { select: { name: true } }, carrier: { select: { name: true } }, vehicle: { select: { plate: true } } },
    remove: { mode: 'soft', data: { status: 'CANCELLED' }, label: 'Cancelled' },
    fields: [
      { key: 'ref', label: 'Reference', type: 'string', edit: false, create: false, list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(ShipmentStatus), list: true },
      { key: 'shipperId', label: 'Shipper', type: 'ref', ref: 'companies', list: true, edit: false },
      { key: 'pickupCity', label: 'Pickup city', type: 'string', list: true },
      { key: 'pickupAddress', label: 'Pickup address', type: 'string' },
      { key: 'dropCity', label: 'Drop-off city', type: 'string', list: true },
      { key: 'dropAddress', label: 'Drop-off address', type: 'string' },
      { key: 'pickupAt', label: 'Pickup time', type: 'date', list: true },
      { key: 'truckType', label: 'Vehicle', type: 'enum', options: E(TruckType) },
      { key: 'cargoType', label: 'Cargo', type: 'enum', options: E(CargoType) },
      { key: 'weightT', label: 'Weight (t)', type: 'decimal' },
      { key: 'distanceKm', label: 'Distance (km)', type: 'int' },
      { key: 'cargoNotes', label: 'Notes', type: 'text' },
      { key: 'contactName', label: 'Site contact', type: 'string' },
      { key: 'contactPhone', label: 'Contact phone', type: 'phone' },
      { key: 'consigneeName', label: 'Recipient name', type: 'string' },
      { key: 'consigneePhone', label: 'Recipient phone', type: 'phone' },
      { key: 'expectedDeliveryAt', label: 'Expected delivery', type: 'date' },
      { key: 'cargoDescription', label: 'Cargo description', type: 'string' },
      { key: 'cargoMarks', label: 'Identification marks', type: 'string' },
      { key: 'packages', label: 'Quantity', type: 'int' },
      { key: 'packageType', label: 'Unit', type: 'string' },
      { key: 'declaredValue', label: 'Declared value (OMR)', type: 'decimal' },
      { key: 'hazardous', label: 'Hazardous goods', type: 'bool' },
      { key: 'unNumber', label: 'UN number', type: 'string' },
      { key: 'hazardClass', label: 'Hazard class', type: 'string' },
      { key: 'payer', label: 'Charges paid by', type: 'enum', options: ['SENDER', 'RECIPIENT'] },
      { key: 'authorityNotes', label: 'Information for authorities', type: 'text' },
      { key: 'waybillNo', label: 'Transport document no.', type: 'string', edit: false, create: false, list: true },
      { key: 'carrierId', label: 'Carrier', type: 'ref', ref: 'companies', list: true },
      { key: 'vehicleId', label: 'Vehicle', type: 'ref', ref: 'vehicles' },
      { key: 'driverId', label: 'Driver', type: 'ref', ref: 'users' },
    ] },
  { id: 'quotes', model: 'quote', label: 'Quote', plural: 'Quotes', icon: 'request_quote', canCreate: false,
    search: [], orderBy: { createdAt: 'desc' }, display: (r) => `${r.shipment?.ref ?? ''} · ${r.total}`,
    include: { shipment: { select: { ref: true } }, carrier: { select: { name: true } } },
    remove: { mode: 'soft', data: { status: 'EXPIRED' }, label: 'Expired' },
    fields: [
      { key: 'shipmentId', label: 'Shipment', type: 'ref', ref: 'shipments', edit: false, list: true },
      { key: 'carrierId', label: 'Carrier', type: 'ref', ref: 'companies', edit: false, list: true },
      { key: 'total', label: 'Total (OMR)', type: 'decimal', edit: false, list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(QuoteStatus), list: true },
      { key: 'validUntil', label: 'Valid until', type: 'date', list: true },
      { key: 'arrivalFrom', label: 'Arrival from', type: 'date' },
      { key: 'arrivalTo', label: 'Arrival to', type: 'date' },
    ] },
  { id: 'invoices', model: 'invoice', label: 'Invoice', plural: 'Invoices', icon: 'receipt_long', canCreate: false,
    search: ['number'], orderBy: { issuedAt: 'desc' }, display: (r) => r.number,
    include: { shipment: { select: { ref: true } } },
    remove: { mode: 'soft', data: { status: 'VOID' }, label: 'Voided' },
    fields: [
      { key: 'number', label: 'Number', type: 'string', edit: false, list: true },
      { key: 'shipmentId', label: 'Shipment', type: 'ref', ref: 'shipments', edit: false, list: true },
      { key: 'total', label: 'Total (OMR)', type: 'decimal', edit: false, list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(InvoiceStatus), list: true },
      { key: 'dueDate', label: 'Due', type: 'date', list: true },
      { key: 'paidAt', label: 'Paid', type: 'date' },
    ] },
  { id: 'payments', model: 'payment', label: 'Payment', plural: 'Customer payments', icon: 'payments', canCreate: false,
    search: ['providerRef', 'method'], orderBy: { createdAt: 'desc' }, display: (r) => `${r.amount} · ${r.method}`,
    include: { invoice: { select: { number: true } } },
    remove: { mode: 'soft', data: { status: 'FAILED' }, label: 'Marked failed' },
    fields: [
      { key: 'invoiceId', label: 'Invoice', type: 'ref', ref: 'invoices', edit: false, list: true },
      { key: 'amount', label: 'Amount (OMR)', type: 'decimal', edit: false, list: true },
      { key: 'method', label: 'Method', type: 'string', edit: false, list: true },
      { key: 'providerRef', label: 'Reference', type: 'string', list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(PaymentStatus), list: true },
    ] },
  { id: 'payouts', model: 'payout', label: 'Payout', plural: 'Carrier payouts', icon: 'account_balance', canCreate: false,
    search: [], orderBy: { scheduledOn: 'desc' }, display: (r) => `${r.shipment?.ref ?? ''} · ${r.amount}`,
    include: { shipment: { select: { ref: true } }, carrier: { select: { name: true } } },
    remove: { mode: 'soft', data: { status: 'ON_HOLD' }, label: 'Put on hold' },
    fields: [
      { key: 'shipmentId', label: 'Shipment', type: 'ref', ref: 'shipments', edit: false, list: true },
      { key: 'carrierId', label: 'Carrier', type: 'ref', ref: 'companies', edit: false, list: true },
      { key: 'amount', label: 'Amount (OMR)', type: 'decimal', list: true },
      { key: 'scheduledOn', label: 'Scheduled', type: 'date', list: true },
      { key: 'status', label: 'Status', type: 'enum', options: E(PayoutStatus), list: true },
      { key: 'paidAt', label: 'Paid', type: 'date' },
    ] },
];
