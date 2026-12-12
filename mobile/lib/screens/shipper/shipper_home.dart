import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
import '../notifications_screen.dart';
import '../common/account_tab.dart';
import '../../widgets/simple.dart';
import 'book_wizard.dart';
import 'shipment_screen.dart';

/// Shipper app. Every screen follows the same calm rules:
/// lead with the one thing that needs you, group the rest by time, say it in a sentence.
class ShipperHome extends StatefulWidget {
  const ShipperHome({super.key});
  @override
  State<ShipperHome> createState() => _ShipperHomeState();
}

class _ShipperHomeState extends State<ShipperHome> {
  @override
  Widget build(BuildContext context) => RoleShell(
        onCenter: (_) => _newRequest(),
        centerLabel: lx('Book a truck', 'احجز شاحنة', 'ٹرک بک کریں'),
        tabs: [
          (Icons.home_outlined, Icons.home_rounded, 'Home', (k) => _Today(key: k, onNew: _newRequest)),
          (Icons.local_shipping_outlined, Icons.local_shipping, 'Shipments', (k) => _Shipments(key: k)),
          (Icons.receipt_long_outlined, Icons.receipt_long, 'Invoices', (k) => _Invoices(key: k)),
          (Icons.person_outline, Icons.person, 'Account', (k) => AccountTab(key: k, roleLabel: 'Shipper')),
        ],
      );

  Future<void> _newRequest() async {
    final created = await Navigator.push<Shipment>(context, MaterialPageRoute(builder: (_) => const BookWizard()));
    if (created != null && mounted) {
      Navigator.push(context, MaterialPageRoute(builder: (_) => ShipmentScreen(id: created.id)));
    }
  }
}

Future<void> openShipment(BuildContext context, Shipment s, VoidCallback after) async {
  await Navigator.push(context, MaterialPageRoute(builder: (_) => ShipmentScreen(id: s.id)));
  after();
}

IconData glyphFor(Shipment s) => switch (s.status) {
      'REQUESTED' || 'QUOTED' => Icons.schedule_rounded,
      'DELIVERED' => Icons.check_circle_outline_rounded,
      'CANCELLED' => Icons.remove_circle_outline_rounded,
      _ => Icons.local_shipping_outlined,
    };

/// Status in pictures for the shipper: an icon, a colour and two or three words.
(IconData, Color, String) shipperStatus(Shipment s) => switch (s.status) {
      'REQUESTED' => (Icons.hourglass_top_rounded, simpleGold, lx('Getting your price', 'نجهّز السعر', 'قیمت تیار ہو رہی ہے')),
      'QUOTED' => (Icons.sell_rounded, simpleGold, lx('Price ready', 'السعر جاهز', 'قیمت تیار ہے')),
      'BOOKED' => (Icons.search_rounded, simpleBlue, lx('Finding a truck', 'نبحث عن شاحنة', 'ٹرک ڈھونڈ رہے ہیں')),
      'ASSIGNED' || 'EN_ROUTE' || 'AT_PICKUP' => (Icons.local_shipping_rounded, simpleBlue, lx('Truck coming', 'الشاحنة قادمة', 'ٹرک آ رہا ہے')),
      'LOADED' || 'IN_TRANSIT' || 'AT_DROPOFF' => (Icons.route_rounded, simpleBlue, lx('On the road', 'في الطريق', 'راستے میں')),
      'DELIVERED' => (Icons.check_circle_rounded, simpleGreen, lx('Delivered', 'تم التسليم', 'پہنچ گیا')),
      'DISPUTED' => (Icons.report_rounded, simpleRed, lx('Problem reported', 'تم الإبلاغ عن مشكلة', 'مسئلہ رپورٹ ہوا')),
      'CANCELLED' => (Icons.cancel_rounded, Colors.grey, lx('Cancelled', 'ملغاة', 'منسوخ')),
      _ => (Icons.local_shipping_outlined, simpleBlue, s.status),
    };

/// Journey in five pictures, for the shipper's tracking card.
const journeyIcons = [Icons.task_alt_rounded, Icons.local_shipping_rounded, Icons.inventory_2_rounded, Icons.route_rounded, Icons.flag_rounded];
int journeyStep(Shipment s) => switch (s.status) {
      'BOOKED' => 0,
      'ASSIGNED' || 'EN_ROUTE' || 'AT_PICKUP' => 1,
      'LOADED' => 2,
      'IN_TRANSIT' || 'AT_DROPOFF' => 3,
      _ => 5,
    };

/// HOME for shippers: one big card with the next thing to do, a big "book a truck" button, and the last shipments as pictures.
/// Kept minimal on purpose: many shippers read little, so every choice has a picture and a few words.
class _Today extends StatefulWidget {
  final VoidCallback onNew;
  const _Today({super.key, required this.onNew});
  @override
  State<_Today> createState() => _TodayState();
}

class _TodayState extends State<_Today> {
  int _v = 0;
  bool _busy = false;

  Future<void> _act(Future<dynamic> Function() f, Future<void> Function() done) async {
    setState(() => _busy = true);
    try {
      await f();
      if (mounted) await done();
      if (mounted) setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<(List<Shipment>, List<dynamic>)>(
      key: ValueKey(_v),
      load: () async => (await api.myShipments(), await api.invoices()),
      builder: (context, data, reload) {
        final (list, invoices) = data;
        final open = list.where((s) => !['DELIVERED', 'CANCELLED', 'DISPUTED'].contains(s.status)).toList()
          ..sort((a, b) => (a.pickupAt ?? DateTime(2100)).compareTo(b.pickupAt ?? DateTime(2100)));
        final quoted = open.where((s) => s.status == 'QUOTED' && s.openQuote != null).toList();
        final moving = open.where((s) => s.isActive).toList();
        final waiting = open.where((s) => s.status == 'REQUESTED' || s.status == 'BOOKED').toList();
        final unpaid = invoices.where((i) => i['status'] != 'PAID' && !((i['payments'] as List?) ?? []).any((p) => p['status'] == 'PENDING')).toList()
          ..sort((a, b) => '${a['dueDate']}'.compareTo('${b['dueDate']}'));
        final recent = list.where((s) => s.status != 'CANCELLED').toList()
          ..sort((a, b) => '${b.raw['updatedAt']}'.compareTo('${a.raw['updatedAt']}'));
        final session = context.read<Session>();
        void go(Shipment s) => openShipment(context, s, () => setState(() => _v++));

        final Widget focus;
        if (quoted.isNotEmpty) {
          focus = _quoteCard(quoted.first, api);
        } else if (moving.isNotEmpty) {
          final s = moving.first;
          final eta = estimatedArrival(s);
          focus = NextCard(
            icon: Icons.local_shipping_rounded, color: simpleBlue,
            title: shipperStatus(s).$3,
            sub: routeOf(s.pickupCity, s.dropCity),
            body: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              PictureSteps(icons: journeyIcons, current: journeyStep(s), color: simpleBlue),
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 8, children: [
                if (s.driverName != null) Fact(Icons.person_rounded, s.driverName!.split(' ').first, color: simpleBlue),
                if (eta != null) Fact(Icons.schedule_rounded, lx('Arrives ${hm(eta)}', 'يصل ${hm(eta)}', '${hm(eta)} پہنچے گا'), color: simpleBlue),
              ]),
            ]),
            action: lx('See the truck', 'شاهد الشاحنة', 'ٹرک دیکھیں'), actionIcon: Icons.map_rounded,
            onAction: () => go(s),
          );
        } else if (unpaid.isNotEmpty) {
          final i = unpaid.first;
          focus = NextCard(
            icon: Icons.receipt_long_rounded, color: simpleGold, pulse: false,
            title: lx('Pay ${omr(num0(i['total']).toDouble())}', 'ادفع ${omr(num0(i['total']).toDouble())}', '${omr(num0(i['total']).toDouble())} ادا کریں'),
            sub: routeOf('${i['shipment']?['pickupCity'] ?? ''}', '${i['shipment']?['dropCity'] ?? ''}'),
            action: lx('Pay now', 'ادفع الآن', 'ابھی ادا کریں'), actionIcon: Icons.payments_rounded,
            onAction: () => ShellScope.goTo(context, 2),
          );
        } else if (waiting.isNotEmpty) {
          final s = waiting.first;
          focus = NextCard(
            icon: shipperStatus(s).$1, color: simpleGold,
            title: shipperStatus(s).$3,
            sub: s.status == 'REQUESTED'
                ? lx('About 30 minutes. We will tell you.', 'حوالي ٣٠ دقيقة. سنخبرك.', 'تقریباً 30 منٹ۔ ہم آپ کو بتائیں گے۔')
                : lx('A verified truck is being chosen for you.', 'نختار لك شاحنة موثّقة.', 'آپ کے لیے تصدیق شدہ ٹرک چنا جا رہا ہے۔'),
            body: Text(routeOf(s.pickupCity, s.dropCity), style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: W.ink)),
            action: lx('Book another truck', 'احجز شاحنة أخرى', 'ایک اور ٹرک بک کریں'), actionIcon: Icons.add_rounded,
            onAction: widget.onNew,
          );
        } else {
          focus = NextCard(
            icon: Icons.local_shipping_rounded,
            title: lx('Need a truck?', 'تحتاج شاحنة؟', 'ٹرک چاہیے؟'),
            sub: lx('Book in one minute. Fixed price.', 'احجز في دقيقة. سعر ثابت.', 'ایک منٹ میں بک کریں۔ طے شدہ قیمت۔'),
            action: lx('Book a truck', 'احجز شاحنة', 'ٹرک بک کریں'), actionIcon: Icons.add_rounded,
            onAction: widget.onNew,
          );
        }
        final focusIsBooking = quoted.isEmpty && moving.isEmpty && unpaid.isEmpty;

        return DashPage(
          onRefresh: reload,
          hero: DashHero(
            name: session.name,
            role: session.companyName.isEmpty ? t('Shipper') : session.companyName,
            roleIcon: Icons.apartment_rounded,
            bell: const NotificationBell(),
            kpis: const [],
          ),
          children: [
            focus,
            if (!focusIsBooking) ...[
              const SizedBox(height: 14),
              BigButton(lx('Book a truck', 'احجز شاحنة', 'ٹرک بک کریں'), Icons.add_rounded, widget.onNew),
            ],
            if (quoted.length + moving.length + unpaid.length > 1) ...[
              SimpleTitle(lx('Also waiting', 'بانتظارك أيضاً', 'یہ بھی منتظر ہیں'), Icons.notifications_active_rounded),
              for (final s in [...quoted, ...moving].skip(1).take(3)) _ShipmentCard(s, onTap: () => go(s)),
              if (unpaid.isNotEmpty && (quoted.isNotEmpty || moving.isNotEmpty))
                _BigRow(icon: Icons.receipt_long_rounded, color: simpleGold,
                    title: lx('${unpaid.length} to pay', '${unpaid.length} للدفع', '${unpaid.length} ادائیگی باقی'),
                    sub: omr(unpaid.fold<double>(0, (a, i) => a + num0(i['total']))), onTap: () => ShellScope.goTo(context, 2)),
            ],
            SimpleTitle(lx('My shipments', 'شحناتي', 'میری شپمنٹس'), Icons.inventory_2_rounded,
                onAll: recent.length > 4 ? () => ShellScope.goTo(context, 1) : null),
            if (recent.isEmpty)
              Padding(padding: const EdgeInsets.all(12), child: Text(lx('Your shipments appear here.', 'تظهر شحناتك هنا.', 'آپ کی شپمنٹس یہاں نظر آئیں گی۔'),
                  style: TextStyle(fontSize: 15, color: W.muted))),
            for (final s in recent.take(4)) _ShipmentCard(s, onTap: () => go(s)),
          ],
        );
      },
    );
  }

  Widget _quoteCard(Shipment s, dynamic api) {
    final q = s.openQuote!;
    return NextCard(
      icon: Icons.sell_rounded, color: simpleGreen,
      title: lx('Your price is ready', 'سعرك جاهز', 'آپ کی قیمت تیار ہے'),
      sub: routeOf(s.pickupCity, s.dropCity),
      body: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(omr(q.total), style: TextStyle(fontSize: 34, fontWeight: FontWeight.w800, color: W.ink, letterSpacing: -.6)),
        Text(lx('Final price with VAT', 'السعر النهائي مع الضريبة', 'VAT سمیت حتمی قیمت'), style: TextStyle(fontSize: 14, color: W.muted)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          Fact(truckIcons[s.truckType] ?? Icons.local_shipping_rounded, truckName(s.truckType)),
          if (s.pickupAt != null) Fact(Icons.event_rounded, whenLabel(s.pickupAt)),
        ]),
      ]),
      action: lx('Yes, book it', 'نعم، احجز', 'ہاں، بک کریں'), actionIcon: Icons.thumb_up_alt_rounded,
      second: lx('No, thanks', 'لا، شكراً', 'نہیں، شکریہ'), secondIcon: Icons.close_rounded,
      busy: _busy,
      onAction: () => _act(() => api.acceptQuote(s.id), () => Celebrate.big(context,
          icon: Icons.verified_rounded,
          title: lx('Booked!', 'تم الحجز!', 'بک ہو گیا!'),
          sub: lx('We are finding a verified truck for you.', 'نبحث لك عن شاحنة موثّقة.', 'ہم آپ کے لیے تصدیق شدہ ٹرک ڈھونڈ رہے ہیں۔'),
          action: lx('OK', 'حسناً', 'ٹھیک ہے'))),
      onSecond: () => _act(() => api.declineQuote(s.id), () async {}),
    );
  }
}

/// One shipment as a picture row: status icon, route, status words.
class _ShipmentCard extends StatelessWidget {
  final Shipment s;
  final VoidCallback onTap;
  const _ShipmentCard(this.s, {required this.onTap});
  @override
  Widget build(BuildContext context) {
    final (icon, color, words) = shipperStatus(s);
    return _BigRow(icon: icon, color: color, title: routeOf(s.pickupCity, s.dropCity), sub: words, subColor: color, onTap: onTap,
        trailing: s.pickupAt == null ? null : whenLabel(s.pickupAt));
  }
}

class _BigRow extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title, sub;
  final Color? subColor;
  final String? trailing;
  final VoidCallback onTap;
  const _BigRow({required this.icon, required this.color, required this.title, required this.sub, this.subColor, this.trailing, required this.onTap});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Material(
          color: W.card,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide(color: W.line, width: 1.2)),
          child: InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
              child: Row(children: [
                Container(width: 52, height: 52, decoration: BoxDecoration(color: color.withValues(alpha: .14), shape: BoxShape.circle),
                    child: Icon(icon, color: color, size: 28)),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: W.ink)),
                  const SizedBox(height: 2),
                  Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: subColor ?? W.muted)),
                ])),
                if (trailing != null) Text(trailing!, style: TextStyle(fontSize: 13, color: W.muted)),
                Icon(Icons.chevron_right_rounded, color: W.muted, size: 28),
              ]),
            ),
          ),
        ),
      );
}

/// SHIPMENTS: grouped by time, not by status pills.
class _Shipments extends StatefulWidget {
  const _Shipments({super.key});
  @override
  State<_Shipments> createState() => _ShipmentsState();
}

class _ShipmentsState extends State<_Shipments> {
  int _v = 0;
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<List<Shipment>>(
      key: ValueKey(_v),
      load: api.myShipments,
      builder: (context, list, reload) {
        final open = list.where((s) => !['DELIVERED', 'CANCELLED'].contains(s.status)).toList()
          ..sort((a, b) => (a.pickupAt ?? DateTime(2100)).compareTo(b.pickupAt ?? DateTime(2100)));
        final done = list.where((s) => ['DELIVERED', 'CANCELLED'].contains(s.status)).toList();
        Widget row(Shipment s, {bool showTime = true}) => Row2(
              icon: glyphFor(s), iconColor: s.isActive ? W.navy : W.muted, title: s.route,
              sentence: showTime ? shipmentSentence(s) : '${shipmentSentence(s)} · ${dayTime(s.pickupAt).split(' · ').first}',
              trailing: showTime ? whenLabel(s.pickupAt) : (s.invoiceTotal == null ? null : omr(s.invoiceTotal!)),
              onTap: () => openShipment(context, s, () => setState(() => _v++)));
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: lx('${open.length} open', '${open.length} مفتوحة', '${open.length} کھلی'), title: t('Shipments')),
            if (list.isEmpty) Padding(padding: const EdgeInsets.all(20), child: Text(t('No shipments yet'), style: TextStyle(color: W.muted))),
            if (open.isNotEmpty) ...[
              SectionTitle(t('Open')),
              Group(children: [for (final s in open) row(s)]),
            ],
            if (done.isNotEmpty) ...[
              SectionTitle(t('Done')),
              Group(children: [for (final s in done.take(20)) row(s, showTime: false)]),
            ],
          ]),
        );
      },
    );
  }
}

/// INVOICES: "To pay" with one action each, "Paid" as quiet history.
class _Invoices extends StatefulWidget {
  const _Invoices({super.key});
  @override
  State<_Invoices> createState() => _InvoicesState();
}

class _InvoicesState extends State<_Invoices> {
  int _v = 0;

  Future<void> _pay(dynamic inv) async {
    final api = context.read<Session>().api;
    final method = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: W.bg,
      builder: (c) => SafeArea(child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 12),
              child: Text('${t('Pay')} ${omr(double.parse('${inv['total']}'))}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700))),
          Group(children: [
            Row2(icon: Icons.credit_card, iconColor: W.navy, title: t('Card'), sentence: t('Paid instantly'), onTap: () => Navigator.pop(c, 'card')),
            Row2(icon: Icons.account_balance_outlined, iconColor: W.navy, title: t('Bank transfer'), sentence: t('We confirm when it arrives'), onTap: () => Navigator.pop(c, 'bank_transfer')),
          ]),
        ]),
      )),
    );
    if (method == null) return;
    try {
      final r = await api.payInvoice(inv['id'], method);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(r['status'] == 'SUCCEEDED' ? t('Paid. Thank you.') : '${r['instructions'] ?? 'Payment pending'}')));
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<List<dynamic>>(
      key: ValueKey(_v),
      load: api.invoices,
      builder: (context, list, reload) {
        bool pending(dynamic i) => ((i['payments'] as List?) ?? []).any((p) => p['status'] == 'PENDING');
        final toPay = list.where((i) => i['status'] != 'PAID').toList()..sort((a, b) => '${a['dueDate']}'.compareTo('${b['dueDate']}'));
        final paid = list.where((i) => i['status'] == 'PAID').toList();
        final owed = toPay.fold<double>(0, (a, i) => a + double.parse('${i['total']}'));
        String route(dynamic i) => '${i['shipment']['pickupCity']} → ${i['shipment']['dropCity']}';
        String due(dynamic i) => DateFormat('d MMM').format(DateTime.parse('${i['dueDate']}').toLocal());
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: toPay.isEmpty ? t('All paid') : (lx('${omr(owed)} to pay', 'المستحق ${omr(owed)}', '${omr(owed)} ادا کرنا ہے')), title: t('Invoices')),
            if (toPay.isNotEmpty) ...[
              SectionTitle(t('To pay')),
              Group(children: [
                for (final i in toPay)
                  Row2(
                    icon: Icons.receipt_long_outlined, iconColor: W.navy, title: omr(double.parse('${i['total']}')),
                    sentence: pending(i) ? '${route(i)} · ${t('transfer being confirmed')}' : '${route(i)} · ${t('due')} ${due(i)}',
                    trailingWidget: pending(i) ? null : TextButton(onPressed: () => _pay(i),
                        child: Text(t('Pay'), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: W.navy))),
                  ),
              ]),
            ],
            if (paid.isNotEmpty) ...[
              SectionTitle(t('Paid')),
              Group(children: [
                for (final i in paid.take(20))
                  Row2(icon: Icons.check_circle_outline_rounded, iconColor: calmGreen, title: omr(double.parse('${i['total']}')),
                      sentence: '${route(i)} · ${i['number']}'),
              ]),
            ],
          ]),
        );
      },
    );
  }
}
