import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../i18n.dart';
import '../api/api_client.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets/calm.dart';
import '../widgets/common.dart';
import '../widgets/dash.dart';
import 'signup.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  final _ident = TextEditingController();
  final _pw = TextEditingController();
  bool _codeSent = false, _busy = false, _showPw = false;
  /// code = phone + SMS code, password = username/email/phone + password, reset = forgot password.
  String _mode = 'code';
  String? _hint;

  String get _e164 => '+968${_phone.text.replaceAll(RegExp(r'\D'), '')}';

  Future<void> _run(Future<void> Function() f) async {
    setState(() => _busy = true);
    try {
      await f();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Staff with an authenticator app: ask for the second code, then finish signing in.
  Future<void> _withMfa(Session session, Future<void> Function() step) async {
    try {
      await step();
    } on MfaRequired catch (m) {
      if (!mounted) return;
      final ctl = TextEditingController();
      final code = await showDialog<String>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(t('Two-step sign-in')),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(t('Enter the 6-digit code from your authenticator app.')),
            const SizedBox(height: 12),
            TextField(controller: ctl, autofocus: true, keyboardType: TextInputType.visiblePassword, textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 22, letterSpacing: 6), decoration: InputDecoration(labelText: t('Code'))),
            const SizedBox(height: 8),
            Text(t('Lost your phone? Type one of your recovery codes instead.'), style: Theme.of(c).textTheme.bodySmall),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c), child: Text(t('Cancel'))),
            FilledButton(onPressed: () => Navigator.pop(c, ctl.text.trim()), child: Text(t('Verify and sign in'))),
          ],
        ),
      );
      if (code == null || code.isEmpty) return;
      await session.completeMfa(m.mfaToken, code);
    }
  }

  Future<void> _tryDemo(Session session) async {
    final role = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: W.bg,
      builder: (c) => SafeArea(child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 12),
              child: Text(t('Try the demo as'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700))),
          Group(children: [
            Row2(icon: Icons.business_outlined, iconColor: W.navy, title: t('A shipper'),
                sentence: t('Book trucks, approve quotes, track loads, pay invoices'), onTap: () => Navigator.pop(c, 'SHIPPER')),
            Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: t('A driver'),
                sentence: t('Take offers and run a job from pickup to signature'), onTap: () => Navigator.pop(c, 'DRIVER')),
            Row2(icon: Icons.warehouse_outlined, iconColor: W.navy, title: t('A carrier company'),
                sentence: t('Fleet, drivers, compliance documents and payouts'), onTap: () => Navigator.pop(c, 'CARRIER_ADMIN')),
            Row2(icon: Icons.insights_outlined, iconColor: W.navy, title: t('Rahelah operations'),
                sentence: t('Dashboard, dispatch board, approvals and MTCIT compliance'), onTap: () => Navigator.pop(c, 'ADMIN')),
          ]),
        ]),
      )),
    );
    if (role != null) await session.startDemo(role);
  }

  Widget _label(String s) => Padding(padding: const EdgeInsets.only(bottom: 8),
      child: Text(s, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)));

  Widget _pwField(List<String> hints) => TextField(
        controller: _pw, obscureText: !_showPw, autocorrect: false, enableSuggestions: false, autofillHints: hints,
        decoration: InputDecoration(suffixIcon: IconButton(
          tooltip: _showPw ? t('Hide password') : t('Show password'),
          icon: Icon(_showPw ? Icons.visibility_off_outlined : Icons.visibility_outlined),
          onPressed: () => setState(() => _showPw = !_showPw),
        )),
      );

  /// Mobile code | Password, white-on-green segmented switch.
  Widget _modeSwitch() => Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: const Color(0x26FFFFFF), borderRadius: BorderRadius.circular(999)),
        child: Row(children: [
          for (final m in const [['code', 'Mobile code'], ['password', 'Password']])
            Expanded(child: GestureDetector(
              onTap: () => setState(() { _mode = m[0]; _codeSent = false; _pw.clear(); }),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200), curve: Curves.easeOut,
                height: 40, alignment: Alignment.center,
                decoration: BoxDecoration(color: _mode == m[0] ? Colors.white : Colors.transparent, borderRadius: BorderRadius.circular(999)),
                child: Text(t(m[1]), style: TextStyle(fontWeight: FontWeight.w700,
                    color: _mode == m[0] ? const Color(0xFF176B43) : Colors.white)),
              ),
            )),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final session = context.read<Session>();
    return Scaffold(
      body: HeroBackground(child: SafeArea(
        child: ListView(padding: const EdgeInsets.all(24), children: [
          Row(children: [
            const Spacer(),
            TextButton(
              onPressed: () => setState(L.toggle),
              child: Text(L.nextName, style: const TextStyle(color: Colors.white)),
            ),
          ]),
          const SizedBox(height: 20),
          Center(child: Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(30), color: const Color(0x33FFFFFF),
                boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 24, offset: Offset(0, 10))]),
            child: ClipRRect(borderRadius: BorderRadius.circular(27),
                child: Image.asset('assets/brand/logo.png', width: 104, height: 104)),
          )),
          const SizedBox(height: 14),
          const Center(child: Text('Rahelah  |  راحلة', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: .3))),
          const SizedBox(height: 4),
          Center(child: Text('Freight across Oman', style: TextStyle(color: W.amber, fontSize: 13, fontWeight: FontWeight.w600))),
          const SizedBox(height: 40),
          Text(t('Sign in'), style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          const Text('Verified freight across Oman, booked in minutes.', style: TextStyle(color: Color(0xFFB7D3C3))),
          const SizedBox(height: 32),
          if (_mode != 'reset') _modeSwitch() else
            Text(t('Reset your password'), style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w600)),
          const SizedBox(height: 20),
          if (_mode == 'password') ...[
            _label(t('Username, email or mobile number')),
            TextField(controller: _ident, keyboardType: TextInputType.emailAddress, autocorrect: false,
                autofillHints: const [AutofillHints.username], textInputAction: TextInputAction.next),
            const SizedBox(height: 16),
            _label(t('Password')),
            _pwField(const [AutofillHints.password]),
            Align(alignment: AlignmentDirectional.centerEnd, child: TextButton(
              onPressed: () => setState(() { _mode = 'reset'; _codeSent = false; _pw.clear(); }),
              child: Text(t('Forgot password?'), style: const TextStyle(color: Color(0xFFB7D3C3))),
            )),
          ] else ...[
            _label(t('Mobile number')),
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              enabled: !_codeSent,
              decoration: const InputDecoration(prefixIcon: Padding(padding: EdgeInsets.fromLTRB(12, 14, 4, 14), child: Text('+968', style: TextStyle(fontWeight: FontWeight.w600))), prefixIconConstraints: BoxConstraints(minWidth: 0, minHeight: 0), hintText: '9XXX XXXX'),
            ),
            if (_codeSent) ...[
              const SizedBox(height: 16),
              _label(t('Verification code')),
              TextField(controller: _code, keyboardType: TextInputType.number, maxLength: 6,
                  decoration: const InputDecoration(counterText: '')),
              if (_hint != null) Text(_hint!, style: TextStyle(color: W.amber, fontSize: 12)),
              if (_mode == 'reset') ...[
                const SizedBox(height: 16),
                _label(t('New password')),
                _pwField(const [AutofillHints.newPassword]),
                const SizedBox(height: 4),
                Text(t('At least 8 characters, with a letter and a number.'), style: const TextStyle(color: Color(0xFFB7D3C3), fontSize: 12)),
              ],
            ],
          ],
          const SizedBox(height: 24),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: W.navy),
            onPressed: _busy
                ? null
                : () => _run(() async {
                      if (_mode == 'password') {
                        await _withMfa(session, () => session.signInWithPassword(_ident.text.trim(), _pw.text));
                      } else if (!_codeSent) {
                        _hint = await session.api.requestOtp(_e164);
                        setState(() => _codeSent = true);
                      } else if (_mode == 'reset') {
                        await _withMfa(session, () => session.resetPassword(_e164, _code.text.trim(), _pw.text));
                      } else {
                        await _withMfa(session, () => session.signIn(_e164, _code.text.trim()));
                      }
                    }),
            child: Text(_mode == 'password' ? t('Sign in') : !_codeSent ? t('Send code') : _mode == 'reset' ? t('Save password and sign in') : t('Sign in')),
          ),
          if (_mode == 'reset')
            TextButton(
              onPressed: () => setState(() { _mode = 'password'; _codeSent = false; _pw.clear(); }),
              child: Text(t('Back to sign in'), style: const TextStyle(color: Colors.white)),
            ),
          if (!_codeSent && _mode != 'reset')
            TextButton(
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SignupScreen())),
              child: const Text('New business? Create an account', style: TextStyle(color: Colors.white)),
            ),
          if (!_codeSent && _mode != 'reset') ...[
            const SizedBox(height: 28),
            Row(children: [
              const Expanded(child: Divider(color: Color(0x33FFFFFF))),
              Padding(padding: const EdgeInsets.symmetric(horizontal: 12),
                  child: Text(t('or'), style: const TextStyle(color: Color(0xFFB7D3C3)))),
              const Expanded(child: Divider(color: Color(0x33FFFFFF))),
            ]),
            const SizedBox(height: 16),
            OutlinedButton(
              style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Color(0x66FFFFFF))),
              onPressed: () => _tryDemo(session),
              child: Text(t('Try the demo')),
            ),
            const SizedBox(height: 6),
            Center(child: Text(t('Sample data that runs on this phone. No account needed.'),
                style: const TextStyle(color: Color(0xFFB7D3C3), fontSize: 12.5))),
          ],
          if (_codeSent && _mode == 'code')
            TextButton(
              onPressed: () => setState(() => _codeSent = false),
              child: const Text('Change number', style: TextStyle(color: Color(0xFFB7D3C3))),
            ),
        ]),
      )),
    );
  }
}
