import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/models.dart';
import '../i18n.dart';
import '../theme.dart';

/// Calm UI building blocks used on every screen:
/// one focal "now" block, time-grouped lists, plain sentences, quiet confirmations
/// and single-action notices. No status pills, no stacked cards.

const calmGreen = Color(0xFF2FA36B);

/// White card with a hairline border and a soft green shadow, as on the dashboard.
BoxDecoration cardDecoration({double radius = 18, bool accent = false}) => BoxDecoration(
      color: W.card,
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(color: accent ? W.navy.withValues(alpha: .35) : W.line.withValues(alpha: W.dark ? 1 : .8)),
      boxShadow: W.dark ? null : [BoxShadow(color: const Color(0xFF0B3A26).withValues(alpha: .06), blurRadius: 14, offset: const Offset(0, 4))],
    );
Color get calmCamelInk => W.navy;
Color get calmFill => W.cardAlt; // neutral secondary button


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
  if (!w.contains(' ')) return lx('at $w', 'الساعة $w', '$w بجے');
  final first = w.split(' ').first;
  return (first == t('Yesterday') || first == t('Tomorrow')) ? w.replaceFirst(first, first.toLowerCase()) : w;
}

String dateTitle() => DateFormat('EEEE, d MMMM', lx('en', 'ar', 'ur')).format(DateTime.now());

/// What is happening with a shipment, in one plain sentence.
String shipmentSentence(Shipment s) {
  final drv = s.driverName?.split(' ').first;
  final seen = s.lastLocationAt == null ? '' : (lx(' · seen ${DateFormat('HH:mm').format(s.lastLocationAt!.toLocal())}', ' · آخر موقع ${DateFormat('HH:mm').format(s.lastLocationAt!.toLocal())}', ' · آخری بار ${DateFormat('HH:mm').format(s.lastLocationAt!.toLocal())}'));
  return switch (s.status) {
    'REQUESTED' => lx('Being priced now. Quote within 30 min', 'نسعّر طلبك الآن. العرض خلال ٣٠ دقيقة', 'ابھی قیمت لگائی جا رہی ہے۔ 30 منٹ میں کوٹیشن'),
    'QUOTED' => lx('Quote ready for your approval', 'العرض جاهز بانتظار موافقتك', 'کوٹیشن تیار، آپ کی منظوری کی منتظر'),
    'BOOKED' => lx('Booked. Assigning a verified truck', 'تم الحجز. نعيّن شاحنة موثقة', 'بک ہو گیا۔ تصدیق شدہ ٹرک مقرر ہو رہا ہے'),
    'ASSIGNED' => lx('${drv ?? 'Driver'} collects ${whenInSentence(s.pickupAt)}', '${drv ?? 'السائق'} يستلم ${whenInSentence(s.pickupAt)}', '${drv ?? 'ڈرائیور'} ${whenInSentence(s.pickupAt)} لے گا'),
    'EN_ROUTE' => lx('${drv ?? 'Driver'} is on the way to pickup', '${drv ?? 'السائق'} في الطريق إلى موقع الاستلام', '${drv ?? 'ڈرائیور'} پک اپ کی طرف رواں ہے'),
    'NO_CARRIER' => lx('No truck available yet. We will call you with options', 'لا تتوفر شاحنة بعد. سنتصل بك بالخيارات', 'ابھی کوئی ٹرک دستیاب نہیں۔ ہم آپ کو متبادل کے لیے کال کریں گے'),
    'EXPIRED' => lx('Expired. The pickup time passed without a booking', 'انتهى الطلب. مرّ موعد الاستلام دون حجز', 'میعاد ختم۔ بکنگ کے بغیر پک اپ کا وقت گزر گیا'),
    'DISPUTED' => lx('Delivered. A problem is under review', 'تم التسليم. هناك بلاغ قيد المراجعة', 'ڈیلیور ہو گیا۔ ایک مسئلہ زیر جائزہ ہے'),
    'AT_PICKUP' => lx('Truck is at pickup in ${s.pickupCity}', 'الشاحنة في موقع الاستلام', 'ٹرک ${s.pickupCity} میں پک اپ پر ہے'),
    'LOADED' => lx('Loaded. Leaving ${s.pickupCity} soon', 'تم التحميل وتغادر قريباً', 'لوڈ ہو گیا۔ جلد ${s.pickupCity} سے روانہ'),
    'IN_TRANSIT' => lx('On the way to ${s.dropCity}$seen', 'في الطريق إلى ${s.dropCity}$seen', '${s.dropCity} کی طرف رواں$seen'),
    'AT_DROPOFF' => lx('Arrived in ${s.dropCity}. Unloading', 'وصلت ${s.dropCity}. جارٍ التفريغ', '${s.dropCity} پہنچ گیا۔ سامان اتارا جا رہا ہے'),
    'DELIVERED' => lx('Delivered', 'تم التسليم', 'ڈیلیور ہو گیا'),
    'CANCELLED' => lx('Cancelled', 'ملغاة', 'منسوخ'),
    _ => s.statusLabel,
  };
}

/// Page header: a green banner with a small overline, big title and trailing actions,
/// matching the dashboard hero on every screen.
class CalmHeader extends StatelessWidget {
  final String overline, title;
  final List<Widget> actions;
  /// Set when the header sits in a Column without side padding.
  final bool inset;
  // ink/muted are kept for older callers; the banner is always white on green.
  CalmHeader({super.key, required this.overline, required this.title, this.actions = const [], Color? ink, Color? muted, this.inset = false});
  @override
  Widget build(BuildContext context) => Container(
        margin: EdgeInsets.fromLTRB(inset ? 12 : 0, 6, inset ? 12 : 0, 10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          gradient: LinearGradient(begin: AlignmentDirectional.topStart, end: AlignmentDirectional.bottomEnd,
              colors: W.dark ? const [Color(0xFF0A2C1E), Color(0xFF11402C)] : const [Color(0xFF0B3A26), Color(0xFF176B43)]),
          boxShadow: W.dark ? null : [BoxShadow(color: const Color(0xFF0B3A26).withValues(alpha: .18), blurRadius: 16, offset: const Offset(0, 6))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(children: [
          PositionedDirectional(end: -30, top: -40, child: Container(width: 150, height: 150,
              decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: .06)))),
          PositionedDirectional(end: 40, bottom: -60, child: Container(width: 120, height: 120,
              decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: .05)))),
          Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(16, 10, 6, 10),
            child: IconTheme(
              data: const IconThemeData(color: Colors.white),
              child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  if (overline.isNotEmpty) Text(overline, maxLines: 2, overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11.5, color: Colors.white.withValues(alpha: .78))),
                  const SizedBox(height: 1),
                  Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700, letterSpacing: -.5, color: Colors.white, height: 1.15)),
                ])),
                ...actions,
              ]),
            ),
          ),
        ]),
      );
}

/// Section title in sentence case, like "Later today".
class SectionTitle extends StatelessWidget {
  final String text;
  final Widget? trailing;
  final Color color;
  SectionTitle(this.text, {super.key, this.trailing, Color? color}) : color = color ?? W.ink;
  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(4, 14, 4, 6),
        child: Row(children: [
          Expanded(child: Text(text, style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: color, letterSpacing: -.2))),
          ?trailing,
        ]),
      );
}

/// One white group with hairline dividers between rows. Replaces stacks of cards.
class Group extends StatelessWidget {
  final List<Widget> children;
  final Color? color, divider;
  final EdgeInsets padding;
  Group({super.key, required this.children, this.color, this.divider, this.padding = EdgeInsets.zero});
  @override
  Widget build(BuildContext context) => Container(
        padding: padding,
        decoration: color != null ? BoxDecoration(color: color, borderRadius: BorderRadius.circular(18)) : cardDecoration(),
        clipBehavior: Clip.antiAlias,
        child: Column(children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 60, endIndent: 12, color: divider ?? W.line),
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
  Row2({super.key, required this.icon, required this.title, required this.sentence, Color? iconColor,
      this.trailing, this.trailingWidget, this.onTap, Color? ink, Color? muted}) : iconColor = iconColor ?? W.muted, ink = ink ?? W.ink, muted = muted ?? W.muted;
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Padding(
          padding: EdgeInsets.fromLTRB(12, 9, 12, 9),
          child: Row(children: [
            Container(
              width: 36, height: 36,
              decoration: BoxDecoration(color: (iconColor == W.muted ? W.cardAlt : iconColor.withValues(alpha: W.dark ? .18 : .10)), borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, size: 19, color: iconColor == W.muted ? W.ink.withValues(alpha: .7) : iconColor),
            ),
            SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: ink)),
              SizedBox(height: 1),
              Text(sentence, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: muted, height: 1.3)),
            ])),
            if (trailing != null) ...[SizedBox(width: 12), Text(trailing!, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: ink))],
            ?trailingWidget,
          ]),
        ),
      );
}

/// Quiet confirmation: green check + one muted line.
class QuietLine extends StatelessWidget {
  final String text;
  final Color color;
  QuietLine(this.text, {super.key, Color? color}) : color = color ?? W.muted;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(6, 4, 6, 4),
        child: Row(children: [
          Icon(Icons.check_circle, size: 17, color: calmGreen),
          SizedBox(width: 9),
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
  final Color? color, leadColor, divider, secondaryFill, secondaryInk, primaryFill, primaryInk;
  FocusBlock({super.key, required this.lead, this.leadTail, required this.rows, this.secondary, this.primary,
      this.onSecondary, this.onPrimary, this.color, this.leadColor,
      this.divider, this.secondaryFill, this.secondaryInk,
      this.primaryFill, this.primaryInk});
  @override
  Widget build(BuildContext context) => Container(
        padding: EdgeInsets.fromLTRB(0, 10, 0, 12),
        decoration: color != null ? BoxDecoration(color: color, borderRadius: BorderRadius.circular(16)) : cardDecoration(radius: 16, accent: true),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 14),
            child: Row(children: [
              Container(
                padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: (leadColor ?? W.navy).withValues(alpha: W.dark ? .22 : .12), borderRadius: BorderRadius.circular(99)),
                child: Text(lead, style: TextStyle(color: leadColor ?? W.navy, fontWeight: FontWeight.w700, fontSize: 11.5)),
              ),
              if (leadTail != null) ...[SizedBox(width: 8), Expanded(child: Text(leadTail!, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: W.muted, fontSize: 12)))],
            ]),
          ),
          SizedBox(height: 4),
          for (var i = 0; i < rows.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 58, endIndent: 20, color: divider ?? W.cardAlt),
            rows[i],
          ],
          if (primary != null)
            Padding(
              padding: EdgeInsets.fromLTRB(14, 8, 14, 0),
              child: Row(children: [
                if (secondary != null) ...[
                  Expanded(flex: 2, child: FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: secondaryFill ?? W.cardAlt, foregroundColor: secondaryInk ?? W.ink, minimumSize: Size.fromHeight(44)),
                    onPressed: onSecondary, child: Text(secondary!))),
                  SizedBox(width: 12),
                ],
                Expanded(flex: 3, child: FilledButton(
                  style: FilledButton.styleFrom(minimumSize: Size.fromHeight(44), backgroundColor: primaryFill ?? W.navy, foregroundColor: primaryInk ?? W.onNavy),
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
  Notice({super.key, required this.icon, required this.title, required this.sentence, required this.action, required this.onAction});
  @override
  Widget build(BuildContext context) => Container(
        padding: EdgeInsets.fromLTRB(12, 8, 6, 8),
        decoration: cardDecoration(),
        child: Row(children: [
          Container(width: 36, height: 36, decoration: BoxDecoration(color: W.warnSoft, borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, color: W.warn, size: 19)),
          SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
            Text(sentence, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: W.muted)),
          ])),
          TextButton(onPressed: onAction, child: Text(action, style: TextStyle(fontWeight: FontWeight.w700, color: W.navy, fontSize: 14))),
        ]),
      );
}

/// Steps shown calmly: done steps as quiet lines, the current one emphasised, upcoming muted.
class CalmSteps extends StatelessWidget {
  final List<(String label, String? when, int state)> steps; // 2 done, 1 now, 0 later
  final Color ink, muted;
  CalmSteps(this.steps, {super.key, Color? ink, Color? muted}) : ink = ink ?? W.ink, muted = muted ?? W.muted;
  @override
  Widget build(BuildContext context) => Column(children: [
        for (final s in steps)
          Padding(
            padding: EdgeInsets.symmetric(vertical: 7),
            child: Row(children: [
              SizedBox(width: 22, child: switch (s.$3) {
                2 => Icon(Icons.check_circle, size: 18, color: calmGreen),
                1 => Container(width: 12, height: 12, decoration: BoxDecoration(color: W.amber, shape: BoxShape.circle,
                    border: Border.all(color: W.amber.withValues(alpha: .35), width: 4))),
                _ => Container(width: 9, height: 9, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: muted.withValues(alpha: .6), width: 1.5))),
              }),
              SizedBox(width: 12),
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
  HeaderIcon(this.icon, {super.key, required this.onTap, Color? color, this.dot = false}) : color = color ?? Colors.white;
  @override
  Widget build(BuildContext context) => IconButton(
        onPressed: onTap,
        icon: Badge(isLabelVisible: dot, smallSize: 8, backgroundColor: const Color(0xFFE5533D), child: Icon(icon, color: color, size: 27)),
      );
}
