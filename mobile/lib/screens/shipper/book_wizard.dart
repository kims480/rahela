import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';
import '../../widgets/photo_picker.dart';
import '../../widgets/simple.dart';
import 'request_screen.dart' show cities;

/// Picture words shared by the shipper and driver screens.
const truckIcons = {'PICKUP': Icons.airport_shuttle_rounded, 'DYNA': Icons.local_shipping_rounded, 'CAR_CARRIER': Icons.emoji_transportation_rounded};
const cargoIcons = {
  'STEEL': Icons.view_week_rounded,
  'BUILDING_MATERIALS': Icons.foundation_rounded,
  'PIPES': Icons.plumbing_rounded,
  'PALLETISED': Icons.pallet,
  'VEHICLES': Icons.directions_car_filled_rounded,
  'OTHER': Icons.inventory_2_rounded,
};
const cityIcons = {
  'Muscat': Icons.account_balance_rounded,
  'Barka': Icons.factory_rounded,
  'Sohar': Icons.anchor_rounded,
  'Nizwa': Icons.castle_rounded,
  'Duqm': Icons.directions_boat_rounded,
  'Salalah': Icons.beach_access_rounded,
  'Other': Icons.more_horiz_rounded,
};
/// The unit a load of this cargo is usually counted in.
const _cargoUnit = {'STEEL': 'bundles', 'BUILDING_MATERIALS': 'bags', 'PIPES': 'pieces', 'PALLETISED': 'pallets', 'VEHICLES': 'vehicles', 'OTHER': 'pieces'};

String truckName(String type) => switch (type) {
      'PICKUP' => lx('Pickup', 'بيك أب', 'پک اپ'),
      'DYNA' => lx('Dyna', 'دينا', 'ڈائنا'),
      'CAR_CARRIER' => lx('Car carrier', 'ناقلة سيارات', 'کار کیریئر'),
      _ => type,
    };
String truckFor(String type) => switch (type) {
      'PICKUP' => lx('Small loads · 1.5 t', 'حمولة صغيرة · ١٫٥ طن', 'چھوٹا سامان · 1.5 ٹن'),
      'DYNA' => lx('Medium loads · 7 t', 'حمولة متوسطة · ٧ طن', 'درمیانہ سامان · 7 ٹن'),
      'CAR_CARRIER' => lx('Cars · up to 20 t', 'سيارات · حتى ٢٠ طن', 'گاڑیاں · 20 ٹن تک'),
      _ => '',
    };
String cargoName(String type) => switch (type) {
      'STEEL' => lx('Steel', 'حديد', 'سریا / اسٹیل'),
      'BUILDING_MATERIALS' => lx('Building', 'مواد بناء', 'تعمیراتی سامان'),
      'PIPES' => lx('Pipes', 'أنابيب', 'پائپ'),
      'PALLETISED' => lx('Pallets', 'طبليات', 'پیلیٹس'),
      'VEHICLES' => lx('Cars', 'سيارات', 'گاڑیاں'),
      _ => lx('Other', 'أخرى', 'دیگر'),
    };
String cityName(String c) => c == 'Other' ? lx('Other place', 'مكان آخر', 'کوئی اور جگہ') : t(c);

/// Booking a truck, one question per screen, with a picture for every answer.
/// Replaces the long form for shippers; everything the transport document needs is still asked.
class BookWizard extends StatefulWidget {
  const BookWizard({super.key});
  @override
  State<BookWizard> createState() => _BookWizardState();
}

class _BookWizardState extends State<BookWizard> {
  int _step = 0;
  bool _forward = true;
  String? _truck;
  String? _from, _to;
  final _fromAddr = TextEditingController(), _toAddr = TextEditingController();
  String? _cargo;
  double _weight = 2, _count = 10;
  int _day = 1; // 0 today, 1 tomorrow, 2 picked
  DateTime _picked = DateTime.now().add(const Duration(days: 2));
  int _slot = 0; // 0 morning, 1 noon, 2 afternoon
  final _receiver = TextEditingController(), _receiverPhone = TextEditingController(), _value = TextEditingController();
  final _note = TextEditingController(), _promo = TextEditingController();
  final List<String> _photos = [];
  bool _busy = false, _showMore = false;

  static const _slots = [(7, Icons.wb_twilight_rounded), (12, Icons.wb_sunny_rounded), (16, Icons.wb_cloudy_rounded)];
  static const _stepIcons = [
    Icons.local_shipping_rounded, Icons.trip_origin_rounded, Icons.flag_rounded, Icons.inventory_2_rounded,
    Icons.event_rounded, Icons.person_pin_circle_rounded, Icons.fact_check_rounded,
  ];

  @override
  void initState() {
    super.initState();
    for (final c in [_fromAddr, _toAddr, _receiver]) {
      c.addListener(() => setState(() {}));
    }
  }

  @override
  void dispose() {
    Voice.stop();
    super.dispose();
  }

  DateTime get _pickupAt {
    final now = DateTime.now();
    final base = _day == 0 ? now : _day == 1 ? now.add(const Duration(days: 1)) : _picked;
    return DateTime(base.year, base.month, base.day, _slots[_slot].$1);
  }

  bool _slotPast(int i) => _day == 0 && DateTime.now().hour >= _slots[i].$1 - 1;

  String get _question => switch (_step) {
        0 => lx('Which truck do you need?', 'أي شاحنة تحتاج؟', 'آپ کو کون سا ٹرک چاہیے؟'),
        1 => lx('Where do we pick up?', 'من أين نستلم؟', 'سامان کہاں سے اٹھائیں؟'),
        2 => lx('Where does it go?', 'إلى أين نوصل؟', 'سامان کہاں پہنچانا ہے؟'),
        3 => lx('What are you sending?', 'ماذا ترسل؟', 'آپ کیا بھیج رہے ہیں؟'),
        4 => lx('When do we come?', 'متى نأتي؟', 'ہم کب آئیں؟'),
        5 => lx('Who receives it?', 'من يستلم؟', 'سامان کون وصول کرے گا؟'),
        _ => lx('Check and send', 'راجع وأرسل', 'دیکھیں اور بھیجیں'),
      };

  bool get _canNext => switch (_step) {
        0 => _truck != null,
        1 => _from != null && _fromAddr.text.trim().length >= 3,
        2 => _to != null && _toAddr.text.trim().length >= 3,
        3 => _cargo != null,
        4 => !_slotPast(_slot),
        5 => _receiver.text.trim().length >= 2,
        _ => !_busy,
      };

  void _go(int d) {
    FocusScope.of(context).unfocus();
    if (_step + d < 0) {
      Navigator.pop(context);
      return;
    }
    setState(() {
      _forward = d > 0;
      _step += d;
      if (_step == 4 && _slotPast(_slot)) _slot = [0, 1, 2].firstWhere((i) => !_slotPast(i), orElse: () => 0);
      if (_step == 4 && [0, 1, 2].every(_slotPast)) _day = 1;
    });
  }

  @override
  Widget build(BuildContext context) {
    const total = 7;
    return PopScope(
      canPop: _step == 0,
      onPopInvokedWithResult: (did, _) {
        if (!did) _go(-1);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(lx('Book a truck', 'احجز شاحنة', 'ٹرک بک کریں')),
          leading: IconButton(icon: const Icon(Icons.close_rounded), tooltip: t('Cancel'), onPressed: () => Navigator.pop(context)),
        ),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 4, 18, 0),
            child: PictureSteps(icons: _stepIcons, current: _step),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 12, 6),
            child: Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(lx('Step ${_step + 1} of $total', 'الخطوة ${_step + 1} من $total', 'مرحلہ ${_step + 1} از $total'),
                    style: TextStyle(fontSize: 14, color: W.muted, fontWeight: FontWeight.w600)),
                const SizedBox(height: 2),
                Text(_question, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: W.ink, letterSpacing: -.3, height: 1.2)),
              ])),
              SpeakButton(_question),
            ]),
          ),
          Expanded(
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 280),
              transitionBuilder: (child, a) {
                final rtl = Directionality.of(context) == TextDirection.rtl;
                final dx = (_forward ? 1 : -1) * (rtl ? -1 : 1) * .25;
                return FadeTransition(opacity: a, child: SlideTransition(
                    position: Tween(begin: Offset(child.key == ValueKey(_step) ? dx : -dx, 0), end: Offset.zero).animate(a), child: child));
              },
              child: KeyedSubtree(key: ValueKey(_step), child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                children: _page(),
              )),
            ),
          ),
        ]),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Row(children: [
              if (_step > 0) ...[
                SizedBox(width: 64, height: 64, child: OutlinedButton(
                  style: OutlinedButton.styleFrom(padding: EdgeInsets.zero, side: BorderSide(color: W.line, width: 1.5),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
                  onPressed: _busy ? null : () => _go(-1),
                  child: Icon(Icons.arrow_back_rounded, size: 28, color: W.ink),
                )),
                const SizedBox(width: 12),
              ],
              Expanded(child: _step == total - 1
                  ? BigButton(lx('Send request', 'أرسل الطلب', 'درخواست بھیجیں'), Icons.send_rounded, _canNext ? _submit : null, busy: _busy)
                  : BigButton(lx('Next', 'التالي', 'آگے'), Icons.arrow_forward_rounded,
                      _canNext ? () => _go(1) : null)),
            ]),
          ),
        ),
      ),
    );
  }

  List<Widget> _page() => switch (_step) {
        0 => [
            for (final type in ['PICKUP', 'DYNA', 'CAR_CARRIER']) ...[
              SizedBox(height: 104, child: ChoiceTile(
                wide: true, icon: truckIcons[type]!, label: truckName(type), sub: truckFor(type), selected: _truck == type,
                onTap: () => setState(() {
                  _truck = type;
                  _weight = _weight.clamp(.5, truckMaxT[type]!);
                  if (type == 'CAR_CARRIER') _cargo ??= 'VEHICLES';
                }),
              )),
              const SizedBox(height: 12),
            ],
            _hint(Icons.info_outline_rounded, lx('Not sure? Choose Dyna. We call you if another truck fits better.',
                'غير متأكد؟ اختر دينا. نتصل بك إذا كانت شاحنة أخرى أنسب.', 'یقین نہیں؟ ڈائنا چنیں۔ اگر دوسرا ٹرک بہتر ہو تو ہم آپ کو کال کریں گے۔')),
          ],
        1 => _place(_from, (c) => setState(() => _from = c), _fromAddr, Icons.trip_origin_rounded, simpleGreen),
        2 => _place(_to, (c) => setState(() => _to = c), _toAddr, Icons.flag_rounded, simpleGold),
        3 => [
            ChoiceGrid([
              for (final e in cargoIcons.entries)
                ChoiceTile(icon: e.value, label: cargoName(e.key), selected: _cargo == e.key, onTap: () => setState(() => _cargo = e.key)),
            ], columns: 3, height: 122),
            const SizedBox(height: 18),
            BigCounter(
              icon: Icons.scale_rounded, label: lx('Weight', 'الوزن', 'وزن'),
              value: _weight, step: .5, min: .5, max: truckMaxT[_truck] ?? 20,
              format: (v) => lx('${_n(v)} t', '${_n(v)} طن', '${_n(v)} ٹن'),
              onChanged: (v) => setState(() => _weight = v),
            ),
            const SizedBox(height: 12),
            BigCounter(
              icon: Icons.numbers_rounded, label: lx('How many pieces?', 'كم قطعة؟', 'کتنے نگ؟'),
              value: _count, step: 1, min: 1, max: 9999,
              format: (v) => v.toStringAsFixed(0),
              onChanged: (v) => setState(() => _count = v),
            ),
          ],
        4 => [
            ChoiceGrid([
              ChoiceTile(icon: Icons.today_rounded, label: lx('Today', 'اليوم', 'آج'), selected: _day == 0,
                  onTap: [0, 1, 2].every((i) => DateTime.now().hour >= _slots[i].$1 - 1) ? null : () => setState(() {
                    _day = 0;
                    if (_slotPast(_slot)) _slot = [0, 1, 2].firstWhere((i) => !_slotPast(i));
                  })),
              ChoiceTile(icon: Icons.wb_twilight_rounded, label: lx('Tomorrow', 'غداً', 'کل'), selected: _day == 1, onTap: () => setState(() => _day = 1)),
              ChoiceTile(icon: Icons.calendar_month_rounded, label: _day == 2 ? _dayLabel(_picked) : lx('Other day', 'يوم آخر', 'کوئی اور دن'),
                  selected: _day == 2, onTap: _pickDay),
            ], columns: 3, height: 120),
            const SizedBox(height: 18),
            Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10),
                child: Text(lx('What time?', 'أي وقت؟', 'کس وقت؟'), style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: W.ink))),
            ChoiceGrid([
              for (var i = 0; i < _slots.length; i++)
                ChoiceTile(
                  icon: _slots[i].$2, color: simpleGold,
                  label: [lx('Morning', 'صباحاً', 'صبح'), lx('Noon', 'ظهراً', 'دوپہر'), lx('Afternoon', 'عصراً', 'سہ پہر')][i],
                  sub: '${_slots[i].$1.toString().padLeft(2, '0')}:00',
                  selected: _slot == i, onTap: _slotPast(i) ? null : () => setState(() => _slot = i),
                ),
            ], columns: 3, height: 148),
          ],
        5 => [
            _field(_receiver, Icons.person_rounded, lx('Receiver name', 'اسم المستلم', 'وصول کنندہ کا نام'), TextInputType.name),
            const SizedBox(height: 12),
            _field(_receiverPhone, Icons.phone_rounded, lx('Receiver phone (optional)', 'هاتف المستلم (اختياري)', 'وصول کنندہ کا فون (اختیاری)'), TextInputType.phone),
            const SizedBox(height: 12),
            _field(_value, Icons.payments_rounded, lx('Value of the goods, OMR (optional)', 'قيمة البضاعة، ر.ع (اختياري)', 'سامان کی قیمت، ر.ع (اختیاری)'),
                const TextInputType.numberWithOptions(decimal: true)),
            const SizedBox(height: 14),
            _hint(Icons.description_outlined, lx('This goes on the transport document the Ministry asks for.',
                'تُكتب هذه في وثيقة النقل التي تطلبها الوزارة.', 'یہ وزارت کی مطلوبہ ٹرانسپورٹ دستاویز پر لکھا جاتا ہے۔')),
          ],
        _ => _review(),
      };

  List<Widget> _place(String? city, ValueChanged<String> onCity, TextEditingController addr, IconData mark, Color color) => [
        ChoiceGrid([
          for (final c in cities.keys)
            ChoiceTile(icon: cityIcons[c] ?? Icons.location_city_rounded, label: cityName(c), selected: city == c, color: color, onTap: () => onCity(c)),
        ], columns: 3, height: 112),
        if (city != null && cities[city] != 'Verified carriers')
          Padding(padding: const EdgeInsets.only(top: 10), child: _hint(Icons.schedule_rounded,
              lx('${cityName(city)}: we confirm the truck by phone.', '${cityName(city)}: نؤكد الشاحنة بالهاتف.', '${cityName(city)}: ہم فون پر ٹرک کی تصدیق کریں گے۔'))),
        const SizedBox(height: 16),
        AnimatedOpacity(
          opacity: city == null ? .4 : 1,
          duration: const Duration(milliseconds: 200),
          child: _field(addr, mark, lx('Area, street or landmark', 'المنطقة أو الشارع أو أقرب معلم', 'علاقہ، گلی یا قریبی نشانی'), TextInputType.streetAddress,
              enabled: city != null, color: color),
        ),
      ];

  List<Widget> _review() {
    Widget row(IconData i, String title, String sub, int step, {Color? c}) => Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: () => setState(() {
              _forward = false;
              _step = step;
            }),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
              child: Row(children: [
                Container(width: 48, height: 48, decoration: BoxDecoration(color: (c ?? simpleGreen).withValues(alpha: .12), shape: BoxShape.circle),
                    child: Icon(i, color: c ?? simpleGreen, size: 26)),
                const SizedBox(width: 14),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: W.ink)),
                  Text(sub, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 14, color: W.muted)),
                ])),
                Icon(Icons.edit_rounded, size: 20, color: W.muted),
              ]),
            ),
          ),
        );
    return [
      Container(
        padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
        decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(22), border: Border.all(color: W.line, width: 1.2)),
        child: Column(children: [
          row(truckIcons[_truck]!, truckName(_truck!), truckFor(_truck!), 0),
          row(Icons.trip_origin_rounded, cityName(_from!), _fromAddr.text.trim(), 1),
          row(Icons.flag_rounded, cityName(_to!), _toAddr.text.trim(), 2, c: simpleGold),
          row(cargoIcons[_cargo]!, cargoName(_cargo!), lx('${_n(_weight)} t · ${_count.toStringAsFixed(0)} pieces', '${_n(_weight)} طن · ${_count.toStringAsFixed(0)} قطعة', '${_n(_weight)} ٹن · ${_count.toStringAsFixed(0)} نگ'), 3),
          row(Icons.event_rounded, _dayLabel(_pickupAt), '${_slots[_slot].$1.toString().padLeft(2, '0')}:00', 4, c: simpleGold),
          row(Icons.person_rounded, _receiver.text.trim(), _receiverPhone.text.trim().isEmpty ? '—' : _receiverPhone.text.trim(), 5),
        ]),
      ),
      const SizedBox(height: 14),
      Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(20)),
        child: Row(children: [
          Icon(Icons.timer_outlined, size: 34, color: W.navy),
          const SizedBox(width: 12),
          Expanded(child: Text(lx('Your fixed price comes in about 30 minutes. You say yes before anything is booked.',
              'يصلك سعر ثابت خلال ٣٠ دقيقة تقريباً. لا نحجز شيئاً قبل موافقتك.', 'تقریباً 30 منٹ میں طے شدہ قیمت آئے گی۔ آپ کی ہاں کے بغیر کچھ بک نہیں ہوگا۔'),
              style: TextStyle(fontSize: 15, color: W.ink, height: 1.35, fontWeight: FontWeight.w600))),
        ]),
      ),
      const SizedBox(height: 14),
      SoftButton(
        _photos.isEmpty ? lx('Add a photo of the cargo', 'أضف صورة للبضاعة', 'سامان کی تصویر شامل کریں') : lx('${_photos.length} photo added · add more', 'أضيفت ${_photos.length} صورة · أضف المزيد', '${_photos.length} تصویر شامل · مزید شامل کریں'),
        _photos.isEmpty ? Icons.add_a_photo_rounded : Icons.check_circle_rounded, _busy ? null : _addPhoto,
        color: _photos.isEmpty ? null : simpleGreen,
      ),
      const SizedBox(height: 8),
      TextButton.icon(
        style: TextButton.styleFrom(minimumSize: const Size.fromHeight(48)),
        onPressed: () => setState(() => _showMore = !_showMore),
        icon: Icon(_showMore ? Icons.expand_less_rounded : Icons.expand_more_rounded),
        label: Text(lx('Note or promo code', 'ملاحظة أو رمز خصم', 'نوٹ یا پرومو کوڈ'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
      ),
      if (_showMore) ...[
        _field(_note, Icons.chat_bubble_outline_rounded, lx('Note for us (optional)', 'ملاحظة لنا (اختياري)', 'ہمارے لیے نوٹ (اختیاری)'), TextInputType.text),
        const SizedBox(height: 10),
        _field(_promo, Icons.local_offer_outlined, lx('Promo code (optional)', 'رمز الخصم (اختياري)', 'پرومو کوڈ (اختیاری)'), TextInputType.text),
      ],
    ];
  }

  Widget _field(TextEditingController c, IconData icon, String label, TextInputType type, {bool enabled = true, Color? color}) => TextField(
        controller: c, enabled: enabled, keyboardType: type,
        textCapitalization: type == TextInputType.name ? TextCapitalization.words : TextCapitalization.sentences,
        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
        decoration: InputDecoration(
          labelText: label,
          prefixIcon: Padding(padding: const EdgeInsetsDirectional.only(start: 12, end: 8), child: Icon(icon, size: 28, color: color ?? W.navy)),
          filled: true, fillColor: W.card,
          contentPadding: const EdgeInsets.symmetric(vertical: 20, horizontal: 16),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(20)),
          enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(20), borderSide: BorderSide(color: W.line, width: 1.2)),
          focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(20), borderSide: BorderSide(color: color ?? simpleGreen, width: 2.5)),
        ),
      );

  Widget _hint(IconData i, String text) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(i, size: 22, color: W.muted),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: TextStyle(fontSize: 14.5, color: W.muted, height: 1.35))),
      ]);

  String _n(double v) => v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1);

  String _dayLabel(DateTime d) {
    final now = DateTime.now();
    final diff = DateTime(d.year, d.month, d.day).difference(DateTime(now.year, now.month, now.day)).inDays;
    if (diff == 0) return lx('Today', 'اليوم', 'آج');
    if (diff == 1) return lx('Tomorrow', 'غداً', 'کل');
    return dayTime(d).split(' · ').first;
  }

  Future<void> _pickDay() async {
    final d = await showDatePicker(context: context, initialDate: _picked, firstDate: DateTime.now(),
        lastDate: DateTime.now().add(const Duration(days: 60)));
    if (d != null && mounted) {
      setState(() {
        _picked = d;
        _day = 2;
      });
    }
  }

  Future<void> _addPhoto() async {
    final img = await pickPhoto(context);
    if (img == null || !mounted) return;
    setState(() => _busy = true);
    try {
      final bytes = await img.readAsBytes();
      if (!mounted) return;
      _photos.add(await context.read<Session>().api.upload(bytes, img.name.isEmpty ? 'cargo.jpg' : img.name, photoMime(bytes)));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    setState(() => _busy = true);
    try {
      final api = context.read<Session>().api;
      final Shipment s = await api.createShipment({
        'pickupAddress': _fromAddr.text.trim(),
        'pickupCity': _from,
        'dropAddress': _toAddr.text.trim(),
        'dropCity': _to,
        'cargoType': _cargo,
        if (_note.text.trim().isNotEmpty) 'cargoNotes': _note.text.trim(),
        'weightT': _weight,
        'truckType': _truck,
        'pickupAt': _pickupAt.toUtc().toIso8601String(),
        'photoUrls': _photos,
        if (_promo.text.trim().isNotEmpty) 'promoCode': _promo.text.trim().toUpperCase(),
        'consigneeName': _receiver.text.trim(),
        if (_receiverPhone.text.trim().isNotEmpty) 'consigneePhone': _receiverPhone.text.replaceAll(' ', ''),
        'cargoDescription': cargoLabels[_cargo] ?? _cargo,
        'packages': _count.round(),
        'packageType': _cargoUnit[_cargo] ?? 'pieces',
        if (double.tryParse(_value.text.trim()) != null) 'declaredValue': double.parse(_value.text.trim()),
        'payer': 'SENDER',
        'hazardous': false,
      });
      if (!mounted) return;
      await Celebrate.big(context,
          icon: Icons.send_rounded,
          title: lx('Request sent!', 'تم إرسال الطلب!', 'درخواست بھیج دی گئی!'),
          sub: lx('We send you a fixed price in about 30 minutes.', 'نرسل لك سعراً ثابتاً خلال ٣٠ دقيقة تقريباً.', 'ہم تقریباً 30 منٹ میں طے شدہ قیمت بھیجیں گے۔'),
          action: lx('OK', 'حسناً', 'ٹھیک ہے'));
      if (mounted) Navigator.pop<Shipment>(context, s);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
