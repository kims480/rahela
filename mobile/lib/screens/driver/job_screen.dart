import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:signature/signature.dart';

import '../../api/models.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';

const _steps = [
  ('AT_PICKUP', 'Arrived at pickup', 'I have arrived at pickup'),
  ('LOADED', 'Loaded · photos and tally', 'Confirm loaded'),
  ('IN_TRANSIT', 'Departed', 'Start trip'),
  ('AT_DROPOFF', 'Arrived at drop-off', 'I have arrived at drop-off'),
  ('DELIVERED', 'Delivered · signed POD', 'Capture signature & finish'),
];

/// Driver job card: one big button moves the job to its next milestone.
class JobScreen extends StatefulWidget {
  final String id;
  const JobScreen({super.key, required this.id});
  @override
  State<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends State<JobScreen> {
  Shipment? _s;
  bool _busy = false;
  final List<String> _photos = [];
  final _receiver = TextEditingController();
  final _note = TextEditingController();
  final _sig = SignatureController(penStrokeWidth: 2.5, penColor: W.navy);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final s = await context.read<Session>().api.shipment(widget.id);
    if (mounted) setState(() => _s = s);
  }

  /// Index of the next step to perform.
  int get _next {
    final i = _steps.indexWhere((st) => st.$1 == _s!.status);
    return _s!.status == 'ASSIGNED' ? 0 : i + 1;
  }

  @override
  Widget build(BuildContext context) {
    final s = _s;
    return Scaffold(
      backgroundColor: W.navyDark,
      appBar: AppBar(backgroundColor: W.navyDark, foregroundColor: Colors.white,
          title: Text(s == null ? '' : 'Job card ${s.ref}', style: const TextStyle(color: Colors.white))),
      body: s == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.all(16), children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      const Expanded(child: Text('Pickup', style: TextStyle(fontWeight: FontWeight.w700))),
                      if (s.acceptedQuote?.arrivalFrom != null)
                        Text('${hm(s.acceptedQuote!.arrivalFrom)}–${hm(s.acceptedQuote!.arrivalTo)}',
                            style: const TextStyle(fontSize: 12, color: W.info, fontWeight: FontWeight.w700)),
                    ]),
                    Text('${s.pickupAddress}, ${s.pickupCity}', style: const TextStyle(fontSize: 13)),
                    if (s.contactName != null) Text('Contact ${s.contactName}', style: const TextStyle(fontSize: 12, color: W.muted)),
                    const SizedBox(height: 10),
                    const Text('Drop-off', style: TextStyle(fontWeight: FontWeight.w700)),
                    Text('${s.dropAddress}, ${s.dropCity}', style: const TextStyle(fontSize: 13)),
                    const SizedBox(height: 10),
                    Wrap(spacing: 8, runSpacing: 8, children: [
                      for (final c in ['${s.cargoLabel} · ${s.weightT.toStringAsFixed(0)} t', s.truckLabel, if (s.plate != null) s.plate!])
                        Chip(label: Text(c, style: const TextStyle(fontSize: 12)), visualDensity: VisualDensity.compact),
                    ]),
                  ]),
                ),
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.fromLTRB(14, 16, 14, 2),
                decoration: BoxDecoration(color: const Color(0xFF182F3D), borderRadius: BorderRadius.circular(16)),
                child: Timeline(dark: true, [
                  for (var i = 0; i < _steps.length; i++) (_steps[i].$2, '', i < _next ? 2 : i == _next ? 1 : 0),
                ]),
              ),
              const SizedBox(height: 12),
              ..._stepInputs(),
              const SizedBox(height: 16),
              if (_next < _steps.length)
                FilledButton(
                  style: amberButton().copyWith(minimumSize: const WidgetStatePropertyAll(Size.fromHeight(56))),
                  onPressed: _busy ? null : _advance,
                  child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(_steps[_next].$3),
                )
              else
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(color: const Color(0xFFE3F0EC), borderRadius: BorderRadius.circular(16)),
                  child: Text('Delivered. Proof of delivery sent. ${omr(s.acceptedQuote?.carrierCost ?? 0)} is scheduled for payout within 7 days.',
                      style: const TextStyle(color: Color(0xFF0F4D3F), fontWeight: FontWeight.w600)),
                ),
            ]),
    );
  }

  List<Widget> _stepInputs() {
    if (_next == 1) {
      return [
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (var i = 0; i < _photos.length; i++)
            Container(width: 72, height: 72, decoration: BoxDecoration(color: const Color(0xFF2A4556), borderRadius: BorderRadius.circular(10)),
                child: const Icon(Icons.check, color: W.amber)),
          InkWell(
            onTap: _busy ? null : _takePhoto,
            child: Container(width: 72, height: 72,
                decoration: BoxDecoration(border: Border.all(color: const Color(0xFF5C7584), width: 1.5), borderRadius: BorderRadius.circular(10)),
                child: const Icon(Icons.add_a_photo_outlined, color: Color(0xFF9FB3C0))),
          ),
        ]),
        const SizedBox(height: 6),
        const Text('Photograph the cargo condition before departure (at least one photo).', style: TextStyle(color: Color(0xFF9FB3C0), fontSize: 12)),
      ];
    }
    if (_next == 4) {
      return [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Proof of delivery', style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 10),
              TextField(controller: _receiver, decoration: const InputDecoration(labelText: 'Received by (name)')),
              const SizedBox(height: 8),
              TextField(controller: _note, decoration: const InputDecoration(labelText: 'Quantity / condition note')),
              const SizedBox(height: 10),
              const Text('Receiver signature', style: TextStyle(fontSize: 12, color: W.muted)),
              const SizedBox(height: 6),
              Container(
                decoration: BoxDecoration(border: Border.all(color: W.line), borderRadius: BorderRadius.circular(10)),
                child: ClipRRect(borderRadius: BorderRadius.circular(10), child: Signature(controller: _sig, height: 140, backgroundColor: Colors.white)),
              ),
              Align(alignment: AlignmentDirectional.centerEnd, child: TextButton(onPressed: _sig.clear, child: const Text('Clear'))),
            ]),
          ),
        ),
      ];
    }
    return [];
  }

  Future<void> _takePhoto() async {
    final img = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1600, imageQuality: 75);
    if (img == null || !mounted) return;
    setState(() => _busy = true);
    try {
      _photos.add(await context.read<Session>().api.upload(await img.readAsBytes(), img.name, 'image/jpeg'));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _advance() async {
    final api = context.read<Session>().api;
    final step = _steps[_next].$1;
    if (step == 'LOADED' && _photos.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Add at least one cargo photo first.')));
      return;
    }
    if (step == 'DELIVERED' && (_receiver.text.trim().length < 2 || _sig.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter the receiver name and capture a signature.')));
      return;
    }
    setState(() => _busy = true);
    try {
      Shipment s;
      if (step == 'DELIVERED') {
        final png = await _sig.toPngBytes();
        final sigUrl = png == null ? null : await api.upload(png, 'signature.png', 'image/png');
        s = await api.pod(widget.id, receivedBy: _receiver.text.trim(), signatureUrl: sigUrl, note: _note.text.trim());
      } else {
        s = await api.milestone(widget.id, step, photos: step == 'LOADED' ? _photos : null);
      }
      setState(() => _s = s);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
