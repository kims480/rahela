import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/api_client.dart';
import 'api/demo_backend.dart';

/// Holds the signed-in user and token; persists the token between launches.
class Session extends ChangeNotifier {
  final Api api;
  Map<String, dynamic>? user;
  bool ready = false;
  Session(this.api) {
    api.onTokens = (t, r) async {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('token', t);
      await prefs.setString('refreshToken', r);
    };
    api.onSignedOut = () => signOut(server: false);
  }

  String? get role => user?['role'];
  String get name => user?['name'] ?? '';
  String get companyName => user?['company']?['name'] ?? '';

  bool get isDemo => api.isDemo;

  /// Start the offline demo as a shipper or a driver. No server needed.
  Future<void> startDemo(String role) async {
    final demo = DemoBackend(role);
    api.useClient(demo.client);
    api.token = 'demo';
    user = demo.user;
    (await SharedPreferences.getInstance()).setString('demoRole', role);
    notifyListeners();
  }

  Future<void> restore() async {
    final prefs = await SharedPreferences.getInstance();
    final demoRole = prefs.getString('demoRole');
    if (demoRole != null) {
      await startDemo(demoRole);
      ready = true;
      notifyListeners();
      return;
    }
    api.token = prefs.getString('token');
    api.refreshToken = prefs.getString('refreshToken');
    if (api.token != null) {
      try {
        user = Map<String, dynamic>.from(await api.get('/auth/me'));
      } catch (_) {
        api.token = null;
      }
    }
    ready = true;
    notifyListeners();
  }

  Future<void> signIn(String phone, String code) async => _start(await api.verifyOtp(phone, code));

  /// Second step for staff with an authenticator app (code, or a recovery code).
  Future<void> completeMfa(String mfaToken, String code) async => _start(await api.verifyMfa(mfaToken, code));

  Future<void> signInWithPassword(String login, String password) async => _start(await api.passwordLogin(login, password));

  Future<void> resetPassword(String phone, String code, String newPassword) async =>
      _start(await api.resetPassword(phone, code, newPassword));

  Future<void> _start(Map<String, dynamic> res) async {
    if (res['mfaRequired'] == true) throw MfaRequired(res['mfaToken']);
    if (res['mfaSetupRequired'] == true) {
      api.token = res['token'];
      api.refreshToken = res['refreshToken'];
      await api.logout();
      api.token = null;
      api.refreshToken = null;
      throw ApiException(403, 'Add an authenticator app first: sign in on the web console, then open Sign-in and security.');
    }
    api.token = res['token'];
    api.refreshToken = res['refreshToken'];
    user = Map<String, dynamic>.from(res['user']);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('token', api.token!);
    if (api.refreshToken != null) await prefs.setString('refreshToken', api.refreshToken!);
    notifyListeners();
  }

  /// Save username, email and/or password; refreshes [user].
  Future<void> saveCredentials(Map<String, dynamic> body) async {
    user = await api.setCredentials(body);
    notifyListeners();
  }

  Future<void> register(Map<String, dynamic> body) async => _start(await api.register(body));

  Future<void> signOut({bool server = true}) async {
    if (server && !api.isDemo && api.token != null) await api.logout();
    api.token = null;
    api.refreshToken = null;
    user = null;
    api.useClient(null);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('token');
    await prefs.remove('refreshToken');
    await prefs.remove('demoRole');
    notifyListeners();
  }
}
