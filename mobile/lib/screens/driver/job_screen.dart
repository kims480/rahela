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
import '../../widgets/simple.dart';
import '../shipper/book_wizard.dart' show cargoName;
import 'package:url_launcher/url_launcher.dart';

/// The driver's six steps: status reached, a picture, what to do, the button.
const jobIcons = [Icons.navigation_rounded, Icons.location_on_rounded, Icons.photo_camera_rounded, Icons.route_rounded, Icons.flag_rounded, Icons.draw_rounded];
const _steps = ['EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];

/// Index of the driver's next step for a job status (6 when finished).
int jobNext(String status) => status == 'DISPUTED' || status == 'DELIVERED' ? 6 : status == 'ASSIGNED' ? 0 : _steps.indexOf(status) + 1;

String jobTitle(int i) => switch (i) {
      0 => lx('Go to pickup', 'اذهب للاستلام', 'پک اپ پر جائیں'),
      1 => lx('Arrive at pickup', 'الوصول للاستلام', 'پک اپ پر پہنچیں'),
      2 => lx('Load and take a photo', 'حمّل والتقط صورة', 'لوڈ کریں اور تصویر لیں'),
      3 => lx('Start the trip', 'ابدأ الرحلة', 'سفر شروع کریں'),
      4 => lx('Arrive at drop-off', 'الوصول للتسليم', 'منزل پر پہنچیں'),
      5 => lx('Hand over and sign', 'سلّم واطلب التوقيع', 'حوالے کریں اور دستخط لیں'),
      _ => lx('Delivered', 'تم التسليم', 'پہنچ گیا'),
    };

String _button(int i) => switch (i) {
      0 => lx("I'm on my way", 'أنا في الطريق', 'میں راستے میں ہوں'),
      1 || 4 => lx("I've arrived", 'وصلت', 'میں پہنچ گیا'),
      2 => lx('Cargo is loaded', 'تم التحميل', 'سامان لوڈ ہو گیا'),
      3 => lx('Start trip', 'ابدأ الرحلة', 'سفر شروع کریں'),
      _ => lx('Finish delivery', 'إنهاء التسليم', 'ڈیلیوری مکمل کریں'),
    };

String _done(int i) => switch (i) {
      0 => lx('Drive safe!', 'قُد بأمان!', 'احتیاط سے چلائیں!'),
      1 || 4 => lx('You arrived!', 'وصلت!', 'آپ پہنچ گئے!'),
      2 => lx('Loaded!', 'تم التحميل!', 'لوڈ ہو گیا!'),
      _ => lx('On the road!', 'انطلقت!', 'روانہ!'),
    };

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
  bool _showReservations = false;
  final _reservations = TextEditingController();
  final _receiver = TextEditingController();
  final _damage = TextEditingController();
  bool? _cargoOk;
  final _sig = SignatureController(penStrokeWidth: 3, penColor: W.navy);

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

  @override
  void dispose() {
    Voice.stop();
    super.dispose();
  }

  Future<void> _load() async {
    final s = await context.read<Session>().api.shipment(widget.id);
    if (mounted) setState(() => _s = s);
  }

  int get _next => jobNext(_s!.status);

  /// Before loading the driver can still hand the job back.
  bool get _canHandBack => const ['ASSIGNED', 'EN_ROUTE'].contains(_s?.status);
  /// The job is no longer this driver's (handed back or cancelled).
  bool get _gone => _s != null && !_s!.isActive && !const ['DELIVERED', 'DISPUTED'].contains(_s!.status);

  String _hint(Shipment s) => switch (_next) {
        0 => lx('Tap the green button when you leave.', 'اضغط الزر الأخضر عند الانطلاق.', 'روانہ ہوتے وقت سبز بٹن دبائیں۔'),
        1 => lx('Tap when you reach ${t(s.pickupCity)}.', 'اضغط عند وصولك إلى ${t(s.pickupCity)}.', '${t(s.pickupCity)} پہنچ کر ٹیپ کریں۔'),
        2 => lx('Take a photo of the cargo on the truck.', 'صوّر البضاعة على الشاحنة.', 'ٹرک پر سامان کی تصویر لیں۔'),
        3 => lx('Tap as you drive away.', 'اضغط عند التحرك.', 'چلتے وقت ٹیپ کریں۔'),
        4 => lx('Tap when you reach ${t(s.dropCity)}.', 'اضغط عند وصولك إلى ${t(s.dropCity)}.', '${t(s.dropCity)} پہنچ کر ٹیپ کریں۔'),
        _ => lx('Check the cargo, then ask the receiver to sign.', 'افحص البضاعة ثم اطلب توقيع المستلم.', 'سامان چیک کریں، پھر وصول کنندہ سے دستخط لیں۔'),
      };

  @override
  Widget build(BuildContext context) {
    final s = _s;
    final finished = s != null && _next >= _steps.length;
    return Scaffold(
      appBar: AppBar(title: Text(s == null ? '' : routeOf(s.pickupCity, s.dropCity))),
      body: s == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
              PictureSteps(icons: jobIcons, current: _gone ? 0 : _next),
              const SizedBox(height: 8),
              if (_gone)
                _state(Icons.undo_rounded, Colors.grey, lx('This job is not yours any more', 'هذه المهمة لم تعد لك', 'یہ جاب اب آپ کی نہیں'), null)
              else if (finished && s.status == 'DISPUTED')
                _state(Icons.report_rounded, simpleRed, lx('Delivered with a problem', 'تم التسليم مع مشكلة', 'مسئلے کے ساتھ ڈیلیور'),
                    lx('Your payment waits until the team checks it.', 'دفعتك تنتظر مراجعة الفريق.', 'ٹیم کی جانچ تک آپ کی ادائیگی رکی ہے۔'))
              else if (finished)
                _state(Icons.verified_rounded, simpleGreen, lx('Delivered. Well done!', 'تم التسليم. أحسنت!', 'ڈیلیور ہو گیا۔ شاباش!'),
                    lx('${omr(s.acceptedQuote?.carrierCost ?? 0)} comes to you within 7 days.', '${omr(s.acceptedQuote?.carrierCost ?? 0)} تصلك خلال ٧ أيام.', '${omr(s.acceptedQuote?.carrierCost ?? 0)} 7 دن میں آپ کو ملیں گے۔'))
              else ...[
                Center(child: PulseIcon(jobIcons[_next], size: 96)),
                Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                  const SizedBox(width: 48),
                  Expanded(child: Text(jobTitle(_next), textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: W.ink, height: 1.2, letterSpacing: -.3))),
                  SpeakButton('${jobTitle(_next)}. ${_hint(s)}'),
                ]),
                const SizedBox(height: 6),
                Text(_hint(s), textAlign: TextAlign.center, style: TextStyle(fontSize: 16.5, color: W.muted, height: 1.35)),
                if (_next == 0 && s.acceptedQuote?.arrivalFrom != null) ...[
                  const SizedBox(height: 10),
                  Center(child: Fact(Icons.schedule_rounded, lx('Be there ${hm(s.acceptedQuote!.arrivalFrom)}–${hm(s.acceptedQuote!.arrivalTo)}',
                      'كن هناك ${hm(s.acceptedQuote!.arrivalFrom)}–${hm(s.acceptedQuote!.arrivalTo)}', '${hm(s.acceptedQuote!.arrivalFrom)}–${hm(s.acceptedQuote!.arrivalTo)} تک پہنچیں'))),
                ],
                const SizedBox(height: 16),
                _place(s, toPickup: _next <= 2),
                ..._stepInputs(),
              ],
              if (s.incidents.isNotEmpty) ...[
                SectionTitle(lx('Problems reported', 'المشاكل المبلّغ عنها', 'رپورٹ شدہ مسائل')),
                IncidentList(s.incidents),
              ],
              if (!_gone && !finished) ...[
                const SizedBox(height: 18),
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
              const SizedBox(height: 14),
              ClipRRect(borderRadius: BorderRadius.circular(20), child: SizedBox(height: 150, child: SchematicMap(s))),
              const SizedBox(height: 8),
              Center(child: Text('${s.ref} · ${cargoName(s.cargoType)} · ${tons(s.weightT)}${s.plate == null ? '' : ' · ${plateOf(s.plate!)}'}',
                  style: TextStyle(fontSize: 13, color: W.muted))),
            ]),
      bottomNavigationBar: s == null ? null : SafeArea(child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
        child: _gone || finished
            ? BigButton(lx('Back to my jobs', 'العودة لمهامي', 'میری جابز پر واپس'), Icons.home_rounded, () => Navigator.pop(context))
            : BigButton(_button(_next), _next == 5 ? Icons.check_circle_rounded : Icons.check_rounded, _advance, busy: _busy || _uploading),
      )),
    );
  }

  Widget _state(IconData icon, Color c, String title, String? sub) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 18),
        child: Column(children: [
          Container(width: 110, height: 110, decoration: BoxDecoration(color: c, shape: BoxShape.circle),
              child: Icon(icon, size: 60, color: Colors.white)),
          const SizedBox(height: 14),
          Text(title, textAlign: TextAlign.center, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: W.ink)),
          if (sub != null) ...[
            const SizedBox(height: 6),
            Text(sub, textAlign: TextAlign.center, style: TextStyle(fontSize: 16, color: W.muted, height: 1.35)),
          ],
        ]),
      );

  /// Where to go now, with big Map and Call buttons.
  Widget _place(Shipment s, {required bool toPickup}) {
    final city = toPickup ? s.pickupCity : s.dropCity;
    final addr = toPickup ? s.pickupAddress : s.dropAddress;
    final lat = toPickup ? s.pickupLat : s.dropLat;
    final lng = toPickup ? (s.raw['pickupLng'] as num?)?.toDouble() : (s.raw['dropLng'] as num?)?.toDouble();
    final phone = (toPickup ? s.raw['contactPhone'] : s.raw['consigneePhone']) as String?;
    final who = toPickup ? s.contactName : s.raw['consigneeName'] as String?;
    final c = toPickup ? simpleGreen : simpleGold;
    Widget round(IconData i, String label, VoidCallback onTap) => Column(mainAxisSize: MainAxisSize.min, children: [
          Material(color: c, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: onTap,
              child: SizedBox(width: 56, height: 56, child: Icon(i, color: Colors.white, size: 28)))),
          const SizedBox(height: 4),
          Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: W.ink)),
        ]);
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 12),
      decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(22), border: Border.all(color: c.withValues(alpha: .5), width: 2)),
      child: Row(children: [
        Icon(toPickup ? Icons.trip_origin_rounded : Icons.flag_rounded, color: c, size: 32),
        const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(toPickup ? lx('Pickup', 'الاستلام', 'پک اپ') : lx('Drop-off', 'التسليم', 'منزل'), style: TextStyle(fontSize: 13, color: W.muted, fontWeight: FontWeight.w600)),
          Text(t(city), style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: W.ink)),
          Text([addr, if (who != null && who.isNotEmpty) who].join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 14, color: W.muted)),
        ])),
        const SizedBox(width: 8),
        round(Icons.directions_rounded, lx('Map', 'خريطة', 'نقشہ'), () => launchUrl(
            lat != null && lng != null
                ? Uri.parse('https://www.google.com/maps/dir/?api=1&destination=$lat,$lng')
                : Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent('$addr, $city, Oman')}'),
            mode: LaunchMode.externalApplication)),
        if (phone != null && phone.isNotEmpty) ...[
          const SizedBox(width: 8),
          round(Icons.call_rounded, lx('Call', 'اتصال', 'کال'), () => launchUrl(Uri.parse('tel:$phone'))),
        ],
      ]),
    );
  }

  List<Widget> _stepInputs() {
    if (_next == 2) {
      return [
        const SizedBox(height: 16),
        Material(
          color: _photos.isEmpty ? simpleGreen.withValues(alpha: W.dark ? .2 : .08) : W.card,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22),
              side: BorderSide(color: simpleGreen.withValues(alpha: .6), width: 2)),
          child: InkWell(
            borderRadius: BorderRadius.circular(22),
            onTap: (_busy || _uploading) ? null : _takePhoto,
            child: SizedBox(height: _photos.isEmpty ? 130 : 76, child: Center(child: _uploading
                ? const CircularProgressIndicator(color: simpleGreen)
                : Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(Icons.add_a_photo_rounded, size: _photos.isEmpty ? 48 : 30, color: simpleGreen),
                    const SizedBox(width: 12),
                    Text(_photos.isEmpty ? lx('Take a photo', 'التقط صورة', 'تصویر لیں') : lx('Another photo', 'صورة أخرى', 'ایک اور تصویر'),
                        style: TextStyle(fontSize: _photos.isEmpty ? 21 : 17, fontWeight: FontWeight.w800, color: simpleGreen)),
                  ]))),
          ),
        ),
        if (_photos.isNotEmpty) ...[
          const SizedBox(height: 12),
          Wrap(spacing: 10, runSpacing: 10, children: [
            for (var i = 0; i < _photos.length; i++)
              Stack(clipBehavior: Clip.none, children: [
                ClipRRect(borderRadius: BorderRadius.circular(14),
                    child: Image.memory(_photos[i].$1, width: 88, height: 88, fit: BoxFit.cover, gaplessPlayback: true)),
                PositionedDirectional(top: -8, end: -8, child: Material(
                  color: simpleRed, shape: const CircleBorder(),
                  child: InkWell(customBorder: const CircleBorder(), onTap: _busy ? null : () => setState(() => _photos.removeAt(i)),
                      child: const Padding(padding: EdgeInsets.all(6), child: Icon(Icons.close, size: 18, color: Colors.white))),
                )),
                const PositionedDirectional(bottom: 4, start: 4, child: Icon(Icons.check_circle_rounded, color: simpleGreen, size: 22)),
              ]),
          ]),
        ],
        const SizedBox(height: 8),
        // Article 20 bis: the carrier's reservations are written on the transport document issued at loading.
        TextButton.icon(
          style: TextButton.styleFrom(minimumSize: const Size.fromHeight(48), foregroundColor: W.muted),
          onPressed: () => setState(() => _showReservations = !_showReservations),
          icon: const Icon(Icons.warning_amber_rounded),
          label: Text(lx('Something wrong with the cargo?', 'هل في البضاعة مشكلة؟', 'سامان میں کوئی مسئلہ ہے؟'),
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
        ),
        if (_showReservations)
          TextField(
            controller: _reservations, maxLines: 3, minLines: 1,
            decoration: InputDecoration(
              labelText: t('Reservations about the cargo (optional)'),
              hintText: t('e.g. two pallets with torn wrap'),
              helperText: t('Loading issues the transport document. Anything you note here is printed on it.'), helperMaxLines: 2),
          ),
      ];
    }
    if (_next == 5) {
      Widget num(int n, String text) => Padding(
            padding: const EdgeInsets.fromLTRB(2, 20, 2, 10),
            child: Row(children: [
              Container(width: 32, height: 32, alignment: Alignment.center,
                  decoration: const BoxDecoration(color: simpleGreen, shape: BoxShape.circle),
                  child: Text('$n', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16))),
              const SizedBox(width: 10),
              Expanded(child: Text(text, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: W.ink))),
            ]),
          );
      return [
        num(1, lx('Is the cargo OK?', 'هل البضاعة سليمة؟', 'کیا سامان ٹھیک ہے؟')),
        ChoiceGrid([
          ChoiceTile(icon: Icons.thumb_up_alt_rounded, label: lx('All good', 'كل شيء سليم', 'سب ٹھیک'), selected: _cargoOk == true,
              onTap: () => setState(() => _cargoOk = true)),
          ChoiceTile(icon: Icons.thumb_down_alt_rounded, color: simpleRed, label: lx('Damaged or missing', 'تالف أو ناقص', 'خراب یا کم'),
              selected: _cargoOk == false, onTap: () => setState(() => _cargoOk = false)),
        ], height: 128),
        if (_cargoOk == false) ...[
          const SizedBox(height: 10),
          TextField(controller: _damage, maxLines: 3, minLines: 1,
              decoration: InputDecoration(labelText: lx('What is damaged or missing?', 'ما التالف أو الناقص؟', 'کیا خراب یا کم ہے؟'),
                  helperText: lx('Your payment waits until the team checks it.', 'دفعتك تنتظر مراجعة الفريق.', 'ٹیم کی جانچ تک آپ کی ادائیگی رکی رہے گی۔'))),
        ],
        num(2, lx("Receiver's name", 'اسم المستلم', 'وصول کنندہ کا نام')),
        TextField(
          controller: _receiver,
          textCapitalization: TextCapitalization.words,
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
          decoration: InputDecoration(prefixIcon: const Icon(Icons.person_rounded, size: 28),
              hintText: (_s?.raw['consigneeName'] as String?) ?? lx('Name', 'الاسم', 'نام'),
              contentPadding: const EdgeInsets.symmetric(vertical: 18, horizontal: 14)),
        ),
        num(3, lx('Receiver signs here', 'يوقّع المستلم هنا', 'وصول کنندہ یہاں دستخط کرے')),
        Container(
          decoration: BoxDecoration(border: Border.all(color: simpleGreen.withValues(alpha: .6), width: 2), borderRadius: BorderRadius.circular(16)),
          child: ClipRRect(borderRadius: BorderRadius.circular(14), child: Signature(controller: _sig, height: 180, backgroundColor: Colors.white)),
        ),
        Align(alignment: AlignmentDirectional.centerEnd, child: TextButton.icon(
          style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
          onPressed: _sig.clear, icon: const Icon(Icons.refresh_rounded),
          label: Text(lx('Clear', 'مسح', 'صاف کریں')))),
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

  void _say(String text) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Row(children: [
      const Icon(Icons.info_rounded, color: Colors.white),
      const SizedBox(width: 10),
      Expanded(child: Text(text, style: const TextStyle(fontSize: 16))),
    ])));
    Voice.say(text);
  }

  Future<void> _advance() async {
    final api = context.read<Session>().api;
    final i = _next;
    final step = _steps[i];
    if (step == 'LOADED' && _uploading) return;
    if (step == 'LOADED' && _photos.isEmpty) {
      _say(lx('First take a photo of the cargo.', 'التقط صورة للبضاعة أولاً.', 'پہلے سامان کی تصویر لیں۔'));
      return;
    }
    if (step == 'DELIVERED') {
      if (_cargoOk == null) return _say(lx('Is the cargo OK? Tap one.', 'هل البضاعة سليمة؟ اختر واحداً.', 'کیا سامان ٹھیک ہے؟ ایک چنیں۔'));
      if (_cargoOk == false && _damage.text.trim().length < 3) return _say(lx('Write what is damaged or missing.', 'اكتب ما التالف أو الناقص.', 'لکھیں کیا خراب یا کم ہے۔'));
      if (_receiver.text.trim().length < 2) return _say(lx("Write the receiver's name.", 'اكتب اسم المستلم.', 'وصول کنندہ کا نام لکھیں۔'));
      if (_sig.isEmpty) return _say(lx('Ask the receiver to sign.', 'اطلب من المستلم التوقيع.', 'وصول کنندہ سے دستخط کروائیں۔'));
    }
    setState(() => _busy = true);
    try {
      Shipment s;
      if (step == 'DELIVERED') {
        final png = await _sig.toPngBytes();
        final sigUrl = png == null ? null : await api.upload(png, 'signature.png', 'image/png');
        s = await api.pod(widget.id, receivedBy: _receiver.text.trim(), signatureUrl: sigUrl, note: '', damageNote: _cargoOk == false ? _damage.text.trim() : null);
      } else {
        s = await api.milestone(widget.id, step, photos: step == 'LOADED' ? [for (final p in _photos) p.$2] : null, reservations: step == 'LOADED' ? _reservations.text.trim() : null);
      }
      if (!mounted) return;
      setState(() => _s = s);
      if (step == 'DELIVERED') {
        await Celebrate.big(context,
            icon: s.status == 'DISPUTED' ? Icons.assignment_turned_in_rounded : Icons.emoji_events_rounded,
            title: s.status == 'DISPUTED' ? lx('Job closed', 'أُغلقت المهمة', 'جاب بند') : lx('Well done!', 'أحسنت!', 'شاباش!'),
            sub: s.status == 'DISPUTED'
                ? lx('The team will check the problem.', 'سيراجع الفريق المشكلة.', 'ٹیم مسئلہ چیک کرے گی۔')
                : lx('${omr(s.acceptedQuote?.carrierCost ?? 0)} comes to you within 7 days.', '${omr(s.acceptedQuote?.carrierCost ?? 0)} تصلك خلال ٧ أيام.', '${omr(s.acceptedQuote?.carrierCost ?? 0)} 7 دن میں آپ کو ملیں گے۔'),
            action: lx('Back to my jobs', 'العودة لمهامي', 'میری جابز پر واپس'));
        if (mounted) Navigator.pop(context);
      } else {
        await Celebrate.tick(context, _done(i));
        if (mounted) Voice.say(jobTitle(_next));
      }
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
