import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../i18n.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'signup.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  bool _codeSent = false, _busy = false;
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

  @override
  Widget build(BuildContext context) {
    final session = context.read<Session>();
    return Scaffold(
      backgroundColor: W.navy,
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(24), children: [
          Row(children: [
            const Spacer(),
            TextButton(
              onPressed: () => setState(L.toggle),
              child: Text(L.isAr ? 'English' : 'العربية', style: const TextStyle(color: Colors.white)),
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
          const Center(child: Text('Rahela  |  راحلة', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: .3))),
          const SizedBox(height: 4),
          const Center(child: Text('Freight across Oman', style: TextStyle(color: W.amber, fontSize: 13, fontWeight: FontWeight.w600))),
          const SizedBox(height: 40),
          Text(t('Sign in'), style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          const Text('Verified freight across Oman, booked in minutes.', style: TextStyle(color: Color(0xFFB9BCD6))),
          const SizedBox(height: 32),
          Text(t('Mobile number'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            enabled: !_codeSent,
            decoration: const InputDecoration(prefixIcon: Padding(padding: EdgeInsets.fromLTRB(12, 14, 4, 14), child: Text('+968', style: TextStyle(fontWeight: FontWeight.w600))), prefixIconConstraints: BoxConstraints(minWidth: 0, minHeight: 0), hintText: '9XXX XXXX'),
          ),
          if (_codeSent) ...[
            const SizedBox(height: 16),
            Text(t('Verification code'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
            const SizedBox(height: 8),
            TextField(controller: _code, keyboardType: TextInputType.number, maxLength: 6,
                decoration: const InputDecoration(counterText: '')),
            if (_hint != null) Text(_hint!, style: const TextStyle(color: W.amber, fontSize: 12)),
          ],
          const SizedBox(height: 24),
          FilledButton(
            style: amberButton(),
            onPressed: _busy
                ? null
                : () => _run(() async {
                      if (!_codeSent) {
                        _hint = await session.api.requestOtp(_e164);
                        setState(() => _codeSent = true);
                      } else {
                        await session.signIn(_e164, _code.text.trim());
                      }
                    }),
            child: Text(_codeSent ? t('Sign in') : t('Send code')),
          ),
          if (!_codeSent)
            TextButton(
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SignupScreen())),
              child: const Text('New business? Create an account', style: TextStyle(color: Colors.white)),
            ),
          if (_codeSent)
            TextButton(
              onPressed: () => setState(() => _codeSent = false),
              child: const Text('Change number', style: TextStyle(color: Color(0xFFB9BCD6))),
            ),
        ]),
      ),
    );
  }
}
