import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';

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
  const RequestScreen({super.key});
  @override
  State<RequestScreen> createState() => _RequestScreenState();
}

class _RequestScreenState extends State<RequestScreen> {
  final _form = GlobalKey<FormState>();
  final _pickupAddr = TextEditingController();
  final _dropAddr = TextEditingController();
  final _weight = TextEditingController(text: '18');
  final _notes = TextEditingController();
  String _pickupCity = 'Barka', _dropCity = 'Sohar', _cargo = 'STEEL', _truck = 'FLATBED_12M';
  DateTime _pickupAt = DateTime.now().add(const Duration(days: 1)).copyWith(hour: 7, minute: 0);
  final List<String> _photos = [];
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Scaffold(
      appBar: AppBar(title: Text(t('New freight request'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          const Text('A dispatcher confirms your fixed-price quote within 30 minutes.', style: TextStyle(color: W.muted, fontSize: 13)),
          const SizedBox(height: 16),
          _label(t('Pickup')),
          _cityPicker(_pickupCity, (v) => setState(() => _pickupCity = v)),
          const SizedBox(height: 8),
          TextFormField(controller: _pickupAddr, decoration: const InputDecoration(hintText: 'Area, plot or landmark'),
              validator: (v) => (v ?? '').trim().length < 3 ? 'Enter the pickup address' : null),
          const SizedBox(height: 14),
          _label(t('Drop-off')),
          _cityPicker(_dropCity, (v) => setState(() => _dropCity = v)),
          if (cities[_dropCity] != 'Verified carriers')
            Padding(padding: const EdgeInsets.only(top: 4), child: Text(cities[_dropCity]!, style: const TextStyle(fontSize: 12, color: W.warn))),
          const SizedBox(height: 8),
          TextFormField(controller: _dropAddr, decoration: const InputDecoration(hintText: 'Area, plot or landmark'),
              validator: (v) => (v ?? '').trim().length < 3 ? 'Enter the drop-off address' : null),
          const SizedBox(height: 14),
          _label(t('Cargo type')),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final e in cargoLabels.entries)
              ChoiceChip(
                label: Text(e.value),
                selected: _cargo == e.key,
                onSelected: (_) => setState(() => _cargo = e.key),
                selectedColor: W.navy,
                labelStyle: TextStyle(color: _cargo == e.key ? Colors.white : W.ink, fontSize: 13),
                showCheckmark: false,
              ),
          ]),
          const SizedBox(height: 14),
          _label(t('Truck')),
          Row(children: [
            for (final e in truckLabels.entries) ...[
              Expanded(child: _TruckTile(label: e.value, cap: truckCaps[e.key]!, selected: _truck == e.key,
                  onTap: () => setState(() => _truck = e.key))),
              if (e.key != truckLabels.keys.last) const SizedBox(width: 8),
            ],
          ]),
          const SizedBox(height: 14),
          Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _label(t('Weight (t)')),
              TextFormField(controller: _weight, keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  validator: (v) {
                    final w = double.tryParse(v ?? '');
                    return w == null || w <= 0 || w > 40 ? '0.1 – 40 t' : null;
                  }),
            ])),
            const SizedBox(width: 10),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _label(t('Pickup date')),
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), backgroundColor: Colors.white,
                    alignment: AlignmentDirectional.centerStart, textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w400)),
                onPressed: _pickDate,
                child: Text(dayTime(_pickupAt)),
              ),
            ])),
          ]),
          const SizedBox(height: 14),
          TextFormField(controller: _notes, maxLines: 2, decoration: const InputDecoration(hintText: 'Notes for the dispatcher (optional)')),
          const SizedBox(height: 14),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(backgroundColor: Colors.white),
            onPressed: _busy ? null : () => _addPhoto(api),
            icon: const Icon(Icons.photo_camera_outlined),
            label: Text(_photos.isEmpty ? 'Add cargo photos' : '${_photos.length} photo(s) added'),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFFFF6E8), borderRadius: BorderRadius.circular(10)),
            child: const Text('Non-hazardous standard loads only. Oversized or abnormal cargo is handled by a dispatcher.',
                style: TextStyle(fontSize: 12, color: W.muted, height: 1.45)),
          ),
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : () => _submit(api), child: Text(t('Submit request'))),
        ]),
      ),
    );
  }

  Widget _label(String s) => Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(s, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: W.muted)));

  Widget _cityPicker(String value, ValueChanged<String> onChanged) => DropdownButtonFormField<String>(
        initialValue: value,
        items: [for (final c in cities.keys) DropdownMenuItem(value: c, child: Text(c))],
        onChanged: (v) => onChanged(v!),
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
      });
      if (mounted) Navigator.pop<Shipment>(context, s);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}

class _TruckTile extends StatelessWidget {
  final String label, cap;
  final bool selected;
  final VoidCallback onTap;
  const _TruckTile({required this.label, required this.cap, required this.selected, required this.onTap});
  @override
  Widget build(BuildContext context) => Material(
        color: selected ? W.navySoft : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12),
            side: BorderSide(color: selected ? W.navy : const Color(0xFFD5DBE0), width: 1.5)),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: SizedBox(height: 62, child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            Text(label, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: selected ? W.navy : W.ink)),
            Text(cap, style: const TextStyle(fontSize: 11, color: W.muted)),
          ])),
        ),
      );
}
