import 'dart:typed_data';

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
import '../../widgets/dash.dart';
import '../../widgets/photo_picker.dart';
import '../../widgets/report_problem.dart';

const _steps = [
  ('EN_ROUTE', 'Head to pickup', "I'm on my way"),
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
  /// Uploaded cargo photos: local bytes for the thumbnail, server URL for the milestone.
  final List<(Uint8List, String)> _photos = [];
  bool _uploading = false;
  final _reservations = TextEditingController();
  final _receiver = TextEditingController();
  final _note = TextEditingController();
  final _damage = TextEditingController();
  bool _damaged = false;
  final _sig = SignatureController(penStrokeWidth: 2.5, penColor: W.navy);

  @override
  void initState() {
    super.initState();
    _load();
    // Android can close the app while the camera is open; bring back the photo it took.
    recoverLostPhotos().then((files) async {
      for (final f in files) {
        if (!mounted) return;
        await _uploadPhoto(f);
      }
    });
  }

  Future<void> _load() async {
    final s = await context.read<Session>().api.shipment(widget.id);
    if (mounted) setState(() => _s = s);
  }

  /// Index of the next step to perform.
  int get _next {
    final i = _steps.indexWhere((st) => st.$1 == _s!.status);
    if (_s!.status == 'DISPUTED') return _steps.length;
    return _s!.status == 'ASSIGNED' ? 0 : i + 1;
  }

  /// Before loading the driver can still hand the job back.
  bool get _canHandBack => const ['ASSIGNED', 'EN_ROUTE'].contains(_s?.status);
  /// The job is no longer this driver's (handed back or cancelled).
  bool get _gone => _s != null && !_s!.isActive && !const ['DELIVERED', 'DISPUTED'].contains(_s!.status);


  @override
  Widget build(BuildContext context) {
    final s = _s;
    final finished = s != null && _next >= _steps.length;
    return Scaffold(
      appBar: AppBar(title: Text(s?.ref ?? '')),
      body: s == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 28), children: [
              CalmHeader(overline: '${s.cargoLabel} · ${s.weightT.toStringAsFixed(0)} t · ${s.plate ?? s.truckLabel}',
                  title: s.route),
              ClipRRect(borderRadius: BorderRadius.circular(20), child: SizedBox(height: 170, child: SchematicMap(s))),
              const SizedBox(height: 12),
              if (_gone)
                QuietLine(lx('This job is no longer assigned to you.', 'لم تعد هذه المهمة مسندة إليك.', 'یہ جاب اب آپ کے ذمے نہیں ہے۔'))
              else if (finished && s.status == 'DISPUTED')
                QuietLine(lx('Delivered with a problem reported. The payout is on hold until operations close the case.', 'تم التسليم مع بلاغ مشكلة. الدفعة معلّقة حتى تغلق العمليات البلاغ.', 'مسئلے کی رپورٹ کے ساتھ ڈیلیور ہوا۔ کیس بند ہونے تک ادائیگی روکی گئی ہے۔'))
              else if (finished)
                QuietLine(lx('Delivered. ${omr(s.acceptedQuote?.carrierCost ?? 0)} is scheduled for payout within 7 days.', 'تم التسليم. ${omr(s.acceptedQuote?.carrierCost ?? 0)} مجدولة للدفع خلال ٧ أيام.', 'ڈیلیور ہو گیا۔ ${omr(s.acceptedQuote?.carrierCost ?? 0)} کی ادائیگی 7 دن میں شیڈول ہے۔'))
              else
                FocusBlock(
                  lead: t('Next'),
                  leadTail: _next == 0 && s.acceptedQuote?.arrivalFrom != null
                      ? '${t('arrive')} ${hm(s.acceptedQuote!.arrivalFrom)}–${hm(s.acceptedQuote!.arrivalTo)}' : null,
                  rows: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 6, 20, 6),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(t(_steps[_next].$2), style: TextStyle(color: W.ink, fontSize: 20, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        Text(_hint(s), style: TextStyle(color: W.muted, fontSize: 14, height: 1.35)),
                        ..._stepInputs(),
                      ]),
                    ),
                  ],
                  primary: _busy ? '…' : t(_steps[_next].$3),
                  onPrimary: _busy ? null : _advance,
                ),
              if (s.incidents.isNotEmpty) ...[
                SectionTitle(lx('Problems reported', 'المشاكل المبلّغ عنها', 'رپورٹ شدہ مسائل')),
                IncidentList(s.incidents),
              ],
              if (!_gone) ...[
                const SizedBox(height: 12),
                Row(children: [
                  Expanded(child: ReportProblemButton(shipment: s, onReported: _load)),
                  if (_canHandBack) ...[
                    const SizedBox(width: 10),
                    Expanded(child: SizedBox(height: 48, child: TextButton.icon(
                      onPressed: _busy ? null : _handBack,
                      icon: const Icon(Icons.undo_rounded, size: 20),
                      label: Text(lx('Hand back job', 'إعادة المهمة', 'جاب واپس کریں')),
                    ))),
                  ],
                ]),
              ],
              const SizedBox(height: 12),
              Group(children: [
                Row2(icon: Icons.radio_button_checked, iconColor: W.navy, title: '${t('Pickup')} · ${s.pickupCity}',
                    sentence: [s.pickupAddress, if (s.contactName != null) '${t('Contact')} ${s.contactName}'].join(' · ')),
                Row2(icon: Icons.location_on_outlined, iconColor: const Color(0xFFC08A2E), title: '${t('Drop-off')} · ${s.dropCity}',
                    sentence: s.dropAddress),
              ]),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.fromLTRB(18, 10, 18, 10),
                decoration: cardDecoration(),
                child: CalmSteps([
                  for (var i = 0; i < _steps.length; i++) (t(_steps[i].$2), null, i < _next ? 2 : (i == _next ? 1 : 0)),
                ]),
              ),
            ]),
    );
  }

  String _hint(Shipment s) => switch (_steps[_next].$1) {
        'EN_ROUTE' => lx('Tap when you set off. The shipper and operations see you are on the way.', 'اضغط عند الانطلاق. يرى العميل والعمليات أنك في الطريق.', 'روانہ ہوتے وقت ٹیپ کریں۔ شپر اور آپریشنز دیکھیں گے کہ آپ راستے میں ہیں۔'),
        'AT_PICKUP' => lx('Tap when you reach ${s.pickupAddress}.', 'اضغط عند وصولك إلى ${s.pickupCity}.', '${s.pickupAddress} پہنچ کر ٹیپ کریں۔'),
        'LOADED' => lx('Take at least one photo of the cargo before you leave.', 'صوّر الحمولة قبل المغادرة.', 'روانگی سے پہلے سامان کی کم از کم ایک تصویر لیں۔'),
        'IN_TRANSIT' => lx('Tap as you leave. Your location is shared with the shipper.', 'اضغط عند المغادرة. نشارك موقعك مع العميل.', 'روانہ ہوتے وقت ٹیپ کریں۔ آپ کی لوکیشن شپر کے ساتھ شیئر ہوتی ہے۔'),
        'AT_DROPOFF' => lx('Tap when you reach ${s.dropAddress}.', 'اضغط عند وصولك إلى ${s.dropCity}.', '${s.dropAddress} پہنچ کر ٹیپ کریں۔'),
        _ => lx('The receiver\'s name and signature close the job.', 'اسم المستلم وتوقيعه يغلقان الرحلة.', 'وصول کنندہ کا نام اور دستخط جاب مکمل کرتے ہیں۔'),
      };

  List<Widget> _stepInputs() {
    if (_steps[_next].$1 == 'LOADED') {
      return [
        const SizedBox(height: 12),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (var i = 0; i < _photos.length; i++)
            Stack(clipBehavior: Clip.none, children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Image.memory(_photos[i].$1, width: 72, height: 72, fit: BoxFit.cover, gaplessPlayback: true),
              ),
              PositionedDirectional(
                top: -6, end: -6,
                child: Material(
                  color: W.ink, shape: const CircleBorder(),
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: _busy ? null : () => setState(() => _photos.removeAt(i)),
                    child: const Padding(padding: EdgeInsets.all(3), child: Icon(Icons.close, size: 14, color: Colors.white)),
                  ),
                ),
              ),
            ]),
          Material(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(10),
            child: InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: (_busy || _uploading) ? null : _takePhoto,
              child: Container(width: 72, height: 72,
                  decoration: BoxDecoration(border: Border.all(color: W.navy.withValues(alpha: .5), width: 1.5), borderRadius: BorderRadius.circular(10)),
                  child: Center(
                    child: _uploading
                        ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: W.navy))
                        : Icon(Icons.add_a_photo_outlined, color: W.navy),
                  )),
            ),
          ),
        ]),
        if (_photos.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(lx('${_photos.length} photo(s) ready', '${_photos.length} صور جاهزة', '${_photos.length} تصاویر تیار'),
              style: TextStyle(color: W.muted, fontSize: 12.5)),
        ],
        const SizedBox(height: 12),
        // Article 20 bis: the carrier's reservations are written on the transport document issued at loading.
        TextField(
          controller: _reservations, maxLines: 3, minLines: 1,
          decoration: InputDecoration(
            labelText: t('Reservations about the cargo (optional)'),
            hintText: t('e.g. two pallets with torn wrap')),
        ),
        const SizedBox(height: 6),
        Text(t('Loading issues the transport document. Anything you note here is printed on it.'), style: TextStyle(color: W.muted, fontSize: 12.5)),
      ];
    }
    if (_steps[_next].$1 == 'DELIVERED') {
      return [
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(color: W.cardAlt, borderRadius: BorderRadius.circular(16)),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              TextField(controller: _receiver, decoration: const InputDecoration(labelText: 'Received by (name)')),
              const SizedBox(height: 8),
              TextField(controller: _note, decoration: const InputDecoration(labelText: 'Quantity / condition note')),
              const SizedBox(height: 4),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _damaged,
                onChanged: (v) => setState(() => _damaged = v),
                title: Text(lx('Goods damaged or missing', 'بضاعة تالفة أو ناقصة', 'سامان خراب یا کم ہے'), style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: Text(lx('Opens a dispute and holds the payout until operations check it.', 'يفتح نزاعاً ويعلّق الدفعة حتى تراجع العمليات.', 'تنازع کھلتا ہے اور آپریشنز کی جانچ تک ادائیگی روکی جاتی ہے۔'), style: const TextStyle(fontSize: 12.5)),
              ),
              if (_damaged)
                TextField(controller: _damage, maxLines: 3, minLines: 1,
                    decoration: InputDecoration(labelText: lx('What is damaged or missing?', 'ما التالف أو الناقص؟', 'کیا خراب یا کم ہے؟'))),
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
    final img = await pickPhoto(context);
    if (img == null || !mounted) return;
    await _uploadPhoto(img);
  }

  Future<void> _uploadPhoto(XFile img) async {
    setState(() => _uploading = true);
    try {
      final bytes = await img.readAsBytes();
      if (!mounted) return;
      final url = await context.read<Session>().api.upload(bytes, img.name.isEmpty ? 'cargo.jpg' : img.name, photoMime(bytes));
      if (mounted) setState(() => _photos.add((bytes, url)));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _advance() async {
    final api = context.read<Session>().api;
    final step = _steps[_next].$1;
    if (step == 'LOADED' && _uploading) return;
    if (step == 'LOADED' && _photos.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(lx('Add at least one cargo photo first.', 'أضف صورة واحدة على الأقل للحمولة أولاً.', 'پہلے سامان کی کم از کم ایک تصویر شامل کریں۔'))));
      return;
    }
    if (step == 'DELIVERED' && _damaged && _damage.text.trim().length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(lx('Describe what is damaged or missing.', 'صف ما هو تالف أو ناقص.', 'بتائیں کیا خراب یا کم ہے۔'))));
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
        s = await api.pod(widget.id, receivedBy: _receiver.text.trim(), signatureUrl: sigUrl, note: _note.text.trim(), damageNote: _damaged ? _damage.text.trim() : null);
      } else {
        s = await api.milestone(widget.id, step, photos: step == 'LOADED' ? [for (final p in _photos) p.$2] : null, reservations: step == 'LOADED' ? _reservations.text.trim() : null);
      }
      setState(() => _s = s);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _handBack() async {
    final reason = await askHandBack(context);
    if (reason == null || !mounted) return;
    setState(() => _busy = true);
    try {
      final s = await context.read<Session>().api.declineJob(widget.id, reason);
      if (!mounted) return;
      setState(() => _s = s);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(lx('Job handed back. Operations will reassign it.', 'أُعيدت المهمة. ستعيد العمليات تعيينها.', 'جاب واپس ہو گئی۔ آپریشنز اسے دوبارہ مقرر کریں گے۔'))));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
