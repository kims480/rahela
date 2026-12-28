import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';
import 'package:wasl_mobile/api/api_client.dart';
import 'package:wasl_mobile/location_reporter.dart';

class _Gps extends GeolocatorPlatform {
  LocationPermission permission;
  int asked = 0;
  Duration fix = Duration.zero;
  _Gps(this.permission);
  @override
  Future<LocationPermission> checkPermission() async => permission;
  @override
  Future<LocationPermission> requestPermission() async { asked++; return permission = LocationPermission.whileInUse; }
  @override
  Future<bool> isLocationServiceEnabled() async => true;
  @override
  Future<Position> getCurrentPosition({LocationSettings? locationSettings}) async {
    if (fix > Duration.zero) await Future<void>.delayed(fix);
    return Position(latitude: 23.6, longitude: 58.5, timestamp: DateTime(2026), accuracy: 5, altitude: 0, altitudeAccuracy: 0, heading: 0, headingAccuracy: 0, speed: 0, speedAccuracy: 0);
  }
}

class _Api extends Api {
  int sent = 0;
  @override
  Future<void> sendLocation(double lat, double lng) async => sent++;
}

/// The privacy policy says: only while online with a job and the app is open.
void main() {
  const minute = Duration(seconds: 61);
  void go(WidgetTester t, List<AppLifecycleState> states) { for (final s in states) { t.binding.handleAppLifecycleStateChanged(s); } }
  const leave = [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused];
  const back = [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed];

  testWidgets('stops when the driver leaves the app and resumes on return', (t) async {
    GeolocatorPlatform.instance = _Gps(LocationPermission.whileInUse);
    final api = _Api();
    final r = LocationReporter(api, explain: () async => fail('already allowed: nothing to explain'));
    await r.start();
    await r.start(); // rebuilds call start again: still one timer
    await t.pump(minute);
    expect(api.sent, 2);
    go(t, leave);
    await t.pump(minute * 5);
    expect(api.sent, 2);
    go(t, back);
    await t.pump();
    expect(api.sent, 3);
    r.stop(); // offline or job done
    go(t, leave);
    go(t, back);
    await t.pump(minute);
    expect(api.sent, 3);
    r.dispose();
  });

  testWidgets('a position found after leaving the app is not sent', (t) async {
    GeolocatorPlatform.instance = _Gps(LocationPermission.whileInUse)..fix = const Duration(seconds: 5);
    final api = _Api();
    final r = LocationReporter(api, explain: () async => true);
    r.start();
    await t.pump(const Duration(seconds: 1));
    go(t, leave);
    await t.pump(const Duration(seconds: 10));
    expect(api.sent, 0);
    go(t, back);
    r.dispose();
    await t.pump(const Duration(seconds: 10));
  });

  testWidgets('explains first; "Not now" never reaches Android and is not repeated until the driver asks', (t) async {
    final gps = _Gps(LocationPermission.denied);
    GeolocatorPlatform.instance = gps;
    final api = _Api();
    var shown = 0, answer = false, changed = 0;
    final r = LocationReporter(api, explain: () async { shown++; return answer; }, onChanged: () => changed++);
    await r.start();
    await r.start();
    expect([shown, gps.asked, api.sent, changed], [1, 0, 0, 1]);
    expect(r.denied, isTrue);
    answer = true;
    await r.retry();
    expect([shown, gps.asked, api.sent, changed], [2, 1, 1, 2]);
    expect(r.denied, isFalse);
    r.dispose();
  });
}
