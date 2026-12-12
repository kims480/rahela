import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../i18n.dart';
import '../session.dart';
import '../theme.dart';
import 'calm.dart';
import 'common.dart';

/// Consignment details required on the Article 20 bis transport document.
class Consignment {
  final recipient = TextEditingController(), recipientPhone = TextEditingController(), description = TextEditingController();
  final packages = TextEditingController(), value = TextEditingController(), marks = TextEditingController();
  final unNumber = TextEditingController(), hazardClass = TextEditingController(), authority = TextEditingController();
  String unit = 'pallets', payer = 'SENDER';
  bool hazardous = false;
  DateTime? expected;

  void fill(Map<String, dynamic> s) {
    recipient.text = s['consigneeName'] ?? '';
    recipientPhone.text = s['consigneePhone'] ?? '';
    description.text = s['cargoDescription'] ?? '';
    packages.text = s['packages'] == null ? '' : '${s['packages']}';
    value.text = s['declaredValue'] == null ? '' : '${s['declaredValue']}';
    marks.text = s['cargoMarks'] ?? '';
    unit = s['packageType'] ?? unit;
    payer = s['payer'] ?? payer;
    hazardous = s['hazardous'] == true;
    unNumber.text = s['unNumber'] ?? '';
    hazardClass.text = s['hazardClass'] ?? '';
    authority.text = s['authorityNotes'] ?? '';
    expected = s['expectedDeliveryAt'] == null ? null : DateTime.tryParse('${s['expectedDeliveryAt']}')?.toLocal();
  }

  Map<String, dynamic> body() => {
        if (recipient.text.trim().isNotEmpty) 'consigneeName': recipient.text.trim(),
        if (recipientPhone.text.trim().isNotEmpty) 'consigneePhone': recipientPhone.text.replaceAll(' ', ''),
        if (description.text.trim().isNotEmpty) 'cargoDescription': description.text.trim(),
        if (int.tryParse(packages.text) != null) 'packages': int.parse(packages.text),
        'packageType': unit,
        if (double.tryParse(value.text) != null) 'declaredValue': double.parse(value.text),
        if (marks.text.trim().isNotEmpty) 'cargoMarks': marks.text.trim(),
        'payer': payer,
        'hazardous': hazardous,
        if (hazardous && unNumber.text.trim().isNotEmpty) 'unNumber': unNumber.text.trim(),
        if (hazardous && hazardClass.text.trim().isNotEmpty) 'hazardClass': hazardClass.text.trim(),
        if (authority.text.trim().isNotEmpty) 'authorityNotes': authority.text.trim(),
        if (expected != null) 'expectedDeliveryAt': expected!.toUtc().toIso8601String(),
      };
}

const packageUnits = ['pallets', 'bundles', 'bags', 'boxes', 'pieces', 'vehicles', 'containers', 'drums', 'loose'];
const _unitAr = {'pallets': 'طبليات', 'bundles': 'حزم', 'bags': 'أكياس', 'boxes': 'صناديق', 'pieces': 'قطع', 'vehicles': 'مركبات', 'containers': 'حاويات', 'drums': 'براميل', 'loose': 'سائبة'};
const _unitUr = {'pallets': 'پیلیٹس', 'bundles': 'بنڈلز', 'bags': 'تھیلے', 'boxes': 'ڈبے', 'pieces': 'عدد', 'vehicles': 'گاڑیاں', 'containers': 'کنٹینرز', 'drums': 'ڈرم', 'loose': 'کھلا سامان'};
String unitLabel(String u) => L.isAr ? (_unitAr[u] ?? u) : L.isUr ? (_unitUr[u] ?? u) : u;

/// The form, used on the request screen and to complete a draft document.
class ConsignmentFields extends StatefulWidget {
  final Consignment c;
  final bool required;
  const ConsignmentFields(this.c, {super.key, this.required = true});
  @override
  State<ConsignmentFields> createState() => _ConsignmentFieldsState();
}

class _ConsignmentFieldsState extends State<ConsignmentFields> {
  InputDecoration _d(String l) => InputDecoration(labelText: l, filled: true, fillColor: W.card);
  String? _need(String? v) => widget.required && (v ?? '').trim().isEmpty ? t('Required') : null;
  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextFormField(controller: c.recipient, decoration: _d('${t('Recipient name')} *'), validator: _need),
      const SizedBox(height: 10),
      TextFormField(controller: c.recipientPhone, keyboardType: TextInputType.phone, decoration: _d(t('Recipient phone'))),
      const SizedBox(height: 10),
      TextFormField(controller: c.description, decoration: _d('${t('What is the cargo? (general nature)')} *'), validator: _need),
      const SizedBox(height: 10),
      Row(children: [
        Expanded(child: TextFormField(controller: c.packages, keyboardType: TextInputType.number, decoration: _d('${t('Quantity')} *'),
            validator: (v) => widget.required && (int.tryParse(v ?? '') ?? 0) < 1 ? t('Required') : null)),
        const SizedBox(width: 10),
        Expanded(child: DropdownButtonFormField<String>(initialValue: c.unit, decoration: _d(t('Unit')),
            items: [for (final u in packageUnits) DropdownMenuItem(value: u, child: Text(unitLabel(u)))],
            onChanged: (v) => setState(() => c.unit = v!))),
      ]),
      const SizedBox(height: 10),
      TextFormField(controller: c.value, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: _d('${t('Declared value (OMR)')} *'),
          validator: (v) => widget.required && double.tryParse(v ?? '') == null ? t('Required') : null),
      const SizedBox(height: 10),
      TextFormField(controller: c.marks, decoration: _d(t('Identification marks'))),
      const SizedBox(height: 10),
      OutlinedButton.icon(
        icon: const Icon(Icons.event_available_outlined),
        label: Text(c.expected == null ? t('Expected delivery (optional)') : DateFormat('EEE d MMM · HH:mm').format(c.expected!)),
        onPressed: () async {
          final d = await showDatePicker(context: context, firstDate: DateTime.now(), lastDate: DateTime.now().add(const Duration(days: 90)), initialDate: DateTime.now().add(const Duration(days: 1)));
          if (d == null || !context.mounted) return;
          final tm = await showTimePicker(context: context, initialTime: const TimeOfDay(hour: 14, minute: 0));
          setState(() => c.expected = d.copyWith(hour: tm?.hour ?? 14, minute: tm?.minute ?? 0));
        }),
      const SizedBox(height: 12),
      Text(t('Transport charges paid by'), style: TextStyle(fontSize: 13, color: W.muted)),
      const SizedBox(height: 6),
      SegmentedButton<String>(
        segments: [ButtonSegment(value: 'SENDER', label: Text(t('Sender'))), ButtonSegment(value: 'RECIPIENT', label: Text(t('Recipient')))],
        selected: {c.payer}, onSelectionChanged: (v) => setState(() => c.payer = v.first)),
      const SizedBox(height: 8),
      SwitchListTile(contentPadding: EdgeInsets.zero, value: c.hazardous, onChanged: (v) => setState(() => c.hazardous = v),
          title: Text(t('This load contains hazardous goods')), subtitle: Text(t('Hazardous loads are handled by a dispatcher'), style: TextStyle(color: W.muted))),
      if (c.hazardous) Row(children: [
        Expanded(child: TextFormField(controller: c.unNumber, decoration: _d('${t('UN number')} *'), validator: (v) => (v ?? '').trim().isEmpty ? t('Required') : null)),
        const SizedBox(width: 10),
        Expanded(child: TextFormField(controller: c.hazardClass, decoration: _d('${t('Hazard class')} *'), validator: (v) => (v ?? '').trim().isEmpty ? t('Required') : null)),
      ]),
      const SizedBox(height: 10),
      TextFormField(controller: c.authority, maxLines: 2, minLines: 1, decoration: _d(t('Information for authorities (optional)'))),
    ]);
  }
}

/// Transport document summary for a shipment, for anyone involved in it.
class TransportDocSection extends StatefulWidget {
  final String shipmentId;
  final bool canEdit;
  const TransportDocSection({super.key, required this.shipmentId, this.canEdit = false});
  @override
  State<TransportDocSection> createState() => _TransportDocSectionState();
}

class _TransportDocSectionState extends State<TransportDocSection> {
  int _v = 0;
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<Map<String, dynamic>>(
      key: ValueKey(_v),
      load: () => api.map('/shipments/${widget.shipmentId}/waybill'),
      builder: (context, d, reload) {
        final issued = d['issued'] == true;
        final missing = ((d['missing'] as List?) ?? []).cast<String>();
        final cargo = Map<String, dynamic>.from(d['cargo'] ?? {});
        final rec = Map<String, dynamic>.from(d['recipient'] ?? {});
        final haz = Map<String, dynamic>.from(d['hazardous'] ?? {});
        final ch = Map<String, dynamic>.from(d['charges'] ?? {});
        final res = Map<String, dynamic>.from(d['reservations'] ?? {});
        final extra = ((ch['additional'] as List?) ?? []);
        return Group(children: [
          Row2(icon: issued ? Icons.verified_outlined : Icons.edit_note_outlined, iconColor: issued ? calmGreen : W.navy,
              title: issued ? '${t('Transport document')} ${d['number']}' : t('Transport document · draft'),
              sentence: issued
                  ? (lx('Issued ${whenLabel(DateTime.tryParse('${d['issuedAt']}'))} · ${d['copies']} originals', 'صدرت ${whenLabel(DateTime.tryParse('${d['issuedAt']}'))} · ${d['copies']} أصول', 'جاری ${whenLabel(DateTime.tryParse('${d['issuedAt']}'))} · ${d['copies']} اصل نقول'))
                  : missing.isEmpty ? t('Issued automatically when the cargo is loaded') : '${t('Missing')}: ${missing.map(t).join(', ')}',
              trailingWidget: !issued && widget.canEdit ? TextButton(onPressed: () => _edit(d), child: Text(t('Complete'))) : null),
          Row2(icon: Icons.person_pin_circle_outlined, title: '${rec['name'] ?? '—'}', sentence: '${rec['address'] ?? ''}${rec['phone'] != null ? ' · ${rec['phone']}' : ''}'),
          Row2(icon: Icons.inventory_2_outlined, title: '${cargo['description'] ?? t('Cargo description missing')}',
              sentence: [
                if (cargo['packages'] != null) '${cargo['packages']} ${unitLabel('${cargo['packageType'] ?? ''}')}',
                '${cargo['weightTonnes'] ?? ''} t',
                if (cargo['declaredValue'] != null) '${t('value')} ${omr(num0(cargo['declaredValue']))}',
                if (cargo['marks'] != null) '${cargo['marks']}',
              ].join(' · ')),
          Row2(icon: haz['declared'] == true ? Icons.warning_amber_rounded : Icons.check_circle_outline, iconColor: haz['declared'] == true ? const Color(0xFFB3261E) : calmGreen,
              title: haz['declared'] == true ? t('Hazardous goods declared') : t('No hazardous goods declared'),
              sentence: haz['declared'] == true ? 'UN ${haz['unNumber'] ?? '—'} · ${t('class')} ${haz['hazardClass'] ?? '—'}' : t('Declared by the sender')),
          Row2(icon: Icons.payments_outlined, title: ch['total'] == null ? t('Charges on the carrier settlement') : omr(num0(ch['total'])),
              sentence: [
                '${t('Paid by')} ${t(ch['payer'] == 'RECIPIENT' ? 'Recipient' : 'Sender')}',
                for (final x in extra) '${x['label']} ${omr(num0(x['amount']))}',
              ].join(' · ')),
          if (issued) Row2(icon: Icons.rate_review_outlined, title: t('Carrier reservations'), sentence: (res['text'] ?? '').toString().isEmpty ? t('None recorded at loading') : '${res['text']}'),
        ]);
      },
    );
  }

  Future<void> _edit(Map<String, dynamic> d) async {
    final api = context.read<Session>().api;
    final s = await api.get('/shipments/${widget.shipmentId}').catchError((_) => null);
    if (!mounted) return;
    final c = Consignment();
    final raw = s is Map ? Map<String, dynamic>.from(s) : <String, dynamic>{};
    c.fill(raw);
    final form = GlobalKey<FormState>();
    final ok = await showModalBottomSheet<bool>(
      context: context, isScrollControlled: true, showDragHandle: true, backgroundColor: W.bg,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
        child: SizedBox(height: MediaQuery.of(ctx).size.height * .85, child: Form(key: form, child: ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), children: [
          Text(t('Transport document details'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          Text(t('Required by the Ministry of Transport (Article 20 bis)'), style: TextStyle(color: W.muted)),
          const SizedBox(height: 14),
          ConsignmentFields(c),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              onPressed: () { if (form.currentState!.validate()) Navigator.pop(ctx, true); }, child: Text(t('Save details'))),
        ]))),
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await api.patch('/shipments/${widget.shipmentId}/consignment', c.body());
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}

