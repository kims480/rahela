import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart' hide TextDirection;
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
import '../../widgets/photo_picker.dart';
import '../common/account_tab.dart';
import '../notifications_screen.dart';

/// Carrier company admin: job offers and assignment, fleet, drivers, documents and payouts.
class CarrierHome extends StatelessWidget {
  const CarrierHome({super.key});
  @override
  Widget build(BuildContext context) => RoleShell(
        onCenter: (c) => showActionSheet(c, t('Quick actions'), [
          QuickAction(Icons.assignment_ind_outlined, t('Assign a driver to a job'), () => ShellScope.goTo(c, 1)),
          QuickAction(Icons.local_shipping_outlined, t('Add a truck or driver'), () => ShellScope.goTo(c, 2)),
          QuickAction(Icons.upload_file_outlined, t('Upload a document'), () => _openDocuments(c)),
        ]),
        centerLabel: t('Quick actions'),
        tabs: [
          (Icons.home_outlined, Icons.home_rounded, 'Home', (k) => _Today(key: k)),
          (Icons.work_outline, Icons.work, 'Jobs', (k) => _Jobs(key: k)),
          (Icons.local_shipping_outlined, Icons.local_shipping, 'Fleet', (k) => _Fleet(key: k)),
          (Icons.person_outline, Icons.person, 'Account', (k) => AccountTab(key: k, roleLabel: 'Carrier admin')),
        ],
      );
}

void _openDocuments(BuildContext context) => Navigator.push(context, MaterialPageRoute(
    builder: (_) => Scaffold(appBar: AppBar(title: Text(t('Documents'))), body: const _Documents())));

class _TodayData {
  final Map<String, dynamic> o;
  final List<dynamic> payouts, vehicles, drivers, docs, active;
  _TodayData(this.o, this.payouts, this.vehicles, this.drivers, this.docs, this.active);
}

const docLabels = {
  'CR': 'Commercial registration', 'NAQL_CARD': 'Naql operating card', 'INSURANCE': 'Insurance', 'VEHICLE_REG': 'Vehicle registration',
  'OPERATING_CARD': 'Vehicle operating card', 'DRIVER_LICENSE': 'Driver licence', 'ID': 'ID',
};

class _Today extends StatelessWidget {
  const _Today({super.key});

  Future<_TodayData> _load(BuildContext context) async {
    final api = context.read<Session>().api;
    return _TodayData(await api.map('/carrier/overview'), await api.list('/carrier/payouts'), await api.list('/carrier/vehicles'),
        await api.list('/carrier/drivers'), await api.list('/carrier/documents'), await api.list('/carrier/jobs?view=active'));
  }

  @override
  Widget build(BuildContext context) {
    final session = context.read<Session>();
    return Loader<_TodayData>(
      load: () => _load(context),
      builder: (context, d, reload) {
        final o = d.o;
        final co = Map<String, dynamic>.from(o['company'] ?? {});
        final offers = o['offers'] as int? ?? 0;
        final active = d.active.map((j) => Shipment(Map<String, dynamic>.from(j))).toList();
        final busyPlates = active.map((s) => s.plate).whereType<String>().toSet();
        final busyDrivers = active.map((s) => s.driverName).whereType<String>().toSet();
        final now = DateTime.now();
        final expiring = d.docs.where((x) => x['expiresAt'] != null && parseDate(x['expiresAt'])!.difference(now).inDays < 45).toList()
          ..sort((a, b) => '${a['expiresAt']}'.compareTo('${b['expiresAt']}'));
        final approved = d.docs.where((x) => x['status'] == 'APPROVED').length;
        final compliance = d.docs.isEmpty ? 0 : (approved / d.docs.length * 100).round();
        final activeDrivers = d.drivers.where((x) => x['active'] == true).toList();
        final onRoad = activeDrivers.where((x) => busyDrivers.contains(x['name'])).length;
        final scheduled = d.payouts.where((p) => p['status'] == 'SCHEDULED').toList();
        final lic = parseDate(co['licenseExpiry']);
        bool has(String kind) => d.docs.any((x) => x['kind'] == kind && x['status'] == 'APPROVED');
        void go(int i) => ShellScope.goTo(context, i);
        return DashPage(
          onRefresh: reload,
          hero: DashHero(
            name: session.name,
            role: co['name'] ?? t('Carrier'),
            roleIcon: Icons.local_shipping_outlined,
            demo: session.isDemo,
            bell: const NotificationBell(),
            kpis: [
              Kpi(Icons.local_shipping_outlined, '${d.vehicles.length}', t('Trucks in fleet'), onTap: () => go(2)),
              Kpi(Icons.badge_outlined, '${activeDrivers.length}', t('Active drivers'), onTap: () => go(2)),
              Kpi(Icons.event_busy_outlined, '${expiring.length}', t('Documents expiring'), accent: expiring.isNotEmpty, onTap: () => _openDocuments(context)),
              Kpi(Icons.assignment_ind_outlined, '$offers', t('Jobs to assign'), onTap: () => go(1)),
            ],
          ),
          children: [
            AttentionStrip([
              Alert(Icons.assignment_ind_outlined, offers, t('Jobs to assign'), const Color(0xFFC08A2E), () => go(1)),
              Alert(Icons.event_busy_outlined, expiring.length, t('Expiring docs'), const Color(0xFFD93B2B), () => _openDocuments(context)),
              Alert(Icons.local_parking_rounded, d.vehicles.where((v) => !busyPlates.contains(v['plate'])).length, t('Idle trucks'), const Color(0xFF2F6FB0), () => go(2)),
            ]),
            const SizedBox(height: 10),
            QuickActions([
              QuickAction(Icons.assignment_ind_outlined, t('Assign jobs'), () => go(1), primary: true, badge: offers),
              QuickAction(Icons.local_shipping_outlined, t('Fleet'), () => go(2)),
              QuickAction(Icons.verified_user_outlined, t('Compliance'), () => _openDocuments(context)),
              QuickAction(Icons.payments_outlined, t('Payouts'), () => _openPayouts(context, d.payouts)),
            ]),
            const SizedBox(height: 10),
            // Compliance at a glance.
            Container(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
              decoration: dashCard(),
              child: Row(children: [
                SizedBox(width: 92, height: 92, child: Stack(alignment: Alignment.center, children: [
                  SizedBox(width: 86, height: 86, child: CircularProgressIndicator(value: compliance / 100, strokeWidth: 9, backgroundColor: W.line, color: W.navy, strokeCap: StrokeCap.round)),
                  Column(mainAxisSize: MainAxisSize.min, children: [
                    Text('$compliance%', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: W.ink)),
                    Text(t('Compliant'), style: TextStyle(fontSize: 10.5, color: W.muted)),
                  ]),
                ])),
                const SizedBox(width: 16),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Icon(Icons.gavel_rounded, size: 18, color: W.navy),
                    const SizedBox(width: 6),
                    Expanded(child: Text(t('MTCIT compliance'), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: W.ink))),
                  ]),
                  const SizedBox(height: 8),
                  for (final (k, label) in [('NAQL_CARD', 'Naql operating card'), ('CR', 'Commercial registration'), ('OPERATING_CARD', 'Vehicle operating card'), ('DRIVER_LICENSE', 'Driver licence')])
                    Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(children: [
                      Icon(has(k) ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded, size: 17, color: has(k) ? calmGreen : W.muted),
                      const SizedBox(width: 7),
                      Expanded(child: Text(t(label), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, color: W.ink))),
                    ])),
                  if (lic != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(
                      lx('Licence ${co['licenseNo'] ?? ''} valid until ${DateFormat('d MMM y').format(lic)}', 'الترخيص ${co['licenseNo'] ?? ''} ساري حتى ${DateFormat('d MMM y').format(lic)}', 'لائسنس ${co['licenseNo'] ?? ''} ${DateFormat('d MMM y').format(lic)} تک'),
                      style: TextStyle(fontSize: 11.5, color: W.muted))),
                ])),
              ]),
            ),
            if (expiring.isNotEmpty) ...[
              const SizedBox(height: 10),
              ListCard(
                title: t('Documents expiring soon'),
                icon: Icons.event_note_outlined,
                iconColor: const Color(0xFFC08A2E),
                onAll: () => _openDocuments(context),
                children: [
                  for (final x in expiring.take(3))
                    _ExpiryRow(x, onTap: () => _openDocuments(context)),
                ],
              ),
            ],
            DashSection(t('Fleet status'), onAll: () => go(2)),
            SizedBox(
              height: 128,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: d.vehicles.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (_, i) {
                  final v = d.vehicles[i];
                  final (label, color) = v['active'] != true ? (t('Inactive'), const Color(0xFFD93B2B))
                      : busyPlates.contains(v['plate']) ? (t('On a job'), const Color(0xFFC08A2E)) : (t('Available'), calmGreen);
                  return Container(
                    width: 132,
                    padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                    decoration: dashCard(radius: 16),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Container(width: 36, height: 36, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(10)),
                            child: Icon(v['truckType'] == 'PICKUP' ? Icons.airport_shuttle_rounded : v['truckType'] == 'CAR_CARRIER' ? Icons.emoji_transportation_rounded : Icons.local_shipping_rounded, color: W.navy, size: 21)),
                        const Spacer(),
                        Container(width: 10, height: 10, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
                      ]),
                      const Spacer(),
                      Text('${v['plate']}', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: W.ink)),
                      Text('${t(truckLabels[v['truckType']] ?? '${v['truckType']}')} · ${num0(v['capacityT']).toStringAsFixed(num0(v['capacityT']) % 1 == 0 ? 0 : 1)} t',
                          maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: W.muted)),
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(color: color.withValues(alpha: W.dark ? .25 : .12), borderRadius: BorderRadius.circular(99)),
                        child: Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color)),
                      ),
                    ]),
                  );
                },
              ),
            ),
            const SizedBox(height: 10),
            DonutCard(
              title: t('Drivers right now'),
              icon: Icons.groups_2_outlined,
              center: '${d.drivers.length}',
              centerLabel: t('drivers'),
              parts: [
                (t('On the road'), onRoad, calmGreen),
                (t('Ready for a job'), activeDrivers.length - onRoad, const Color(0xFFE0A030)),
                (t('Not available'), d.drivers.length - activeDrivers.length, W.muted),
              ],
            ),
            const SizedBox(height: 10),
            MonthCard(title: t('This month'), stats: [
              MonthStat(t('On the road'), '${o['active'] ?? 0}'),
              MonthStat(t('Delivered jobs'), '${o['delivered'] ?? 0}'),
              MonthStat(t('Pending payout'), omr(num0(o['pendingPayout']))),
              MonthStat(t('Next payout'), scheduled.isEmpty ? '—' : DateFormat('d MMM').format(parseDate(scheduled.last['scheduledOn']) ?? now)),
            ]),
          ],
        );
      },
    );
  }
}

class _ExpiryRow extends StatelessWidget {
  final dynamic x;
  final VoidCallback onTap;
  const _ExpiryRow(this.x, {required this.onTap});
  @override
  Widget build(BuildContext context) {
    final days = parseDate(x['expiresAt'])!.difference(DateTime.now()).inDays;
    final color = days < 7 ? const Color(0xFFD93B2B) : const Color(0xFFC08A2E);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(children: [
          Container(width: 36, height: 36, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(10)),
              child: Icon(x['userId'] != null ? Icons.badge_outlined : x['vehicleId'] != null ? Icons.local_shipping_outlined : Icons.apartment_rounded, size: 19, color: W.navy)),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(t(docLabels[x['kind']] ?? '${x['kind']}'), style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: W.ink)),
            Text('${x['vehicle']?['plate'] ?? x['user']?['name'] ?? t('Company')}', style: TextStyle(fontSize: 12.5, color: W.muted)),
          ])),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(color: color.withValues(alpha: W.dark ? .25 : .12), borderRadius: BorderRadius.circular(99)),
            child: Text(days < 0 ? t('Expired') : lx('in $days days', 'بعد $days أيام', '$days دن میں'), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: color)),
          ),
        ]),
      ),
    );
  }
}

void _openPayouts(BuildContext context, List<dynamic> payouts) => Navigator.push(context, MaterialPageRoute(builder: (_) => Scaffold(
      appBar: AppBar(title: Text(t('Payouts'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (payouts.isEmpty) QuietLine(t('No payouts yet')),
        Group(children: [
          for (final p in payouts)
            Row2(icon: p['status'] == 'PAID' ? Icons.check_circle_outline : Icons.schedule, iconColor: p['status'] == 'PAID' ? calmGreen : W.navy,
                title: omr(num0(p['amount'])),
                sentence: '${p['shipment']?['ref'] ?? ''} · ${p['shipment']?['pickupCity'] ?? ''} → ${p['shipment']?['dropCity'] ?? ''}',
                trailing: p['status'] == 'PAID' ? t('Paid') : DateFormat('d MMM').format(parseDate(p['scheduledOn']) ?? DateTime.now())),
        ]),
      ]),
    )));

class _Jobs extends StatefulWidget {
  const _Jobs({super.key});
  @override
  State<_Jobs> createState() => _JobsState();
}

class _JobsState extends State<_Jobs> {
  String _view = 'offers';
  int _v = 0;
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Column(children: [
      CalmHeader(overline: t('Booked loads for your company'), title: t('Jobs'), inset: true),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
        child: SegmentedButton<String>(
          segments: [
            ButtonSegment(value: 'offers', label: Text(t('Offers'))),
            ButtonSegment(value: 'active', label: Text(t('Active'))),
            ButtonSegment(value: 'done', label: Text(t('History'))),
          ],
          selected: {_view},
          onSelectionChanged: (v) => setState(() => _view = v.first),
        ),
      ),
      Expanded(child: Loader<List<dynamic>>(
        key: ValueKey('$_view$_v'),
        load: () => api.list('/carrier/jobs?view=$_view'),
        builder: (context, rows, reload) {
          final list = rows.map((j) => Shipment(Map<String, dynamic>.from(j))).toList();
          if (list.isEmpty) return Center(child: Text(t('Nothing here.'), style: TextStyle(color: W.muted)));
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
              Group(children: [
                for (final s in list)
                  Row2(
                    icon: _view == 'offers' ? Icons.assignment_ind_outlined : _view == 'done' ? Icons.check_circle_outline : Icons.local_shipping_outlined,
                    iconColor: _view == 'offers' ? W.navy : W.muted,
                    title: '${s.ref} · ${s.route}',
                    sentence: _view == 'offers'
                        ? '${s.truckLabel} · ${t(s.cargoLabel)} ${tons(s.weightT)} · ${dayTime(s.pickupAt)}'
                        : '${t(s.statusLabel)}${s.driverName != null ? ' · ${s.driverName}' : ''}${s.plate != null ? ' · ${plateOf(s.plate!)}' : ''}',
                    trailing: s.acceptedQuote != null ? omr(s.acceptedQuote!.carrierCost) : null,
                    onTap: _view == 'offers' ? () => _assign(s) : null,
                  ),
              ]),
            ]),
          );
        },
      )),
    ]);
  }

  Future<void> _assign(Shipment s) async {
    final api = context.read<Session>().api;
    final drivers = (await api.list('/carrier/drivers')).where((d) => d['active'] == true).toList();
    final vehicles = (await api.list('/carrier/vehicles')).where((v) => v['active'] == true && v['truckType'] == s.truckType).toList();
    if (!mounted) return;
    String? driverId = drivers.isEmpty ? null : drivers.first['id'];
    String? vehicleId = vehicles.isEmpty ? null : vehicles.first['id'];
    final ok = await showModalBottomSheet<bool>(
      context: context, showDragHandle: true, backgroundColor: W.bg, isScrollControlled: true,
      builder: (c) => StatefulBuilder(builder: (c, set) => SafeArea(child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${s.ref} · ${s.route}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          Text('${s.truckLabel} · ${dayTime(s.pickupAt)}', style: TextStyle(color: W.muted)),
          const SizedBox(height: 14),
          if (vehicles.isEmpty) Text(lx('No active ${s.truckLabel} in your fleet.', 'لا توجد ${s.truckLabel} نشطة في أسطولك.', 'آپ کے فلیٹ میں کوئی فعال ${s.truckLabel} نہیں۔'), style: TextStyle(color: W.muted)),
          DropdownButtonFormField<String>(
            initialValue: driverId, decoration: InputDecoration(labelText: t('Driver')),
            items: [for (final d in drivers) DropdownMenuItem(value: d['id'] as String, child: Text('${d['name']}'))],
            onChanged: (v) => set(() => driverId = v)),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            initialValue: vehicleId, decoration: InputDecoration(labelText: t('Truck')),
            items: [for (final v in vehicles) DropdownMenuItem(value: v['id'] as String, child: Text('${v['plate']}'))],
            onChanged: (v) => set(() => vehicleId = v)),
          const SizedBox(height: 16),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: driverId == null || vehicleId == null ? null : () => Navigator.pop(c, true),
            child: Text(t('Assign driver'))),
        ]),
      ))),
    );
    if (ok != true || !mounted) return;
    try {
      await api.post('/carrier/jobs/${s.id}/assign', {'driverId': driverId, 'vehicleId': vehicleId});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('Driver assigned.'))));
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}

class _Fleet extends StatefulWidget {
  const _Fleet({super.key});
  @override
  State<_Fleet> createState() => _FleetState();
}

class _FleetState extends State<_Fleet> {
  int _v = 0;
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<(List<dynamic>, List<dynamic>)>(
      key: ValueKey(_v),
      load: () async => (await api.list('/carrier/vehicles'), await api.list('/carrier/drivers')),
      builder: (context, d, reload) {
        final (vehicles, drivers) = d;
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: lx('${vehicles.length} trucks · ${drivers.length} drivers', '${vehicles.length} شاحنة · ${drivers.length} سائق', '${vehicles.length} ٹرک · ${drivers.length} ڈرائیور'), title: t('Fleet')),
            SectionTitle(t('Trucks'), trailing: TextButton.icon(onPressed: _addTruck, icon: const Icon(Icons.add), label: Text(t('Add')))),
            Group(children: [
              for (final v in vehicles)
                Row2(
                  icon: Icons.local_shipping_outlined, iconColor: v['active'] == true ? W.navy : W.muted,
                  title: '${v['plate']}',
                  sentence: '${t(truckLabels[v['truckType']] ?? '${v['truckType']}')} · ${num0(v['capacityT']).toStringAsFixed(1)} t · ${_docState(v['documents'])}',
                  trailingWidget: Switch(value: v['active'] == true, onChanged: (on) => _toggle('/carrier/vehicles/${v['id']}', on, patch: true)),
                ),
              if (vehicles.isEmpty) Row2(icon: Icons.info_outline, title: t('No trucks yet'), sentence: t('Add your first truck.')),
            ]),
            SectionTitle(t('Drivers'), trailing: TextButton.icon(onPressed: _addDriver, icon: const Icon(Icons.add), label: Text(t('Add')))),
            Group(children: [
              for (final dr in drivers)
                Row2(
                  icon: Icons.badge_outlined, iconColor: dr['active'] == true ? W.navy : W.muted,
                  title: '${dr['name']}',
                  sentence: '${dr['phone']} · ${lx('${dr['_count']?['driverJobs'] ?? 0} jobs', '${dr['_count']?['driverJobs'] ?? 0} مهمة', '${dr['_count']?['driverJobs'] ?? 0} جابز')}',
                  trailingWidget: Switch(value: dr['active'] == true, onChanged: (on) => _toggle('/carrier/drivers/${dr['id']}/active', on)),
                ),
              if (drivers.isEmpty) Row2(icon: Icons.info_outline, title: t('No drivers yet'), sentence: t('Drivers sign in to the Rahelah app with their own number.')),
            ]),
          ]),
        );
      },
    );
  }

  String _docState(dynamic docs) {
    final list = (docs as List?) ?? [];
    if (list.isEmpty) return t('No documents');
    final pending = list.where((d) => d['status'] != 'APPROVED').length;
    return pending == 0 ? t('Documents approved') : (lx('$pending document${pending == 1 ? '' : 's'} to review', '$pending مستند قيد المراجعة', '$pending دستاویزات جائزے کے لیے'));
  }

  Future<void> _toggle(String path, bool on, {bool patch = false}) async {
    final api = context.read<Session>().api;
    try {
      patch ? await api.patch(path, {'active': on}) : await api.post(path, {'active': on});
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _addTruck() async {
    final plate = TextEditingController(), cap = TextEditingController(text: '7');
    String type = 'DYNA';
    final ok = await showModalBottomSheet<bool>(
      context: context, showDragHandle: true, isScrollControlled: true, backgroundColor: W.bg,
      builder: (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(t('Add a truck'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),
          TextField(controller: plate, decoration: InputDecoration(labelText: t('Plate number'))),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(initialValue: type, decoration: InputDecoration(labelText: t('Type')),
              items: [for (final e in truckLabels.entries) DropdownMenuItem(value: e.key, child: Text(t(e.value)))],
              onChanged: (v) => set(() { type = v!; cap.text = '${truckMaxT[type]}'; })),
          const SizedBox(height: 10),
          TextField(controller: cap, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: InputDecoration(labelText: t('Capacity (t)'))),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.pop(c, true), child: Text(t('Add truck'))),
        ]),
      )),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Session>().api.post('/carrier/vehicles', {'plate': plate.text.trim(), 'truckType': type, 'capacityT': double.tryParse(cap.text) ?? 1});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('Truck added. Upload its registration under Documents.'))));
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _addDriver() async {
    final name = TextEditingController(), phone = TextEditingController(text: '+968');
    final ok = await showModalBottomSheet<bool>(
      context: context, showDragHandle: true, isScrollControlled: true, backgroundColor: W.bg,
      builder: (c) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(t('Add a driver'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),
          TextField(controller: name, decoration: InputDecoration(labelText: t('Full name'))),
          const SizedBox(height: 10),
          TextField(controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: t('Mobile (+968)'))),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.pop(c, true), child: Text(t('Add driver'))),
        ]),
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Session>().api.post('/carrier/drivers', {'name': name.text.trim(), 'phone': phone.text.replaceAll(' ', '')});
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}

class _Documents extends StatefulWidget {
  const _Documents();
  @override
  State<_Documents> createState() => _DocumentsState();
}

class _DocumentsState extends State<_Documents> {
  int _v = 0;
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<(List<dynamic>, List<dynamic>)>(
      key: ValueKey(_v),
      load: () async => (await api.list('/carrier/documents'), await api.list('/carrier/vehicles')),
      builder: (context, d, reload) {
        final (docs, vehicles) = d;
        final soon = DateTime.now().add(const Duration(days: 45));
        // Vehicles without an operating card get a row so the carrier can add one (MD 114/2021).
        final missingCards = vehicles.where((v) => !docs.any((x) => x['kind'] == 'OPERATING_CARD' && x['vehicleId'] == v['id'])).toList();
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: t('Reviewed by Rahelah operations'), title: t('Documents')),
            Padding(padding: const EdgeInsets.fromLTRB(6, 0, 6, 10),
                child: Text(t('Keep licences, insurance and operating cards up to date to keep receiving jobs.'), style: TextStyle(color: W.muted, fontSize: 13.5))),
            Group(children: [
              for (final x in docs)
                Row2(
                  icon: x['status'] == 'APPROVED' ? Icons.check_circle_outline : x['status'] == 'REJECTED' ? Icons.error_outline : Icons.schedule,
                  iconColor: x['status'] == 'APPROVED' ? calmGreen : x['status'] == 'REJECTED' ? const Color(0xFFB3261E) : W.muted,
                  title: t(docLabels[x['kind']] ?? '${x['kind']}'),
                  sentence: [
                    x['vehicle']?['plate'] ?? x['user']?['name'] ?? t('Company'),
                    t(switch (x['status']) { 'APPROVED' => 'Approved', 'REJECTED' => 'Rejected · upload again', _ => 'Pending review' }),
                    if (x['expiresAt'] != null) '${parseDate(x['expiresAt'])!.isBefore(soon) ? '⚠ ' : ''}${t('expires')} ${DateFormat('d MMM y').format(parseDate(x['expiresAt'])!)}',
                  ].join(' · '),
                  onTap: () => _upload(x['kind'], vehicleId: x['vehicleId'], userId: x['userId'], number: x['number']),
                  trailingWidget: Icon(Icons.upload_file, color: W.navy),
                ),
              for (final v in missingCards)
                Row2(icon: Icons.add_card_outlined, iconColor: W.navy, title: t('Vehicle operating card'), sentence: '${v['plate']} · ${t('Not uploaded')}',
                    onTap: () => _upload('OPERATING_CARD', vehicleId: v['id']), trailingWidget: Icon(Icons.upload_file, color: W.navy)),
            ]),
          ]),
        );
      },
    );
  }

  Future<void> _upload(String kind, {String? vehicleId, String? userId, String? number}) async {
    final api = context.read<Session>().api;
    final no = TextEditingController(text: number ?? '');
    DateTime? exp;
    XFile? file;
    final ok = await showModalBottomSheet<bool>(
      context: context, showDragHandle: true, isScrollControlled: true, backgroundColor: W.bg,
      builder: (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(t(docLabels[kind] ?? kind), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),
          TextField(controller: no, decoration: InputDecoration(labelText: t('Document number'))),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            icon: const Icon(Icons.event_outlined),
            label: Text(exp == null ? t('Expiry date') : DateFormat('d MMM y').format(exp!)),
            onPressed: () async {
              final d = await showDatePicker(context: c, firstDate: DateTime.now(), lastDate: DateTime.now().add(const Duration(days: 3650)), initialDate: DateTime.now().add(const Duration(days: 365)));
              if (d != null) set(() => exp = d);
            }),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            icon: Icon(file == null ? Icons.photo_camera_outlined : Icons.check_circle, color: file == null ? null : calmGreen),
            label: Text(file == null ? t('Photograph the document') : t('Photo added')),
            onPressed: () async {
              final f = await pickPhoto(c, maxWidth: 2000, quality: 80);
              if (f != null) set(() => file = f);
            }),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: file == null ? null : () => Navigator.pop(c, true), child: Text(t('Submit for review'))),
        ]),
      )),
    );
    if (ok != true || file == null || !mounted) return;
    try {
      final bytes = await file!.readAsBytes();
      final url = await api.upload(bytes, file!.name, photoMime(bytes));
      await api.post('/carrier/documents', {
        'kind': kind, 'fileUrl': url,
        if (no.text.trim().isNotEmpty) 'number': no.text.trim(),
        if (exp != null) 'expiresAt': exp!.toUtc().toIso8601String(),
        'vehicleId': ?vehicleId, 'userId': ?userId,
      });
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('Sent for review.'))));
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}
