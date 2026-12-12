import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:signature/signature.dart';

import '../../api/models.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../i18n.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';

const _steps = [
  ('AT_PICKUP', 'Arrive at pickup', "I've arrived"),
  ('LOADED', 'Load and photograph', 'Confirm loaded'),
  ('IN_TRANSIT', 'Start the trip', 'Start trip'),
  ('AT_DROPOFF', 'Arrive at drop-off', "I've arrived"),
  ('DELIVERED', 'Get the signature', 'Finish delivery'),
];

/// Driver job card: one big button moves the job to its next milestone.
class JobScreen extends StatefulWidget {
  final String id;
  const JobScreen({super.key, required this.id});
  @override
  State<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends State<JobScreen> {
  Shipment? _s;
  bool _busy = false;
  final List<String> _photos = [];
  final _reservations = TextEditingController();
  final _receiver = TextEditingController();
  final _note = TextEditingController();
  final _sig = SignatureController(penStrokeWidth: 2.5, penColor: W.navy);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final s = await context.read<Session>().api.shipment(widget.id);
    if (mounted) setState(() => _s = s);
  }

  /// Index of the next step to perform.
  int get _next {
    final i = _steps.indexWhere((st) => st.$1 == _s!.status);
    return _s!.status == 'ASSIGNED' ? 0 : i + 1;
  }

  static const _panel = Color(0xFF17573F);
  static const _rule = Color(0xFF23684D);
  static const _soft = Color(0xFFA8C4B5);

  @override
  Widget build(BuildContext context) {
    final s = _s;
    final finished = s != null && _next >= _steps.length;
    return Scaffold(
      backgroundColor: W.navyDark,
      appBar: AppBar(backgroundColor: W.navyDark, surfaceTintColor: W.navyDark, foregroundColor: Colors.white,
          title: Text(s?.ref ?? '', style: const TextStyle(color: _soft, fontSize: 15))),
      body: s == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 28), children: [
              CalmHeader(overline: '${s.cargoLabel} · ${s.weightT.toStringAsFixed(0)} t · ${s.plate ?? s.truckLabel}',
                  title: s.route, ink: Colors.white, muted: _soft),
              if (finished)
                QuietLine(lx('Delivered. ${omr(s.acceptedQuote?.carrierCost ?? 0)} is scheduled for payout within 7 days.', 'تم التسليم. ${omr(s.acceptedQuote?.carrierCost ?? 0)} مجدولة للدفع خلال ٧ أيام.', 'ڈیلیور ہو گیا۔ ${omr(s.acceptedQuote?.carrierCost ?? 0)} کی ادائیگی 7 دن میں شیڈول ہے۔'), color: Colors.white)
              else
                FocusBlock(
                  color: _panel, divider: _rule, leadColor: W.amber, primaryFill: W.amber, primaryInk: W.onAmber,
                  lead: t('Next'),
                  leadTail: _next == 0 && s.acceptedQuote?.arrivalFrom != null
                      ? '${t('arrive')} ${hm(s.acceptedQuote!.arrivalFrom)}–${hm(s.acceptedQuote!.arrivalTo)}' : null,
                  rows: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 6, 20, 6),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(t(_steps[_next].$2), style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        Text(_hint(s), style: const TextStyle(color: _soft, fontSize: 14, height: 1.35)),
                        ..._stepInputs(),
                      ]),
                    ),
                  ],
                  primary: _busy ? '…' : t(_steps[_next].$3),
                  onPrimary: _busy ? null : _advance,
                ),
              const SizedBox(height: 12),
              Group(color: _panel, divider: _rule, children: [
                Row2(icon: Icons.radio_button_checked, iconColor: Colors.white, title: '${t('Pickup')} · ${s.pickupCity}', ink: Colors.white, muted: _soft,
                    sentence: [s.pickupAddress, if (s.contactName != null) '${t('Contact')} ${s.contactName}'].join(' · ')),
                Row2(icon: Icons.location_on_outlined, iconColor: W.amber, title: '${t('Drop-off')} · ${s.dropCity}', ink: Colors.white, muted: _soft,
                    sentence: s.dropAddress),
              ]),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.fromLTRB(18, 10, 18, 10),
                decoration: BoxDecoration(color: _panel, borderRadius: BorderRadius.circular(20)),
                child: CalmSteps(ink: Colors.white, muted: _soft, [
                  for (var i = 0; i < _steps.length; i++) (t(_steps[i].$2), null, i < _next ? 2 : (i == _next ? 1 : 0)),
                ]),
              ),
            ]),
    );
  }

  String _hint(Shipment s) => switch (_steps[_next].$1) {
        'AT_PICKUP' => lx('Tap when you reach ${s.pickupAddress}.', 'اضغط عند وصولك إلى ${s.pickupCity}.', '${s.pickupAddress} پہنچ کر ٹیپ کریں۔'),
        'LOADED' => lx('Take at least one photo of the cargo before you leave.', 'صوّر الحمولة قبل المغادرة.', 'روانگی سے پہلے سامان کی کم از کم ایک تصویر لیں۔'),
        'IN_TRANSIT' => lx('Tap as you leave. Your location is shared with the shipper.', 'اضغط عند المغادرة. نشارك موقعك مع العميل.', 'روانہ ہوتے وقت ٹیپ کریں۔ آپ کی لوکیشن شپر کے ساتھ شیئر ہوتی ہے۔'),
        'AT_DROPOFF' => lx('Tap when you reach ${s.dropAddress}.', 'اضغط عند وصولك إلى ${s.dropCity}.', '${s.dropAddress} پہنچ کر ٹیپ کریں۔'),
        _ => lx('The receiver\'s name and signature close the job.', 'اسم المستلم وتوقيعه يغلقان الرحلة.', 'وصول کنندہ کا نام اور دستخط جاب مکمل کرتے ہیں۔'),
      };

  List<Widget> _stepInputs() {
    if (_next == 1) {
      return [
        const SizedBox(height: 12),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (var i = 0; i < _photos.length; i++)
            Container(width: 72, height: 72, decoration: BoxDecoration(color: const Color(0xFF23684D), borderRadius: BorderRadius.circular(10)),
                child: Icon(Icons.check, color: W.amber)),
          InkWell(
            onTap: _busy ? null : _takePhoto,
            child: Container(width: 72, height: 72,
                decoration: BoxDecoration(border: Border.all(color: const Color(0xFF2F7A5A), width: 1.5), borderRadius: BorderRadius.circular(10)),
                child: const Icon(Icons.add_a_photo_outlined, color: Color(0xFFA8C4B5))),
          ),
        ]),
        const SizedBox(height: 12),
        // Article 20 bis: the carrier's reservations are written on the transport document issued at loading.
        TextField(
          controller: _reservations, maxLines: 3, minLines: 1, style: const TextStyle(color: Colors.white),
          decoration: InputDecoration(
            labelText: t('Reservations about the cargo (optional)'),
            hintText: t('e.g. two pallets with torn wrap'),
            labelStyle: const TextStyle(color: Color(0xFFA8C4B5)), hintStyle: const TextStyle(color: Color(0xFF6F9A85)),
            filled: true, fillColor: const Color(0xFF23684D),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none)),
        ),
        const SizedBox(height: 6),
        Text(t('Loading issues the transport document. Anything you note here is printed on it.'), style: const TextStyle(color: Color(0xFFA8C4B5), fontSize: 12.5)),
      ];
    }
    if (_next == 4) {
      return [
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              TextField(controller: _receiver, decoration: const InputDecoration(labelText: 'Received by (name)')),
              const SizedBox(height: 8),
              TextField(controller: _note, decoration: const InputDecoration(labelText: 'Quantity / condition note')),
              const SizedBox(height: 10),
              Text('Receiver signature', style: TextStyle(fontSize: 12, color: W.muted)),
              const SizedBox(height: 6),
              Container(
                decoration: BoxDecoration(border: Border.all(color: W.line), borderRadius: BorderRadius.circular(10)),
                child: ClipRRect(borderRadius: BorderRadius.circular(10), child: Signature(controller: _sig, height: 140, backgroundColor: Colors.white)),
              ),
              Align(alignment: AlignmentDirectional.centerEnd, child: TextButton(onPressed: _sig.clear, child: const Text('Clear'))),
            ]),
          ),
        ),
      ];
    }
    return [];
  }

  Future<void> _takePhoto() async {
    final img = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1600, imageQuality: 75);
    if (img == null || !mounted) return;
    setState(() => _busy = true);
    try {
      _photos.add(await context.read<Session>().api.upload(await img.readAsBytes(), img.name, 'image/jpeg'));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _advance() async {
    final api = context.read<Session>().api;
    final step = _steps[_next].$1;
    if (step == 'LOADED' && _photos.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Add at least one cargo photo first.')));
      return;
    }
    if (step == 'DELIVERED' && (_receiver.text.trim().length < 2 || _sig.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter the receiver name and capture a signature.')));
      return;
    }
    setState(() => _busy = true);
    try {
      Shipment s;
      if (step == 'DELIVERED') {
        final png = await _sig.toPngBytes();
        final sigUrl = png == null ? null : await api.upload(png, 'signature.png', 'image/png');
        s = await api.pod(widget.id, receivedBy: _receiver.text.trim(), signatureUrl: sigUrl, note: _note.text.trim());
      } else {
        s = await api.milestone(widget.id, step, photos: step == 'LOADED' ? _photos : null, reservations: step == 'LOADED' ? _reservations.text.trim() : null);
      }
      setState(() => _s = s);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
