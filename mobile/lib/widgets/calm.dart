import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/models.dart';
import '../i18n.dart';
import '../theme.dart';

/// Calm UI building blocks used on every screen:
/// one focal "now" block, time-grouped lists, plain sentences, quiet confirmations
/// and single-action notices. No status pills, no stacked cards.

const calmGreen = Color(0xFF2FA36B);
const calmCamelInk = Color(0xFF176B43);
const calmFill = Color(0xFFEFF3F0); // neutral secondary button

bool get _ar => L.isAr;

String whenLabel(DateTime? d) {
  if (d == null) return '';
  d = d.toLocal();
  final now = DateTime.now();
  final diff = DateTime(d.year, d.month, d.day).difference(DateTime(now.year, now.month, now.day)).inDays;
  final time = DateFormat('HH:mm').format(d);
  if (diff == 0) return time;
  if (diff == 1) return '${t('Tomorrow')} $time';
  if (diff == -1) return '${t('Yesterday')} $time';
  return '${DateFormat('EEE d MMM').format(d)} $time';
}

/// "at 11:30", "yesterday 11:30", "Tue 8 Dec 07:00" for use inside a sentence.
String whenInSentence(DateTime? d) {
  final w = whenLabel(d);
  if (w.isEmpty) return '';
  if (!w.contains(' ')) return L.isAr ? 'الساعة $w' : 'at $w';
  final first = w.split(' ').first;
  return (first == t('Yesterday') || first == t('Tomorrow')) ? w.replaceFirst(first, first.toLowerCase()) : w;
}

String dateTitle() => DateFormat('EEEE, d MMMM', _ar ? 'ar' : 'en').format(DateTime.now());

/// What is happening with a shipment, in one plain sentence.
String shipmentSentence(Shipment s) {
  final drv = s.driverName?.split(' ').first;
  final seen = s.lastLocationAt == null ? '' : (_ar ? ' · آخر موقع ${DateFormat('HH:mm').format(s.lastLocationAt!.toLocal())}' : ' · seen ${DateFormat('HH:mm').format(s.lastLocationAt!.toLocal())}');
  return switch (s.status) {
    'REQUESTED' => _ar ? 'نسعّر طلبك الآن. العرض خلال ٣٠ دقيقة' : 'Being priced now. Quote within 30 min',
    'QUOTED' => _ar ? 'العرض جاهز بانتظار موافقتك' : 'Quote ready for your approval',
    'BOOKED' => _ar ? 'تم الحجز. نعيّن شاحنة موثقة' : 'Booked. Assigning a verified truck',
    'ASSIGNED' => _ar ? '${drv ?? 'السائق'} يستلم ${whenInSentence(s.pickupAt)}' : '${drv ?? 'Driver'} collects ${whenInSentence(s.pickupAt)}',
    'AT_PICKUP' => _ar ? 'الشاحنة في موقع الاستلام' : 'Truck is at pickup in ${s.pickupCity}',
    'LOADED' => _ar ? 'تم التحميل وتغادر قريباً' : 'Loaded. Leaving ${s.pickupCity} soon',
    'IN_TRANSIT' => _ar ? 'في الطريق إلى ${s.dropCity}$seen' : 'On the way to ${s.dropCity}$seen',
    'AT_DROPOFF' => _ar ? 'وصلت ${s.dropCity}. جارٍ التفريغ' : 'Arrived in ${s.dropCity}. Unloading',
    'DELIVERED' => _ar ? 'تم التسليم' : 'Delivered',
    'CANCELLED' => _ar ? 'ملغاة' : 'Cancelled',
    _ => s.statusLabel,
  };
}

/// Large page header: small date line, big title, trailing actions.
class CalmHeader extends StatelessWidget {
  final String overline, title;
  final List<Widget> actions;
  final Color ink, muted;
  const CalmHeader({super.key, required this.overline, required this.title, this.actions = const [], this.ink = W.ink, this.muted = W.muted});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 10, 14),
        child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(overline, style: TextStyle(fontSize: 14, color: muted)),
            const SizedBox(height: 2),
            Text(title, style: TextStyle(fontSize: 32, fontWeight: FontWeight.w700, letterSpacing: -.6, color: ink, height: 1.1)),
          ])),
          ...actions,
        ]),
      );
}

/// Section title in sentence case, like "Later today".
class SectionTitle extends StatelessWidget {
  final String text;
  final Widget? trailing;
  final Color color;
  const SectionTitle(this.text, {super.key, this.trailing, this.color = W.ink});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 22, 4, 10),
        child: Row(children: [
          Expanded(child: Text(text, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: color, letterSpacing: -.2))),
          ?trailing,
        ]),
      );
}

/// One white group with hairline dividers between rows. Replaces stacks of cards.
class Group extends StatelessWidget {
  final List<Widget> children;
  final Color color, divider;
  final EdgeInsets padding;
  const Group({super.key, required this.children, this.color = Colors.white, this.divider = const Color(0xFFEDF1EE), this.padding = EdgeInsets.zero});
  @override
  Widget build(BuildContext context) => Container(
        padding: padding,
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(20)),
        child: Column(children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 58, endIndent: 16, color: divider),
            children[i],
          ],
        ]),
      );
}

/// A row: small glyph, title, one plain sentence, optional trailing time/amount.
class Row2 extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String title, sentence;
  final String? trailing;
  final Widget? trailingWidget;
  final VoidCallback? onTap;
  final Color ink, muted;
  const Row2({super.key, required this.icon, required this.title, required this.sentence, this.iconColor = W.muted,
      this.trailing, this.trailingWidget, this.onTap, this.ink = W.ink, this.muted = W.muted});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 14, 16, 14),
          child: Row(children: [
            Icon(icon, size: 22, color: iconColor),
            const SizedBox(width: 18),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: ink)),
              const SizedBox(height: 2),
              Text(sentence, style: TextStyle(fontSize: 13.5, color: muted, height: 1.3)),
            ])),
            if (trailing != null) ...[const SizedBox(width: 12), Text(trailing!, style: TextStyle(fontSize: 14, color: ink))],
            ?trailingWidget,
          ]),
        ),
      );
}

/// Quiet confirmation: green check + one muted line.
class QuietLine extends StatelessWidget {
  final String text;
  final Color color;
  const QuietLine(this.text, {super.key, this.color = W.muted});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(6, 4, 6, 4),
        child: Row(children: [
          const Icon(Icons.check_circle, size: 17, color: calmGreen),
          const SizedBox(width: 9),
          Expanded(child: Text(text, style: TextStyle(fontSize: 14, color: color))),
        ]),
      );
}

/// The one focal block of a screen: a coloured lead ("Needs you now · 02:25"),
/// the item(s), and a neutral secondary + solid primary action.
class FocusBlock extends StatelessWidget {
  final String lead;
  final String? leadTail;
  final List<Widget> rows;
  final String? secondary, primary;
  final VoidCallback? onSecondary, onPrimary;
  final Color color, leadColor, divider, secondaryFill, secondaryInk, primaryFill, primaryInk;
  const FocusBlock({super.key, required this.lead, this.leadTail, required this.rows, this.secondary, this.primary,
      this.onSecondary, this.onPrimary, this.color = Colors.white, this.leadColor = calmCamelInk,
      this.divider = const Color(0xFFEDF1EE), this.secondaryFill = calmFill, this.secondaryInk = W.ink,
      this.primaryFill = W.navy, this.primaryInk = Colors.white});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(0, 16, 0, 16),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(22)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Text.rich(TextSpan(children: [
              TextSpan(text: lead, style: TextStyle(color: leadColor, fontWeight: FontWeight.w700)),
              if (leadTail != null) TextSpan(text: '  ·  $leadTail', style: const TextStyle(color: W.muted)),
            ]), style: const TextStyle(fontSize: 15)),
          ),
          const SizedBox(height: 4),
          for (var i = 0; i < rows.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 58, endIndent: 20, color: divider),
            rows[i],
          ],
          if (primary != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
              child: Row(children: [
                if (secondary != null) ...[
                  Expanded(flex: 2, child: FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: secondaryFill, foregroundColor: secondaryInk, minimumSize: const Size.fromHeight(50)),
                    onPressed: onSecondary, child: Text(secondary!))),
                  const SizedBox(width: 12),
                ],
                Expanded(flex: 3, child: FilledButton(
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: primaryFill, foregroundColor: primaryInk),
                  onPressed: onPrimary, child: Text(primary!))),
              ]),
            ),
        ]),
      );
}

/// Calm notice: a sentence and one text action. No warning colours, no exclamation marks.
class Notice extends StatelessWidget {
  final IconData icon;
  final String title, sentence, action;
  final VoidCallback onAction;
  const Notice({super.key, required this.icon, required this.title, required this.sentence, required this.action, required this.onAction});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(18, 12, 8, 12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)),
        child: Row(children: [
          Icon(icon, color: W.muted, size: 22),
          const SizedBox(width: 18),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
            Text(sentence, style: const TextStyle(fontSize: 13.5, color: W.muted)),
          ])),
          TextButton(onPressed: onAction, child: Text(action, style: const TextStyle(fontWeight: FontWeight.w700, color: W.navy, fontSize: 16))),
        ]),
      );
}

/// Steps shown calmly: done steps as quiet lines, the current one emphasised, upcoming muted.
class CalmSteps extends StatelessWidget {
  final List<(String label, String? when, int state)> steps; // 2 done, 1 now, 0 later
  final Color ink, muted;
  const CalmSteps(this.steps, {super.key, this.ink = W.ink, this.muted = W.muted});
  @override
  Widget build(BuildContext context) => Column(children: [
        for (final s in steps)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 7),
            child: Row(children: [
              SizedBox(width: 22, child: switch (s.$3) {
                2 => const Icon(Icons.check_circle, size: 18, color: calmGreen),
                1 => Container(width: 12, height: 12, decoration: BoxDecoration(color: W.amber, shape: BoxShape.circle,
                    border: Border.all(color: W.amber.withValues(alpha: .35), width: 4))),
                _ => Container(width: 9, height: 9, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: muted.withValues(alpha: .6), width: 1.5))),
              }),
              const SizedBox(width: 12),
              Expanded(child: Text(s.$1, style: TextStyle(
                  fontSize: s.$3 == 1 ? 15.5 : 14.5,
                  fontWeight: s.$3 == 1 ? FontWeight.w700 : FontWeight.w400,
                  color: s.$3 == 0 ? muted.withValues(alpha: .75) : (s.$3 == 1 ? ink : muted)))),
              if (s.$2 != null) Text(s.$2!, style: TextStyle(fontSize: 13, color: muted)),
            ]),
          ),
      ]);
}

/// Circular icon button used in headers (+, bell).
class HeaderIcon extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final Color color;
  final bool dot;
  const HeaderIcon(this.icon, {super.key, required this.onTap, this.color = W.navy, this.dot = false});
  @override
  Widget build(BuildContext context) => IconButton(
        onPressed: onTap,
        icon: Badge(isLabelVisible: dot, smallSize: 8, backgroundColor: const Color(0xFFE5533D), child: Icon(icon, color: color, size: 27)),
      );
}
