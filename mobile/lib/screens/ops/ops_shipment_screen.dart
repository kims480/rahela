import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/route_map.dart';
import '../../widgets/transport_doc.dart';
import '../common/account_tab.dart';

/// One shipment for the dispatcher: quote, assign, extra charges, transport document, cancel.
class OpsShipmentScreen extends StatefulWidget {
  final String id;
  const OpsShipmentScreen({super.key, required this.id});
  @override
  State<OpsShipmentScreen> createState() => _OpsShipmentScreenState();
}

class _OpsShipmentScreenState extends State<OpsShipmentScreen> {
  int _v = 0;
  bool _busy = false;

  Future<void> _run(Future<dynamic> Function() f, String done) async {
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
    return Scaffold(
      appBar: AppBar(backgroundColor: W.bg, surfaceTintColor: W.bg),
      body: Loader<Shipment>(
        key: ValueKey(_v),
        load: () async => Shipment(await api.get('/ops/shipments/${widget.id}')),
        builder: (context, s, reload) {
          final q = s.acceptedQuote;
          final canQuote = s.status == 'REQUESTED' || s.status == 'QUOTED';
          final canAssign = s.status == 'BOOKED';
          final open = !['DELIVERED', 'CANCELLED'].contains(s.status);
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 32), children: [
              CalmHeader(overline: '${s.ref} · ${t(s.statusLabel)}', title: s.route),
              RouteMapView(s, height: 190),
              const SizedBox(height: 12),
              if (canQuote || canAssign)
                FocusBlock(
                  lead: t(canQuote ? (s.status == 'QUOTED' ? 'Quote sent · waiting for the shipper' : 'Needs a quote') : 'Booked · needs a driver'),
                  rows: [Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: '${s.truckLabel} · ${t(s.cargoLabel)} ${s.weightT.toStringAsFixed(1)} t',
                      sentence: '${t('Pickup')} ${dayTime(s.pickupAt)}${s.distanceKm != null ? ' · ${s.distanceKm} km' : ''}')],
                  primary: t(canQuote ? (s.status == 'QUOTED' ? 'Send a new quote' : 'Build quote') : 'Assign driver'),
                  onPrimary: _busy ? null : () => canQuote ? _quote(s) : _assign(s),
                ),
              SectionTitle(t('Shipment')),
              Group(children: [
                Row2(icon: Icons.apartment_outlined, title: s.shipperName ?? '—', sentence: '${s.contactName ?? ''}${s.raw['contactPhone'] != null ? ' · ${s.raw['contactPhone']}' : ''}'),
                Row2(icon: Icons.radio_button_checked, iconColor: W.navy, title: s.pickupCity, sentence: s.pickupAddress),
                Row2(icon: Icons.location_on, iconColor: W.amber, title: s.dropCity, sentence: s.dropAddress),
                if (s.carrierName != null)
                  Row2(icon: Icons.local_shipping_outlined, title: s.carrierName!, sentence: [s.driverName, s.plate, if (s.driverPhone != null) s.driverPhone].whereType<String>().join(' · ')),
                if (q != null)
                  Row2(icon: Icons.payments_outlined, title: omr(q.total),
                      sentence: lx('Carrier ${omr(q.carrierCost)} · margin ${omr(q.price - q.carrierCost)}', 'تكلفة الناقل ${omr(q.carrierCost)} · الهامش ${omr(q.price - q.carrierCost)}', 'کیریئر ${omr(q.carrierCost)} · مارجن ${omr(q.price - q.carrierCost)}')),
              ]),
              SectionTitle(t('Transport document')),
              TransportDocSection(key: ValueKey('doc$_v'), shipmentId: s.id, canEdit: true),
              if (open && s.carrierName != null) Align(alignment: AlignmentDirectional.centerStart,
                  child: TextButton.icon(onPressed: _busy ? null : () => _charge(s), icon: const Icon(Icons.add), label: Text(t('Add extra charge')))),
              SectionTitle(t('Progress')),
              Group(padding: const EdgeInsets.fromLTRB(18, 8, 18, 8), children: [
                CalmSteps([
                  for (final e in s.events) (t(statusLabels[e.status] ?? e.status), whenLabel(e.at), 2),
                ]),
              ]),
              if (open) ...[
                const SizedBox(height: 20),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFB3261E), minimumSize: const Size.fromHeight(48)),
                  icon: const Icon(Icons.cancel_outlined), label: Text(t('Cancel shipment')),
                  onPressed: _busy ? null : () async {
                    if (!await confirm(context, t('Cancel this shipment?'), lx('The shipper and carrier are told.', 'سيتم إبلاغ الشاحن والناقل.', 'شپر اور کیریئر کو اطلاع دی جاتی ہے۔'), t('Cancel shipment'))) return;
                    _run(() => api.post('/ops/shipments/${s.id}/cancel', {'ref': 'Cancelled by dispatcher'}), t('Cancelled'));
                  }),
              ],
            ]),
          );
        },
      ),
    );
  }

  Future<void> _quote(Shipment s) async {
    final api = context.read<Session>().api;
    final carriers = (await api.list('/ops/carriers?status=APPROVED'))
        .where((c) => ((c['vehicles'] as List?) ?? []).any((v) => v['truckType'] == s.truckType && v['active'] == true)).toList();
    if (!mounted) return;
    String? carrierId = carriers.isEmpty ? null : carriers.first['id'];
    final cost = TextEditingController(), rate = TextEditingController(text: '12');
    final from = (s.pickupAt ?? DateTime.now().add(const Duration(days: 1)));
    int window = 2;
    Map<String, dynamic>? preview;
    final ok = await showModalBottomSheet<bool>(
      context: context, isScrollControlled: true, showDragHandle: true, backgroundColor: W.bg,
      builder: (c) => StatefulBuilder(builder: (c, set) {
        Future<void> price() async {
          final cc = double.tryParse(cost.text), r = double.tryParse(rate.text);
          if (cc == null || r == null) { set(() => preview = null); return; }
          try { final p = await api.map('/ops/pricing?carrierCost=$cc&takeRate=${r / 100}'); set(() => preview = p); } catch (_) {}
        }
        return Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(t('Build quote'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
            Text('${s.ref} · ${s.route} · ${s.truckLabel}', style: TextStyle(color: W.muted)),
            const SizedBox(height: 12),
            if (carriers.isEmpty) Text(lx('No approved carrier has an active ${s.truckLabel}.', 'لا يوجد ناقل معتمد لديه ${s.truckLabel} نشطة.', 'کسی منظور شدہ کیریئر کے پاس فعال ${s.truckLabel} نہیں۔'), style: TextStyle(color: W.muted)),
            DropdownButtonFormField<String>(initialValue: carrierId, decoration: InputDecoration(labelText: t('Carrier')),
                items: [for (final x in carriers) DropdownMenuItem(value: x['id'] as String, child: Text('${x['name']}${x['rating'] != null ? ' · ★ ${x['rating']}' : ''}'))],
                onChanged: (v) => set(() => carrierId = v)),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: TextField(controller: cost, keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(labelText: t('Carrier cost (OMR)')), onChanged: (_) => price())),
              const SizedBox(width: 10),
              SizedBox(width: 110, child: TextField(controller: rate, keyboardType: TextInputType.number,
                  decoration: InputDecoration(labelText: t('Take rate %')), onChanged: (_) => price())),
            ]),
            const SizedBox(height: 10),
            SegmentedButton<int>(segments: [for (final h in [1, 2, 4]) ButtonSegment(value: h, label: Text(lx('$h h window', 'نافذة $h س', '$h گھنٹے کا وقت')))],
                selected: {window}, onSelectionChanged: (v) => set(() => window = v.first)),
            const SizedBox(height: 12),
            if (preview != null) Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(16)),
              child: Column(children: [
                _line(t('Price'), omr(num0(preview!['price']))),
                _line(t('VAT 5%'), omr(num0(preview!['vat']))),
                _line(t('Total for the shipper'), omr(num0(preview!['total'])), bold: true),
              ]),
            ),
            const SizedBox(height: 14),
            FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                onPressed: carrierId == null || double.tryParse(cost.text) == null ? null : () => Navigator.pop(c, true), child: Text(t('Send quote'))),
          ]),
        );
      }),
    );
    if (ok != true || !mounted) return;
    _run(() => api.post('/ops/shipments/${s.id}/quote', {
          'carrierId': carrierId, 'carrierCost': double.parse(cost.text), 'takeRate': (double.tryParse(rate.text) ?? 12) / 100,
          'arrivalFrom': from.toUtc().toIso8601String(), 'arrivalTo': from.add(Duration(hours: window)).toUtc().toIso8601String(),
        }), t('Quote sent to the shipper.'));
  }

  Widget _line(String a, String b, {bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(children: [
          Expanded(child: Text(a, style: TextStyle(color: bold ? W.ink : W.muted, fontWeight: bold ? FontWeight.w700 : FontWeight.w400))),
          Text(b, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w500)),
        ]),
      );

  Future<void> _assign(Shipment s) async {
    final api = context.read<Session>().api;
    final carriers = await api.list('/ops/carriers');
    final co = carriers.firstWhere((c) => c['id'] == s.raw['carrierId'], orElse: () => null);
    if (co == null || !mounted) return;
    final drivers = (co['users'] as List? ?? []);
    final vehicles = (co['vehicles'] as List? ?? []).where((v) => v['truckType'] == s.truckType && v['active'] == true).toList();
    String? driverId = drivers.isEmpty ? null : drivers.first['id'];
    String? vehicleId = vehicles.isEmpty ? null : vehicles.first['id'];
    final ok = await showModalBottomSheet<bool>(
      context: context, showDragHandle: true, backgroundColor: W.bg,
      builder: (c) => StatefulBuilder(builder: (c, set) => SafeArea(child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('${co['name']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(initialValue: driverId, decoration: InputDecoration(labelText: t('Driver')),
              items: [for (final d in drivers) DropdownMenuItem(value: d['id'] as String, child: Text('${d['name']}'))], onChanged: (v) => set(() => driverId = v)),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(initialValue: vehicleId, decoration: InputDecoration(labelText: t('Truck')),
              items: [for (final v in vehicles) DropdownMenuItem(value: v['id'] as String, child: Text('${v['plate']}'))], onChanged: (v) => set(() => vehicleId = v)),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              onPressed: driverId == null || vehicleId == null ? null : () => Navigator.pop(c, true), child: Text(t('Assign driver'))),
        ]),
      ))),
    );
    if (ok != true || !mounted) return;
    _run(() => api.post('/ops/shipments/${s.id}/assign', {'driverId': driverId, 'vehicleId': vehicleId}), t('Driver assigned.'));
  }

  Future<void> _charge(Shipment s) async {
    final label = TextEditingController(text: lx('Waiting time', 'وقت انتظار', 'انتظار کا وقت')), amount = TextEditingController();
    final ok = await showModalBottomSheet<bool>(
      context: context, isScrollControlled: true, showDragHandle: true, backgroundColor: W.bg,
      builder: (c) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(t('Add extra charge'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          Text(t('Shown as an additional expense on the transport document.'), style: TextStyle(color: W.muted)),
          const SizedBox(height: 12),
          TextField(controller: label, decoration: InputDecoration(labelText: t('What for'))),
          const SizedBox(height: 10),
          TextField(controller: amount, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: InputDecoration(labelText: t('Amount (OMR)'))),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.pop(c, true), child: Text(t('Add'))),
        ]),
      ),
    );
    if (ok != true || double.tryParse(amount.text) == null || !mounted) return;
    _run(() => context.read<Session>().api.post('/ops/shipments/${s.id}/charges', {'label': label.text.trim(), 'amount': double.parse(amount.text)}), t('Charge added.'));
  }
}

String dmy(DateTime? d) => d == null ? '—' : DateFormat('d MMM y').format(d);
