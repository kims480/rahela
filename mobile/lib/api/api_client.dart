import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

import 'models.dart';

/// Backend base URL. Override at build time:
///   flutter run --dart-define=API_URL=https://api.example.om/api/v1
/// Android emulator reaches the host machine on 10.0.2.2.
/// Set at build time: --build-name is mirrored here with --dart-define=APP_VERSION.
const appVersion = String.fromEnvironment('APP_VERSION', defaultValue: '1.13.0');
const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3000/api/v1');

class ApiException implements Exception {
  final int status;
  final String message;
  ApiException(this.status, this.message);
  @override
  String toString() => message;
}

/// Staff account with an authenticator: sign-in needs a second code.
class MfaRequired implements Exception {
  final String mfaToken;
  MfaRequired(this.mfaToken);
}

class Api {
  String? token;
  /// Renews the 15-minute [token] quietly; rotated on every use.
  String? refreshToken;
  /// Called after a refresh so the session can save the new pair.
  void Function(String token, String refreshToken)? onTokens;
  /// Called when the session cannot be renewed (signed out elsewhere, expired).
  void Function()? onSignedOut;
  Completer<bool>? _refreshing;
  http.Client _http;
  final http.Client _real;
  Api([http.Client? client]) : this._(client ?? http.Client());
  Api._(http.Client c)
      : _http = c,
        _real = c;

  /// Swap the HTTP client (tests only); null restores the real one.
  void useClient(http.Client? c) => _http = c ?? _real;

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'X-Session': 'refresh',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  static final _signInStep = RegExp(r'^/auth/(otp|login|register|password|refresh|logout|mfa/verify)');

  /// Swap the refresh token for a new pair, once even if several calls get 401 together.
  Future<bool> refresh() async {
    if (_refreshing != null) return _refreshing!.future;
    final rt = refreshToken;
    if (rt == null) return false;
    final c = _refreshing = Completer<bool>();
    try {
      final req = http.Request('POST', Uri.parse('$apiUrl/auth/refresh'))
        ..headers.addAll({'Content-Type': 'application/json', 'X-Session': 'refresh'})
        ..body = jsonEncode({'refreshToken': rt});
      final res = await http.Response.fromStream(await _http.send(req).timeout(const Duration(seconds: 20)));
      if (res.statusCode >= 400) {
        c.complete(false);
      } else {
        final d = jsonDecode(res.body) as Map;
        token = d['token'];
        refreshToken = d['refreshToken'];
        onTokens?.call(token!, refreshToken!);
        c.complete(true);
      }
    } catch (_) {
      c.complete(false);
    } finally {
      _refreshing = null;
    }
    return c.future;
  }

  Future<dynamic> _send(String method, String path, [Object? body, bool retry = true]) async {
    final uri = Uri.parse('$apiUrl$path');
    final req = http.Request(method, uri)..headers.addAll(_headers);
    if (body != null) req.body = jsonEncode(body);
    final res = await http.Response.fromStream(await _http.send(req).timeout(const Duration(seconds: 20)));
    if (res.statusCode == 401 && retry && token != null && !_signInStep.hasMatch(path)) {
      if (await refresh()) return _send(method, path, body, false);
      if (refreshToken != null) onSignedOut?.call();
    }
    final data = res.body.isEmpty ? null : jsonDecode(res.body);
    if (res.statusCode >= 400) {
      final msg = data is Map ? (data['message'] is List ? (data['message'] as List).join('\n') : data['message']?.toString()) : null;
      throw ApiException(res.statusCode, msg ?? 'Request failed (${res.statusCode})');
    }
    return data;
  }

  Future<dynamic> get(String p) => _send('GET', p);
  Future<dynamic> post(String p, [Object? b]) => _send('POST', p, b ?? {});
  Future<dynamic> patch(String p, [Object? b]) => _send('PATCH', p, b ?? {});
  Future<dynamic> delete(String p) => _send('DELETE', p);

  /// Raw list/map helpers for the role screens (carrier, dispatcher, admin).
  Future<List<dynamic>> list(String p) async => (await get(p) as List?) ?? const [];
  Future<Map<String, dynamic>> map(String p) async => Map<String, dynamic>.from(await get(p) as Map);

  // Feedback (every role)
  Future<void> feedback(String kind, String message) async => post('/feedback', {'kind': kind, 'message': message, 'page': 'mobile', 'platform': 'android', 'appVersion': appVersion});

  // Auth
  Future<String?> requestOtp(String phone) async => (await post('/auth/otp/request', {'phone': phone}))['devHint'];
  Future<Map<String, dynamic>> verifyOtp(String phone, String code) async =>
      Map<String, dynamic>.from(await post('/auth/otp/verify', {'phone': phone, 'code': code}));

  Future<Map<String, dynamic>> passwordLogin(String login, String password) async =>
      Map<String, dynamic>.from(await post('/auth/login', {'login': login, 'password': password}));
  Future<Map<String, dynamic>> resetPassword(String phone, String code, String newPassword) async =>
      Map<String, dynamic>.from(await post('/auth/password/reset', {'phone': phone, 'code': code, 'newPassword': newPassword}));
  Future<Map<String, dynamic>> verifyMfa(String mfaToken, String code) async =>
      Map<String, dynamic>.from(await post('/auth/mfa/verify', {'mfaToken': mfaToken, 'code': code}));
  Future<void> logout() async {
    try {
      await post('/auth/logout', {if (refreshToken != null) 'refreshToken': refreshToken});
    } catch (_) {}
  }
  Future<Map<String, dynamic>> setCredentials(Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(await post('/auth/me/credentials', body));

  /// Erases the account and its personal data. Cannot be undone.
  Future<void> deleteAccount() async => delete('/auth/me');

  Future<String?> requestRegisterOtp(String phone) async =>
      (await post('/auth/otp/request', {'phone': phone, 'purpose': 'register'}))['devHint'];
  Future<Map<String, dynamic>> register(Map<String, dynamic> body) async => Map<String, dynamic>.from(await post('/auth/register', body));

  // Notifications
  Future<Map<String, dynamic>> notifications() async => Map<String, dynamic>.from(await get('/notifications'));
  Future<void> readAllNotifications() async => post('/notifications/read-all');
  Future<void> readNotification(String id) async => post('/notifications/$id/read');

  // Shipper
  Future<List<Shipment>> myShipments() async => (await get('/shipments') as List).map((j) => Shipment(j)).toList();
  Future<Map<String, dynamic>> summary() async => Map<String, dynamic>.from(await get('/shipments/summary'));
  Future<Shipment> shipment(String id) async => Shipment(await get('/shipments/$id'));
  Future<Shipment> createShipment(Map<String, dynamic> body) async => Shipment(await post('/shipments', body));
  Future<Shipment> acceptQuote(String id) async => Shipment(await post('/shipments/$id/quote/accept'));
  Future<Shipment> declineQuote(String id) async => Shipment(await post('/shipments/$id/quote/decline'));
  Future<List<dynamic>> invoices() async => await get('/invoices') as List;
  Future<Map<String, dynamic>> payInvoice(String id, String method) async =>
      Map<String, dynamic>.from(await post('/invoices/$id/pay', {'method': method}));
  Future<Shipment> rate(String id, int rating, String? comment) async =>
      Shipment(await post('/shipments/$id/rate', {'rating': rating, if (comment != null && comment.isNotEmpty) 'comment': comment}));
  Future<Shipment> cancel(String id) async => Shipment(await post('/shipments/$id/cancel', {'reason': 'Cancelled by shipper'}));

  // Driver
  Future<Map<String, List<Shipment>>> driverJobs() async {
    final j = await get('/driver/jobs');
    List<Shipment> m(String k) => (j[k] as List).map((e) => Shipment(e)).toList();
    return {'offers': m('offers'), 'active': m('active'), 'done': m('done')};
  }

  Future<void> sendLocation(double lat, double lng) async => post('/driver/location', {'lat': lat, 'lng': lng});

  Future<List<Vehicle>> myVehicles() async => (await get('/driver/vehicles') as List).map((j) => Vehicle(j)).toList();
  Future<Shipment> acceptJob(String id, String vehicleId) async =>
      Shipment(await post('/driver/jobs/$id/accept', {'vehicleId': vehicleId}));
  Future<Shipment> milestone(String id, String status, {List<String>? photos, double? lat, double? lng, String? reservations}) async =>
      Shipment(await post('/driver/jobs/$id/milestones', {
        'status': status,
        if (photos != null) 'photoUrls': photos,
        if (reservations != null && reservations.isNotEmpty) 'reservations': reservations,
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
      }));
  /// Damage noted here opens a dispute and holds the carrier payout until operations close it.
  Future<Shipment> pod(String id, {required String receivedBy, String? signatureUrl, String? note, String? damageNote}) async =>
      Shipment(await post('/driver/jobs/$id/pod', {
        'receivedBy': receivedBy,
        if (signatureUrl != null) 'signatureUrl': signatureUrl,
        if (note != null && note.isNotEmpty) 'quantityNote': note,
        if (damageNote != null && damageNote.isNotEmpty) 'damageNote': damageNote,
      }));
  /// Driver hands an assigned job back before loading; operations reassign it.
  Future<Shipment> declineJob(String id, String reason) async => Shipment(await post('/driver/jobs/$id/decline', {'reason': reason}));
  /// Report a breakdown, delay, damage and so on. Any signed-in party on the shipment can report.
  Future<void> reportIncident(String shipmentId, {required String type, required String description, List<String>? photos, double? lat, double? lng}) async =>
      post('/shipments/$shipmentId/incidents', {
        'type': type,
        'description': description,
        if (photos != null && photos.isNotEmpty) 'photoUrls': photos,
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
      });

  /// Upload a photo or signature, returns its URL path.
  Future<String> upload(Uint8List bytes, String filename, String mime, [bool retry = true]) async {
    final req = http.MultipartRequest('POST', Uri.parse('$apiUrl/files'))
      ..headers['Authorization'] = 'Bearer $token'
      ..files.add(http.MultipartFile.fromBytes('file', bytes, filename: filename, contentType: MediaType.parse(mime)));
    final res = await http.Response.fromStream(await _http.send(req));
    if (res.statusCode == 401 && retry && await refresh()) return upload(bytes, filename, mime, false);
    if (res.statusCode >= 400) throw ApiException(res.statusCode, 'Upload failed');
    return jsonDecode(res.body)['url'];
  }
}

