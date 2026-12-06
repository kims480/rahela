import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';
import '../notifications_screen.dart';
import 'request_screen.dart';
import 'shipment_screen.dart';

class ShipperHome extends StatefulWidget {
  const ShipperHome({super.key});
  @override
  State<ShipperHome> createState() => _ShipperHomeState();
}

class _ShipperHomeState extends State<ShipperHome> {
  int _tab = 0;
  final _homeKey = GlobalKey();

  @override
  Widget build(BuildContext context) {
    final pages = [
      _Dashboard(key: _homeKey, onNew: _newRequest),
      const _ShipmentList(),
      const _Invoices(),
      const _Account(),
    ];
    return Scaffold(
      body: SafeArea(top: _tab != 0, child: IndexedStack(index: _tab, children: pages)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        backgroundColor: Colors.white,
        indicatorColor: W.warnSoft,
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

  Future<void> _newRequest() async {
    final created = await Navigator.push<Shipment>(context, MaterialPageRoute(builder: (_) => const RequestScreen()));
    if (created != null && mounted) {
      setState(() => _homeKey.currentState?.setState(() {}));
      Navigator.push(context, MaterialPageRoute(builder: (_) => ShipmentScreen(id: created.id)));
    }
  }
}

class _Dashboard extends StatefulWidget {
  final VoidCallback onNew;
  const _Dashboard({super.key, required this.onNew});
  @override
  State<_Dashboard> createState() => _DashboardState();
}

class _DashboardState extends State<_Dashboard> {
  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final api = session.api;
    return Loader<(List<Shipment>, Map<String, dynamic>)>(
      key: UniqueKey(),
      load: () async => (await api.myShipments(), await api.summary()),
      builder: (context, data, reload) {
        final (list, sum) = data;
        final open = list.where((s) => !['DELIVERED', 'CANCELLED'].contains(s.status)).toList();
        final recent = list.where((s) => s.status == 'DELIVERED').take(5).toList();
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: EdgeInsets.zero, children: [
            Container(
              color: W.navy,
              padding: EdgeInsets.fromLTRB(20, MediaQuery.of(context).padding.top + 20, 20, 72),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  const BrandMark(),
                  const Spacer(),
                  const NotificationBell(),
                  const SizedBox(width: 6),
                  CircleAvatar(radius: 18, backgroundColor: const Color(0xFF1D5470),
                      child: Text(session.name.isEmpty ? '?' : session.name[0], style: const TextStyle(color: Colors.white))),
                ]),
                const SizedBox(height: 20),
                Text(session.companyName, style: const TextStyle(color: Color(0xFFB8CCD8), fontSize: 13)),
                const SizedBox(height: 4),
                Text(t('Where is your next load going?'),
                    style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w600, height: 1.2)),
              ]),
            ),
            Transform.translate(
              offset: const Offset(0, -52),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16),
                      boxShadow: const [BoxShadow(color: Color(0x1F0E3B53), blurRadius: 24, offset: Offset(0, 6))]),
                  child: Column(children: [
                    const Row(children: [
                      Icon(Icons.trip_origin, size: 18, color: W.navy),
                      SizedBox(width: 10),
                      Expanded(child: Text('Muscat · Barka · Sohar daily · nationwide on request',
                          style: TextStyle(fontSize: 13, color: W.muted))),
                    ]),
                    const SizedBox(height: 12),
                    FilledButton(style: amberButton(), onPressed: widget.onNew, child: Text(t('Request a truck'))),
                  ]),
                ),
              ),
            ),
            Transform.translate(
              offset: const Offset(0, -36),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    _Stat('${sum['loadsThisMonth']}', 'This month'),
                    const SizedBox(width: 8),
                    _Stat('${sum['deliveredThisMonth']}', 'Delivered'),
                    const SizedBox(width: 8),
                    _Stat((sum['spendThisMonth'] as num).toStringAsFixed(0), 'Spend (OMR)'),
                  ]),
                  const SizedBox(height: 20),
                  Text(t('Active shipments'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                  const SizedBox(height: 8),
                  if (open.isEmpty) Text(t('No shipments yet'), style: const TextStyle(color: W.muted)),
                  for (final s in open) ...[
                    ShipmentCard(s, onTap: () => _open(s)),
                    const SizedBox(height: 8),
                  ],
                  const SizedBox(height: 12),
                  Text(t('Recent'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                  const SizedBox(height: 8),
                  for (final s in recent)
                    Card(
                      margin: const EdgeInsets.only(bottom: 8),
                      child: ListTile(
                        onTap: () => _open(s),
                        title: Text(s.route, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                        subtitle: Text('${s.ref} · ${dayTime(s.pickupAt)}', style: const TextStyle(fontSize: 12)),
                        trailing: Text(s.invoiceTotal == null ? '' : omr(s.invoiceTotal!),
                            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                      ),
                    ),
                ]),
              ),
            ),
          ]),
        );
      },
    );
  }

  Future<void> _open(Shipment s) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => ShipmentScreen(id: s.id)));
    if (mounted) setState(() {});
  }
}

class _Stat extends StatelessWidget {
  final String value, label;
  const _Stat(this.value, this.label);
  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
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
