import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../theme.dart';
import '../../widgets/common.dart';

const _green = Color(0xFF2FA36B);
const _camelInk = Color(0xFFC27F2A);
const _track = Color(0xFFE9E8EE);

String whenLabel(DateTime? d) {
  if (d == null) return '';
  final now = DateTime.now();
  final day = DateTime(d.year, d.month, d.day);
  final today = DateTime(now.year, now.month, now.day);
  final diff = day.difference(today).inDays;
  final time = DateFormat('HH:mm').format(d);
  if (diff == 0) return '${t('Today')} $time';
  if (diff == 1) return '${t('Tomorrow')} $time';
  if (diff == -1) return '${t('Yesterday')} $time';
  return '${DateFormat('EEE d MMM').format(d)} $time';
}

/// One quiet line confirming the last thing that went right.
class QuietConfirmation extends StatelessWidget {
  final String text;
  const QuietConfirmation(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Row(children: [
        const Icon(Icons.check_circle, size: 16, color: _green),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: const TextStyle(fontSize: 13, color: W.muted))),
      ]);
}

/// The one thing that needs the shipper now, with a clear primary and secondary action.
class NeedsYouCard extends StatelessWidget {
  final Shipment s;
  final Quote q;
  final VoidCallback onApprove, onDecline, onOpen;
  final bool busy;
  const NeedsYouCard({super.key, required this.s, required this.q, required this.onApprove, required this.onDecline, required this.onOpen, this.busy = false});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20),
            border: Border.all(color: W.line),
            boxShadow: const [BoxShadow(color: Color(0x0F1C2254), blurRadius: 18, offset: Offset(0, 6))]),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text.rich(TextSpan(children: [
            TextSpan(text: t('Needs you now'), style: const TextStyle(color: _camelInk, fontWeight: FontWeight.w700)),
            if (q.validUntil != null)
              TextSpan(text: '  ·  ${t('quote valid until')} ${DateFormat('HH:mm').format(q.validUntil!.toLocal())}',
                  style: const TextStyle(color: W.muted)),
          ]), style: const TextStyle(fontSize: 13)),
          const SizedBox(height: 10),
          InkWell(
            onTap: onOpen,
            child: Row(children: [
              Container(width: 40, height: 40, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.local_shipping_rounded, color: W.navy, size: 21)),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(s.route, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700)),
                const SizedBox(height: 2),
                Text('${s.truckLabel} · ${s.weightT.toStringAsFixed(0)} t · ${whenLabel(s.pickupAt)}',
                    style: const TextStyle(fontSize: 12.5, color: W.muted)),
              ])),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(omr(q.total), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                Text(t('incl. VAT'), style: const TextStyle(fontSize: 11, color: W.muted)),
              ]),
            ]),
          ),
          const SizedBox(height: 14),
          Row(children: [
            Expanded(flex: 2, child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF1F0F4), foregroundColor: W.ink, minimumSize: const Size.fromHeight(48)),
              onPressed: busy ? null : onDecline, child: Text(t('Decline')))),
            const SizedBox(width: 10),
            Expanded(flex: 3, child: FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
              onPressed: busy ? null : onApprove, child: Text(t('Approve & book')))),
          ]),
        ]),
      );
}

/// Week at a glance: one ring per day, filled by loads delivered vs scheduled.
class WeekStrip extends StatelessWidget {
  final List<Shipment> shipments;
  const WeekStrip(this.shipments, {super.key});

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final start = today.subtract(Duration(days: today.weekday % 7)); // week starts Sunday
    int total = 0, done = 0;
    final days = <Widget>[];
    for (var i = 0; i < 7; i++) {
      final d = start.add(Duration(days: i));
      final loads = shipments.where((s) {
        final p = s.pickupAt?.toLocal();
        return s.status != 'CANCELLED' && p != null && p.year == d.year && p.month == d.month && p.day == d.day;
      }).toList();
      final delivered = loads.where((s) => s.status == 'DELIVERED').length;
      total += loads.length;
      done += delivered;
      final isToday = d == today;
      final past = d.isBefore(today);
      final frac = loads.isEmpty ? 0.0 : delivered / loads.length;
      final color = frac >= 1 ? _green : (isToday ? W.navy : W.amber);
      days.add(Expanded(child: Column(children: [
        Text(DateFormat('E').format(d).substring(0, 1),
            style: TextStyle(fontSize: 12, fontWeight: isToday ? FontWeight.w800 : FontWeight.w500, color: isToday ? W.navy : W.muted)),
        const SizedBox(height: 6),
        SizedBox(width: 38, height: 38, child: Stack(alignment: Alignment.center, children: [
          CircularProgressIndicator(value: 1, strokeWidth: 3.5, color: _track),
          if (loads.isNotEmpty)
            CircularProgressIndicator(value: frac == 0 ? (isToday ? .12 : (past ? 1 : .0)) : frac, strokeWidth: 3.5,
                color: frac == 0 && past ? W.amber : color, strokeCap: StrokeCap.round),
          Text('${d.day}', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: isToday ? W.navy : W.ink)),
        ])),
        const SizedBox(height: 4),
        Container(width: 4, height: 4, decoration: BoxDecoration(
            color: loads.isEmpty ? Colors.transparent : W.muted.withValues(alpha: .5), shape: BoxShape.circle)),
      ])));
    }
    return Container(
      padding: const EdgeInsets.fromLTRB(10, 14, 10, 12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: W.line)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: days),
        const SizedBox(height: 8),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Text(total == 0 ? t('No loads scheduled this week') : '$total ${t('loads this week')} · $done ${t('delivered')}',
              style: const TextStyle(fontSize: 13, color: W.muted)),
        ),
      ]),
    );
  }
}

/// Calm grouped list: what is coming up, with a time instead of a loud badge.
class ComingUpList extends StatelessWidget {
  final List<Shipment> items;
  final void Function(Shipment) onOpen;
  const ComingUpList({super.key, required this.items, required this.onOpen});

  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: W.line)),
        child: Column(children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const Divider(height: 1, indent: 64, endIndent: 16, color: W.line),
            InkWell(
              onTap: () => onOpen(items[i]),
              borderRadius: BorderRadius.circular(20),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 13, 16, 13),
                child: Row(children: [
                  _Dot(items[i]),
                  const SizedBox(width: 14),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(items[i].route, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 2),
                    Text('${items[i].statusLabel} · ${items[i].truckLabel}', style: const TextStyle(fontSize: 12.5, color: W.muted)),
                  ])),
                  Text(whenLabel(items[i].pickupAt?.toLocal()), style: const TextStyle(fontSize: 12.5, color: W.ink)),
                ]),
              ),
            ),
          ],
        ]),
      );
}

class _Dot extends StatelessWidget {
  final Shipment s;
  const _Dot(this.s);
  @override
  Widget build(BuildContext context) {
    final moving = s.isActive;
    return Container(
      width: 34, height: 34,
      decoration: BoxDecoration(color: moving ? W.navySoft : W.camelSoft, shape: BoxShape.circle),
      child: Icon(moving ? Icons.local_shipping_rounded : Icons.schedule_rounded, size: 17, color: moving ? W.navy : _camelInk),
    );
  }
}

/// A calm, single-action notice instead of a shouting banner.
class CalmNotice extends StatelessWidget {
  final IconData icon;
  final String title, subtitle, action;
  final VoidCallback onAction;
  const CalmNotice({super.key, required this.icon, required this.title, required this.subtitle, required this.action, required this.onAction});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: W.line)),
        child: Row(children: [
          Icon(icon, color: W.muted, size: 22),
          const SizedBox(width: 14),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600)),
            Text(subtitle, style: const TextStyle(fontSize: 12.5, color: W.muted)),
          ])),
          TextButton(onPressed: onAction, child: Text(action, style: const TextStyle(fontWeight: FontWeight.w700, color: W.navy, fontSize: 15))),
        ]),
      );
}
