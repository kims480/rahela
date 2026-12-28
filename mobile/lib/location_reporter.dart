import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:geolocator/geolocator.dart';

import 'api/api_client.dart';

/// Sends the driver's position every minute while they are online with an active job AND the app is on screen.
/// Leaving the app or locking the phone stops it; coming back starts it again. The privacy policy and the
/// Google Play Data safety form promise exactly this: change them together.
class LocationReporter with WidgetsBindingObserver {
  final Api api;
  /// Tells the driver why location is needed, before Android asks. True = continue to Android's question.
  final Future<bool> Function() explain;
  /// Called when [denied] changes.
  final void Function()? onChanged;

  LocationReporter(this.api, {required this.explain, this.onChanged}) {
    WidgetsBinding.instance.addObserver(this);
    final s = WidgetsBinding.instance.lifecycleState;
    _visible = s == null || _onScreen(s);
  }

  Timer? _timer;
  bool _wanted = false, _visible = true, _starting = false, _denied = false, _declined = false, _disposed = false;

  bool get denied => _denied;
  bool get _active => _wanted && _visible && !_disposed;

  // "inactive" is still on screen: Android's own permission question causes it.
  static bool _onScreen(AppLifecycleState s) => s == AppLifecycleState.resumed || s == AppLifecycleState.inactive;

  Future<void> start() async {
    _wanted = true;
    await _run();
  }

  void stop() {
    _wanted = false;
    _pause();
  }

  void dispose() {
    _disposed = true;
    stop();
    WidgetsBinding.instance.removeObserver(this);
  }

  /// The driver tapped "Location is off": ask again, or open the phone's settings when Android no longer asks.
  Future<void> retry() async {
    _declined = false;
    if (await Geolocator.checkPermission() == LocationPermission.deniedForever) {
      await Geolocator.openAppSettings(); // coming back to the app checks again
      return;
    }
    await _run();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _visible = _onScreen(state);
    if (!_visible) {
      _pause();
    } else if (state == AppLifecycleState.resumed && _wanted) {
      _run();
    }
  }

  void _pause() {
    _timer?.cancel();
    _timer = null;
  }

  Future<void> _run() async {
    if (!_active || _timer != null || _starting) return;
    _starting = true;
    try {
      if (!await _ensurePermission() || !_active) return;
      _timer = Timer.periodic(const Duration(seconds: 60), (_) => _tick());
    } finally {
      _starting = false;
    }
    await _tick();
  }

  Future<bool> _ensurePermission() async {
    try {
      var p = await Geolocator.checkPermission();
      if (p == LocationPermission.denied && !_declined && _active) {
        if (await explain()) {
          p = await Geolocator.requestPermission();
        }
        // One question per visit: "Not now" is respected until the driver taps the location line.
        _declined = p == LocationPermission.denied;
      }
      final denied = p == LocationPermission.denied || p == LocationPermission.deniedForever;
      if (denied != _denied && !_disposed) {
        _denied = denied;
        onChanged?.call();
      }
      return !denied;
    } catch (_) {
      return false;
    }
  }

  Future<void> _tick() async {
    try {
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 20)));
      // The driver may have left the app while the phone was finding its position.
      if (_active) await api.sendLocation(pos.latitude, pos.longitude);
    } catch (_) {
      // Location switched off, no fix, or offline: try again next minute.
    }
  }
}
