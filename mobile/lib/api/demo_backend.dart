import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'models.dart';

/// Offline demo: a small in-memory copy of the Rahela API that runs inside the app.
/// Used from "Try the demo" on sign-in, so the app can be shown with no server.
/// A simulated dispatcher prices new requests and assigns trucks after a few seconds.
class DemoBackend {
  final String role; // SHIPPER or DRIVER
  DemoBackend(this.role) {
    _seed();
  }

  late final http.Client client = MockClient(_handle);

  final _rnd = Random(7);
  final List<Map<String, dynamic>> _shipments = [];
  final List<Map<String, dynamic>> _notifications = [];
  int _seq = 1056, _inv = 1050, _file = 0;

  static const _shipperCo = {'id': 'co-ship', 'name': 'Al Batinah Steel Trading'};
  static const _otherCo = {'id': 'co-other', 'name': 'Nizwa Cement Supplies'};
  static const _carrier = {'id': 'co-carrier', 'name': 'Sohar Haulage'};
  static const _me = {'id': 'u-driver', 'name': 'Yousuf Al Balushi', 'phone': '+96890000020'};
  static const _otherDriver = {'id': 'u-driver2', 'name': 'Saif Al Maamari', 'phone': '+96890000021'};
  static const _dispatcher = {'id': 'u-disp', 'name': 'Huda Al Rawahi'};

  Map<String, dynamic> get user => role == 'DRIVER'
      ? {'id': 'u-driver', 'name': _me['name'], 'phone': _me['phone'], 'role': 'DRIVER', 'company': _carrier}
      : {'id': 'u-ship', 'name': 'Ahmed Al Hinai', 'phone': '+96890000010', 'role': 'SHIPPER', 'company': _shipperCo};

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
    final base = {'RIGID_7T': 0.55, 'FLATBED_12M': 0.85, 'TRAILER': 1.05}[s['truckType']] ?? 0.85;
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
    final q = _ship('WSL-1051', 'REQUESTED', 'Barka', 'Sohar', 'STEEL', 18, 'FLATBED_12M', _at(1, 7));
    q['quotes'].add(_quote(q));
    _event(q, 'QUOTED', DateTime.now().subtract(const Duration(minutes: 12)));
    // On the road: driver Yousuf's active job.
    final m = _ship('WSL-1048', 'BOOKED', 'Barka', 'Sohar', 'STEEL', 18, 'FLATBED_12M', _at(0, 7), driver: _me);
    m['quotes'].add(_quote(m, status: 'ACCEPTED'));
    for (final (st, h) in [('BOOKED', -20), ('ASSIGNED', -14), ('AT_PICKUP', -3), ('LOADED', -2), ('IN_TRANSIT', -1)]) {
      _event(m, st, DateTime.now().add(Duration(hours: h)));
    }
    m['lastLat'] = 23.98;
    m['lastLng'] = 57.32;
    m['lastLocationAt'] = _iso(DateTime.now().subtract(const Duration(minutes: 4)));
    // Waiting for a price.
    final r = _ship('WSL-1053', 'REQUESTED', 'Muscat', 'Nizwa', 'PIPES', 10, 'RIGID_7T', _at(2, 9));
    // History.
    final d1 = _ship('WSL-1040', 'BOOKED', 'Barka', 'Sohar', 'STEEL', 18, 'FLATBED_12M', _at(-1, 7), driver: _me);
    _deliver(d1, _at(-1, 11, 30), paid: false, dueDays: 10);
    final d2 = _ship('WSL-1036', 'BOOKED', 'Sohar', 'Muscat', 'BUILDING_MATERIALS', 22, 'TRAILER', _at(-4, 6), driver: _me);
    _deliver(d2, _at(-4, 10), paid: true);
    final d3 = _ship('WSL-1033', 'BOOKED', 'Barka', 'Nizwa', 'PALLETISED', 12, 'FLATBED_12M', _at(-8, 8), driver: _otherDriver, plate: '7710 SB');
    _deliver(d3, _at(-8, 12), paid: false, dueDays: 8);
    final d4 = _ship('WSL-1030', 'BOOKED', 'Muscat', 'Barka', 'PIPES', 9, 'RIGID_7T', _at(-12, 9), driver: _otherDriver, plate: '7710 SB');
    _deliver(d4, _at(-12, 11), paid: true);
    // An open offer for drivers (another shipper's load).
    final o = _ship('WSL-1055', 'BOOKED', 'Barka', 'Nizwa', 'BUILDING_MATERIALS', 15, 'FLATBED_12M', _at(2, 7), shipper: _otherCo);
    o['quotes'].add(_quote(o, status: 'ACCEPTED'));
    _shipments.addAll([q, m, r, d1, d2, d3, d4, o]);
    _notify('Quote ready', 'WSL-1051 Barka → Sohar is priced. Approve to book.', minutesAgo: 12);
    _notify('On the way', 'WSL-1048 left Barka and is heading to Sohar.', minutesAgo: 60);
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
        return {'status': 'PENDING', 'instructions': 'Transfer ${inv['total']} OMR to Rahela LLC, Bank Muscat, reference ${inv['number']}.'};
      case 'shipments':
        return _shipper(m, s, b);
      case 'driver':
        return _driver(m, s, b);
    }
    throw _Err(404, 'Not available in demo');
  }

  Object? _shipper(String m, List<String> s, Map<String, dynamic> b) {
    final mine = _shipments.where((x) => x['shipperId'] == _shipperCo['id']).toList()
      ..sort((a, c) => '${c['createdAt']}'.compareTo('${a['createdAt']}'));
    if (s.length == 1 && m == 'GET') return mine.map(_view).toList();
    if (s.length == 1 && m == 'POST') {
      final pickup = DateTime.parse(b['pickupAt']).toLocal();
      final x = _ship('WSL-${_seq++}', 'REQUESTED', b['pickupCity'], b['dropCity'], b['cargoType'], (b['weightT'] as num).toDouble(), b['truckType'], pickup);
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
      case 'rate':
        x['rating'] = b['rating'];
        x['ratingComment'] = b['comment'];
        return _view(x);
    }
    throw _Err(404, 'Not available in demo');
  }

  Object? _driver(String m, List<String> s, Map<String, dynamic> b) {
    const activeSt = ['ASSIGNED', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'];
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
          case 'pod':
            final q = (x['quotes'] as List).first;
            _event(x, 'DELIVERED', DateTime.now(), b['quantityNote']);
            x['pod'] = {'receivedBy': b['receivedBy'], 'createdAt': _iso(DateTime.now())};
            x['invoice'] = {
              'id': 'inv-${x['ref']}', 'number': 'INV-${DateTime.now().year}-0${_inv++}', 'total': q['total'] ?? q['carrierCost'],
              'status': 'ISSUED', 'issuedAt': _iso(DateTime.now()), 'dueDate': _iso(DateTime.now().add(const Duration(days: 14))), 'payments': [],
            };
            x['payout'] = {'amount': q['carrierCost'], 'status': 'SCHEDULED', 'scheduledOn': _iso(DateTime.now().add(const Duration(days: 7)))};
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
          {'id': 'v1', 'plate': '4521 MA', 'truckType': 'FLATBED_12M'},
          {'id': 'v2', 'plate': '3390 RA', 'truckType': 'TRAILER'},
          {'id': 'v3', 'plate': '1188 KB', 'truckType': 'RIGID_7T'},
        ];
    }
    throw _Err(404, 'Not available in demo');
  }
}

class _Err implements Exception {
  final int status;
  final String message;
  _Err(this.status, this.message);
}
