import 'package:intl/intl.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';
import '../notifications_screen.dart';
import '../../widgets/route_map.dart';
import 'home_widgets.dart';
import 'request_screen.dart';
import 'shipment_screen.dart';

class ShipperHome extends StatefulWidget {
  const ShipperHome({super.key});
  @override
  State<ShipperHome> createState() => _ShipperHomeState();
}

class _ShipperHomeState extends State<ShipperHome> {
  int _tab = 0;
  final _homeKey = GlobalKey<_DashboardState>();

  @override
  Widget build(BuildContext context) {
    final pages = [
      _Dashboard(key: _homeKey, onNew: _newRequest, onInvoices: () => setState(() => _tab = 2)),
      const _ShipmentList(),
      const _Invoices(),
      const _Account(),
    ];
    return Scaffold(
      body: SafeArea(top: _tab != 0, child: IndexedStack(index: _tab, children: pages)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        backgroundColor: Colors.white,
        indicatorColor: W.camelSoft,
        surfaceTintColor: Colors.white,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), label: t('Home')),
          NavigationDestination(icon: const Icon(Icons.local_shipping_outlined), label: t('Shipments')),
          NavigationDestination(icon: const Icon(Icons.receipt_long_outlined), label: t('Invoices')),
          NavigationDestination(icon: const Icon(Icons.person_outline), label: t('Account')),
        ],
      ),
    );
  }

  Future<void> _newRequest(String from, String to, String truck) async {
    final created = await Navigator.push<Shipment>(context,
        MaterialPageRoute(builder: (_) => RequestScreen(pickupCity: from, dropCity: to, truck: truck)));
    if (created != null && mounted) {
      _homeKey.currentState?.refresh();
      Navigator.push(context, MaterialPageRoute(builder: (_) => ShipmentScreen(id: created.id)));
    }
  }
}

class _Dashboard extends StatefulWidget {
  final void Function(String from, String to, String truck) onNew;
  final VoidCallback onInvoices;
  const _Dashboard({super.key, required this.onNew, required this.onInvoices});
  @override
  State<_Dashboard> createState() => _DashboardState();
}

class _DashboardState extends State<_Dashboard> {
  String _from = 'Barka', _to = 'Sohar', _truck = 'FLATBED_12M';
  int _v = 0;

  String get _greeting {
    final h = DateTime.now().hour;
    if (L.isAr) return h < 12 ? 'صباح الخير' : 'مساء الخير';
    return h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final api = session.api;
    final top = MediaQuery.of(context).padding.top;
    return Loader<(List<Shipment>, Map<String, dynamic>, List<dynamic>)>(
      key: ValueKey(_v),
      load: () async => (await api.myShipments(), await api.summary(), await api.invoices()),
      builder: (context, data, reload) {
        final (list, sum, invoices) = data;
        final open = list.where((s) => !['DELIVERED', 'CANCELLED'].contains(s.status)).toList();
        final quoted = open.where((s) => s.status == 'QUOTED' && s.openQuote != null).toList();
        final upcoming = open.where((s) => !quoted.contains(s)).toList()
          ..sort((a, b) => (a.pickupAt ?? DateTime(2100)).compareTo(b.pickupAt ?? DateTime(2100)));
        final delivered = list.where((s) => s.status == 'DELIVERED').toList();
        final last = delivered.isEmpty ? null : delivered.first;
        final lastAt = last == null ? null : DateTime.tryParse('${last.pod?['createdAt'] ?? last.raw['updatedAt']}')?.toLocal();
        final unpaid = invoices.where((i) => i['status'] != 'PAID' && !((i['payments'] as List?) ?? []).any((p) => p['status'] == 'PENDING')).toList()
          ..sort((a, b) => '${a['dueDate']}'.compareTo('${b['dueDate']}'));
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: EdgeInsets.zero, children: [
            // Header + illustrative corridor map
            Stack(children: [
              SizedBox(height: top + 300, child: CorridorMap(from: _from, to: _to)),
              Positioned(left: 0, right: 0, top: 0, height: top + 150,
                child: IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
                  begin: Alignment.topCenter, end: Alignment.bottomCenter,
                  colors: [W.bg, W.bg.withValues(alpha: .92), W.bg.withValues(alpha: 0)],
                ))))),
              Padding(
                padding: EdgeInsets.fromLTRB(20, top + 14, 16, 0),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    const BrandMark(color: W.ink),
                    const Spacer(),
                    const NotificationBell(color: W.ink),
                  ]),
                  const SizedBox(height: 18),
                  Text('$_greeting, ${session.name.split(' ').first}.', style: const TextStyle(color: W.muted, fontSize: 14)),
                  const SizedBox(height: 2),
                  Text(t('Ready to move?'), style: const TextStyle(color: W.ink, fontSize: 28, fontWeight: FontWeight.w700, letterSpacing: -.4)),
                ]),
              ),
            ]),
            // Booking sheet
            Transform.translate(
              offset: const Offset(0, -28),
              child: Container(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 20),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                  boxShadow: [BoxShadow(color: Color(0x141C2254), blurRadius: 24, offset: Offset(0, -6))],
                ),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: W.line, borderRadius: BorderRadius.circular(9)))),
                  const SizedBox(height: 16),
                  if (last != null && lastAt != null) ...[
                    QuietConfirmation('${last.ref} ${t('delivered in')} ${last.dropCity} · ${whenLabel(lastAt)}'),
                    const SizedBox(height: 12),
                  ],
                  if (quoted.isNotEmpty) ...[
                    NeedsYouCard(
                      s: quoted.first, q: quoted.first.openQuote!, busy: _busy,
                      onOpen: () => _open(quoted.first),
                      onApprove: () => _act(() => api.acceptQuote(quoted.first.id), t('Booked. We are assigning a verified truck.')),
                      onDecline: () => _act(() => api.declineQuote(quoted.first.id), t('Quote declined.')),
                    ),
                    if (quoted.length > 1) Padding(padding: const EdgeInsets.only(top: 8),
                        child: Text('+${quoted.length - 1} ${t('more quotes waiting')}', style: const TextStyle(fontSize: 12.5, color: W.muted))),
                    const SizedBox(height: 22),
                  ],
                  Row(children: [
                    Eyebrow(t('Book a truck')),
                    const Spacer(),
                    Container(width: 7, height: 7, decoration: const BoxDecoration(color: Color(0xFF2FA36B), shape: BoxShape.circle)),
                    const SizedBox(width: 6),
                    Text(t('Quote in 30 min'), style: const TextStyle(fontSize: 12, color: W.muted)),
                  ]),
                  const SizedBox(height: 6),
                  Text(t('Where is your next load going?'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: -.3)),
                  const SizedBox(height: 16),
                  _RouteBox(from: _from, to: _to,
                      onFrom: (v) => setState(() => _from = v), onTo: (v) => setState(() => _to = v),
                      onSwap: () => setState(() { final x = _from; _from = _to; _to = x; })),
                  const SizedBox(height: 22),
                  Text(t('Choose your truck'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 12),
                  Row(children: [
                    for (final k in truckLabels.keys) ...[
                      Expanded(child: TruckCard(type: k, selected: _truck == k, onTap: () => setState(() => _truck = k))),
                      if (k != truckLabels.keys.last) const SizedBox(width: 10),
                    ],
                  ]),
                  const SizedBox(height: 12),
                  const Row(children: [
                    Icon(Icons.verified_outlined, size: 15, color: W.muted),
                    SizedBox(width: 6),
                    Expanded(child: Text('Verified carriers · fixed price · proof of delivery', style: TextStyle(fontSize: 12, color: W.muted))),
                  ]),
                  const SizedBox(height: 18),
                  Row(children: [
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(t('Fixed price'), style: const TextStyle(fontSize: 12, color: W.muted)),
                      Text(t('No surprises'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                    ])),
                    SizedBox(
                      width: 200,
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: W.navy, minimumSize: const Size.fromHeight(54),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                        onPressed: () => widget.onNew(_from, _to, _truck),
                        child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                          Text(t('Request a truck')),
                          const Icon(Icons.arrow_forward, size: 18),
                        ]),
                      ),
                    ),
                  ]),
                ]),
              ),
            ),
            Transform.translate(
              offset: const Offset(0, -16),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  WeekStrip(list),
                  if (upcoming.isNotEmpty) ...[
                    const SizedBox(height: 24),
                    Text(t('Coming up'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 10),
                    ComingUpList(items: upcoming, onOpen: _open),
                  ],
                  if (unpaid.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    CalmNotice(
                      icon: Icons.receipt_long_outlined,
                      title: '${unpaid.first['number']} ${t('is due')} ${DateFormat('d MMM').format(DateTime.parse('${unpaid.first['dueDate']}').toLocal())}',
                      subtitle: unpaid.length > 1 ? '${omr(double.parse('${unpaid.first['total']}'))} · ${unpaid.length - 1} ${t('more open')}' : omr(double.parse('${unpaid.first['total']}')),
                      action: t('Pay'),
                      onAction: widget.onInvoices,
                    ),
                  ],
                  const SizedBox(height: 24),
                  Row(children: [
                    _Stat('${sum['deliveredThisMonth']}', t('Delivered')),
                    const SizedBox(width: 8),
                    _Stat((sum['spendThisMonth'] as num).toStringAsFixed(0), t('Spend (OMR)')),
                    const SizedBox(width: 8),
                    _Stat('${sum['loadsThisMonth']}', t('This month')),
                  ]),
                  const SizedBox(height: 16),
                ]),
              ),
            ),
          ]),
        );
      },
    );
  }

  bool _busy = false;
  void refresh() => setState(() => _v++);

  Future<void> _act(Future<dynamic> Function() f, String done) async {
    setState(() => _busy = true);
    try {
      await f();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(done)));
      refresh();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _open(Shipment s) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => ShipmentScreen(id: s.id)));
    if (mounted) refresh();
  }
}

/// Collection / drop-off box with city pickers and a swap button.
class _RouteBox extends StatelessWidget {
  final String from, to;
  final ValueChanged<String> onFrom, onTo;
  final VoidCallback onSwap;
  const _RouteBox({required this.from, required this.to, required this.onFrom, required this.onTo, required this.onSwap});

  Future<void> _pick(BuildContext context, String current, ValueChanged<String> on) async {
    final v = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(child: ListView(shrinkWrap: true, children: [
        for (final e in cities.entries)
          ListTile(
            leading: Icon(Icons.location_on_outlined, color: e.key == current ? W.navy : W.muted),
            title: Text(e.key, style: TextStyle(fontWeight: e.key == current ? FontWeight.w700 : FontWeight.w500)),
            subtitle: Text(e.value, style: const TextStyle(fontSize: 12)),
            trailing: e.key == current ? const Icon(Icons.check_circle, color: W.navy) : null,
            onTap: () => Navigator.pop(c, e.key),
          ),
      ])),
    );
    if (v != null) on(v);
  }

  @override
  Widget build(BuildContext context) {
    Widget row(IconData icon, Color c, String label, String value, VoidCallback onTap) => InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(children: [
              Icon(icon, size: 18, color: c),
              const SizedBox(width: 14),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(label.toUpperCase(), style: const TextStyle(fontSize: 10.5, letterSpacing: 1, fontWeight: FontWeight.w600, color: W.muted)),
                const SizedBox(height: 2),
                Text(value, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
              ])),
              const Icon(Icons.keyboard_arrow_down_rounded, color: W.muted),
            ]),
          ),
        );
    return Container(
      decoration: BoxDecoration(color: W.bg, borderRadius: BorderRadius.circular(16), border: Border.all(color: W.line)),
      child: Stack(children: [
        Column(children: [
          row(Icons.radio_button_checked, W.navy, t('Pickup'), from, () => _pick(context, from, onFrom)),
          const Divider(height: 1, indent: 46, color: W.line),
          row(Icons.location_on, W.amber, t('Drop-off'), to, () => _pick(context, to, onTo)),
        ]),
        PositionedDirectional(end: 44, top: 0, bottom: 0, child: Center(child: Material(
          color: Colors.white, shape: const CircleBorder(side: BorderSide(color: W.line)),
          child: IconButton(visualDensity: VisualDensity.compact, icon: const Icon(Icons.swap_vert, size: 18, color: W.navy), onPressed: onSwap),
        ))),
      ]),
    );
  }
}

class _Stat extends StatelessWidget {
  final String value, label;
  const _Stat(this.value, this.label);
  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: W.line)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: W.muted)),
          ]),
        ),
      );
}

class _ShipmentList extends StatelessWidget {
  const _ShipmentList();
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Scaffold(
      appBar: AppBar(title: Text(t('Shipments'))),
      body: Loader(
        load: api.myShipments,
        builder: (context, List<Shipment> list, reload) => RefreshIndicator(
          onRefresh: reload,
          child: list.isEmpty
              ? ListView(children: [Padding(padding: const EdgeInsets.all(32), child: Center(child: Text(t('No shipments yet'))))])
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: list.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (c, i) => ShipmentCard(list[i], onTap: () async {
                    await Navigator.push(c, MaterialPageRoute(builder: (_) => ShipmentScreen(id: list[i].id)));
                    reload();
                  }),
                ),
        ),
      ),
    );
  }
}

class _Invoices extends StatefulWidget {
  const _Invoices();
  @override
  State<_Invoices> createState() => _InvoicesState();
}

class _InvoicesState extends State<_Invoices> {
  int _v = 0;

  Future<void> _pay(dynamic inv) async {
    final api = context.read<Session>().api;
    final method = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
        ListTile(title: Text('Pay ${inv['number']} · ${omr(double.parse('${inv['total']}'))}', style: const TextStyle(fontWeight: FontWeight.w700))),
        ListTile(leading: const Icon(Icons.credit_card), title: const Text('Card'), onTap: () => Navigator.pop(c, 'card')),
        ListTile(leading: const Icon(Icons.account_balance_outlined), title: const Text('Bank transfer'), onTap: () => Navigator.pop(c, 'bank_transfer')),
      ])),
    );
    if (method == null) return;
    try {
      final r = await api.payInvoice(inv['id'], method);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(r['status'] == 'SUCCEEDED' ? 'Paid. Thank you.' : '${r['instructions'] ?? 'Payment pending'}')));
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Scaffold(
      appBar: AppBar(title: Text(t('Invoices'))),
      body: Loader(
        key: ValueKey(_v),
        load: api.invoices,
        builder: (context, List<dynamic> list, reload) => RefreshIndicator(
          onRefresh: reload,
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: list.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (_, i) {
              final inv = list[i];
              final paid = inv['status'] == 'PAID';
              return Card(
                child: ListTile(
                  title: Text('${inv['number']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: Text('${inv['shipment']['ref']} · ${inv['shipment']['pickupCity']} → ${inv['shipment']['dropCity']}\n'
                      '${paid ? 'Paid' : 'Due ${dayTime(DateTime.tryParse(inv['dueDate'])?.toLocal()).split(' · ').first}'}'),
                  isThreeLine: true,
                  trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(omr(double.parse('${inv['total']}')), style: const TextStyle(fontWeight: FontWeight.w700)),
                    if (!paid)
                      ((inv['payments'] as List?) ?? []).any((p) => p['status'] == 'PENDING')
                          ? const Text('Transfer pending', style: TextStyle(fontSize: 11, color: W.info))
                          : InkWell(onTap: () => _pay(inv), child: Text(t('Pay'), style: const TextStyle(color: W.navy, fontWeight: FontWeight.w700, decoration: TextDecoration.underline))),
                  ]),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _Account extends StatelessWidget {
  const _Account();
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    return Scaffold(
      appBar: AppBar(title: Text(t('Account'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Card(child: ListTile(title: Text(s.name), subtitle: Text('${s.companyName}\n${s.user?['phone'] ?? ''}'), isThreeLine: true)),
        const SizedBox(height: 8),
        Card(child: ListTile(
          leading: const Icon(Icons.translate),
          title: Text(t('Language')),
          trailing: Text(L.isAr ? 'العربية' : 'English'),
          onTap: L.toggle,
        )),
        const SizedBox(height: 8),
        Card(child: ListTile(leading: const Icon(Icons.logout), title: Text(t('Sign out')), onTap: s.signOut)),
      ]),
    );
  }
}
