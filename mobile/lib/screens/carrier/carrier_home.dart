import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../common/account_tab.dart';
import '../notifications_screen.dart';

/// Carrier company admin: job offers and assignment, fleet, drivers, documents and payouts.
class CarrierHome extends StatelessWidget {
  const CarrierHome({super.key});
  @override
  Widget build(BuildContext context) => RoleShell(tabs: [
        (Icons.today_outlined, Icons.today, 'Today', (k) => _Today(key: k)),
        (Icons.work_outline, Icons.work, 'Jobs', (k) => _Jobs(key: k)),
        (Icons.airport_shuttle_outlined, Icons.airport_shuttle, 'Fleet', (k) => _Fleet(key: k)),
        (Icons.description_outlined, Icons.description, 'Documents', (k) => _Documents(key: k)),
        (Icons.person_outline, Icons.person, 'Account', (k) => AccountTab(key: k, roleLabel: 'Carrier admin')),
      ]);
}

const docLabels = {
  'CR': 'Commercial registration', 'NAQL_CARD': 'Naql operating card', 'INSURANCE': 'Insurance', 'VEHICLE_REG': 'Vehicle registration',
  'OPERATING_CARD': 'Vehicle operating card', 'DRIVER_LICENSE': 'Driver licence', 'ID': 'ID',
};

class _Today extends StatelessWidget {
  const _Today({super.key});
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<(Map<String, dynamic>, List<dynamic>)>(
      load: () async => (await api.map('/carrier/overview'), await api.list('/carrier/payouts')),
      builder: (context, d, reload) {
        final (o, payouts) = d;
        final co = Map<String, dynamic>.from(o['company'] ?? {});
        final lic = parseDate(co['licenseExpiry']);
        final licDays = lic?.difference(DateTime.now()).inDays;
        final offers = o['offers'] as int? ?? 0;
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            CalmHeader(overline: dateTitle(), title: co['name'] ?? t('Today'), actions: [
              HeaderIcon(Icons.notifications_none_rounded, onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const NotificationsScreen()))),
            ]),
            if (offers > 0)
              FocusBlock(
                lead: t('Needs you now'),
                rows: [Row2(icon: Icons.assignment_ind_outlined, iconColor: W.navy, title: lx('$offers job${offers == 1 ? '' : 's'} waiting for a driver', '$offers مهام بانتظار سائق', '$offers جابز ڈرائیور کی منتظر'),
                    sentence: t('Assign a driver and a matching truck, or let your drivers accept in the app.'))],
              )
            else
              QuietLine(t('No offers waiting')),
            SectionTitle(t('This month')),
            statGrid([
              Stat(t('On the road'), '${o['active'] ?? 0}'),
              Stat(t('Delivered jobs'), '${o['delivered'] ?? 0}'),
              Stat(t('Pending payout'), omr(num0(o['pendingPayout'])), note: t('within 7 days of POD')),
              Stat(t('Documents'), '${o['documentsMissing'] ?? 0}', note: (o['documentsExpiring'] ?? 0) > 0 ? (lx('${o['documentsExpiring']} expiring soon', '${o['documentsExpiring']} تنتهي قريباً', '${o['documentsExpiring']} جلد ختم ہو رہی ہیں')) : t('to review')),
            ]),
            SectionTitle(t('Licence')),
            Group(children: [
              Row2(icon: Icons.verified_outlined, iconColor: licDays != null && licDays < 0 ? const Color(0xFFB3261E) : W.navy,
                  title: co['licenseNo'] ?? t('Licence number missing'),
                  sentence: lic == null ? t('Ask Rahelah operations to record your licence expiry.') : (licDays! < 0
                      ? (lx('Expired on ${DateFormat('d MMM y').format(lic)}', 'انتهى الترخيص في ${DateFormat('d MMM y').format(lic)}', 'لائسنس ${DateFormat('d MMM y').format(lic)} کو ختم ہو گیا'))
                      : (lx('Valid until ${DateFormat('d MMM y').format(lic)}', 'ساري حتى ${DateFormat('d MMM y').format(lic)}', '${DateFormat('d MMM y').format(lic)} تک کارآمد')))),
              if (co['contractEnd'] != null)
                Row2(icon: Icons.handshake_outlined, title: co['contractNo'] ?? t('Contract'),
                    sentence: lx('Contract with Rahelah until ${DateFormat('d MMM y').format(parseDate(co['contractEnd'])!)}', 'العقد مع راحلة حتى ${DateFormat('d MMM y').format(parseDate(co['contractEnd'])!)}', 'راحلہ کے ساتھ معاہدہ ${DateFormat('d MMM y').format(parseDate(co['contractEnd'])!)} تک')),
            ]),
            if (payouts.isNotEmpty) ...[
              SectionTitle(t('Payouts')),
              Group(children: [
                for (final p in payouts.take(8))
                  Row2(icon: p['status'] == 'PAID' ? Icons.check_circle_outline : Icons.schedule, iconColor: p['status'] == 'PAID' ? calmGreen : W.muted,
                      title: omr(num0(p['amount'])),
                      sentence: '${p['shipment']?['ref'] ?? ''} · ${p['shipment']?['pickupCity'] ?? ''} → ${p['shipment']?['dropCity'] ?? ''}',
                      trailing: p['status'] == 'PAID' ? t('Paid') : DateFormat('d MMM').format(parseDate(p['scheduledOn']) ?? DateTime.now())),
              ]),
            ],
          ]),
        );
      },
    );
  }
}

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
      CalmHeader(overline: t('Booked loads for your company'), title: t('Jobs')),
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
                        ? '${s.truckLabel} · ${t(s.cargoLabel)} ${s.weightT.toStringAsFixed(1)} t · ${dayTime(s.pickupAt)}'
                        : '${t(s.statusLabel)}${s.driverName != null ? ' · ${s.driverName}' : ''}${s.plate != null ? ' · ${s.plate}' : ''}',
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
  const _Documents({super.key});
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
              final f = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 2000, imageQuality: 80);
              if (f != null) set(() => file = f);
            }),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: file == null ? null : () => Navigator.pop(c, true), child: Text(t('Submit for review'))),
        ]),
      )),
    );
    if (ok != true || file == null || !mounted) return;
    try {
      final url = await api.upload(await file!.readAsBytes(), file!.name, 'image/jpeg');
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
