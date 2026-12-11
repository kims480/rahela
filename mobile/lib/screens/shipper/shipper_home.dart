import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../notifications_screen.dart';
import '../security_screen.dart';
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
  int _tab = 0;
  int _v = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      _Today(key: ValueKey('today$_v'), onNew: _newRequest, onInvoices: () => setState(() => _tab = 2)),
      _Shipments(key: ValueKey('list$_v')),
      _Invoices(key: ValueKey('inv$_v')),
      const _Account(),
    ];
    return Scaffold(
      body: SafeArea(bottom: false, child: IndexedStack(index: _tab, children: pages)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        height: 68,
        backgroundColor: W.card,
        surfaceTintColor: W.card,
        indicatorColor: W.navySoft,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.today_outlined), selectedIcon: Icon(Icons.today, color: W.navy), label: t('Today')),
          NavigationDestination(icon: const Icon(Icons.local_shipping_outlined), selectedIcon: Icon(Icons.local_shipping, color: W.navy), label: t('Shipments')),
          NavigationDestination(icon: const Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long, color: W.navy), label: t('Invoices')),
          NavigationDestination(icon: const Icon(Icons.person_outline), selectedIcon: Icon(Icons.person, color: W.navy), label: t('Account')),
        ],
      ),
    );
  }

  Future<void> _newRequest() async {
    final created = await Navigator.push<Shipment>(context, MaterialPageRoute(builder: (_) => const RequestScreen()));
    if (created != null && mounted) {
      setState(() => _v++);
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
  final VoidCallback onNew, onInvoices;
  const _Today({super.key, required this.onNew, required this.onInvoices});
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
        final later = open.where((s) => !quoted.contains(s) && !moving.contains(s)).toList();
        final recentDone = list.where((s) {
          if (s.status != 'DELIVERED') return false;
          final at = DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}');
          return at != null && now.difference(at.toLocal()).inHours < 36;
        }).take(2).toList();
        final unpaid = invoices.where((i) => i['status'] != 'PAID' && !((i['payments'] as List?) ?? []).any((p) => p['status'] == 'PENDING')).toList()
          ..sort((a, b) => '${a['dueDate']}'.compareTo('${b['dueDate']}'));

        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: context.read<Session>().isDemo ? '${t('Demo')} · ${dateTitle()}' : dateTitle(), title: t('Today'), actions: [
              HeaderIcon(Icons.add_rounded, onTap: widget.onNew),
              NotificationBell(color: W.navy),
            ]),
            for (final s in recentDone)
              QuietLine(L.isAr
                  ? 'تم تسليم ${s.route} ${whenInSentence(DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}'))}'
                  : '${s.route} delivered ${whenInSentence(DateTime.tryParse('${s.pod?['createdAt'] ?? s.raw['updatedAt']}'))}'),
            if (recentDone.isNotEmpty) const SizedBox(height: 10),

            // The one focal block.
            if (quoted.isNotEmpty)
              _quoteFocus(quoted, api)
            else if (moving.isNotEmpty)
              _movingFocus(moving.first)
            else
              _emptyFocus(),

            if (moving.isNotEmpty && quoted.isNotEmpty) ...[
              const SizedBox(height: 12),
              Group(children: [
                for (final s in moving)
                  Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: s.route, sentence: shipmentSentence(s),
                      onTap: () => openShipment(context, s, () => setState(() => _v++))),
              ]),
            ],

            if (unpaid.isNotEmpty) ...[
              const SizedBox(height: 12),
              Notice(
                icon: Icons.receipt_long_outlined,
                title: L.isAr ? 'فاتورة مستحقة ${_due(unpaid.first)}' : 'Invoice due ${_due(unpaid.first)}',
                sentence: '${omr(double.parse('${unpaid.first['total']}'))}${unpaid.length > 1 ? (L.isAr ? ' · و${unpaid.length - 1} أخرى' : ' · ${unpaid.length - 1} more open') : ''}',
                action: t('Pay'),
                onAction: widget.onInvoices,
              ),
            ],

            if (later.isNotEmpty) ...[
              SectionTitle(t('Later')),
              Group(children: [
                for (final s in later)
                  Row2(icon: glyphFor(s), title: s.route, sentence: shipmentSentence(s), trailing: whenLabel(s.pickupAt),
                      onTap: () => openShipment(context, s, () => setState(() => _v++))),
              ]),
            ],
          ]),
        );
      },
    );
  }

  String _due(dynamic inv) => DateFormat('d MMM').format(DateTime.parse('${inv['dueDate']}').toLocal());

  Widget _quoteFocus(List<Shipment> quoted, dynamic api) {
    final s = quoted.first, q = s.openQuote!;
    return FocusBlock(
      lead: t('Needs you now'),
      leadTail: q.validUntil == null ? null : (L.isAr ? 'العرض صالح حتى ${DateFormat('HH:mm').format(q.validUntil!.toLocal())}' : 'price held until ${DateFormat('HH:mm').format(q.validUntil!.toLocal())}'),
      rows: [
        Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: s.route,
            sentence: '${s.truckLabel} · ${s.weightT.toStringAsFixed(0)} t\n${L.isAr ? 'الاستلام' : 'Pickup'} ${whenInSentence(s.pickupAt)}',
            trailingWidget: Text(omr(q.total), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
            onTap: () => openShipment(context, s, () => setState(() => _v++))),
        if (quoted.length > 1)
          Padding(padding: const EdgeInsets.fromLTRB(58, 0, 20, 4),
              child: Text(L.isAr ? 'و${quoted.length - 1} عروض أخرى في الشحنات' : '${quoted.length - 1} more quotes in Shipments',
                  style: TextStyle(fontSize: 13, color: W.muted))),
      ],
      secondary: t('Decline'),
      primary: t('Approve & book'),
      onSecondary: _busy ? null : () => _act(() => api.declineQuote(s.id), t('Quote declined.')),
      onPrimary: _busy ? null : () => _act(() => api.acceptQuote(s.id), t('Booked. We are assigning a verified truck.')),
    );
  }

  Widget _movingFocus(Shipment s) => FocusBlock(
        lead: t('On the road'),
        leadTail: s.plate,
        rows: [
          Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: s.route, sentence: shipmentSentence(s),
              onTap: () => openShipment(context, s, () => setState(() => _v++))),
        ],
        primary: t('Track'),
        onPrimary: () => openShipment(context, s, () => setState(() => _v++)),
      );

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
            CalmHeader(overline: L.isAr ? '${open.length} مفتوحة' : '${open.length} open', title: t('Shipments')),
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
            CalmHeader(overline: toPay.isEmpty ? t('All paid') : (L.isAr ? 'المستحق ${omr(owed)}' : '${omr(owed)} to pay'), title: t('Invoices')),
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

class _Account extends StatelessWidget {
  const _Account();
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    return ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
      CalmHeader(overline: s.companyName, title: s.name),
      const SizedBox(height: 8),
      Group(children: [
        Row2(icon: Icons.phone_outlined, title: t('Mobile number'), sentence: '${s.user?['phone'] ?? ''}'),
        Row2(icon: Icons.shield_outlined, title: t('Sign-in and security'),
            sentence: s.user?['hasPassword'] == true ? '${t('Password on')}${s.user?['username'] != null ? ' · ${s.user!['username']}' : ''}' : t('Add a username and password'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SecurityScreen())),
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
        Row2(icon: Icons.translate, title: t('Language'), sentence: L.isAr ? 'العربية' : 'English', onTap: L.toggle,
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
        Row2(icon: W.dark ? Icons.dark_mode_outlined : Icons.light_mode_outlined, title: t('Appearance'),
            sentence: t(switch (themeMode.value) { ThemeMode.light => 'Light', ThemeMode.dark => 'Dark', _ => 'Same as phone' }),
            onTap: () => setThemeMode(switch (themeMode.value) { ThemeMode.system => ThemeMode.light, ThemeMode.light => ThemeMode.dark, _ => ThemeMode.system }),
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
      ]),
      const SizedBox(height: 16),
      Group(children: [
        Row2(icon: Icons.logout, title: t('Sign out'), sentence: t('You can sign back in with your mobile number'), onTap: s.signOut),
      ]),
    ]);
  }
}
