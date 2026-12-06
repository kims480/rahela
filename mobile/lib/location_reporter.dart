import 'dart:async';

import 'package:geolocator/geolocator.dart';

import 'api/api_client.dart';

/// Sends the driver's position every minute while they are online with an active job.
/// Position is only shared during jobs, with the OS permission prompt as consent.
class LocationReporter {
  final Api api;
  Timer? _timer;
  bool _denied = false;
  LocationReporter(this.api);

  bool get denied => _denied;

  Future<void> start() async {
    if (_timer != null) return;
    if (!await _ensurePermission()) return;
    await _tick();
    _timer = Timer.periodic(const Duration(seconds: 60), (_) => _tick());
  }

  void stop() {
    _timer?.cancel();
    _timer = null;
  }

  Future<bool> _ensurePermission() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return false;
      var p = await Geolocator.checkPermission();
      if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
      _denied = p == LocationPermission.denied || p == LocationPermission.deniedForever;
      return !_denied;
    } catch (_) {
      return false;
    }
  }

  Future<void> _tick() async {
    try {
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 20)));
      await api.sendLocation(pos.latitude, pos.longitude);
    } catch (_) {
      // Outside Oman, no fix, or offline: try again next minute.
    }
  }
}
