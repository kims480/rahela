import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:intl/intl.dart' hide TextDirection;
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
import '../common/account_tab.dart';
import '../notifications_screen.dart';
import 'mtcit_screen.dart';
import 'ops_shipment_screen.dart';

/// Dispatcher and super-admin app. Both land on the overview dashboard; admins also get
/// MTCIT compliance. Deletes and secret settings stay on the web console.
class OpsHome extends StatelessWidget {
  final bool admin;
  const OpsHome({super.key, required this.admin});
  @override
  Widget build(BuildContext context) => RoleShell(
        onCenter: (c) => _opsActions(c, admin),
        centerLabel: t('Quick actions'),
        tabs: [
          (Icons.home_outlined, Icons.home_rounded, 'Home', (k) => _Overview(key: k, admin: admin)),
          (Icons.local_shipping_outlined, Icons.local_shipping, 'Dispatch', (k) => _Board(key: k)),
          if (admin) (Icons.verified_user_outlined, Icons.verified_user, 'MTCIT', (k) => MtcitScreen(key: k))
          else (Icons.fact_check_outlined, Icons.fact_check, 'Approvals', (k) => _Approvals(key: k)),
          (Icons.person_outline, Icons.person, 'Account', (k) => AccountTab(key: k, roleLabel: admin ? 'Super admin' : 'Dispatcher')),
        ],
      );
}

/// Which list the dispatch board opens on; dashboard tiles set it before switching tabs.
final dispatchView = ValueNotifier<String>('REQUESTED');

void openDispatch(BuildContext context, String view) {
  dispatchView.value = view;
  ShellScope.goTo(context, 1);
}

void _push(BuildContext context, String title, Widget body) => Navigator.push(context, MaterialPageRoute(
    builder: (_) => Scaffold(appBar: AppBar(title: Text(title)), body: body)));

void _opsActions(BuildContext context, bool admin) => showActionSheet(context, t('Quick actions'), [
      QuickAction(Icons.request_quote_outlined, t('Quote a request'), () => openDispatch(context, 'REQUESTED')),
      QuickAction(Icons.assignment_ind_outlined, t('Assign a truck'), () => openDispatch(context, 'BOOKED')),
      QuickAction(Icons.share_location_outlined, t('Track live shipments'), () => openDispatch(context, _live)),
      QuickAction(Icons.fact_check_outlined, t('Review carrier approvals'), () => _push(context, t('Approvals'), const _Approvals())),
      if (admin) QuickAction(Icons.insights_outlined, t('Reports and analytics'), () => _push(context, t('Reports and analytics'), const _Reports())),
    ]);

const _live = 'ASSIGNED,AT_PICKUP,LOADED,IN_TRANSIT,AT_DROPOFF';

String pct(dynamic v) => v == null ? '—' : '${(num0(v) * 100).round()}%';

/// Data the overview needs, loaded together. Optional parts fall back quietly.
class _OverviewData {
  final Map<String, dynamic> d;
  final List<Shipment> all;
  final int approvals;
  final (int, int)? mtcit;
  _OverviewData(this.d, this.all, this.approvals, this.mtcit);
}

class _Overview extends StatelessWidget {
  final bool admin;
  const _Overview({super.key, required this.admin});

  Future<_OverviewData> _load(BuildContext context) async {
    final api = context.read<Session>().api;
    final (d, rows) = (await api.map('/ops/dashboard'), await api.list('/ops/shipments'));
    var approvals = 0;
    (int, int)? mtcit;
    try {
      final carriers = await api.list('/ops/carriers');
      approvals = carriers.where((c) => c['status'] == 'PENDING').length +
          carriers.expand((c) => (c['documents'] as List? ?? [])).where((x) => x['status'] == 'PENDING' && x['fileUrl'] != null).length;
    } catch (_) {}
    if (admin) {
      try {
        final m = await api.map('/ops/mtcit/policies');
        mtcit = ((m['summary']?['COMPLIANT'] ?? 0) as int, (m['total'] ?? 0) as int);
      } catch (_) {}
    }
    return _OverviewData(d, rows.map((j) => Shipment(Map<String, dynamic>.from(j))).toList(), approvals, mtcit);
  }

  @override
  Widget build(BuildContext context) {
    final session = context.read<Session>();
    return Loader<_OverviewData>(
      load: () => _load(context),
      builder: (context, data, reload) {
        final k = Map<String, dynamic>.from(data.d['kpis'] ?? {});
        final now = Map<String, dynamic>.from(data.d['now'] ?? {});
        final months = ((data.d['months'] as List?) ?? []).cast<Map>().toList();
        final live = data.all.where((s) => s.isActive).toList()..sort((a, b) => journeyFraction(b).compareTo(journeyFraction(a)));
        final requested = data.all.where((s) => s.status == 'REQUESTED').toList()
          ..sort((a, b) => (a.pickupAt ?? DateTime(2100)).compareTo(b.pickupAt ?? DateTime(2100)));
        final toAssign = data.all.where((s) => s.status == 'BOOKED' && s.driverName == null).length;
        final soon = DateTime.now().add(const Duration(hours: 24));
        final urgentReq = requested.where((s) => s.pickupAt != null && s.pickupAt!.isBefore(soon)).length;
        final latePickup = data.all.where((s) => const ['BOOKED', 'ASSIGNED'].contains(s.status) && s.pickupAt != null && s.pickupAt!.isBefore(DateTime.now())).length;
        final quoted = data.all.where((s) => s.status == 'QUOTED').length;
        String? delta;
        var up = true;
        if (months.length >= 2) {
          final a = num0(months[months.length - 2]['jobs']), b = num0(months.last['jobs']);
          if (a > 0) { final p = ((b - a) / a * 100).round(); delta = '${p.abs()}%'; up = p >= 0; }
        }
        void open(Shipment s) async {
          await Navigator.push(context, MaterialPageRoute(builder: (_) => OpsShipmentScreen(id: s.id)));
          reload();
        }
        return DashPage(
          onRefresh: reload,
          hero: DashHero(
            name: session.name,
            role: t('Operations'),
            roleIcon: Icons.work_outline_rounded,
            demo: session.isDemo,
            bell: const NotificationBell(),
            kpis: [
              Kpi(Icons.local_shipping_outlined, '${now['moving'] ?? 0}', t('Loads on the road'), onTap: () => openDispatch(context, _live),
                  sub: latePickup > 0 ? lx('$latePickup late pickup', '$latePickup تحميل متأخر', '$latePickup تاخیر سے پک اپ') : null),
              Kpi(Icons.request_quote_outlined, '${now['waitingQuote'] ?? 0}', t('Waiting for quote'), onTap: () => openDispatch(context, 'REQUESTED'),
                  sub: urgentReq > 0 ? lx('$urgentReq urgent', '$urgentReq عاجل', '$urgentReq فوری') : null),
              Kpi(Icons.people_alt_outlined, '${now['awaitingShipper'] ?? 0}', t('Waiting for shipper'), onTap: () => openDispatch(context, 'QUOTED')),
              Kpi(Icons.verified_outlined, pct(k['onTimeRate']), t('On-time pickup'), accent: true),
            ],
          ),
          children: [
            AttentionStrip([
              Alert(Icons.alarm_rounded, urgentReq, t('Urgent quotes'), const Color(0xFFD93B2B), () => openDispatch(context, 'REQUESTED')),
              Alert(Icons.schedule_rounded, latePickup, t('Late pickups'), const Color(0xFFD93B2B), () => openDispatch(context, 'BOOKED')),
              Alert(Icons.assignment_ind_outlined, toAssign, t('Trucks to assign'), const Color(0xFFC08A2E), () => openDispatch(context, 'BOOKED')),
              Alert(Icons.hourglass_top_rounded, quoted, t('Awaiting shipper'), const Color(0xFF2F6FB0), () => openDispatch(context, 'QUOTED')),
              Alert(Icons.fact_check_outlined, data.approvals, t('Approvals'), const Color(0xFF7A4FB5), () => _push(context, t('Approvals'), const _Approvals())),
            ]),
            const SizedBox(height: 10),
            QuickActions([
              QuickAction(Icons.request_quote_outlined, t('Quote requests'), () => openDispatch(context, 'REQUESTED'), primary: true),
              QuickAction(Icons.assignment_ind_outlined, t('Assign trucks'), () => openDispatch(context, 'BOOKED'), badge: toAssign),
              QuickAction(Icons.share_location_outlined, t('Track shipments'), () => openDispatch(context, _live)),
              QuickAction(Icons.fact_check_outlined, t('Carrier approvals'), () => _push(context, t('Approvals'), const _Approvals()), badge: data.approvals),
            ]),
            const SizedBox(height: 10),
            LiveShipmentsCard(title: t('Live shipments across Oman'), live: live, onOpen: open, onExpand: () => openDispatch(context, _live)),
            if (requested.isNotEmpty) ...[
              const SizedBox(height: 10),
              ListCard(
                title: lx('Requests to price (${requested.length})', 'طلبات بانتظار التسعير (${requested.length})', 'قیمت کے منتظر (${requested.length})'),
                icon: Icons.alarm_rounded,
                iconColor: const Color(0xFFC08A2E),
                onAll: () => openDispatch(context, 'REQUESTED'),
                children: [for (final s in requested.take(3)) _UrgentRow(s, onTap: () => open(s))],
              ),
            ],
            if (live.isNotEmpty) ...[
              const SizedBox(height: 10),
              ListCard(
                title: lx('Active shipments (${live.length})', 'الشحنات النشطة (${live.length})', 'فعال شپمنٹس (${live.length})'),
                icon: Icons.local_shipping_outlined,
                onAll: () => openDispatch(context, _live),
                children: [for (final s in live.take(4)) ProgressShipmentRow(s, onTap: () => open(s))],
              ),
            ],
            const SizedBox(height: 10),
            MonthCard(title: t('This month'), stats: [
              MonthStat(t('Delivered'), '${k['completedJobsThisMonth'] ?? 0}', delta: delta, up: up),
              MonthStat(t('Quote acceptance'), pct(k['quoteAcceptanceRate'])),
              MonthStat(t('Contribution per job'), k['contributionPerJob'] == null ? '—' : omr(num0(k['contributionPerJob']))),
              MonthStat(t('Open receivables'), omr(num0(k['openReceivables']))),
            ]),
            const SizedBox(height: 10),
            QuickActions([
              QuickAction(Icons.dashboard_outlined, t('Dispatch board'), () => openDispatch(context, 'REQUESTED')),
              if (admin)
                QuickAction(Icons.gavel_rounded, t('MTCIT compliance'), () => ShellScope.goTo(context, 2),
                    trailing: data.mtcit == null ? null : ProgressRing(data.mtcit!.$1, data.mtcit!.$2))
              else
                QuickAction(Icons.fact_check_outlined, t('Carrier approvals'), () => ShellScope.goTo(context, 2), badge: data.approvals),
              QuickAction(Icons.insights_rounded, t('Reports & analytics'), () => _push(context, t('Reports and analytics'), const _Reports())),
              QuickAction(Icons.feedback_outlined, t('Feedback'), () => _push(context, t('Feedback'), const FeedbackList())),
            ]),
          ],
        );
      },
    );
  }
}

class _UrgentRow extends StatelessWidget {
  final Shipment s;
  final VoidCallback onTap;
  const _UrgentRow(this.s, {required this.onTap});
  @override
  Widget build(BuildContext context) {
    final urgent = s.pickupAt != null && s.pickupAt!.difference(DateTime.now()).inHours < 24;
    final muted = TextStyle(fontSize: 12, color: W.muted);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        child: Row(children: [
          Container(width: 34, height: 34, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(11)),
              child: Icon(Icons.local_shipping_outlined, size: 19, color: W.navy)),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Text(s.ref, style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, color: W.ink)),
              const SizedBox(width: 8),
              if (urgent) _Flag(t('Urgent'), const Color(0xFFD93B2B)),
            ]),
            Text('${routeOf(s.pickupCity, s.dropCity)} · ${s.shipperName ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: W.ink.withValues(alpha: .8))),
            const SizedBox(height: 2),
            Text('${dayTime(s.pickupAt)} · ${tons(s.weightT)} · ${s.truckLabel}', style: muted),
          ])),
          Icon(Directionality.of(context) == TextDirection.rtl ? Icons.chevron_left : Icons.chevron_right, color: W.muted),
        ]),
      ),
    );
  }
}

class _Flag extends StatelessWidget {
  final String text;
  final Color color;
  final IconData? icon;
  const _Flag(this.text, this.color, {this.icon});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: color.withValues(alpha: W.dark ? .25 : .12), borderRadius: BorderRadius.circular(99)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 13, color: color), const SizedBox(width: 3)],
          Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: color)),
        ]),
      );
}

/// The previous executive overview, kept as the reports screen: KPIs, lanes on the map, gross value by month.
class _Reports extends StatelessWidget {
  const _Reports();
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<Map<String, dynamic>>(
      load: () => api.map('/ops/dashboard'),
      builder: (context, d, reload) {
        final k = Map<String, dynamic>.from(d['kpis'] ?? {});
        final now = Map<String, dynamic>.from(d['now'] ?? {});
        final lanes = ((d['lanes'] as List?) ?? []).cast<Map>().toList();
        final months = ((d['months'] as List?) ?? []).cast<Map>().toList();
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            statGrid([
              Stat(t('Delivered this month'), '${k['completedJobsThisMonth'] ?? 0}'),
              Stat(t('On-time pickup'), pct(k['onTimeRate'])),
              Stat(t('Quote acceptance'), pct(k['quoteAcceptanceRate'])),
              Stat(t('Contribution per job'), k['contributionPerJob'] == null ? '—' : omr(num0(k['contributionPerJob']))),
              Stat(t('Open receivables'), omr(num0(k['openReceivables']))),
              Stat(t('Active shippers'), '${k['activeShippers'] ?? 0}', note: lx('${now['carriers'] ?? 0} approved carriers', '${now['carriers'] ?? 0} ناقل معتمد', '${now['carriers'] ?? 0} منظور شدہ کیریئرز')),
            ]),
            SectionTitle(t('Lanes on the Oman map')),
            ClipRRect(borderRadius: BorderRadius.circular(20), child: SizedBox(height: 260, child: LanesMap(lanes))),
            const SizedBox(height: 10),
            Group(children: [
              for (final l in lanes.take(5))
                Row2(icon: Icons.route_outlined, iconColor: W.navy, title: '${t('${l['from']}')} → ${t('${l['to']}')}',
                    sentence: lx('${l['jobs']} jobs', '${l['jobs']} شحنة', '${l['jobs']} جابز'), trailing: omr(num0(l['gmv']))),
            ]),
            if (months.isNotEmpty) ...[
              SectionTitle(t('Gross value by month')),
              _Bars(months.map((m) => ('${m['month']}', num0(m['gmv']))).toList()),
            ],
          ]),
        );
      },
    );
  }
}

/// Lanes drawn between city centres, line width by volume.
class LanesMap extends StatelessWidget {
  final List<Map> lanes;
  const LanesMap(this.lanes, {super.key});
  LatLng _c(String c) { final p = cityCoords[c] ?? cityCoords['Other']!; return LatLng(p[0], p[1]); }
  @override
  Widget build(BuildContext context) {
    final maxJobs = lanes.fold<double>(1, (a, l) => num0(l['jobs']) > a ? num0(l['jobs']) : a);
    final cities = {for (final l in lanes) ...['${l['from']}', '${l['to']}']};
    return FlutterMap(
      options: MapOptions(initialCenter: const LatLng(22.3, 57.2), initialZoom: 5.6,
          interactionOptions: const InteractionOptions(flags: InteractiveFlag.pinchZoom | InteractiveFlag.drag)),
      children: [
        TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'om.rahela.app'),
        PolylineLayer(polylines: [
          for (final l in lanes)
            Polyline(points: [_c('${l['from']}'), _c('${l['to']}')], strokeWidth: 2 + 8 * num0(l['jobs']) / maxJobs,
                color: W.navy.withValues(alpha: .75)),
        ]),
        MarkerLayer(markers: [
          for (final c in cities)
            Marker(point: _c(c), width: 90, height: 34, child: Column(children: [
              Container(width: 12, height: 12, decoration: BoxDecoration(color: const Color(0xFFC77A1E), shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2))),
              Text(t(c), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF14231B), shadows: [Shadow(color: Colors.white, blurRadius: 4)])),
            ])),
        ]),
      ],
    );
  }
}

class _Bars extends StatelessWidget {
  final List<(String, double)> data;
  const _Bars(this.data);
  @override
  Widget build(BuildContext context) {
    final max = data.fold<double>(1, (a, b) => b.$2 > a ? b.$2 : a);
    return Container(
      height: 170,
      padding: const EdgeInsets.fromLTRB(12, 14, 12, 10),
      decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(20)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        for (final d in data.length > 6 ? data.sublist(data.length - 6) : data)
          Expanded(child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
              Text(NumberFormat.compact().format(d.$2), style: TextStyle(fontSize: 11, color: W.muted)),
              const SizedBox(height: 4),
              Container(height: 100 * d.$2 / max + 2, decoration: BoxDecoration(color: W.navy, borderRadius: const BorderRadius.vertical(top: Radius.circular(4)))),
              const SizedBox(height: 6),
              Text(d.$1.length >= 7 ? DateFormat('MMM').format(DateTime.tryParse('${d.$1}-01') ?? DateTime.now()) : d.$1, style: TextStyle(fontSize: 11, color: W.muted)),
            ]),
          )),
      ]),
    );
  }
}

class _Board extends StatefulWidget {
  const _Board({super.key});
  @override
  State<_Board> createState() => _BoardState();
}

class _BoardState extends State<_Board> {
  int _v = 0;
  String _q = '';
  static const _views = {
    'ALL': 'All',
    'REQUESTED': 'To quote',
    'QUOTED': 'With shipper',
    'BOOKED': 'To assign',
    _live: 'Live',
  };

  bool _in(Shipment s, String view) => view == 'ALL' ? s.status != 'CANCELLED' && s.status != 'DELIVERED' : view.split(',').contains(s.status);

  Future<void> _open(Shipment s) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => OpsShipmentScreen(id: s.id)));
    setState(() => _v++);
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return ValueListenableBuilder<String>(
      valueListenable: dispatchView,
      builder: (context, view, _) => Loader<List<dynamic>>(
        key: ValueKey(_v),
        load: () => api.list('/ops/shipments'),
        builder: (context, rows, reload) {
          final all = rows.map((j) => Shipment(Map<String, dynamic>.from(j))).toList();
          final q = _q.toLowerCase();
          final list = all.where((s) => _in(s, view)).where((s) => q.isEmpty ||
              [s.ref, s.pickupCity, s.dropCity, s.shipperName ?? '', t(s.cargoLabel), s.cargoLabel].any((x) => x.toLowerCase().contains(q))).toList();
          final open = all.where((s) => _in(s, 'ALL')).toList();
          final quoted = all.where((s) => s.openQuote != null).fold<double>(0, (a, s) => a + s.openQuote!.total);
          return DashPage(
            onRefresh: reload,
            hero: DashHero(
              title: t('Shipment requests'),
              subtitle: t('Price requests, send quotes and assign trucks'),
              bell: const NotificationBell(),
              kpis: [
                Kpi(Icons.assignment_outlined, '${open.length}', t('Open requests'), onTap: () => dispatchView.value = 'ALL'),
                Kpi(Icons.request_quote_outlined, '${all.where((s) => s.status == 'REQUESTED').length}', t('Need a quote'), accent: true, onTap: () => dispatchView.value = 'REQUESTED'),
                Kpi(Icons.local_shipping_outlined, '${all.where((s) => s.isActive).length}', t('In progress'), onTap: () => dispatchView.value = _live),
                Kpi(Icons.payments_outlined, NumberFormat.compact().format(quoted), t('Quoted, OMR')),
              ],
            ),
            children: [
              SizedBox(
                height: 40,
                child: ListView(scrollDirection: Axis.horizontal, children: [
                  for (final e in _views.entries) Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: ChoiceChip(
                      label: Text('${t(e.value)} (${all.where((s) => _in(s, e.key)).length})'),
                      selected: view == e.key,
                      onSelected: (_) => dispatchView.value = e.key,
                      showCheckmark: false,
                      shape: StadiumBorder(side: BorderSide(color: view == e.key ? W.navy : W.line)),
                      backgroundColor: W.card,
                      selectedColor: W.navy,
                      labelStyle: TextStyle(color: view == e.key ? W.onNavy : W.ink, fontWeight: FontWeight.w600),
                    ),
                  ),
                ]),
              ),
              const SizedBox(height: 12),
              TextField(
                onChanged: (v) => setState(() => _q = v),
                decoration: InputDecoration(
                  prefixIcon: Icon(Icons.search_rounded, color: W.muted),
                  hintText: t('Search by reference, customer or cargo'),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: W.line)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: W.line)),
                ),
              ),
              const SizedBox(height: 14),
              if (list.isEmpty)
                Padding(padding: const EdgeInsets.all(28), child: Center(child: Text(t('Nothing here.'), style: TextStyle(color: W.muted)))),
              for (final s in list) _RequestCard(s, onOpen: () => _open(s)),
            ],
          );
        },
      ),
    );
  }
}

/// A request on the dispatch board: route, load facts, customer, last quote and the next action.
class _RequestCard extends StatelessWidget {
  final Shipment s;
  final VoidCallback onOpen;
  const _RequestCard(this.s, {required this.onOpen});
  @override
  Widget build(BuildContext context) {
    final hours = s.pickupAt?.difference(DateTime.now()).inHours;
    final (flag, color, icon) = s.isActive
        ? (t(s.statusLabel), const Color(0xFF176B43), Icons.local_shipping_outlined)
        : hours != null && hours < 24 ? (t('Urgent'), const Color(0xFFD93B2B), Icons.bolt_rounded)
        : hours != null && hours < 48 ? (t('Soon'), const Color(0xFFC08A2E), Icons.signal_cellular_alt_rounded)
        : (t('Normal'), const Color(0xFF2FA36B), Icons.eco_outlined);
    final q = s.openQuote ?? (s.quotes.isEmpty ? null : s.quotes.last);
    final primary = switch (s.status) {
      'REQUESTED' => (t('Issue quote'), Icons.request_quote_outlined),
      'QUOTED' => (t('Review quote'), Icons.request_quote_outlined),
      'BOOKED' => (t('Assign truck'), Icons.assignment_ind_outlined),
      _ => (t('Track'), Icons.share_location_outlined),
    };
    final created = parseDate(s.raw['createdAt']);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: dashCard(),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Container(width: 34, height: 34, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(10)),
              child: Icon(Icons.inventory_2_outlined, size: 18, color: W.navy)),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.ref, style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: W.ink)),
            Row(children: [
              Icon(Icons.place_rounded, size: 14, color: const Color(0xFF2FA36B)),
              const SizedBox(width: 3),
              Flexible(child: Text(routeOf(s.pickupCity, s.dropCity), maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: W.ink))),
            ]),
          ])),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            _Flag(flag, color, icon: icon),
            if (created != null && agoLabel(created).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4),
                child: Text(agoLabel(created), style: TextStyle(fontSize: 11.5, color: W.muted))),
          ]),
        ]),
        const SizedBox(height: 8),
        _Chips([
          (Icons.layers_outlined, t(s.cargoLabel)),
          (Icons.scale_outlined, tons(s.weightT)),
          (Icons.local_shipping_outlined, s.truckLabel),
          if (s.distanceKm != null) (Icons.straighten_rounded, kms(s.distanceKm!)),
        ]),
        const SizedBox(height: 8),
        Row(children: [
          Icon(Icons.apartment_rounded, size: 18, color: W.navy),
          const SizedBox(width: 8),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.shipperName ?? '—', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: W.ink)),
            Text([s.contactName, dayTime(s.pickupAt)].where((x) => x != null && x.isNotEmpty).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis,
                style: TextStyle(fontSize: 12, color: W.muted)),
          ])),
          if (q != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(color: W.dark ? const Color(0xFF3A2E14) : const Color(0xFFFBF3E2), borderRadius: BorderRadius.circular(12)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(t('Last quote'), style: TextStyle(fontSize: 10.5, color: W.muted)),
                Text(omr(q.total), style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: W.ink)),
              ]),
            ),
        ]),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(flex: 3, child: FilledButton.icon(
            onPressed: onOpen, icon: Icon(primary.$2, size: 18), label: Text(primary.$1),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(44)),
          )),
          const SizedBox(width: 10),
          Expanded(flex: 2, child: OutlinedButton.icon(
            onPressed: onOpen, icon: const Icon(Icons.open_in_new_rounded, size: 17), label: Text(t('Details')),
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44), foregroundColor: const Color(0xFF9A6B1C),
                side: const BorderSide(color: Color(0xFFD9B26A))),
          )),
        ]),
      ]),
    );
  }
}

/// Carrier applications and documents waiting for review.
class _Approvals extends StatefulWidget {
  const _Approvals({super.key});
  @override
  State<_Approvals> createState() => _ApprovalsState();
}

class _ApprovalsState extends State<_Approvals> {
  int _v = 0;
  static const _doc = {
    'CR': 'Commercial registration', 'NAQL_CARD': 'Naql operating card', 'INSURANCE': 'Insurance', 'VEHICLE_REG': 'Vehicle registration',
    'OPERATING_CARD': 'Vehicle operating card', 'DRIVER_LICENSE': 'Driver licence', 'ID': 'ID',
  };

  Future<void> _verify(String path, String status, String what) async {
    if (status == 'REJECTED' && !await confirm(context, t('Reject?'), what, t('Reject'))) return;
    if (!mounted) return;
    try {
      await context.read<Session>().api.post(path, {'status': status});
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
      load: () => api.list('/ops/carriers'),
      builder: (context, carriers, reload) {
        final pendingCos = carriers.where((c) => c['status'] == 'PENDING').toList();
        final docs = [
          for (final c in carriers)
            for (final d in (c['documents'] as List? ?? []))
              if (d['status'] == 'PENDING' && d['fileUrl'] != null) {...Map<String, dynamic>.from(d), 'carrier': c['name'], 'plate': (c['vehicles'] as List? ?? []).firstWhere((v) => v['id'] == d['vehicleId'], orElse: () => null)?['plate']},
        ];
        Widget actions(String path, String what) => Row(mainAxisSize: MainAxisSize.min, children: [
              IconButton(tooltip: t('Reject'), icon: const Icon(Icons.close, color: Color(0xFFB3261E)), onPressed: () => _verify(path, 'REJECTED', what)),
              IconButton(tooltip: t('Approve'), icon: Icon(Icons.check_circle, color: calmGreen), onPressed: () => _verify(path, 'APPROVED', what)),
            ]);
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: lx('${pendingCos.length + docs.length} waiting for review', '${pendingCos.length + docs.length} بانتظار المراجعة', '${pendingCos.length + docs.length} جائزے کے منتظر'), title: t('Approvals')),
            if (pendingCos.isEmpty && docs.isEmpty) QuietLine(t('Everything is reviewed')),
            if (pendingCos.isNotEmpty) ...[
              SectionTitle(t('Carrier applications')),
              Group(children: [
                for (final c in pendingCos)
                  Row2(icon: Icons.apartment_outlined, iconColor: W.navy, title: '${c['name']}',
                      sentence: '${c['city'] ?? ''} · ${lx('${(c['documents'] as List).length} documents', '${(c['documents'] as List).length} مستندات', '${(c['documents'] as List).length} دستاویزات')}',
                      trailingWidget: actions('/ops/carriers/${c['id']}/verify', '${c['name']}')),
              ]),
            ],
            if (docs.isNotEmpty) ...[
              SectionTitle(t('Documents')),
              Group(children: [
                for (final d in docs)
                  Row2(icon: Icons.description_outlined, title: t(_doc[d['kind']] ?? '${d['kind']}'),
                      sentence: [d['carrier'], d['plate'], d['number'], if (d['expiresAt'] != null) '${t('expires')} ${DateFormat('d MMM y').format(parseDate(d['expiresAt'])!)}']
                          .where((x) => x != null && '$x'.isNotEmpty).join(' · '),
                      trailingWidget: actions('/ops/documents/${d['id']}/verify', t(_doc[d['kind']] ?? '${d['kind']}'))),
              ]),
            ],
            const SizedBox(height: 14),
            Padding(padding: const EdgeInsets.symmetric(horizontal: 6),
                child: Text(t('Open the document file on the web console before approving it.'), style: TextStyle(fontSize: 13, color: W.muted))),
          ]),
        );
      },
    );
  }
}

/// Feedback and bug reports from every app, with a status the team moves along.
class FeedbackList extends StatefulWidget {
  const FeedbackList({super.key});
  @override
  State<FeedbackList> createState() => _FeedbackListState();
}

class _FeedbackListState extends State<FeedbackList> {
  int _v = 0;
  static const _next = {'NEW': 'TRIAGED', 'TRIAGED': 'FIXED', 'FIXED': 'CLOSED'};
  static const _label = {'NEW': 'New', 'TRIAGED': 'Triaged', 'FIXED': 'Fixed', 'CLOSED': 'Closed'};
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<dynamic>(
      key: ValueKey(_v),
      load: () => api.get('/ops/feedback'),
      builder: (context, res, reload) {
        final rows = (res is Map ? (res['rows'] ?? res['data'] ?? []) : res) as List;
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: lx('${rows.where((f) => f['status'] == 'NEW').length} new', '${rows.where((f) => f['status'] == 'NEW').length} جديد', '${rows.where((f) => f['status'] == 'NEW').length} نئی'), title: t('Feedback')),
            if (rows.isEmpty) QuietLine(t('Nothing reported')),
            Group(children: [
              for (final f in rows.take(60))
                Row2(
                  icon: f['kind'] == 'BUG' ? Icons.bug_report_outlined : f['kind'] == 'IDEA' ? Icons.lightbulb_outline : Icons.chat_bubble_outline,
                  iconColor: f['status'] == 'NEW' ? W.navy : W.muted,
                  title: '${f['message']}'.split('\n').first,
                  sentence: [t(_label[f['status']] ?? '${f['status']}'), f['platform'], whenLabel(parseDate(f['createdAt'])), if (f['issueUrl'] != null) 'GitHub'].whereType<String>().join(' · '),
                  trailingWidget: _next[f['status']] == null ? null : TextButton(
                    onPressed: () async {
                      try { await api.patch('/ops/feedback/${f['id']}', {'status': _next[f['status']]}); setState(() => _v++); } catch (e) { if (context.mounted) showError(context, e); }
                    },
                    child: Text(t(_label[_next[f['status']]]!))),
                ),
            ]),
          ]),
        );
      },
    );
  }
}

/// Inline facts as small tinted chips: one line instead of a three-column block.
class _Chips extends StatelessWidget {
  final List<(IconData, String)> items;
  const _Chips(this.items);
  @override
  Widget build(BuildContext context) => Wrap(spacing: 6, runSpacing: 6, children: [
        for (final it in items)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(color: W.cardAlt, borderRadius: BorderRadius.circular(8)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(it.$1, size: 13, color: W.navy),
              const SizedBox(width: 4),
              Text(it.$2, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: W.ink)),
            ]),
          ),
      ]);
}
