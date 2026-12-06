import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/api_client.dart';

/// Holds the signed-in user and token; persists the token between launches.
class Session extends ChangeNotifier {
  final Api api;
  Map<String, dynamic>? user;
  bool ready = false;
  Session(this.api);

  String? get role => user?['role'];
  String get name => user?['name'] ?? '';
  String get companyName => user?['company']?['name'] ?? '';

  Future<void> restore() async {
    final prefs = await SharedPreferences.getInstance();
    api.token = prefs.getString('token');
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

  Future<void> signIn(String phone, String code) async {
    final res = await api.verifyOtp(phone, code);
    api.token = res['token'];
    user = Map<String, dynamic>.from(res['user']);
    (await SharedPreferences.getInstance()).setString('token', api.token!);
    notifyListeners();
  }

  Future<void> register(Map<String, dynamic> body) async {
    final res = await api.register(body);
    api.token = res['token'];
    user = Map<String, dynamic>.from(res['user']);
    (await SharedPreferences.getInstance()).setString('token', api.token!);
    notifyListeners();
  }

  Future<void> signOut() async {
    api.token = null;
    user = null;
    (await SharedPreferences.getInstance()).remove('token');
    notifyListeners();
  }
}
