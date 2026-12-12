import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../i18n.dart';
import '../session.dart';
import '../theme.dart';
import 'calm.dart';
import 'common.dart';
import 'photo_picker.dart';

/// Problem types offered before and after delivery. Damage, missing items or a refusal
/// reported after delivery opens a dispute and holds the carrier payout.
const _onTheRoad = ['BREAKDOWN', 'DELAY', 'ACCIDENT', 'DAMAGE', 'OTHER'];
const _afterDelivery = ['DAMAGE', 'SHORTAGE', 'REFUSED', 'OTHER'];

String incidentLabel(String type) => switch (type) {
      'BREAKDOWN' => lx('Breakdown', 'عطل في الشاحنة', 'گاڑی خراب'),
      'ACCIDENT' => lx('Accident', 'حادث', 'حادثہ'),
      'DELAY' => lx('Delay', 'تأخير', 'تاخیر'),
      'DAMAGE' => lx('Damaged goods', 'بضاعة تالفة', 'خراب سامان'),
      'SHORTAGE' => lx('Missing items', 'نقص في البضاعة', 'سامان کم ہے'),
      'REFUSED' => lx('Refused at delivery', 'رُفض الاستلام', 'وصولی سے انکار'),
      _ => lx('Something else', 'مشكلة أخرى', 'کچھ اور'),
    };

String incidentStatusLabel(Incident i) => switch (i.status) {
      'OPEN' => lx('Open', 'مفتوح', 'کھلا'),
      'IN_REVIEW' => lx('In review', 'قيد المراجعة', 'زیر جائزہ'),
      'RESOLVED' => lx('Resolved', 'تم الحل', 'حل ہو گیا'),
      _ => lx('Closed', 'مغلق', 'بند'),
    };

IconData incidentIcon(String type) => switch (type) {
      'BREAKDOWN' => Icons.car_repair_outlined,
      'ACCIDENT' => Icons.car_crash_outlined,
      'DELAY' => Icons.schedule_outlined,
      'DAMAGE' => Icons.broken_image_outlined,
      'SHORTAGE' => Icons.inventory_2_outlined,
      'REFUSED' => Icons.block_outlined,
      _ => Icons.report_gmailerrorred_outlined,
    };

/// Problems reported on a shipment, newest first, with their state in plain words.
class IncidentList extends StatelessWidget {
  final List<Incident> items;
  const IncidentList(this.items, {super.key});
  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final list = [...items]..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));
    return Group(children: [
      for (final i in list)
        Row2(
          icon: incidentIcon(i.type),
          iconColor: i.isOpen ? const Color(0xFFB3261E) : W.muted,
          title: '${incidentLabel(i.type)}${i.dispute ? lx(' · payout on hold', ' · الدفعة معلّقة', ' · ادائیگی روکی گئی') : ''}',
          sentence: [i.ref, if (i.resolution != null && !i.isOpen) i.resolution! else i.description].join(' · '),
          trailing: incidentStatusLabel(i),
        ),
    ]);
  }
}

/// A quiet full-width button that opens the report sheet.
class ReportProblemButton extends StatelessWidget {
  final Shipment shipment;
  final VoidCallback onReported;
  const ReportProblemButton({super.key, required this.shipment, required this.onReported});
  @override
  Widget build(BuildContext context) => SizedBox(
        height: 48,
        child: OutlinedButton.icon(
          icon: const Icon(Icons.report_gmailerrorred_outlined, size: 20),
          label: Text(lx('Report a problem', 'الإبلاغ عن مشكلة', 'مسئلہ رپورٹ کریں')),
          style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFB3261E), side: BorderSide(color: const Color(0xFFB3261E).withValues(alpha: .4))),
          onPressed: () async {
            final ok = await showReportProblem(context, shipment);
            if (ok == true) onReported();
          },
        ),
      );
}

/// Bottom sheet: pick a type, describe it, add photos, send. Returns true once reported.
Future<bool?> showReportProblem(BuildContext context, Shipment s) => showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _ReportSheet(s),
    );

class _ReportSheet extends StatefulWidget {
  final Shipment s;
  const _ReportSheet(this.s);
  @override
  State<_ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends State<_ReportSheet> {
  late final bool _delivered = widget.s.status == 'DELIVERED' || widget.s.status == 'DISPUTED';
  late String _type = _delivered ? 'DAMAGE' : 'DELAY';
  final _text = TextEditingController();
  final List<(Uint8List, String)> _photos = [];
  bool _busy = false, _uploading = false;

  bool get _opensDispute => _delivered && const ['DAMAGE', 'SHORTAGE', 'REFUSED'].contains(_type);

  @override
  Widget build(BuildContext context) {
    final types = _delivered ? _afterDelivery : _onTheRoad;
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 0, 18, MediaQuery.viewInsetsOf(context).bottom + 18),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Text(lx('Report a problem on ${widget.s.ref}', 'الإبلاغ عن مشكلة في ${widget.s.ref}', '${widget.s.ref} پر مسئلہ رپورٹ کریں'),
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: W.ink)),
          const SizedBox(height: 4),
          Text(lx('Operations get it straight away and call you back.', 'يصل البلاغ للعمليات فوراً وسيتواصلون معك.', 'آپریشنز کو فوراً اطلاع ملتی ہے اور وہ آپ سے رابطہ کریں گے۔'),
              style: TextStyle(fontSize: 13.5, color: W.muted)),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final k in types)
              ChoiceChip(
                avatar: Icon(incidentIcon(k), size: 18),
                label: Text(incidentLabel(k)),
                selected: _type == k,
                onSelected: (_) => setState(() => _type = k),
              ),
          ]),
          const SizedBox(height: 12),
          TextField(
            controller: _text, minLines: 2, maxLines: 5, maxLength: 1000,
            decoration: InputDecoration(
              labelText: lx('What happened?', 'ماذا حدث؟', 'کیا ہوا؟'),
              hintText: lx('e.g. Flat tyre near Al Khaburah, about 2 hours', 'مثال: إطار مثقوب قرب الخابورة، حوالي ساعتين', 'مثلاً الخابورہ کے قریب ٹائر پنکچر، تقریباً 2 گھنٹے'),
            ),
          ),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final p in _photos)
              ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.memory(p.$1, width: 64, height: 64, fit: BoxFit.cover)),
            SizedBox(
              height: 64,
              child: OutlinedButton.icon(
                onPressed: (_busy || _uploading) ? null : _addPhoto,
                icon: _uploading
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.add_a_photo_outlined),
                label: Text(lx('Add photo', 'إضافة صورة', 'تصویر شامل کریں')),
              ),
            ),
          ]),
          if (_opensDispute) ...[
            const SizedBox(height: 12),
            QuietLine(lx('This opens a dispute. The carrier payout is held until operations close it.',
                'سيُفتح نزاع، وتُعلّق دفعة الناقل حتى تغلقه العمليات.', 'اس سے تنازع کھلے گا۔ کیریئر کی ادائیگی آپریشنز کے بند کرنے تک روکی رہے گی۔')),
          ],
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity, height: 50,
            child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFFB3261E)),
              onPressed: _busy || _uploading ? null : _send,
              child: Text(_busy ? '…' : lx('Send report', 'إرسال البلاغ', 'رپورٹ بھیجیں')),
            ),
          ),
        ]),
      ),
    );
  }

  Future<void> _addPhoto() async {
    final img = await pickPhoto(context);
    if (img == null || !mounted) return;
    setState(() => _uploading = true);
    try {
      final bytes = await img.readAsBytes();
      if (!mounted) return;
      final url = await context.read<Session>().api.upload(bytes, img.name.isEmpty ? 'problem.jpg' : img.name, photoMime(bytes));
      if (mounted) setState(() => _photos.add((bytes, url)));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _send() async {
    if (_text.text.trim().length < 5) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(lx('Describe the problem in a few words.', 'صف المشكلة بكلمات قليلة.', 'مسئلہ چند الفاظ میں بیان کریں۔'))));
      return;
    }
    setState(() => _busy = true);
    try {
      await context.read<Session>().api.reportIncident(widget.s.id, type: _type, description: _text.text.trim(), photos: [for (final p in _photos) p.$2]);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}

/// Driver hands an assigned job back before loading. Returns the reason, or null if kept.
Future<String?> askHandBack(BuildContext context) async {
  final c = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (d) => AlertDialog(
      title: Text(lx('Hand this job back?', 'إعادة هذه المهمة؟', 'یہ جاب واپس کریں؟')),
      content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(lx('Operations will assign another driver. Tell them why.', 'ستعيّن العمليات سائقاً آخر. أخبرهم بالسبب.', 'آپریشنز دوسرا ڈرائیور مقرر کریں گے۔ وجہ بتائیں۔'),
            style: TextStyle(color: W.muted, fontSize: 14)),
        const SizedBox(height: 10),
        TextField(controller: c, autofocus: true, maxLength: 300,
            decoration: InputDecoration(labelText: lx('Reason', 'السبب', 'وجہ'), hintText: lx('e.g. Truck needs a new tyre', 'مثال: الشاحنة تحتاج إطاراً جديداً', 'مثلاً ٹرک کو نیا ٹائر چاہیے'))),
      ]),
      actions: [
        TextButton(onPressed: () => Navigator.pop(d), child: Text(lx('Keep the job', 'الإبقاء على المهمة', 'جاب رکھیں'))),
        FilledButton(
          onPressed: () {
            if (c.text.trim().length < 3) return;
            Navigator.pop(d, c.text.trim());
          },
          child: Text(lx('Hand back', 'إعادة المهمة', 'واپس کریں')),
        ),
      ],
    ),
  );
}
