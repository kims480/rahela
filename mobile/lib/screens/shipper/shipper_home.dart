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
import 'request_screen.dart';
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
        centerLabel: t('Request a truck'),
        tabs: [
          (Icons.home_outlined, Icons.home_rounded, 'Home', (k) => _Today(key: k, onNew: _newRequest)),
          (Icons.local_shipping_outlined, Icons.local_shipping, 'Shipments', (k) => _Shipments(key: k)),
          (Icons.receipt_long_outlined, Icons.receipt_long, 'Invoices', (k) => _Invoices(key: k)),
          (Icons.person_outline, Icons.person, 'Account', (k) => AccountTab(key: k, roleLabel: 'Shipper')),
        ],
      );

  Future<void> _newRequest() async {
    final created = await Navigator.push<Shipment>(context, MaterialPageRoute(builder: (_) => const RequestScreen()));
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

/// TODAY: date + title, quiet confirmations, the one thing that needs you, then "Later".
class _Today extends StatefulWidget {
  final VoidCallback onNew;
  const _Today({super.key, required this.onNew});
  @override
  State<_Today> createState() => _TodayState();
}

class _TodayState extends State<_Today> {
  int _v = 0;
  bool _busy = false;

  Future<void> _act(Future<dynamic> Function() f, String done) async {
    setState(() => _busy = true);
    try {
      await f();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(done)));
      setState(() => _v++);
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
        final now = DateTime.now();
        final open = list.where((s) => !['DELIVERED', 'CANCELLED'].contains(s.status)).toList()
          ..sort((a, b) => (a.pickupAt ?? DateTime(2100)).compareTo(b.pickupAt ?? DateTime(2100)));
        final quoted = open.where((s) => s.status == 'QUOTED' && s.openQuote != null).toList();
        final moving = open.where((s) => s.isActive).toList();
        final recentDone = list.where((s) {
          if (s.status != 'DELIVERED') return false;
          final at = DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}');
          return at != null && now.difference(at.toLocal()).inHours < 36;
        }).take(2).toList();
        final unpaid = invoices.where((i) => i['status'] != 'PAID' && !((i['payments'] as List?) ?? []).any((p) => p['status'] == 'PENDING')).toList()
          ..sort((a, b) => '${a['dueDate']}'.compareTo('${b['dueDate']}'));

        final session = context.read<Session>();
        final thisMonth = list.where((s) => s.pickupAt != null && s.pickupAt!.year == now.year && s.pickupAt!.month == now.month && s.status != 'CANCELLED').toList();
        final spend = thisMonth.fold<double>(0, (a, s) => a + (s.invoiceTotal ?? 0));
        final owed = unpaid.fold<double>(0, (a, i) => a + num0(i['total']));
        final recent = list.where((s) => s.status != 'CANCELLED').toList()
          ..sort((a, b) => '${b.raw['updatedAt']}'.compareTo('${a.raw['updatedAt']}'));
        void go(Shipment s) => openShipment(context, s, () => setState(() => _v++));
        void goTo(int i) => ShellScope.goTo(context, i);
        return DashPage(
          onRefresh: reload,
          hero: DashHero(
            name: session.name,
            role: session.companyName.isEmpty ? t('Shipper') : session.companyName,
            roleIcon: Icons.apartment_rounded,
            demo: session.isDemo,
            bell: const NotificationBell(),
            kpis: [
              Kpi(Icons.local_shipping_outlined, '${moving.length}', t('On the road'), onTap: moving.isEmpty ? null : () => go(moving.first)),
              Kpi(Icons.task_alt_rounded, '${quoted.length}', t('Quotes to approve'), accent: quoted.isNotEmpty, onTap: quoted.isEmpty ? null : () => go(quoted.first)),
              Kpi(Icons.request_quote_outlined, '${open.where((s) => s.status == 'REQUESTED').length}', t('Being priced'), onTap: () => goTo(1)),
              Kpi(Icons.verified_outlined, '${thisMonth.where((s) => s.status == 'DELIVERED').length}', t('Delivered this month'), onTap: () => goTo(1)),
            ],
          ),
          children: [
            AttentionStrip([
              Alert(Icons.task_alt_rounded, quoted.length, t('Quotes to review'), const Color(0xFFC08A2E), () => go(quoted.first)),
              Alert(Icons.receipt_long_outlined, unpaid.length, t('Unpaid invoices'), const Color(0xFFD93B2B), () => goTo(2)),
              Alert(Icons.local_shipping_outlined, moving.length, t('On the road'), const Color(0xFF2F6FB0), () => go(moving.first)),
            ]),
            const SizedBox(height: 10),
            QuickActions([
              QuickAction(Icons.add_road_rounded, t('Request a truck'), widget.onNew, primary: true),
              QuickAction(Icons.calculate_outlined, t('Get a quote'), widget.onNew),
              QuickAction(Icons.share_location_outlined, t('Track shipment'), () => moving.isEmpty ? goTo(1) : go(moving.first)),
              QuickAction(Icons.receipt_long_outlined, t('Invoices & POD'), () => goTo(2), badge: unpaid.length),
            ]),
            for (final s in recentDone) ...[const SizedBox(height: 10),
              QuietLine(lx('${s.route} delivered ${whenInSentence(DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}'))}', 'تم تسليم ${s.route} ${whenInSentence(DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}'))}', '${s.route} ڈیلیور ہوا ${whenInSentence(DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}'))}'))],
            if (quoted.isNotEmpty) ...[const SizedBox(height: 10), _quoteFocus(quoted, api)],
            const SizedBox(height: 10),
            LiveShipmentsCard(title: t('Your loads on the road'), live: moving, onOpen: go),
            if (unpaid.isNotEmpty) ...[
              const SizedBox(height: 10),
              Notice(
                icon: Icons.receipt_long_outlined,
                title: lx('Invoice due ${_due(unpaid.first)}', 'فاتورة مستحقة ${_due(unpaid.first)}', 'انوائس واجب الادا ${_due(unpaid.first)}'),
                sentence: '${omr(double.parse('${unpaid.first['total']}'))}${unpaid.length > 1 ? (lx(' · ${unpaid.length - 1} more open', ' · و${unpaid.length - 1} أخرى', ' · ${unpaid.length - 1} مزید کھلی')) : ''}',
                action: t('Pay'),
                onAction: () => goTo(2),
              ),
            ],
            DashSection(t('Recent shipments'), onAll: () => goTo(1)),
            if (recent.isEmpty) _emptyFocus(),
            for (final s in recent.take(3)) ShipmentRow(s, onTap: () => go(s)),
            const SizedBox(height: 8),
            MonthCard(title: t('This month'), stats: [
              MonthStat(t('Loads booked'), '${thisMonth.length}'),
              MonthStat(t('Delivered'), '${thisMonth.where((s) => s.status == 'DELIVERED').length}'),
              MonthStat(t('Spend'), omr(spend)),
              MonthStat(t('Open invoices'), omr(owed)),
            ]),
          ],
        );
      },
    );
  }

  String _due(dynamic inv) => DateFormat('d MMM').format(DateTime.parse('${inv['dueDate']}').toLocal());

  Widget _quoteFocus(List<Shipment> quoted, dynamic api) {
    final s = quoted.first, q = s.openQuote!;
    return FocusBlock(
      lead: t('Needs you now'),
      leadTail: q.validUntil == null ? null : (lx('price held until ${DateFormat('HH:mm').format(q.validUntil!.toLocal())}', 'العرض صالح حتى ${DateFormat('HH:mm').format(q.validUntil!.toLocal())}', 'قیمت ${DateFormat('HH:mm').format(q.validUntil!.toLocal())} تک برقرار')),
      rows: [
        Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: s.route,
            sentence: '${s.truckLabel} · ${s.weightT.toStringAsFixed(0)} t\n${lx('Pickup', 'الاستلام', 'پک اپ')} ${whenInSentence(s.pickupAt)}',
            trailingWidget: Text(omr(q.total), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
            onTap: () => openShipment(context, s, () => setState(() => _v++))),
        if (quoted.length > 1)
          Padding(padding: const EdgeInsets.fromLTRB(58, 0, 20, 4),
              child: Text(lx('${quoted.length - 1} more quotes in Shipments', 'و${quoted.length - 1} عروض أخرى في الشحنات', 'شپمنٹس میں ${quoted.length - 1} مزید کوٹیشنز'),
                  style: TextStyle(fontSize: 13, color: W.muted))),
      ],
      secondary: t('Decline'),
      primary: t('Approve & book'),
      onSecondary: _busy ? null : () => _act(() => api.declineQuote(s.id), t('Quote declined.')),
      onPrimary: _busy ? null : () => _act(() => api.acceptQuote(s.id), t('Booked. We are assigning a verified truck.')),
    );
  }

  Widget _emptyFocus() => FocusBlock(
        lead: t('Nothing needs you'),
        rows: [
          Row2(icon: Icons.add_road_rounded, iconColor: W.navy, title: t('Book a truck'),
              sentence: t('Tell us the route. A fixed price comes back within 30 minutes.')),
        ],
        primary: t('Request a truck'),
        onPrimary: widget.onNew,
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
