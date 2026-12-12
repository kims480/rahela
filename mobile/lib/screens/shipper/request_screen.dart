import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/route_map.dart';
import '../../widgets/transport_doc.dart';

/// Cities with their service level, per the strategy's geographic rule.
const cities = {
  'Muscat': 'Verified carriers',
  'Barka': 'Verified carriers',
  'Sohar': 'Verified carriers',
  'Nizwa': 'Scheduled where supply is confirmed',
  'Duqm': 'Manual quotation, pre-planned',
  'Salalah': 'Pre-booked with local partner',
  'Other': 'Best-effort request for quote',
};

class RequestScreen extends StatefulWidget {
  final String pickupCity, dropCity, truck;
  const RequestScreen({super.key, this.pickupCity = 'Barka', this.dropCity = 'Sohar', this.truck = 'DYNA'});
  @override
  State<RequestScreen> createState() => _RequestScreenState();
}

class _RequestScreenState extends State<RequestScreen> {
  final _form = GlobalKey<FormState>();
  final _pickupAddr = TextEditingController();
  final _dropAddr = TextEditingController();
  final _weight = TextEditingController(text: '5');
  final _notes = TextEditingController();
  final _promo = TextEditingController();
  late String _pickupCity = widget.pickupCity, _dropCity = widget.dropCity, _truck = widget.truck;
  String _cargo = 'STEEL';
  DateTime _pickupAt = DateTime.now().add(const Duration(days: 1)).copyWith(hour: 7, minute: 0);
  final List<String> _photos = [];
  final _cg = Consignment();
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    final service = cities[_dropCity]!;
    return Scaffold(
      appBar: AppBar(backgroundColor: W.bg, surfaceTintColor: W.bg, title: Text(t('Book a truck'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), children: [
          ClipRRect(borderRadius: BorderRadius.circular(22), child: SizedBox(height: 170, child: CorridorMap(from: _pickupCity, to: _dropCity, compact: true))),
          const SizedBox(height: 18),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(t('Where is your next load going?'), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -.4))),
          const SizedBox(height: 14),
          Group(children: [
            _place(Icons.radio_button_checked, W.navy, t('Pickup'), _pickupCity, _pickupAddr, (v) => setState(() => _pickupCity = v)),
            _place(Icons.location_on, W.amber, t('Drop-off'), _dropCity, _dropAddr, (v) => setState(() => _dropCity = v)),
          ]),
          if (service != 'Verified carriers')
            Padding(padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                child: Text('${_dropCity}: $service.', style: TextStyle(fontSize: 13, color: W.muted))),
          const SizedBox(height: 22),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(t('Choose your truck'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
          const SizedBox(height: 12),
          Row(children: [
            for (final e in truckLabels.entries) ...[
              Expanded(child: TruckCard(type: e.key, selected: _truck == e.key, onTap: () => setState(() => _truck = e.key))),
              if (e.key != truckLabels.keys.last) const SizedBox(width: 10),
            ],
          ]),
          const SizedBox(height: 22),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(t('What are you moving?'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final e in cargoLabels.entries)
              ChoiceChip(
                label: Text(t(e.value)),
                selected: _cargo == e.key,
                onSelected: (_) => setState(() => _cargo = e.key),
                selectedColor: W.navy,
                backgroundColor: W.card,
                side: BorderSide.none,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(99)),
                labelStyle: TextStyle(color: _cargo == e.key ? W.onNavy : W.ink, fontSize: 14, fontWeight: FontWeight.w500),
                showCheckmark: false,
              ),
          ]),
          const SizedBox(height: 16),
          Group(children: [
            Row2(icon: Icons.event_outlined, iconColor: W.navy, title: t('Pickup date'), sentence: dayTime(_pickupAt), onTap: _pickDate,
                trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 4, 16, 4),
              child: Row(children: [
                Icon(Icons.scale_outlined, size: 22, color: W.navy),
                const SizedBox(width: 18),
                Expanded(child: Text(t('Weight (t)'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
                SizedBox(width: 90, child: TextFormField(
                  controller: _weight, textAlign: TextAlign.end, keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                  decoration: const InputDecoration(border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none,
                      filled: false, suffixText: 't'),
                  validator: (v) {
                    final w = double.tryParse(v ?? '');
                    if (w == null || w <= 0) return '> 0 t';
                    final max = truckMaxT[_truck] ?? 40;
                    return w > max ? (lx('Max $max t', 'الحد $max طن', 'زیادہ سے زیادہ $max ٹن')) : null;
                  })),
              ]),
            ),
            Row2(icon: Icons.photo_camera_outlined, iconColor: W.navy, title: t('Cargo photos'),
                sentence: _photos.isEmpty ? t('Optional. Helps us pick the right truck') : (lx('${_photos.length} added', '${_photos.length} صور مضافة', '${_photos.length} شامل')),
                onTap: _busy ? null : () => _addPhoto(api), trailingWidget: Icon(Icons.add, color: W.navy)),
            Padding(
              padding: const EdgeInsets.fromLTRB(58, 0, 16, 4),
              child: TextFormField(controller: _notes, maxLines: 2, minLines: 1,
                  decoration: InputDecoration(hintText: t('Note for the dispatcher (optional)'), border: InputBorder.none,
                      enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: false)),
            ),
          ]),
          const SizedBox(height: 22),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(t('Transport document details'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
          Padding(padding: const EdgeInsets.fromLTRB(4, 2, 4, 12),
              child: Text(t('Required by the Ministry of Transport (Article 20 bis)'), style: TextStyle(fontSize: 13, color: W.muted))),
          ConsignmentFields(_cg),
          const SizedBox(height: 16),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 4),
              child: TextFormField(controller: _promo, textCapitalization: TextCapitalization.characters,
                  decoration: InputDecoration(labelText: t('Promo code (optional)'), prefixIcon: const Icon(Icons.local_offer_outlined),
                      helperText: t('Applied to your quote, before VAT.')))),
          const SizedBox(height: 12),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Text(t('Standard, non-hazardous loads. A dispatcher handles anything oversized.'),
                  style: TextStyle(fontSize: 13, color: W.muted))),
        ]),
      ),
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(20, 12, 16, 12),
          decoration: BoxDecoration(color: W.card, border: Border(top: BorderSide(color: W.line))),
          child: Row(children: [
            Expanded(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t('Fixed price'), style: TextStyle(fontSize: 12.5, color: W.muted)),
              Text(t('Quote in 30 min'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
            ])),
            SizedBox(width: 190, child: FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
              onPressed: _busy ? null : () => _submit(api),
              child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                Text(t('Request quote')),
                const Icon(Icons.arrow_forward, size: 18),
              ]),
            )),
          ]),
        ),
      ),
    );
  }

  /// City picker + address on one row group.
  Widget _place(IconData icon, Color c, String label, String city, TextEditingController addr, ValueChanged<String> onCity) => Padding(
        padding: const EdgeInsets.fromLTRB(18, 12, 12, 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 14), child: Icon(icon, size: 20, color: c)),
          const SizedBox(width: 18),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            InkWell(
              onTap: () async {
                final v = await showModalBottomSheet<String>(
                  context: context, showDragHandle: true, backgroundColor: W.bg,
                  builder: (ctx) => SafeArea(child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                    child: Group(children: [
                      for (final e in cities.entries)
                        Row2(icon: e.key == city ? Icons.check_circle : Icons.location_on_outlined, iconColor: e.key == city ? W.navy : W.muted,
                            title: e.key, sentence: e.value, onTap: () => Navigator.pop(ctx, e.key)),
                    ]),
                  )),
                );
                if (v != null) onCity(v);
              },
              child: Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(label, style: TextStyle(fontSize: 12.5, color: W.muted)),
                  Text(city, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                ])),
                Icon(Icons.keyboard_arrow_down_rounded, color: W.muted),
              ]),
            ),
            TextFormField(
              controller: addr,
              decoration: InputDecoration(hintText: t('Area, plot or landmark'), border: InputBorder.none, enabledBorder: InputBorder.none,
                  focusedBorder: InputBorder.none, filled: false, contentPadding: const EdgeInsets.symmetric(vertical: 8), isDense: true),
              validator: (v) => (v ?? '').trim().length < 3 ? t('Add the street or landmark') : null,
            ),
          ])),
        ]),
      );

  Future<void> _pickDate() async {
    final d = await showDatePicker(context: context, initialDate: _pickupAt, firstDate: DateTime.now(),
        lastDate: DateTime.now().add(const Duration(days: 60)));
    if (d == null || !mounted) return;
    final tm = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_pickupAt));
    setState(() => _pickupAt = d.copyWith(hour: tm?.hour ?? 7, minute: tm?.minute ?? 0));
  }

  Future<void> _addPhoto(dynamic api) async {
    final img = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1600, imageQuality: 75);
    if (img == null) return;
    setState(() => _busy = true);
    try {
      _photos.add(await api.upload(await img.readAsBytes(), img.name, 'image/jpeg'));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit(dynamic api) async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      final s = await api.createShipment({
        'pickupAddress': _pickupAddr.text.trim(),
        'pickupCity': _pickupCity,
        'dropAddress': _dropAddr.text.trim(),
        'dropCity': _dropCity,
        'cargoType': _cargo,
        if (_notes.text.trim().isNotEmpty) 'cargoNotes': _notes.text.trim(),
        'weightT': double.parse(_weight.text),
        'truckType': _truck,
        'pickupAt': _pickupAt.toUtc().toIso8601String(),
        'photoUrls': _photos,
        if (_promo.text.trim().isNotEmpty) 'promoCode': _promo.text.trim().toUpperCase(),
        ..._cg.body(),
      });
      if (mounted) Navigator.pop<Shipment>(context, s);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
