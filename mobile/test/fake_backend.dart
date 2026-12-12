import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/intl.dart';

import 'package:wasl_mobile/api/models.dart';

/// TEST ONLY: a small in-memory copy of the Rahelah API for unit tests and the screenshot harness.
/// The app itself has no offline demo any more: it always talks to the live API.
/// A simulated dispatcher prices new requests and assigns trucks after a few seconds.
class DemoBackend {
  final String role; // SHIPPER, DRIVER, CARRIER_ADMIN or ADMIN
  DemoBackend(this.role) {
    _seed();
  }

  late final http.Client client = MockClient(_handle);

  final _rnd = Random(7);
  final List<Map<String, dynamic>> _shipments = [];
  final List<Map<String, dynamic>> _notifications = [];
  Map<String, String> _query = const {};
  int _seq = 1058, _inv = 1050, _file = 0;

  static const _shipperCo = {'id': 'co-ship', 'name': 'Al Batinah Steel Trading'};
  static const _otherCo = {'id': 'co-other', 'name': 'Nizwa Cement Supplies'};
  static const _carrier = {'id': 'co-carrier', 'name': 'Sohar Haulage'};
  static const _me = {'id': 'u-driver', 'name': 'Yousuf Al Balushi', 'phone': '+96890000020'};
  static const _otherDriver = {'id': 'u-driver2', 'name': 'Saif Al Maamari', 'phone': '+96890000021'};
  static const _dispatcher = {'id': 'u-disp', 'name': 'Huda Al Rawahi'};

  static const _majan = {'id': 'co-majan', 'name': 'Majan Blocks'};
  static const _pipes = {'id': 'co-pipes', 'name': 'Gulf Pipes Trading'};
  static const _driver3 = {'id': 'u-driver3', 'name': 'Salim Al Amri', 'phone': '+96890000022'};

  Map<String, dynamic> get user => switch (role) {
        'DRIVER' => {'id': 'u-driver', 'name': _me['name'], 'phone': _me['phone'], 'role': 'DRIVER', 'company': _carrier},
        'CARRIER_ADMIN' => {'id': 'u-carrier', 'name': 'Khalid Al Saadi', 'phone': '+96890000030', 'role': 'CARRIER_ADMIN', 'company': _carrier},
        'ADMIN' || 'DISPATCHER' => {'id': 'u-admin', 'name': 'Karim Saleh', 'phone': '+96890000002', 'role': role, 'company': null},
        _ => {'id': 'u-ship', 'name': 'Ahmed Al Hinai', 'phone': '+96890000010', 'role': 'SHIPPER', 'company': _shipperCo},
      };

  // ---------- data ----------

  String _iso(DateTime d) => d.toUtc().toIso8601String();
  DateTime _at(int dayOffset, int hour, [int minute = 0]) {
    final n = DateTime.now();
    return DateTime(n.year, n.month, n.day + dayOffset, hour, minute);
  }

  int _km(String a, String b) {
    final p = cityCoords[a] ?? cityCoords['Other']!, q = cityCoords[b] ?? cityCoords['Other']!;
    const r = 6371.0;
    double rad(double d) => d * pi / 180;
    final dLat = rad(q[0] - p[0]), dLng = rad(q[1] - p[1]);
    final h = sin(dLat / 2) * sin(dLat / 2) + cos(rad(p[0])) * cos(rad(q[0])) * sin(dLng / 2) * sin(dLng / 2);
    return max(25, (2 * r * asin(sqrt(h)) * 1.25).round());
  }

  Map<String, dynamic> _quote(Map<String, dynamic> s, {String status = 'SENT'}) {
    final km = s['distanceKm'] as int;
    final base = {'PICKUP': 0.35, 'DYNA': 0.75, 'CAR_CARRIER': 1.05}[s['truckType']] ?? 0.85;
    final cost = (60 + km * base).roundToDouble();
    final price = double.parse((cost / (1 - 0.12)).toStringAsFixed(3));
    final vat = double.parse((price * 0.05).toStringAsFixed(3));
    final pickup = DateTime.parse(s['pickupAt']).toLocal();
    return {
      'id': 'q-${s['ref']}-${_rnd.nextInt(999)}', 'status': status,
      'carrierCost': cost, 'price': price, 'vat': vat, 'total': double.parse((price + vat).toStringAsFixed(3)),
      'arrivalFrom': _iso(pickup), 'arrivalTo': _iso(pickup.add(const Duration(hours: 2))),
      'validUntil': _iso(DateTime.now().add(const Duration(hours: 3))), 'freeLoadingH': 2, 'waitingRate': 5,
    };
  }

  Map<String, dynamic> _ship(String ref, String status, String from, String to, String cargo, double t, String truck, DateTime pickup,
      {Map<String, dynamic> shipper = _shipperCo, Map<String, dynamic>? driver, String? plate}) {
    final s = <String, dynamic>{
      'id': 's-$ref', 'ref': ref, 'status': status,
      'pickupCity': from, 'dropCity': to,
      'pickupAddress': {'Barka': 'Barka Industrial Area, Plot 214', 'Muscat': 'Ghala Industrial Area, Way 3709', 'Sohar': 'Sohar Industrial Estate, Gate 3', 'Nizwa': 'Nizwa Industrial Area, Block 6'}[from] ?? '$from centre',
      'dropAddress': {'Barka': 'Barka Industrial Area, Plot 90', 'Muscat': 'Al Rusayl Industrial Estate, Road 6', 'Sohar': 'Sohar Industrial Estate, Gate 3', 'Nizwa': 'Nizwa Industrial Area, Block 6'}[to] ?? '$to centre',
      'cargoType': cargo, 'weightT': t, 'truckType': truck, 'pickupAt': _iso(pickup),
      'distanceKm': _km(from, to), 'contactName': 'Ahmed Al Hinai',
      'shipperId': shipper['id'], 'shipper': {'name': shipper['name']},
      'dispatcher': {'name': _dispatcher['name']},
      'quotes': <Map<String, dynamic>>[], 'events': <Map<String, dynamic>>[],
      'createdAt': _iso(pickup.subtract(const Duration(days: 1))), 'updatedAt': _iso(DateTime.now()),
    };
    if (driver != null) {
      s['driverId'] = driver['id'];
      s['driver'] = {'name': driver['name'], 'phone': driver['phone']};
      s['carrier'] = {'name': _carrier['name']};
      s['vehicle'] = {'plate': plate ?? '4521 MA'};
    }
    return s;
  }

  int _inc = 1;
  /// Mirrors the API: damage, shortage or refusal after delivery opens a dispute and holds the payout.
  void _addIncident(Map<String, dynamic> x, Map<String, dynamic> b) {
    final delivered = x['status'] == 'DELIVERED' || x['status'] == 'DISPUTED';
    final dispute = delivered && const ['DAMAGE', 'SHORTAGE', 'REFUSED'].contains(b['type']);
    (x['incidents'] ??= <Map<String, dynamic>>[]).add({
      'id': 'inc${_inc}', 'ref': 'INC-000${_inc++}', 'type': b['type'], 'status': 'OPEN', 'dispute': dispute,
      'description': b['description'], 'createdAt': _iso(DateTime.now()),
    });
    if (dispute && x['status'] == 'DELIVERED') {
      _event(x, 'DISPUTED', DateTime.now(), 'Dispute opened');
      if (x['payout'] != null) x['payout']['status'] = 'ON_HOLD';
    }
  }

  void _event(Map<String, dynamic> s, String status, DateTime at, [String? note]) {
    (s['events'] as List).add({'status': status, 'at': _iso(at), 'note': note});
    s['status'] = status;
    s['updatedAt'] = _iso(at);
  }

  void _deliver(Map<String, dynamic> s, DateTime at, {required bool paid, int dueDays = 14}) {
    final q = s['quotes'].isNotEmpty ? s['quotes'].first : _quote(s, status: 'ACCEPTED');
    if (s['quotes'].isEmpty) s['quotes'].add(q);
    q['status'] = 'ACCEPTED';
    for (final st in ['BOOKED', 'ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF']) {
      _event(s, st, at.subtract(Duration(minutes: 30 * (7 - ['BOOKED', 'ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'].indexOf(st)))));
    }
    _event(s, 'DELIVERED', at, 'Received by store keeper');
    s['pod'] = {'receivedBy': 'Store keeper', 'createdAt': _iso(at)};
    s['invoice'] = {
      'id': 'inv-${s['ref']}', 'number': 'INV-${DateTime.now().year}-0${_inv++}', 'total': q['total'],
      'status': paid ? 'PAID' : 'ISSUED', 'issuedAt': _iso(at), 'dueDate': _iso(at.add(Duration(days: dueDays))), 'payments': <Map<String, dynamic>>[],
    };
    s['payout'] = {'amount': q['carrierCost'], 'status': paid ? 'PAID' : 'SCHEDULED', 'scheduledOn': _iso(at.add(const Duration(days: 7)))};
  }

  void _seed() {
    // Needs the shipper now: a quote waiting for approval.
    final q = _ship('RHL-1051', 'REQUESTED', 'Barka', 'Sohar', 'STEEL', 6, 'DYNA', _at(1, 7));
    q['quotes'].add(_quote(q));
    _event(q, 'QUOTED', DateTime.now().subtract(const Duration(minutes: 12)));
    // On the road: driver Yousuf's active job.
    final m = _ship('RHL-1048', 'BOOKED', 'Barka', 'Sohar', 'STEEL', 6, 'DYNA', _at(0, 7), driver: _me);
    m['quotes'].add(_quote(m, status: 'ACCEPTED'));
    for (final (st, h) in [('BOOKED', -20), ('ASSIGNED', -14), ('AT_PICKUP', -3), ('LOADED', -2), ('IN_TRANSIT', -1)]) {
      _event(m, st, DateTime.now().add(Duration(hours: h)));
    }
    m['lastLat'] = 23.98;
    m['lastLng'] = 57.32;
    m['lastLocationAt'] = _iso(DateTime.now().subtract(const Duration(minutes: 4)));
    // Waiting for a price.
    final r = _ship('RHL-1053', 'REQUESTED', 'Muscat', 'Nizwa', 'PIPES', 1.2, 'PICKUP', _at(2, 9));
    // History.
    final d1 = _ship('RHL-1040', 'BOOKED', 'Barka', 'Sohar', 'STEEL', 6, 'DYNA', _at(-1, 7), driver: _me);
    _deliver(d1, _at(-1, 11, 30), paid: false, dueDays: 10);
    final d2 = _ship('RHL-1036', 'BOOKED', 'Sohar', 'Muscat', 'VEHICLES', 12, 'CAR_CARRIER', _at(-4, 6), driver: _me);
    _deliver(d2, _at(-4, 10), paid: true);
    final d3 = _ship('RHL-1033', 'BOOKED', 'Barka', 'Nizwa', 'PALLETISED', 5, 'DYNA', _at(-8, 8), driver: _otherDriver, plate: '7710 SB');
    _deliver(d3, _at(-8, 12), paid: false, dueDays: 8);
    final d4 = _ship('RHL-1030', 'BOOKED', 'Muscat', 'Barka', 'PIPES', 1, 'PICKUP', _at(-12, 9), driver: _otherDriver, plate: '7710 SB');
    _deliver(d4, _at(-12, 11), paid: true);
    // An open offer for drivers (another shipper's load).
    final o = _ship('RHL-1055', 'BOOKED', 'Barka', 'Nizwa', 'BUILDING_MATERIALS', 5, 'DYNA', _at(2, 7), shipper: _otherCo);
    o['quotes'].add(_quote(o, status: 'ACCEPTED'));
    _shipments.addAll([q, m, r, d1, d2, d3, d4, o]);
    // Other shippers' loads, seen by operations and the carrier.
    final x1 = _ship('RHL-1052', 'BOOKED', 'Muscat', 'Barka', 'PALLETISED', 1.2, 'PICKUP', _at(0, 9), shipper: _majan, driver: _driver3, plate: '7483 SA');
    x1['quotes'].add(_quote(x1, status: 'ACCEPTED'));
    for (final (st, h) in [('ASSIGNED', -6), ('AT_PICKUP', -2), ('LOADED', -1), ('IN_TRANSIT', 0)]) {
      _event(x1, st, DateTime.now().add(Duration(hours: h, minutes: -25)));
    }
    final x2 = _ship('RHL-1049', 'BOOKED', 'Barka', 'Muscat', 'BUILDING_MATERIALS', 6, 'DYNA', _at(0, 8), shipper: _majan, driver: _otherDriver, plate: '7710 SB');
    x2['quotes'].add(_quote(x2, status: 'ACCEPTED'));
    for (final (st, h) in [('ASSIGNED', -5), ('AT_PICKUP', -1), ('LOADED', 0)]) {
      _event(x2, st, DateTime.now().add(Duration(hours: h, minutes: -10)));
    }
    final x3 = _ship('RHL-1054', 'REQUESTED', 'Nizwa', 'Muscat', 'BUILDING_MATERIALS', 6, 'DYNA', _at(0, 17), shipper: _otherCo);
    x3['createdAt'] = _iso(DateTime.now().subtract(const Duration(minutes: 15)));
    final x4 = _ship('RHL-1056', 'REQUESTED', 'Sohar', 'Muscat', 'VEHICLES', 12, 'CAR_CARRIER', _at(1, 10), shipper: _pipes);
    x4['createdAt'] = _iso(DateTime.now().subtract(const Duration(minutes: 42)));
    final x5 = _ship('RHL-1057', 'REQUESTED', 'Muscat', 'Sur', 'STEEL', 7, 'DYNA', _at(1, 8), shipper: _pipes);
    x5['quotes'].add(_quote(x5));
    _event(x5, 'QUOTED', DateTime.now().subtract(const Duration(hours: 1)));
    final x6 = _ship('RHL-1044', 'BOOKED', 'Sohar', 'Barka', 'PIPES', 3.5, 'PICKUP', _at(-3, 7), shipper: _pipes, driver: _driver3, plate: '7483 SA');
    _deliver(x6, _at(-3, 10), paid: false, dueDays: 12);
    final x7 = _ship('RHL-1041', 'BOOKED', 'Muscat', 'Nizwa', 'STEEL', 7, 'DYNA', _at(-6, 7), shipper: _majan, driver: _otherDriver, plate: '7710 SB');
    _deliver(x7, _at(-6, 11), paid: true);
    _shipments.addAll([x1, x2, x3, x4, x5, x6, x7]);
    _notify('Quote ready', 'RHL-1051 Barka → Sohar is priced. Approve to book.', minutesAgo: 12);
    _notify('On the way', 'RHL-1048 left Barka and is heading to Sohar.', minutesAgo: 60);
    // The pending request gets priced shortly after the demo opens.
    Timer(const Duration(seconds: 20), () => _priceIt(r));
  }

  void _notify(String title, String body, {int minutesAgo = 0}) => _notifications.insert(0, {
        'id': 'n${_notifications.length + 1}', 'title': title, 'body': body,
        'createdAt': _iso(DateTime.now().subtract(Duration(minutes: minutesAgo))), 'readAt': null,
      });

  void _priceIt(Map<String, dynamic> s) {
    if (s['status'] != 'REQUESTED') return;
    s['quotes'].add(_quote(s));
    _event(s, 'QUOTED', DateTime.now());
    _notify('Quote ready', '${s['ref']} ${s['pickupCity']} → ${s['dropCity']} is priced. Approve to book.');
  }

  // ---------- views ----------

  Map<String, dynamic> _view(Map<String, dynamic> s) {
    final v = jsonDecode(jsonEncode(s)) as Map<String, dynamic>;
    if (role == 'DRIVER') {
      // Carriers never see the customer price.
      for (final q in v['quotes'] as List) {
        q.remove('price');
        q.remove('vat');
        q.remove('total');
      }
      v.remove('invoice');
    }
    return v;
  }

  Map<String, dynamic> _find(String id) => _shipments.firstWhere((s) => s['id'] == id, orElse: () => throw _Err(404, 'Not found'));

  // ---------- router ----------

  Future<http.Response> _handle(http.Request req) async {
    await Future.delayed(Duration(milliseconds: 250 + _rnd.nextInt(250)));
    try {
      final path = req.url.path.replaceFirst(RegExp(r'^.*?/api/v1'), '');
      final seg = path.split('/').where((e) => e.isNotEmpty).toList();
      _query = req.url.queryParameters;
      Map<String, dynamic> body = {};
      if (req.method == 'POST' && req.headers['content-type']?.startsWith('application/json') == true && req.body.isNotEmpty) {
        body = Map<String, dynamic>.from(jsonDecode(req.body));
      }
      return _json(_route(req.method, seg, body));
    } on _Err catch (e) {
      return _json({'message': e.message}, e.status);
    }
  }

  http.Response _json(Object? data, [int status = 200]) =>
      http.Response(jsonEncode(data), status, headers: {'content-type': 'application/json; charset=utf-8'});

  Object? _route(String m, List<String> s, Map<String, dynamic> b) {
    String at(int i) => i < s.length ? s[i] : '';
    switch (at(0)) {
      case 'auth':
        if (at(1) == 'me') return user;
        if (at(1) == 'otp' && at(2) == 'request') return {'devHint': 'Demo code: 123456'};
        return {'token': 'demo', 'user': user};
      case 'notifications':
        if (m == 'GET') return {'unread': _notifications.where((n) => n['readAt'] == null).length, 'items': _notifications};
        final now = _iso(DateTime.now());
        for (final n in _notifications) {
          if (at(1) == 'read-all' || n['id'] == at(1)) n['readAt'] ??= now;
        }
        return {'ok': true};
      case 'files':
        return {'url': '/uploads/demo-${_file++}.jpg'};
      case 'invoices':
        if (m == 'GET') {
          return [
            for (final sh in _shipments.where((x) => x['invoice'] != null && x['shipperId'] == _shipperCo['id']))
              {...sh['invoice'] as Map<String, dynamic>, 'shipment': {'id': sh['id'], 'ref': sh['ref'], 'pickupCity': sh['pickupCity'], 'dropCity': sh['dropCity']}},
          ]..sort((a, b) => '${b['issuedAt']}'.compareTo('${a['issuedAt']}'));
        }
        final inv = _shipments.map((x) => x['invoice']).firstWhere((i) => i != null && i['id'] == at(1), orElse: () => throw _Err(404, 'Invoice not found'));
        if (b['method'] == 'card') {
          inv['status'] = 'PAID';
          (inv['payments'] as List).add({'status': 'SUCCEEDED', 'method': 'card'});
          return {'status': 'SUCCEEDED'};
        }
        (inv['payments'] as List).add({'status': 'PENDING', 'method': 'bank_transfer'});
        return {'status': 'PENDING', 'instructions': 'Transfer ${inv['total']} OMR to Rahelah LLC, Bank Muscat, reference ${inv['number']}.'};
      case 'shipments':
        return _shipper(m, s, b);
      case 'driver':
        return _driver(m, s, b);
      case 'ops':
        return _ops(m, s, b);
      case 'carrier':
        return _carrierApi(m, s, b);
    }
    throw _Err(404, 'Not available in demo');
  }

  Object? _shipper(String m, List<String> s, Map<String, dynamic> b) {
    final mine = _shipments.where((x) => x['shipperId'] == _shipperCo['id']).toList()
      ..sort((a, c) => '${c['createdAt']}'.compareTo('${a['createdAt']}'));
    if (s.length == 1 && m == 'GET') return mine.map(_view).toList();
    if (s.length == 1 && m == 'POST') {
      final pickup = DateTime.parse(b['pickupAt']).toLocal();
      final x = _ship('RHL-${_seq++}', 'REQUESTED', b['pickupCity'], b['dropCity'], b['cargoType'], (b['weightT'] as num).toDouble(), b['truckType'], pickup);
      x['pickupAddress'] = b['pickupAddress'];
      x['dropAddress'] = b['dropAddress'];
      x['createdAt'] = _iso(DateTime.now());
      (x['events'] as List).add({'status': 'REQUESTED', 'at': _iso(DateTime.now())});
      _shipments.add(x);
      Timer(const Duration(seconds: 8), () => _priceIt(x));
      return _view(x);
    }
    if (s[1] == 'summary') {
      final n = DateTime.now();
      bool thisMonth(Map x) {
        final d = DateTime.parse(x['pickupAt']).toLocal();
        return d.year == n.year && d.month == n.month;
      }
      final month = mine.where(thisMonth).toList();
      return {
        'loadsThisMonth': month.where((x) => x['status'] != 'CANCELLED').length,
        'deliveredThisMonth': month.where((x) => x['status'] == 'DELIVERED').length,
        'spendThisMonth': month.where((x) => x['invoice'] != null).fold<double>(0, (a, x) => a + (x['invoice']['total'] as num)),
      };
    }
    final x = _find(s[1]);
    if (s.length == 2) return _view(x);
    final action = s.sublist(2).join('/');
    final open = (x['quotes'] as List).cast<Map<String, dynamic>>().where((q) => q['status'] == 'SENT').firstOrNull;
    switch (action) {
      case 'quote/accept':
        if (open == null) throw _Err(400, 'No open quote');
        open['status'] = 'ACCEPTED';
        _event(x, 'BOOKED', DateTime.now());
        Timer(const Duration(seconds: 8), () {
          if (x['status'] != 'BOOKED') return;
          x['driverId'] = _otherDriver['id'];
          x['driver'] = {'name': _otherDriver['name'], 'phone': _otherDriver['phone']};
          x['carrier'] = {'name': _carrier['name']};
          x['vehicle'] = {'plate': '7710 SB'};
          _event(x, 'ASSIGNED', DateTime.now());
          _notify('Truck confirmed', '${_otherDriver['name']} will collect ${x['ref']} with truck 7710 SB.');
        });
        return _view(x);
      case 'quote/decline':
        if (open == null) throw _Err(400, 'No open quote');
        open['status'] = 'DECLINED';
        _event(x, 'REQUESTED', DateTime.now(), 'Quote declined, re-pricing');
        Timer(const Duration(seconds: 10), () => _priceIt(x));
        return _view(x);
      case 'cancel':
        _event(x, 'CANCELLED', DateTime.now(), 'Cancelled by shipper');
        return _view(x);
      case 'incidents':
        _addIncident(x, b);
        return {'ok': true};
      case 'rate':
        x['rating'] = b['rating'];
        x['ratingComment'] = b['comment'];
        return _view(x);
    }
    throw _Err(404, 'Not available in demo');
  }

  Object? _driver(String m, List<String> s, Map<String, dynamic> b) {
    const activeSt = ['ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'];
    switch (s[1]) {
      case 'jobs':
        if (s.length == 2) {
          return {
            'offers': _shipments.where((x) => x['status'] == 'BOOKED' && x['driverId'] == null).map(_view).toList(),
            'active': _shipments.where((x) => x['driverId'] == _me['id'] && activeSt.contains(x['status'])).map(_view).toList(),
            'done': _shipments.where((x) => x['driverId'] == _me['id'] && x['status'] == 'DELIVERED').map(_view).toList(),
          };
        }
        final x = _find(s[2]);
        switch (s[3]) {
          case 'accept':
            x['driverId'] = _me['id'];
            x['driver'] = {'name': _me['name'], 'phone': _me['phone']};
            x['carrier'] = {'name': _carrier['name']};
            x['vehicle'] = {'plate': '4521 MA'};
            _event(x, 'ASSIGNED', DateTime.now());
            return _view(x);
          case 'milestones':
            _event(x, b['status'], DateTime.now());
            if (b['status'] == 'IN_TRANSIT') {
              final p = cityCoords[x['pickupCity']]!;
              x['lastLat'] = p[0];
              x['lastLng'] = p[1];
              x['lastLocationAt'] = _iso(DateTime.now());
            }
            return _view(x);
          case 'decline':
            if (!['ASSIGNED', 'EN_ROUTE'].contains(x['status'])) throw _Err(400, 'Too late to hand this job back');
            x['driverId'] = null;
            x['driver'] = null;
            x['vehicle'] = null;
            _event(x, 'BOOKED', DateTime.now(), 'Driver declined: ${b['reason']}');
            return _view(x);
          case 'pod':
            final q = (x['quotes'] as List).first;
            _event(x, 'DELIVERED', DateTime.now(), b['quantityNote']);
            x['pod'] = {'receivedBy': b['receivedBy'], 'createdAt': _iso(DateTime.now())};
            x['invoice'] = {
              'id': 'inv-${x['ref']}', 'number': 'INV-${DateTime.now().year}-0${_inv++}', 'total': q['total'] ?? q['carrierCost'],
              'status': 'ISSUED', 'issuedAt': _iso(DateTime.now()), 'dueDate': _iso(DateTime.now().add(const Duration(days: 14))), 'payments': [],
            };
            x['payout'] = {'amount': q['carrierCost'], 'status': 'SCHEDULED', 'scheduledOn': _iso(DateTime.now().add(const Duration(days: 7)))};
            final damage = b['damageNote'] as String?;
            if (damage != null && damage.isNotEmpty) _addIncident(x, {'type': 'DAMAGE', 'description': damage});
            return _view(x);
        }
      case 'location':
        for (final x in _shipments.where((x) => x['driverId'] == _me['id'] && activeSt.contains(x['status']))) {
          x['lastLat'] = b['lat'];
          x['lastLng'] = b['lng'];
          x['lastLocationAt'] = _iso(DateTime.now());
        }
        return {'ok': true};
      case 'vehicles':
        return [
          {'id': 'v1', 'plate': '4521 MA', 'truckType': 'DYNA'},
          {'id': 'v2', 'plate': '3390 RA', 'truckType': 'CAR_CARRIER'},
          {'id': 'v3', 'plate': '1188 KB', 'truckType': 'PICKUP'},
        ];
    }
    throw _Err(404, 'Not available in demo');
  }
}

extension on DemoBackend {
  static const _activeSt = ['ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'];

  List<Map<String, dynamic>> get _vehicles => [
        {'id': 'v1', 'plate': '4521 MA', 'truckType': 'DYNA', 'capacityT': 7, 'active': true, 'documents': [{'kind': 'VEHICLE_REG', 'status': 'APPROVED'}, {'kind': 'OPERATING_CARD', 'status': 'APPROVED', 'expiresAt': _iso(DateTime.now().add(const Duration(days: 3)))}]},
        {'id': 'v2', 'plate': '3390 RA', 'truckType': 'CAR_CARRIER', 'capacityT': 20, 'active': true, 'documents': [{'kind': 'VEHICLE_REG', 'status': 'APPROVED'}]},
        {'id': 'v3', 'plate': '1188 KB', 'truckType': 'PICKUP', 'capacityT': 1.5, 'active': true, 'documents': [{'kind': 'VEHICLE_REG', 'status': 'PENDING'}]},
        {'id': 'v4', 'plate': '7710 SB', 'truckType': 'DYNA', 'capacityT': 7, 'active': true, 'documents': [{'kind': 'VEHICLE_REG', 'status': 'APPROVED'}]},
        {'id': 'v5', 'plate': '7483 SA', 'truckType': 'PICKUP', 'capacityT': 1.5, 'active': true, 'documents': [{'kind': 'INSURANCE', 'status': 'APPROVED', 'expiresAt': _iso(DateTime.now().add(const Duration(days: 10)))}]},
        {'id': 'v6', 'plate': '2201 MB', 'truckType': 'DYNA', 'capacityT': 7, 'active': false, 'documents': []},
      ];

  List<Map<String, dynamic>> get _drivers => [
        for (final d in [DemoBackend._me, DemoBackend._otherDriver, DemoBackend._driver3, {'id': 'u-driver4', 'name': 'Hamed Al Rashdi', 'phone': '+96890000023'}])
          {...d, 'active': d['id'] != 'u-driver4', 'documents': [{'kind': 'DRIVER_LICENSE', 'status': 'APPROVED', 'expiresAt': d['id'] == 'u-driver2' ? _iso(DateTime.now().add(const Duration(days: 7))) : null}],
           '_count': {'driverJobs': _shipments.where((x) => x['driverId'] == d['id']).length}},
      ];

  List<Map<String, dynamic>> get _carriers => [
        {'id': 'co-carrier', 'name': DemoBackend._carrier['name'], 'city': 'Sohar', 'status': 'APPROVED', 'rating': 4.8, 'vehicles': _vehicles,
         'documents': [{'id': 'd1', 'kind': 'CR', 'status': 'APPROVED'}, {'id': 'd2', 'kind': 'INSURANCE', 'status': 'PENDING', 'fileUrl': '/f/1', 'number': 'INS-2291', 'expiresAt': _iso(DateTime.now().add(const Duration(days: 300)))}]},
        {'id': 'co-c2', 'name': 'Barka Movers', 'city': 'Barka', 'status': 'APPROVED', 'rating': 4.6,
         'vehicles': [{'id': 'v9', 'plate': '5530 BM', 'truckType': 'DYNA', 'active': true}, {'id': 'v10', 'plate': '5531 BM', 'truckType': 'CAR_CARRIER', 'active': true}], 'documents': []},
        {'id': 'co-c3', 'name': 'Al Dhahirah Transport', 'city': 'Ibri', 'status': 'PENDING', 'vehicles': [], 'documents': [{'kind': 'CR', 'status': 'PENDING', 'fileUrl': '/f/2'}, {'kind': 'NAQL_CARD', 'status': 'PENDING'}]},
      ];

  Object? _ops(String m, List<String> s, Map<String, dynamic> b) {
    String at(int i) => i < s.length ? s[i] : '';
    switch (at(1)) {
      case 'dashboard':
        final n = DateTime.now();
        final delivered = _shipments.where((x) => x['status'] == 'DELIVERED').toList();
        final month = delivered.where((x) { final d = DateTime.parse(x['updatedAt']).toLocal(); return d.month == n.month && d.year == n.year; }).toList();
        final quotes = [for (final x in _shipments) ...(x['quotes'] as List)];
        double contrib(Map x) { final q = (x['quotes'] as List).first; return (q['price'] as num) - (q['carrierCost'] as num) - 5; }
        final months = [
          for (var i = 5; i >= 0; i--)
            {'month': DateFormat('yyyy-MM').format(DateTime(n.year, n.month - i)), 'jobs': i == 0 ? month.length : [3, 4, 4, 5, 5][5 - i], 'gmv': i == 0 ? month.fold<double>(0, (a, x) => a + (x['invoice']['total'] as num)) : [610.0, 790.0, 845.0, 1020.0, 1180.0][5 - i]},
        ];
        final lanes = <String, Map<String, dynamic>>{};
        for (final x in _shipments.where((x) => x['status'] != 'CANCELLED')) {
          final k = '${x['pickupCity']}→${x['dropCity']}';
          final l = lanes.putIfAbsent(k, () => {'from': x['pickupCity'], 'to': x['dropCity'], 'jobs': 0, 'gmv': 0.0});
          l['jobs'] += 1;
          l['gmv'] += x['invoice']?['total'] ?? 0;
        }
        return {
          'kpis': {
            'completedJobsThisMonth': month.length,
            'onTimeRate': 1.0,
            'contributionPerJob': month.isEmpty ? null : month.fold<double>(0, (a, x) => a + contrib(x)) / month.length,
            'quoteAcceptanceRate': quotes.isEmpty ? null : quotes.where((q) => q['status'] == 'ACCEPTED').length / quotes.length,
            'openReceivables': delivered.where((x) => x['invoice']['status'] != 'PAID').fold<double>(0, (a, x) => a + (x['invoice']['total'] as num)),
            'activeShippers': _shipments.map((x) => x['shipperId']).toSet().length,
          },
          'months': months,
          'lanes': lanes.values.toList()..sort((a, c) => (c['jobs'] as int).compareTo(a['jobs'] as int)),
          'now': {
            'moving': _shipments.where((x) => _activeSt.contains(x['status'])).length,
            'waitingQuote': _shipments.where((x) => x['status'] == 'REQUESTED').length,
            'awaitingShipper': _shipments.where((x) => x['status'] == 'QUOTED').length,
            'carriers': 2, 'shippers': 4,
          },
        };
      case 'shipments':
        if (s.length == 2) {
          final st = _query['status']?.split(',');
          final view = _query['view'];
          return _shipments
              .where((x) => st != null ? st.contains(x['status']) : view == 'live' ? _activeSt.contains(x['status']) : view == 'queue' ? ['REQUESTED', 'QUOTED', 'BOOKED'].contains(x['status']) : true)
              .map(_view).toList()..sort((a, c) => '${a['pickupAt']}'.compareTo('${c['pickupAt']}'));
        }
        final x = _find(s[2]);
        if (s.length == 3) return _view(x);
        switch (at(3)) {
          case 'quote':
            for (final q in x['quotes'] as List) { if (q['status'] == 'SENT') q['status'] = 'EXPIRED'; }
            final price = double.parse(((b['carrierCost'] as num) / (1 - (b['takeRate'] as num))).toStringAsFixed(3));
            final vat = double.parse((price * .05).toStringAsFixed(3));
            (x['quotes'] as List).add({..._quote(x), 'carrierCost': b['carrierCost'], 'price': price, 'vat': vat, 'total': double.parse((price + vat).toStringAsFixed(3))});
            x['carrierId'] = b['carrierId'];
            _event(x, 'QUOTED', DateTime.now());
            return _view(x);
          case 'assign':
            final d = _drivers.firstWhere((d) => d['id'] == b['driverId'], orElse: () => _drivers.first);
            final v = _vehicles.firstWhere((v) => v['id'] == b['vehicleId'], orElse: () => _vehicles.first);
            x['driverId'] = d['id'];
            x['driver'] = {'name': d['name'], 'phone': d['phone']};
            x['carrier'] = {'name': DemoBackend._carrier['name']};
            x['vehicle'] = {'plate': v['plate']};
            _event(x, 'ASSIGNED', DateTime.now());
            return _view(x);
          case 'cancel':
            _event(x, 'CANCELLED', DateTime.now(), 'Cancelled by operations');
            return _view(x);
        }
      case 'pricing':
        final q = _query;
        final cost = double.tryParse(q['carrierCost'] ?? '') ?? 0, rate = double.tryParse(q['takeRate'] ?? '') ?? .12;
        final price = double.parse((cost / (1 - rate)).toStringAsFixed(3));
        final vat = double.parse((price * .05).toStringAsFixed(3));
        return {'carrierCost': cost, 'takeRate': rate, 'listPrice': price, 'discount': 0, 'price': price, 'vat': vat, 'total': double.parse((price + vat).toStringAsFixed(3)),
            'platformRevenue': price - cost, 'contribution': price - cost - 5, 'belowFloor': price - cost - 5 < 5};
      case 'carriers':
        return _carriers;
      case 'feedback':
        return [
          {'id': 'f1', 'kind': 'IDEA', 'status': 'NEW', 'message': 'Let me save my usual pickup address', 'platform': 'android', 'createdAt': _iso(DateTime.now().subtract(const Duration(hours: 3)))},
          {'id': 'f2', 'kind': 'BUG', 'status': 'TRIAGED', 'message': 'Signature pad is small on tablets', 'platform': 'android', 'createdAt': _iso(DateTime.now().subtract(const Duration(days: 1)))},
        ];
      case 'mtcit':
        if (at(2) == 'policies') {
          return {'summary': {'COMPLIANT': 24, 'PARTIAL': 4, 'NOT_YET': 1, 'NOT_MET': 0, 'EXTERNAL': 1}, 'total': 30, 'items': [], 'sections': [], 'fees': {}, 'transfers': []};
        }
        return [];
    }
    throw _Err(404, 'Not available in demo');
  }

  Object? _carrierApi(String m, List<String> s, Map<String, dynamic> b) {
    bool ours(Map x) => x['carrier']?['name'] == DemoBackend._carrier['name'];
    String at(int i) => i < s.length ? s[i] : '';
    switch (at(1)) {
      case 'overview':
        return {
          'company': {'id': 'co-carrier', 'name': DemoBackend._carrier['name'], 'licenseNo': 'NQL-44817', 'licenseExpiry': _iso(DateTime.now().add(const Duration(days: 210))),
            'contractNo': 'RH-C-0012', 'contractEnd': _iso(DateTime.now().add(const Duration(days: 365)))},
          'offers': _shipments.where((x) => x['status'] == 'BOOKED' && x['driverId'] == null).length,
          'active': _shipments.where((x) => ours(x) && _activeSt.contains(x['status'])).length,
          'delivered': _shipments.where((x) => ours(x) && x['status'] == 'DELIVERED').length,
          'pendingPayout': _shipments.where((x) => ours(x) && x['payout']?['status'] == 'SCHEDULED').fold<double>(0, (a, x) => a + (x['payout']['amount'] as num)),
          'documentsMissing': 1, 'documentsExpiring': 2,
        };
      case 'jobs':
        final view = _query['view'] ?? 'active';
        final list = view == 'offers'
            ? _shipments.where((x) => x['status'] == 'BOOKED' && x['driverId'] == null)
            : view == 'done' ? _shipments.where((x) => ours(x) && x['status'] == 'DELIVERED') : _shipments.where((x) => ours(x) && _activeSt.contains(x['status']));
        if (s.length > 3 && at(3) == 'assign') return _ops('POST', ['ops', 'shipments', s[2], 'assign'], b);
        return list.map(_view).toList();
      case 'vehicles':
        return _vehicles;
      case 'drivers':
        return _drivers;
      case 'documents':
        return [
          {'id': 'cd1', 'kind': 'CR', 'status': 'APPROVED', 'number': '1209933', 'expiresAt': _iso(DateTime.now().add(const Duration(days: 400)))},
          {'id': 'cd2', 'kind': 'NAQL_CARD', 'status': 'APPROVED', 'number': 'NQL-44817', 'expiresAt': _iso(DateTime.now().add(const Duration(days: 210)))},
          {'id': 'cd3', 'kind': 'OPERATING_CARD', 'status': 'APPROVED', 'vehicleId': 'v1', 'vehicle': {'plate': '4521 MA'}, 'expiresAt': _iso(DateTime.now().add(const Duration(days: 3)))},
          {'id': 'cd4', 'kind': 'DRIVER_LICENSE', 'status': 'APPROVED', 'userId': 'u-driver2', 'user': {'name': DemoBackend._otherDriver['name']}, 'expiresAt': _iso(DateTime.now().add(const Duration(days: 7)))},
          {'id': 'cd5', 'kind': 'INSURANCE', 'status': 'APPROVED', 'vehicleId': 'v5', 'vehicle': {'plate': '7483 SA'}, 'expiresAt': _iso(DateTime.now().add(const Duration(days: 10)))},
          {'id': 'cd6', 'kind': 'VEHICLE_REG', 'status': 'PENDING', 'vehicleId': 'v3', 'vehicle': {'plate': '1188 KB'}},
        ];
      case 'payouts':
        return [
          for (final x in _shipments.where((x) => ours(x) && x['payout'] != null))
            {...x['payout'] as Map<String, dynamic>, 'shipment': {'ref': x['ref'], 'pickupCity': x['pickupCity'], 'dropCity': x['dropCity']}},
        ];
    }
    if (m != 'GET') return {'ok': true};
    throw _Err(404, 'Not available in demo');
  }
}

class _Err implements Exception {
  final int status;
  final String message;
  _Err(this.status, this.message);
}
