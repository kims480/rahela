import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../i18n.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'common/account_tab.dart' show openPrivacy;

/// Business sign-up. Shippers can book at once; carriers finish verification on the web portal.
class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});
  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final _form = GlobalKey<FormState>();
  final _phone = TextEditingController();
  final _code = TextEditingController();
  final _name = TextEditingController();
  final _company = TextEditingController();
  final _cr = TextEditingController();
  String _type = 'SHIPPER', _city = 'Muscat';
  bool _sent = false, _busy = false;
  String? _hint;

  String get _e164 => '+968${_phone.text.replaceAll(RegExp(r'\D'), '')}';

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final session = context.read<Session>();
    setState(() => _busy = true);
    try {
      if (!_sent) {
        _hint = await session.api.requestRegisterOtp(_e164);
        setState(() => _sent = true);
      } else {
        await session.register({
          'phone': _e164, 'code': _code.text.trim(), 'type': _type, 'name': _name.text.trim(),
          'companyName': _company.text.trim(), 'city': _city, if (_cr.text.trim().isNotEmpty) 'crNumber': _cr.text.trim(),
        });
        if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    InputDecoration dec(String l) => InputDecoration(labelText: t(l));
    String? req(String? v) => (v ?? '').trim().length < 2 ? t('Required') : null;
    return Scaffold(
      appBar: AppBar(title: Text(t('Create account'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          SegmentedButton<String>(
            segments: [
              ButtonSegment(value: 'SHIPPER', label: Text(t('I ship goods')), icon: const Icon(Icons.inventory_2_outlined)),
              ButtonSegment(value: 'CARRIER', label: Text(t('I own trucks')), icon: const Icon(Icons.local_shipping_outlined)),
            ],
            selected: {_type},
            onSelectionChanged: _sent ? null : (s) => setState(() => _type = s.first),
          ),
          const SizedBox(height: 10),
          Text(t(_type == 'SHIPPER'
              ? 'Request trucks right away. Payment terms are agreed with our team.'
              : 'Carriers are verified before receiving jobs. After sign-up, upload your CR, Naql card and insurance on the Rahelah carrier web portal.'),
              style: TextStyle(color: W.muted, fontSize: 13)),
          const SizedBox(height: 16),
          TextFormField(controller: _name, enabled: !_sent, decoration: dec('Your name'), validator: req),
          const SizedBox(height: 12),
          TextFormField(controller: _company, enabled: !_sent, decoration: dec('Company name'), validator: req),
          const SizedBox(height: 12),
          TextFormField(controller: _cr, enabled: !_sent, decoration: dec(_type == 'CARRIER' ? 'CR number' : 'CR number (optional)'),
              validator: (v) => _type == 'CARRIER' && (v ?? '').trim().isEmpty ? t('Required for carriers') : null),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _city,
            decoration: dec('City'),
            items: [for (final c in cityCoords.keys) DropdownMenuItem(value: c, child: Text(t(c)))],
            onChanged: _sent ? null : (v) => setState(() => _city = v!),
          ),
          const SizedBox(height: 12),
          TextFormField(controller: _phone, enabled: !_sent, keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: t('Mobile number'), prefixIcon: const Padding(padding: EdgeInsets.fromLTRB(12, 14, 4, 14), child: Text('+968', style: TextStyle(fontWeight: FontWeight.w600))), prefixIconConstraints: const BoxConstraints(minWidth: 0, minHeight: 0)),
              validator: (v) => (v ?? '').replaceAll(RegExp(r'\D'), '').length != 8 ? t('8 digits') : null),
          if (_sent) ...[
            const SizedBox(height: 12),
            TextFormField(controller: _code, keyboardType: TextInputType.number, maxLength: 6, decoration: dec('Verification code')),
            if (_hint != null) Text(t(_hint!), style: TextStyle(color: W.warn, fontSize: 12)),
          ],
          const SizedBox(height: 20),
          FilledButton(style: amberButton(), onPressed: _busy ? null : _submit, child: Text(_sent ? t('Create account') : t('Send verification code'))),
          TextButton(onPressed: openPrivacy, child: Text(t('Privacy policy'))),
        ]),
      ),
    );
  }
}
