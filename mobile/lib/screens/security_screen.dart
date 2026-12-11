import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../i18n.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets/calm.dart';
import '../widgets/common.dart';

/// Account > Sign-in and security: username, email and password as an alternative to phone codes.
class SecurityScreen extends StatefulWidget {
  const SecurityScreen({super.key});
  @override
  State<SecurityScreen> createState() => _SecurityScreenState();
}

class _SecurityScreenState extends State<SecurityScreen> {
  late final Session _s = context.read<Session>();
  late final _user = TextEditingController(text: '${_s.user?['username'] ?? ''}');
  late final _email = TextEditingController(text: '${_s.user?['email'] ?? ''}');
  final _current = TextEditingController();
  final _next = TextEditingController();
  bool _busy = false;

  bool get _hasPw => _s.user?['hasPassword'] == true;

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      final body = <String, dynamic>{
        'username': _user.text.trim().isEmpty ? null : _user.text.trim().toLowerCase(),
        'email': _email.text.trim().isEmpty ? null : _email.text.trim(),
      };
      if (_next.text.isNotEmpty) {
        body['newPassword'] = _next.text;
        if (_hasPw) body['currentPassword'] = _current.text;
      }
      final setPw = _next.text.isNotEmpty;
      await _s.saveCredentials(body);
      _current.clear();
      _next.clear();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(setPw ? t('Saved. You can now sign in with your password.') : t('Saved.'))));
        setState(() {});
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field(String label, TextEditingController c, {bool secret = false, TextInputType? type, String? hint, List<String>? fill}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: TextStyle(fontWeight: FontWeight.w600, color: W.ink)),
          const SizedBox(height: 6),
          TextField(controller: c, obscureText: secret, keyboardType: type, autocorrect: false,
              enableSuggestions: !secret, autofillHints: fill, decoration: InputDecoration(hintText: hint)),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final pwAt = DateTime.tryParse('${_s.user?['passwordUpdatedAt'] ?? ''}')?.toLocal();
    return Scaffold(
      backgroundColor: W.bg,
      appBar: AppBar(backgroundColor: W.bg, elevation: 0, scrolledUnderElevation: 0),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 28), children: [
        CalmHeader(overline: '${_s.user?['phone'] ?? ''}', title: t('Sign-in and security')),
        Padding(padding: const EdgeInsets.fromLTRB(4, 4, 4, 16),
            child: Text(t('Codes by SMS or WhatsApp always work. Add a password to sign in without waiting for a code.'),
                style: TextStyle(color: W.muted))),
        _field(t('Username'), _user, hint: 'e.g. gulf.steel', fill: const [AutofillHints.username]),
        _field(t('Email'), _email, type: TextInputType.emailAddress, hint: 'name@company.om', fill: const [AutofillHints.email]),
        const SizedBox(height: 6),
        Group(children: [
          Row2(icon: _hasPw ? Icons.lock_outline : Icons.lock_open_outlined, iconColor: _hasPw ? calmGreen : W.muted,
              title: t('Password'),
              sentence: _hasPw && pwAt != null ? '${t('Set')} ${pwAt.day}/${pwAt.month}/${pwAt.year}' : t('Not set yet. Add one to sign in without a code.')),
        ]),
        const SizedBox(height: 14),
        if (_hasPw) _field(t('Current password'), _current, secret: true, fill: const [AutofillHints.password]),
        _field(t(_hasPw ? 'New password' : 'Choose a password'), _next, secret: true, fill: const [AutofillHints.newPassword]),
        Text(t('At least 8 characters, with a letter and a number.'), style: TextStyle(color: W.muted, fontSize: 12.5)),
        const SizedBox(height: 22),
        FilledButton(onPressed: _busy || _s.isDemo ? null : _save, child: Text(t('Save'))),
        if (_s.isDemo) Padding(padding: const EdgeInsets.only(top: 8),
            child: Text(t('Not available in the demo.'), textAlign: TextAlign.center, style: TextStyle(color: W.muted))),
      ]),
    );
  }
}
