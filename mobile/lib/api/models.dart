import '../i18n.dart';

double _d(dynamic v) => v == null ? 0 : (v is num ? v.toDouble() : double.tryParse(v.toString()) ?? 0);
DateTime? _dt(dynamic v) => v == null ? null : DateTime.tryParse(v.toString())?.toLocal();

const statusLabels = {
  'REQUESTED': 'Waiting for quote',
  'QUOTED': 'Quote ready',
  'BOOKED': 'Booked',
  'ASSIGNED': 'Truck confirmed',
  'EN_ROUTE': 'On the way to pickup',
  'AT_PICKUP': 'At pickup',
  'LOADED': 'Loaded',
  'IN_TRANSIT': 'In transit',
  'AT_DROPOFF': 'At drop-off',
  'DELIVERED': 'Delivered',
  'CANCELLED': 'Cancelled',
  'NO_CARRIER': 'No carrier found',
  'EXPIRED': 'Expired',
  'DISPUTED': 'Disputed',
};

/// Problem types a driver or shipper can report (matches the API's IncidentType).
const incidentLabels = {
  'BREAKDOWN': 'Breakdown',
  'ACCIDENT': 'Accident',
  'DELAY': 'Delay',
  'DAMAGE': 'Damaged goods',
  'SHORTAGE': 'Missing items',
  'REFUSED': 'Refused at delivery',
  'OTHER': 'Something else',
};
const incidentStatusLabels = {'OPEN': 'Open', 'IN_REVIEW': 'In review', 'RESOLVED': 'Resolved', 'REJECTED': 'Closed'};

class Incident {
  final String id, ref, type, status, description;
  final bool dispute;
  final String? resolution;
  final DateTime? createdAt;
  Incident(Map<String, dynamic> j)
      : id = j['id'] ?? '',
        ref = j['ref'] ?? '',
        type = j['type'] ?? 'OTHER',
        status = j['status'] ?? 'OPEN',
        description = j['description'] ?? '',
        dispute = j['dispute'] == true,
        resolution = j['resolution'],
        createdAt = _dt(j['createdAt']);
  bool get isOpen => status == 'OPEN' || status == 'IN_REVIEW';
  String get typeLabel => incidentLabels[type] ?? type;
}

const cargoLabels = {
  'STEEL': 'Steel',
  'BUILDING_MATERIALS': 'Building materials',
  'PIPES': 'Pipes',
  'PALLETISED': 'Palletised goods',
  'VEHICLES': 'Vehicles',
  'OTHER': 'Other',
};

// PRD FR-010: vehicle categories, in the PRD's order.
const truckLabels = {'PICKUP': 'Pickup', 'CAR_CARRIER': 'Car carrier', 'DYNA': 'Dyna'};
const truckCaps = {'PICKUP': 'up to 1.5 t', 'CAR_CARRIER': 'up to 20 t', 'DYNA': 'up to 7 t'};
/// PRD FR-013/FR-015: maximum load in tonnes (matches the API).
const truckMaxT = {'PICKUP': 1.5, 'CAR_CARRIER': 20.0, 'DYNA': 7.0};

class Quote {
  final String id, status;
  final double carrierCost, price, vat, total, discount;
  final String? promoCode;
  final DateTime? arrivalFrom, arrivalTo, validUntil;
  final int freeLoadingH;
  final double waitingRate;
  Quote(Map<String, dynamic> j)
      : id = j['id'] ?? '',
        status = j['status'] ?? '',
        carrierCost = _d(j['carrierCost']),
        price = _d(j['price']),
        vat = _d(j['vat']),
        total = _d(j['total']),
        discount = _d(j['discount'] ?? 0),
        promoCode = j['promoCode'],
        arrivalFrom = _dt(j['arrivalFrom']),
        arrivalTo = _dt(j['arrivalTo']),
        validUntil = _dt(j['validUntil']),
        freeLoadingH = j['freeLoadingH'] ?? 2,
        waitingRate = _d(j['waitingRate'] ?? 5);
}

class ShipmentEvent {
  final String status;
  final String? note;
  final DateTime? at;
  ShipmentEvent(Map<String, dynamic> j) : status = j['status'], note = j['note'], at = _dt(j['at']);
}

class Shipment {
  final Map<String, dynamic> raw;
  Shipment(this.raw);
  String get id => raw['id'];
  String get ref => raw['ref'];
  String get status => raw['status'];
  String get statusLabel => statusLabels[status] ?? status;
  String get pickupAddress => raw['pickupAddress'];
  String get pickupCity => raw['pickupCity'];
  String get dropAddress => raw['dropAddress'];
  String get dropCity => raw['dropCity'];
  String get route => '$pickupCity → $dropCity';
  String get cargoType => raw['cargoType'];
  String get cargoLabel => cargoLabels[cargoType] ?? cargoType;
  double get weightT => _d(raw['weightT']);
  String get truckType => raw['truckType'];
  String get truckLabel => t(truckLabels[truckType] ?? truckType);
  int? get distanceKm => raw['distanceKm'];
  DateTime? get pickupAt => _dt(raw['pickupAt']);
  String? get contactName => raw['contactName'];
  String? get shipperName => raw['shipper']?['name'];
  String? get carrierName => raw['carrier']?['name'];
  String? get driverName => raw['driver']?['name'];
  String? get driverPhone => raw['driver']?['phone'];
  String? get plate => raw['vehicle']?['plate'];
  String? get dispatcherName => raw['dispatcher']?['name'];
  List<Quote> get quotes => ((raw['quotes'] ?? []) as List).map((q) => Quote(q)).toList();
  Quote? get openQuote => quotes.where((q) => q.status == 'SENT').firstOrNull;
  Quote? get acceptedQuote => quotes.where((q) => q.status == 'ACCEPTED').firstOrNull ?? quotes.firstOrNull;
  List<ShipmentEvent> get events => ((raw['events'] ?? []) as List).map((e) => ShipmentEvent(e)).toList();
  double? get invoiceTotal => raw['invoice'] == null ? null : _d(raw['invoice']['total']);
  double? get pickupLat => (raw['pickupLat'] as num?)?.toDouble();
  double? get pickupLng => (raw['pickupLng'] as num?)?.toDouble();
  double? get dropLat => (raw['dropLat'] as num?)?.toDouble();
  double? get dropLng => (raw['dropLng'] as num?)?.toDouble();
  double? get lastLat => (raw['lastLat'] as num?)?.toDouble();
  double? get lastLng => (raw['lastLng'] as num?)?.toDouble();
  DateTime? get lastLocationAt => _dt(raw['lastLocationAt']);
  int? get rating => raw['rating'];
  String? get ratingComment => raw['ratingComment'];
  Map<String, dynamic>? get pod => raw['pod'];
  Map<String, dynamic>? get invoice => raw['invoice'];
  List<Incident> get incidents => ((raw['incidents'] ?? []) as List).map((j) => Incident(Map<String, dynamic>.from(j))).toList();
  bool get isActive => const ['ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'].contains(status);
}

class Vehicle {
  final String id, plate, truckType;
  Vehicle(Map<String, dynamic> j) : id = j['id'], plate = j['plate'], truckType = j['truckType'];
}

/// Approximate city centres, used on maps when an address has no coordinates.
const cityCoords = <String, List<double>>{
  'Muscat': [23.588, 58.383], 'Barka': [23.679, 57.886], 'Sohar': [24.347, 56.709], 'Nizwa': [22.933, 57.533],
  'Duqm': [19.662, 57.704], 'Salalah': [17.019, 54.089], 'Sur': [22.566, 59.529], 'Ibri': [23.226, 56.515], 'Other': [23.0, 57.5],
};
