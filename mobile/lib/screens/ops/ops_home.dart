import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../common/account_tab.dart';
import '../notifications_screen.dart';
import 'mtcit_screen.dart';
import 'ops_shipment_screen.dart';

/// Dispatcher and super-admin app. Dispatchers run the board; admins also get the
/// executive overview, approvals and MTCIT compliance. Deletes and secret settings stay on the web console.
class OpsHome extends StatelessWidget {
  final bool admin;
  const OpsHome({super.key, required this.admin});
  @override
  Widget build(BuildContext context) => RoleShell(tabs: [
        if (admin) (Icons.insights_outlined, Icons.insights, 'Overview', (k) => _Overview(key: k)),
        (Icons.dashboard_outlined, Icons.dashboard, 'Dispatch', (k) => _Board(key: k)),
        (Icons.fact_check_outlined, Icons.fact_check, 'Approvals', (k) => _Approvals(key: k)),
        if (admin) (Icons.gavel_outlined, Icons.gavel, 'MTCIT', (k) => MtcitScreen(key: k))
        else (Icons.feedback_outlined, Icons.feedback, 'Feedback', (k) => FeedbackList(key: k)),
        (Icons.person_outline, Icons.person, 'Account', (k) => AccountTab(key: k, roleLabel: admin ? 'Super admin' : 'Dispatcher')),
      ]);
}

String pct(dynamic v) => v == null ? '—' : '${(num0(v) * 100).round()}%';

class _Overview extends StatelessWidget {
  const _Overview({super.key});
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
        final first = context.read<Session>().name.split(' ').first;
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: dateTitle(), title: lx('Hello $first', 'مرحباً $first', 'السلام علیکم $first'), actions: [
              HeaderIcon(Icons.notifications_none_rounded, onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const NotificationsScreen()))),
            ]),
            Padding(padding: const EdgeInsets.fromLTRB(6, 0, 6, 12), child: Text(
              lx('${now['moving'] ?? 0} loads on the road, ${now['waitingQuote'] ?? 0} waiting for a quote, ${now['awaitingShipper'] ?? 0} waiting for the shipper.', '${now['moving'] ?? 0} شحنة في الطريق، ${now['waitingQuote'] ?? 0} بانتظار التسعير، ${now['awaitingShipper'] ?? 0} بانتظار موافقة الشاحن.', '${now['moving'] ?? 0} لوڈ راستے میں، ${now['waitingQuote'] ?? 0} کوٹیشن کے منتظر، ${now['awaitingShipper'] ?? 0} شپر کی منظوری کے منتظر۔'),
              style: TextStyle(fontSize: 15, color: W.muted))),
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
            const SizedBox(height: 12),
            Group(children: [
              Row2(icon: Icons.feedback_outlined, title: t('Feedback and bug reports'), sentence: t('From customers, carriers and drivers'),
                  onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(backgroundColor: W.bg), body: const FeedbackList()))),
                  trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
            ]),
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
  String _view = 'REQUESTED';
  int _v = 0;
  static const _views = {
    'REQUESTED': 'To quote', 'QUOTED': 'With shipper', 'BOOKED': 'To assign',
    'ASSIGNED,AT_PICKUP,LOADED,IN_TRANSIT,AT_DROPOFF': 'Live',
  };
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Column(children: [
      CalmHeader(overline: dateTitle(), title: t('Dispatch')),
      SizedBox(height: 44, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 16), children: [
        for (final e in _views.entries) Padding(
          padding: const EdgeInsetsDirectional.only(end: 8),
          child: ChoiceChip(label: Text(t(e.value)), selected: _view == e.key, onSelected: (_) => setState(() => _view = e.key), showCheckmark: false,
              selectedColor: W.navy, labelStyle: TextStyle(color: _view == e.key ? W.onNavy : W.ink, fontWeight: FontWeight.w600)),
        ),
      ])),
      Expanded(child: Loader<List<dynamic>>(
        key: ValueKey('$_view$_v'),
        load: () => api.list('/ops/shipments?status=$_view'),
        builder: (context, rows, reload) {
          final list = rows.map((j) => Shipment(Map<String, dynamic>.from(j))).toList();
          if (list.isEmpty) return Center(child: Text(t('Nothing here.'), style: TextStyle(color: W.muted)));
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 28), children: [
              Group(children: [
                for (final s in list)
                  Row2(
                    icon: s.isActive ? Icons.local_shipping_outlined : Icons.schedule, iconColor: s.isActive ? W.navy : W.muted,
                    title: '${s.ref} · ${s.route}',
                    sentence: [
                      s.shipperName ?? '',
                      '${s.truckLabel} · ${t(s.cargoLabel)} ${s.weightT.toStringAsFixed(1)} t',
                      if (s.isActive) shipmentSentence(s) else dayTime(s.pickupAt),
                    ].where((x) => x.isNotEmpty).join(' · '),
                    trailingWidget: Icon(Icons.chevron_right, color: W.muted),
                    onTap: () async {
                      await Navigator.push(context, MaterialPageRoute(builder: (_) => OpsShipmentScreen(id: s.id)));
                      setState(() => _v++);
                    },
                  ),
              ]),
            ]),
          );
        },
      )),
    ]);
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
