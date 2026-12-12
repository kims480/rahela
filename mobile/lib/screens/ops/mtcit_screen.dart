import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';

const policyStatus = {
  'COMPLIANT': ('Compliant', Color(0xFF176B43)),
  'PARTIAL': ('Partial', Color(0xFFC77A1E)),
  'NOT_YET': ('Not yet', Color(0xFF2F6FB0)),
  'NOT_MET': ('Not met', Color(0xFFB3261E)),
  'EXTERNAL': ('External action', Color(0xFF7A4FA8)),
};
const regStatus = {
  'NOT_STARTED': 'Not started', 'PREPARING': 'Preparing', 'APPLIED': 'Applied', 'APPROVED': 'Approved', 'REJECTED': 'Rejected', 'EXPIRED': 'Expired',
};

/// MTCIT (Ministerial Decision 114/2021) for the super admin: policies and mandatory registrations.
class MtcitScreen extends StatefulWidget {
  const MtcitScreen({super.key});
  @override
  State<MtcitScreen> createState() => _MtcitScreenState();
}

class _MtcitScreenState extends State<MtcitScreen> {
  String _view = 'policies';
  int _v = 0;
  @override
  Widget build(BuildContext context) => Column(children: [
        CalmHeader(overline: t('Ministerial Decision 114/2021'), title: t('MTCIT'), inset: true),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SegmentedButton<String>(
            segments: [ButtonSegment(value: 'policies', label: Text(t('Policies'))), ButtonSegment(value: 'registrations', label: Text(t('Registrations')))],
            selected: {_view}, onSelectionChanged: (v) => setState(() => _view = v.first)),
        ),
        Expanded(child: _view == 'policies' ? _policies() : _registrations()),
      ]);

  Widget _policies() {
    final api = context.read<Session>().api;
    return Loader<Map<String, dynamic>>(
      key: ValueKey('p$_v'),
      load: () => api.map('/ops/mtcit/policies'),
      builder: (context, d, reload) {
        final sum = Map<String, dynamic>.from(d['summary']);
        final total = d['total'] as int;
        final items = (d['items'] as List).cast<Map>();
        final sections = (d['sections'] as List).cast<Map>();
        final fees = Map<String, dynamic>.from(d['fees']);
        return RefreshIndicator(
          onRefresh: reload,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(20)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text.rich(TextSpan(children: [
                  TextSpan(text: '${sum['COMPLIANT']}', style: TextStyle(fontSize: 34, fontWeight: FontWeight.w700, color: W.navy)),
                  TextSpan(text: ' / $total  ${t('requirements met')}', style: TextStyle(color: W.muted)),
                ])),
                const SizedBox(height: 10),
                ClipRRect(borderRadius: BorderRadius.circular(6), child: SizedBox(height: 10, child: Row(children: [
                  for (final e in policyStatus.entries)
                    if ((sum[e.key] ?? 0) > 0) Expanded(flex: sum[e.key], child: Container(margin: const EdgeInsetsDirectional.only(end: 2), color: e.value.$2)),
                ]))),
                const SizedBox(height: 10),
                Wrap(spacing: 14, runSpacing: 6, children: [
                  for (final e in policyStatus.entries)
                    Row(mainAxisSize: MainAxisSize.min, children: [
                      Container(width: 9, height: 9, decoration: BoxDecoration(color: e.value.$2, shape: BoxShape.circle)),
                      const SizedBox(width: 6),
                      Text('${t(e.value.$1)} ${sum[e.key]}', style: const TextStyle(fontSize: 13)),
                    ]),
                ]),
                const SizedBox(height: 10),
                Text(lx('Document fees this month ${omr(num0(fees['owedMonth']))}', 'رسوم الوثائق هذا الشهر ${omr(num0(fees['owedMonth']))}', 'اس ماہ کی دستاویز فیس ${omr(num0(fees['owedMonth']))}'), style: TextStyle(color: W.muted, fontSize: 13)),
              ]),
            ),
            for (final sec in sections) ...[
              SectionTitle(lx('${sec['title']}', '${sec['titleAr']}', '${sec['title']}')),
              Group(children: [
                for (final i in items.where((i) => i['section'] == sec['id']))
                  Row2(
                    icon: Icons.circle, iconColor: (policyStatus[i['status']] ?? policyStatus['PARTIAL']!).$2,
                    title: '${i['id']} · ${L.isAr ? i['titleAr'] : i['title']}',
                    sentence: [
                      t((policyStatus[i['status']] ?? ('${i['status']}', W.muted)).$1),
                      if (i['live'] != null) lx('${i['live']['text']}', '${i['live']['textAr'] ?? i['live']['text']}', '${i['live']['text']}'),
                    ].join(' · '),
                    onTap: () => _editPolicy(Map<String, dynamic>.from(i)),
                  ),
              ]),
            ],
          ]),
        );
      },
    );
  }

  Future<void> _editPolicy(Map<String, dynamic> i) async {
    final o = Map<String, dynamic>.from(i['override'] ?? {});
    String status = o['status'] ?? '';
    final owner = TextEditingController(text: o['owner'] ?? ''), note = TextEditingController(text: o['note'] ?? '');
    final action = L.isAr ? i['actionAr'] : i['action'];
    final ok = await showModalBottomSheet<bool>(
      context: context, isScrollControlled: true, showDragHandle: true, backgroundColor: W.bg,
      builder: (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
        child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('${i['id']} · ${L.isAr ? i['titleAr'] : i['title']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          Text('${L.isAr ? i['requirementAr'] : i['requirement']}', style: TextStyle(color: W.muted)),
          const SizedBox(height: 8),
          Text('${L.isAr ? i['evidenceAr'] : i['evidence']}'),
          if (action != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('→ $action', style: const TextStyle(fontWeight: FontWeight.w600))),
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(initialValue: status, decoration: InputDecoration(labelText: t('Status')),
              items: [
                DropdownMenuItem(value: '', child: Text('${t('Use the assessment')} (${t(policyStatus[i['assessed']]?.$1 ?? '')})')),
                for (final e in policyStatus.entries) DropdownMenuItem(value: e.key, child: Text(t(e.value.$1))),
              ],
              onChanged: (v) => set(() => status = v ?? '')),
          const SizedBox(height: 10),
          TextField(controller: owner, decoration: InputDecoration(labelText: t('Owner'))),
          const SizedBox(height: 10),
          TextField(controller: note, maxLines: 3, minLines: 1, decoration: InputDecoration(labelText: t('Notes'))),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.pop(c, true), child: Text(t('Save'))),
        ])),
      )),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Session>().api.patch('/ops/mtcit/policies/${i['id']}', {'status': status, 'owner': owner.text, 'note': note.text});
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Widget _registrations() {
    final api = context.read<Session>().api;
    return Loader<List<dynamic>>(
      key: ValueKey('r$_v'),
      load: () => api.list('/ops/mtcit/registrations'),
      builder: (context, rows, reload) => RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
          Group(children: [
            for (final r in rows)
              Row2(
                icon: r['state'] == 'APPROVED' ? Icons.verified : r['state'] == 'EXPIRED' || r['state'] == 'REJECTED' ? Icons.error_outline : Icons.pending_outlined,
                iconColor: r['state'] == 'APPROVED' ? calmGreen : r['state'] == 'EXPIRED' || r['state'] == 'REJECTED' ? const Color(0xFFB3261E) : W.muted,
                title: L.isAr && r['titleAr'] != null ? '${r['titleAr']}' : '${r['title']}',
                sentence: [
                  t(regStatus[r['state']] ?? '${r['state']}'),
                  if (r['referenceNo'] != null) '${r['referenceNo']}',
                  if (r['expiresAt'] != null) (r['daysLeft'] ?? 0) < 0 ? '${t('expired')} ${DateFormat('d MMM y').format(parseDate(r['expiresAt'])!)}'
                      : lx('expires in ${r['daysLeft']} days', 'ينتهي خلال ${r['daysLeft']} يوماً', '${r['daysLeft']} دن میں میعاد ختم'),
                  lx('${(r['documents'] as List).length} docs', '${(r['documents'] as List).length} مستند', '${(r['documents'] as List).length} دستاویزات'),
                ].join(' · '),
                onTap: () => _editReg(Map<String, dynamic>.from(r)),
              ),
          ]),
          const SizedBox(height: 12),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 6),
              child: Text(t('Upload documents and see the full history on the web console.'), style: TextStyle(fontSize: 13, color: W.muted))),
        ]),
      ),
    );
  }

  Future<void> _editReg(Map<String, dynamic> r) async {
    String status = r['status'];
    final ref = TextEditingController(text: r['referenceNo'] ?? '');
    DateTime? exp = parseDate(r['expiresAt']);
    final ok = await showModalBottomSheet<bool>(
      context: context, isScrollControlled: true, showDragHandle: true, backgroundColor: W.bg,
      builder: (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(c).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(L.isAr && r['titleAr'] != null ? '${r['titleAr']}' : '${r['title']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
          Text('${r['authority']}${r['article'] != null ? ' · ${r['article']}' : ''}', style: TextStyle(color: W.muted)),
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(initialValue: status, decoration: InputDecoration(labelText: t('Status')),
              items: [for (final e in regStatus.entries.where((e) => e.key != 'EXPIRED')) DropdownMenuItem(value: e.key, child: Text(t(e.value)))],
              onChanged: (v) => set(() => status = v!)),
          const SizedBox(height: 10),
          TextField(controller: ref, decoration: InputDecoration(labelText: t('Reference or licence number'))),
          const SizedBox(height: 10),
          OutlinedButton.icon(icon: const Icon(Icons.event_outlined),
              label: Text(exp == null ? t('Expires on') : '${t('Expires on')} ${DateFormat('d MMM y').format(exp!)}'),
              onPressed: () async {
                final d = await showDatePicker(context: c, firstDate: DateTime(2020), lastDate: DateTime.now().add(const Duration(days: 3650)), initialDate: exp ?? DateTime.now().add(const Duration(days: 365)));
                if (d != null) set(() => exp = d);
              }),
          const SizedBox(height: 16),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.pop(c, true), child: Text(t('Save'))),
        ]),
      )),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Session>().api.patch('/ops/mtcit/registrations/${r['id']}', {
        'status': status, 'referenceNo': ref.text,
        if (exp != null) 'expiresAt': DateTime.utc(exp!.year, exp!.month, exp!.day).toIso8601String(),
      });
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}
