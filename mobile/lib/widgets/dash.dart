import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart' hide TextDirection;

import '../api/models.dart';
import '../i18n.dart';
import '../theme.dart';

/// Dashboard kit for the home screens of every role (Dec 2026 redesign):
/// a green hero with greeting and KPI tiles, quick-action tiles, a live map card,
/// recent shipments, a month summary, module tiles and a bottom bar with a centre "+".

/// The hero's gradient and landscape as a full-screen background (sign-in, sign-up).
class HeroBackground extends StatelessWidget {
  final Widget child;
  const HeroBackground({super.key, required this.child});
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: _heroColors)),
        child: Stack(children: [
          Positioned(left: 0, right: 0, top: 0, height: 420,
              child: CustomPaint(painter: _ScenePainter(rtl: Directionality.of(context) == TextDirection.rtl))),
          child,
        ]),
      );
}

/// Hero gradient stops, light and dark.
List<Color> get _heroColors => W.dark
    ? const [Color(0xFF082418), Color(0xFF0D3524), Color(0xFF11402C)]
    : const [Color(0xFF0B3A26), Color(0xFF125A39), Color(0xFF176B43)];
Color get heroBase => _heroColors.last;

/// "6.0 t" / "6.0 طن", "176 km" / "176 كم", and a route arrow that points the reading way.
String tons(double v) => lx('${v.toStringAsFixed(1)} t', '${v.toStringAsFixed(1)} طن', '${v.toStringAsFixed(1)} ٹن');
String kms(int v) => lx('$v km', '$v كم', '$v کلومیٹر');
String routeOf(String from, String to) => '${t(from)} ${L.isRtl ? '←' : '→'} ${t(to)}';
/// Plate numbers stay left-to-right inside Arabic text.
String plateOf(String p) => '\u2066$p\u2069';

String greeting() {
  final h = DateTime.now().hour;
  return h < 12 ? t('Good morning') : h < 17 ? t('Good afternoon') : t('Good evening');
}

/// One KPI shown on the hero.
class Kpi {
  final IconData icon;
  final String value, label;
  final VoidCallback? onTap;
  final bool accent;
  /// Optional second line, such as "2 urgent", shown in amber.
  final String? sub;
  const Kpi(this.icon, this.value, this.label, {this.onTap, this.accent = false, this.sub});
}

/// Green hero: brand, bell and language, greeting with role chip, then KPI tiles.
/// The page below it sits on a sheet with rounded top corners (see [DashPage]).
class DashHero extends StatelessWidget {
  final String name, role;
  final IconData roleIcon;
  final List<Kpi> kpis;
  final Widget? bell;
  /// Section screens (like the dispatch board) show a title and subtitle instead of the greeting.
  final String? title, subtitle;
  /// Extra controls on the role row (the driver's online switch, a menu).
  final List<Widget> actions;
  const DashHero({super.key, this.name = '', this.role = '', this.roleIcon = Icons.work_outline_rounded,
      required this.kpis, this.bell, this.title, this.subtitle, this.actions = const []});

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return Container(
      decoration: BoxDecoration(gradient: LinearGradient(begin: AlignmentDirectional.topStart, end: AlignmentDirectional.bottomEnd, colors: _heroColors)),
      child: Stack(children: [
        Positioned.fill(child: CustomPaint(painter: _ScenePainter(rtl: Directionality.of(context) == TextDirection.rtl))),
        Padding(
          padding: EdgeInsets.fromLTRB(14, top + 6, 14, 30),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Expanded(child: _Brand()),
              if (bell != null) SizedBox(width: 44, height: 44, child: _Glass(round: true, child: Center(child: bell!))),
              const SizedBox(width: 6),
              const _LangButton(),
            ]),
            const SizedBox(height: 10),
            Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title ?? '${greeting()}, ${name.split(' ').first}',
                    maxLines: 1, overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w700, letterSpacing: -.2, height: 1.2)),
                const SizedBox(height: 3),
                Row(children: [
                  if (title == null) ...[
                    Icon(roleIcon, size: 13, color: Colors.white.withValues(alpha: .8)),
                    const SizedBox(width: 4),
                  ],
                  Flexible(child: Text(title != null ? (subtitle ?? '') : '$role · ${DateFormat('EEE d MMM', L.code).format(DateTime.now())}',
                      maxLines: 1, overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: Colors.white.withValues(alpha: .8), fontSize: 12, fontWeight: FontWeight.w500))),
                ]),
              ])),
              ...actions,
            ]),
            const SizedBox(height: 12),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (var i = 0; i < kpis.length; i++) ...[
                if (i > 0) const SizedBox(width: 6),
                Expanded(child: _KpiTile(kpis[i])),
              ],
            ]),
          ]),
        ),
      ]),
    );
  }
}

class _Brand extends StatelessWidget {
  const _Brand();
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(10), border: Border.all(color: Colors.white.withValues(alpha: .35), width: 1)),
          child: ClipRRect(borderRadius: BorderRadius.circular(9), child: Image.asset('assets/brand/logo.png', width: 32, height: 32)),
        ),
        const SizedBox(width: 8),
        Flexible(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Text.rich(TextSpan(children: [
            const TextSpan(text: 'Rahelah', style: TextStyle(fontFamily: 'Inter')),
            const TextSpan(text: '  ·  ', style: TextStyle(color: Color(0x80FFFFFF))),
            TextSpan(text: 'راحلة', style: TextStyle(fontFamily: 'PlexArabic', fontWeight: FontWeight.w600, color: Colors.white.withValues(alpha: .95))),
          ]), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700, height: 1.1)),
          Text(t('Freight marketplace · Oman'), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: Colors.white.withValues(alpha: .72), fontSize: 10.5)),
        ])),
      ]);
}

/// Frosted panel used on the hero.
class _Glass extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  final bool round;
  const _Glass({required this.child, this.padding = EdgeInsets.zero, this.round = false});
  @override
  Widget build(BuildContext context) => Container(
        padding: padding,
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: .10),
          shape: round ? BoxShape.circle : BoxShape.rectangle,
          borderRadius: round ? null : BorderRadius.circular(99),
          border: Border.all(color: Colors.white.withValues(alpha: .18)),
        ),
        child: child,
      );
}

class _LangButton extends StatelessWidget {
  const _LangButton();
  @override
  Widget build(BuildContext context) => PopupMenuButton<String>(
        tooltip: t('Language'),
        onSelected: L.set,
        position: PopupMenuPosition.under,
        itemBuilder: (_) => [
          for (final e in L.names.entries)
            CheckedPopupMenuItem(value: e.key, checked: L.code == e.key, child: Text(e.value)),
        ],
        child: _Glass(
          padding: const EdgeInsets.fromLTRB(10, 11, 8, 11),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Text(L.nextName, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600, height: 1)),
            const SizedBox(width: 4),
            const Icon(Icons.language_rounded, size: 16, color: Colors.white),
          ]),
        ),
      );
}

class _KpiTile extends StatelessWidget {
  final Kpi k;
  const _KpiTile(this.k);
  @override
  Widget build(BuildContext context) => Material(
        color: Colors.white.withValues(alpha: .09),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: Colors.white.withValues(alpha: .16))),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: k.onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 72),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(8, 7, 6, 7),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Icon(k.icon, size: 15, color: k.accent ? const Color(0xFF8BE0B0) : Colors.white.withValues(alpha: .85)),
                  const SizedBox(width: 4),
                  Expanded(child: FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart,
                      child: Text(k.value, style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w700, height: 1.1)))),
                ]),
                const SizedBox(height: 3),
                Text(k.label, maxLines: 2, overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: Colors.white.withValues(alpha: .82), fontSize: 10.5, height: 1.2)),
                if (k.sub != null) Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(k.sub!, maxLines: 1, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: Color(0xFFF5CF7A), fontSize: 10.5, fontWeight: FontWeight.w700)),
                ),
              ]),
            ),
          ),
        ),
      );
}

/// Quiet landscape behind the hero: Hajar ridges, a fort, palms and a road.
class _ScenePainter extends CustomPainter {
  final bool rtl;
  _ScenePainter({required this.rtl});
  @override
  void paint(Canvas canvas, Size size) {
    if (rtl) {
      canvas.translate(size.width, 0);
      canvas.scale(-1, 1);
    }
    final w = size.width, h = size.height;
    // Soft sun glow, top end.
    canvas.drawCircle(Offset(w * .82, h * .12), w * .32,
        Paint()..shader = RadialGradient(colors: [Colors.white.withValues(alpha: .13), Colors.white.withValues(alpha: 0)]).createShader(Rect.fromCircle(center: Offset(w * .82, h * .12), radius: w * .32)));

    Path ridge(double base, List<double> peaks, double amp) {
      final p = Path()..moveTo(0, base + amp * .3);
      for (var i = 0; i < peaks.length; i++) {
        final x = w * (i + 1) / peaks.length;
        final cx = w * (i + .5) / peaks.length;
        // Lower on the start side so the greeting stays clean.
        final k = .35 + .65 * (i + 1) / peaks.length;
        p.quadraticBezierTo(cx, base - peaks[i] * amp * k, x, base - (i.isEven ? .25 : .45) * amp * k);
      }
      p..lineTo(w, h)..lineTo(0, h)..close();
      return p;
    }

    final fade = Rect.fromLTWH(0, h * .15, w, h * .45);
    Paint layer(double a) => Paint()..shader = LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter,
        colors: [Colors.white.withValues(alpha: a), Colors.white.withValues(alpha: 0)]).createShader(fade);
    canvas.drawPath(ridge(h * .40, [.6, 1.0, .7, 1.15, .8, .9, .7], h * .22), layer(.09));
    canvas.drawPath(ridge(h * .47, [.8, .5, 1.0, .6, .85, .7], h * .14), layer(.08));

    // Fort on the ridge.
    final fort = Paint()..color = Colors.white.withValues(alpha: .08);
    final fx = w * .63, fy = h * .36;
    canvas.drawRect(Rect.fromLTWH(fx, fy, w * .09, h * .05), fort);
    canvas.drawRect(Rect.fromLTWH(fx - w * .012, fy - h * .025, w * .03, h * .075), fort);
    canvas.drawRect(Rect.fromLTWH(fx + w * .08, fy - h * .02, w * .025, h * .07), fort);

    // Palms.
    final palm = Paint()..color = Colors.white.withValues(alpha: .07)..strokeWidth = 2..style = PaintingStyle.stroke..strokeCap = StrokeCap.round;
    for (final (px, py, s) in [(.52, .44, 1.0), (.90, .41, 1.2), (.96, .45, .9)]) {
      final base = Offset(w * px, h * py), topp = Offset(w * px + 3 * s, h * py - 30 * s);
      canvas.drawLine(base, topp, palm);
      for (final a in [-2.6, -2.0, -1.2, -.6, -.1]) {
        canvas.drawLine(topp, topp + Offset(math.cos(a) * 14 * s, math.sin(a) * 9 * s + 6 * s), palm);
      }
    }

  }

  @override
  bool shouldRepaint(covariant _ScenePainter old) => old.rtl != rtl;
}

/// Hero on top, page content on a sheet with rounded top corners.
class DashPage extends StatelessWidget {
  final Widget hero;
  final List<Widget> children;
  final Future<void> Function() onRefresh;
  const DashPage({super.key, required this.hero, required this.children, required this.onRefresh});
  @override
  Widget build(BuildContext context) => ColoredBox(
        color: W.bg,
        child: RefreshIndicator(
          onRefresh: onRefresh,
          edgeOffset: MediaQuery.paddingOf(context).top,
          child: ListView(padding: EdgeInsets.zero, children: [
            ColoredBox(
              color: heroBase,
              child: Column(children: [
                hero,
                Container(
                  transform: Matrix4.translationValues(0, -1, 0),
                  padding: const EdgeInsets.fromLTRB(12, 12, 12, 20),
                  decoration: BoxDecoration(color: W.bg, borderRadius: const BorderRadius.vertical(top: Radius.circular(22))),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
                ),
              ]),
            ),
          ]),
        ),
      );
}

/// Section heading with an optional "View all".
class DashSection extends StatelessWidget {
  final String title;
  final IconData? icon;
  final VoidCallback? onAll;
  const DashSection(this.title, {super.key, this.icon, this.onAll});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 12, 0, 4),
        child: Row(children: [
          if (icon != null) ...[Icon(icon, size: 18, color: W.navy), const SizedBox(width: 6)],
          Expanded(child: Text(title, style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: W.ink))),
          if (onAll != null)
            TextButton(
              onPressed: onAll,
              style: TextButton.styleFrom(foregroundColor: W.navy, visualDensity: VisualDensity.compact),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Text(t('View all'), style: const TextStyle(fontWeight: FontWeight.w600)),
                Icon(Directionality.of(context) == TextDirection.rtl ? Icons.chevron_left : Icons.chevron_right, size: 18),
              ]),
            ),
        ]),
      );
}

BoxDecoration dashCard({double radius = 14}) => BoxDecoration(
      color: W.card,
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(color: W.line.withValues(alpha: W.dark ? 1 : .7)),
      boxShadow: W.dark ? null : [BoxShadow(color: const Color(0xFF0B3A26).withValues(alpha: .06), blurRadius: 8, offset: const Offset(0, 2))],
    );

/// One quick action. The first one in a row is usually [primary].
class QuickAction {
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final bool primary;
  final int badge;
  final Widget? trailing;
  const QuickAction(this.icon, this.label, this.onTap, {this.primary = false, this.badge = 0, this.trailing});
}

/// A row of equal tiles: icon above a two-line label.
class QuickActions extends StatelessWidget {
  final List<QuickAction> items;
  final double height;
  const QuickActions(this.items, {super.key, this.height = 68});
  @override
  Widget build(BuildContext context) => IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (var i = 0; i < items.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(child: _ActionTile(items[i], height)),
        ],
      ]));
}

class _ActionTile extends StatelessWidget {
  final QuickAction a;
  final double height;
  const _ActionTile(this.a, this.height);
  @override
  Widget build(BuildContext context) {
    final fg = a.primary ? W.onNavy : W.ink;
    return Stack(clipBehavior: Clip.none, fit: StackFit.passthrough, children: [
      Container(
        constraints: BoxConstraints(minHeight: height),
        decoration: a.primary
            ? BoxDecoration(
                gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter,
                    colors: W.dark ? [const Color(0xFF2E8A5C), const Color(0xFF1C6A44)] : [const Color(0xFF1C7A4D), const Color(0xFF125A39)]),
                borderRadius: BorderRadius.circular(14),
                boxShadow: [BoxShadow(color: const Color(0xFF176B43).withValues(alpha: .22), blurRadius: 8, offset: const Offset(0, 3))])
            : dashCard(radius: 14),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: a.onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                a.trailing ?? Icon(a.icon, size: 22, color: a.primary ? Colors.white : W.navy),
                const SizedBox(height: 5),
                () {
                  final text = Text(a.label, maxLines: 2, textAlign: TextAlign.center, overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11.5, height: 1.15, fontWeight: FontWeight.w600, color: a.primary ? Colors.white : fg));
                  // A single long word shrinks rather than breaking mid-word.
                  return a.label.contains(' ') ? text : FittedBox(fit: BoxFit.scaleDown, child: text);
                }(),
              ]),
            ),
          ),
        ),
      ),
      if (a.badge > 0)
        PositionedDirectional(
          top: -5, end: -3,
          child: Container(
            constraints: const BoxConstraints(minWidth: 20),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(color: const Color(0xFFD93B2B), borderRadius: BorderRadius.circular(99), border: Border.all(color: W.bg, width: 2)),
            child: Text('${a.badge}', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
          ),
        ),
    ]);
  }
}

/// Small progress ring with "6/30" inside, for compliance tiles.
class ProgressRing extends StatelessWidget {
  final int done, total;
  const ProgressRing(this.done, this.total, {super.key});
  @override
  Widget build(BuildContext context) => SizedBox(
        width: 34, height: 34,
        child: Stack(alignment: Alignment.center, children: [
          CircularProgressIndicator(value: total == 0 ? 0 : done / total, strokeWidth: 3.5, backgroundColor: W.line, color: W.navy),
          Text('$done/$total', style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w700, color: W.ink)),
        ]),
      );
}

// ---------------------------------------------------------------------------
// Status colours

(Color bg, Color fg) statusColors(String status) => switch (status) {
      'REQUESTED' => (W.dark ? const Color(0xFF4A3510) : const Color(0xFFFDEBCB), W.dark ? const Color(0xFFFFD58A) : const Color(0xFF8A5300)),
      'QUOTED' => (W.infoSoft, W.info),
      'BOOKED' => (W.dark ? const Color(0xFF2E2A4A) : const Color(0xFFEDE9FB), W.dark ? const Color(0xFFCBC2FF) : const Color(0xFF5B45B8)),
      'DELIVERED' || 'EXPIRED' => (W.cardAlt, W.muted),
      'CANCELLED' || 'NO_CARRIER' || 'DISPUTED' => (W.dark ? const Color(0xFF4A1E1A) : const Color(0xFFFBE6E3), W.dark ? const Color(0xFFFFB4AA) : const Color(0xFFB3261E)),
      _ => (W.dark ? const Color(0xFF1C3D2B) : const Color(0xFFDDF3E6), W.dark ? const Color(0xFF8BE0B0) : const Color(0xFF136B3E)),
    };

class StatusPill extends StatelessWidget {
  final String status;
  final bool onDark;
  const StatusPill(this.status, {super.key, this.onDark = false});
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = onDark ? (const Color(0xFF2FA36B).withValues(alpha: .28), const Color(0xFF9BF0C0)) : statusColors(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Text(t(statusLabels[status] ?? status), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: fg)),
    );
  }
}

// ---------------------------------------------------------------------------
// Recent shipments

String _dateShort(DateTime? d) => d == null ? '' : DateFormat('d MMM · HH:mm', L.code).format(d);

class ShipmentRow extends StatelessWidget {
  final Shipment s;
  final VoidCallback? onTap;
  final String? subtitle;
  const ShipmentRow(this.s, {super.key, this.onTap, this.subtitle});
  @override
  Widget build(BuildContext context) {
    final (_, accent) = statusColors(s.status);
    final muted = TextStyle(fontSize: 11.5, color: W.muted);
    return Container(
      margin: const EdgeInsets.only(bottom: 6),
      decoration: dashCard(radius: 12),
      clipBehavior: Clip.antiAlias,
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: onTap,
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Container(width: 4, color: accent.withValues(alpha: .9)),
              Expanded(child: Padding(
                padding: const EdgeInsetsDirectional.fromSTEB(10, 8, 4, 8),
                child: Row(children: [
                  Container(
                    width: 36, height: 36,
                    decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(12)),
                    child: Icon(s.isActive ? Icons.local_shipping_outlined : Icons.inventory_2_outlined, color: W.navy, size: 19),
                  ),
                  const SizedBox(width: 10),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Text(s.ref, maxLines: 1, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: W.ink)),
                      const SizedBox(width: 6),
                      Expanded(child: Text(routeOf(s.pickupCity, s.dropCity), maxLines: 1, overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12.5, color: W.ink.withValues(alpha: .8)))),
                      const SizedBox(width: 6),
                      StatusPill(s.status),
                    ]),
                    const SizedBox(height: 3),
                    Wrap(spacing: 12, runSpacing: 2, children: [
                      Row(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.scale_outlined, size: 14, color: W.muted), const SizedBox(width: 4), Text(tons(s.weightT), style: muted)]),
                      if (s.pickupAt != null)
                        Row(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.event_outlined, size: 14, color: W.muted), const SizedBox(width: 4), Text(_dateShort(s.pickupAt), style: muted)]),
                      if (subtitle != null) Text(subtitle!, style: muted),
                    ]),
                  ])),
                  Icon(Directionality.of(context) == TextDirection.rtl ? Icons.chevron_left : Icons.chevron_right, color: W.muted),
                ]),
              )),
            ]),
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Month summary

class MonthStat {
  final String label, value;
  final String? delta;
  final bool up;
  const MonthStat(this.label, this.value, {this.delta, this.up = true});
}

class MonthCard extends StatelessWidget {
  final String title;
  final List<MonthStat> stats;
  const MonthCard({super.key, required this.title, required this.stats});
  @override
  Widget build(BuildContext context) {
    Widget cell(MonthStat s) => Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11, color: W.muted)),
            const SizedBox(height: 2),
            Row(children: [
              Flexible(child: FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart,
                  child: Text(s.value, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: W.ink)))),
              if (s.delta != null) ...[
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(color: (s.up ? const Color(0xFF2FA36B) : const Color(0xFFD93B2B)).withValues(alpha: .14), borderRadius: BorderRadius.circular(99)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(s.up ? Icons.arrow_drop_up_rounded : Icons.arrow_drop_down_rounded, size: 16, color: s.up ? const Color(0xFF2FA36B) : const Color(0xFFD93B2B)),
                    Text(s.delta!, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: s.up ? const Color(0xFF2FA36B) : const Color(0xFFD93B2B))),
                  ]),
                ),
              ],
            ]),
          ]),
        );
    final rows = <List<MonthStat>>[for (var i = 0; i < stats.length; i += 2) stats.sublist(i, math.min(i + 2, stats.length))];
    return Container(
      decoration: dashCard().copyWith(
        gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter,
            colors: W.dark ? [W.card, const Color(0xFF16261D)] : [Colors.white, const Color(0xFFF0F8F3)]),
      ),
      padding: const EdgeInsets.fromLTRB(2, 8, 2, 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Row(children: [
            Icon(Icons.bar_chart_rounded, color: W.navy, size: 18),
            const SizedBox(width: 6),
            Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: W.ink)),
          ]),
        ),
        for (var r = 0; r < rows.length; r++) ...[
          if (r > 0) Divider(height: 1, indent: 10, endIndent: 10, color: W.line),
          IntrinsicHeight(child: Row(children: [
            for (var i = 0; i < rows[r].length; i++) ...[
              if (i > 0) VerticalDivider(width: 1, indent: 10, endIndent: 10, color: W.line),
              Expanded(child: cell(rows[r][i])),
            ],
          ])),
        ],
      ]),
    );
  }
}

// ---------------------------------------------------------------------------
// Live map card

/// Approximate coastline of northern Oman (Batinah to Sur), lat/lng.
const _coast = <List<double>>[
  [25.40, 56.20], [25.00, 56.35], [24.75, 56.47], [24.50, 56.60], [24.35, 56.73], [24.20, 56.88], [24.05, 57.05],
  [23.90, 57.25], [23.80, 57.45], [23.72, 57.70], [23.68, 57.88], [23.65, 58.10], [23.62, 58.28], [23.64, 58.45],
  [23.60, 58.60], [23.50, 58.75], [23.30, 58.92], [23.05, 59.10], [22.80, 59.32], [22.57, 59.53], [22.35, 59.80], [22.00, 59.90],
];

/// A schematic live map of the Oman corridor with each live shipment's route.
/// Drawn on the phone, so it works offline and matches light and dark.
class LiveShipmentsCard extends StatefulWidget {
  final List<Shipment> live;
  final void Function(Shipment) onOpen;
  final VoidCallback? onExpand;
  final String title;
  const LiveShipmentsCard({super.key, required this.live, required this.onOpen, this.onExpand, required this.title});
  @override
  State<LiveShipmentsCard> createState() => _LiveShipmentsCardState();
}

class _LiveShipmentsCardState extends State<LiveShipmentsCard> {
  int _page = 0;
  final _pc = PageController();

  @override
  void dispose() {
    _pc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final live = widget.live;
    return Column(children: [
      Container(
        decoration: dashCard(),
        clipBehavior: Clip.antiAlias,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 10, 8),
            child: Row(children: [
              Icon(Icons.sensors_rounded, color: W.navy, size: 18),
              const SizedBox(width: 6),
              Expanded(child: Text(widget.title, maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: W.ink))),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(99)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  Container(width: 7, height: 7, decoration: const BoxDecoration(color: Color(0xFF2FA36B), shape: BoxShape.circle)),
                  const SizedBox(width: 6),
                  Text(lx('Live · ${live.length}', 'مباشر · ${live.length}', 'لائیو · ${live.length}'),
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: W.navy)),
                ]),
              ),
            ]),
          ),
          SizedBox(
            height: 150,
            child: live.isEmpty
                ? Stack(children: [
                    Positioned.fill(child: CustomPaint(painter: _MapPainter(null, rtl: Directionality.of(context) == TextDirection.rtl, focusAll: true))),
                    Center(child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      decoration: BoxDecoration(color: const Color(0xCC0B2A1D), borderRadius: BorderRadius.circular(99)),
                      child: Text(t('No trucks on the road right now'), style: const TextStyle(color: Colors.white, fontSize: 13)),
                    )),
                  ])
                : PageView.builder(
                    controller: _pc,
                    itemCount: live.length,
                    onPageChanged: (i) => setState(() => _page = i),
                    itemBuilder: (_, i) => _LiveSlide(live[i], onOpen: () => widget.onOpen(live[i]), onExpand: widget.onExpand),
                  ),
          ),
        ]),
      ),
      if (live.length > 1)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            for (var i = 0; i < math.min(live.length, 8); i++)
              AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                margin: const EdgeInsets.symmetric(horizontal: 3),
                width: i == _page ? 18 : 7, height: 7,
                decoration: BoxDecoration(color: i == _page ? W.navy : W.line, borderRadius: BorderRadius.circular(99)),
              ),
          ]),
        ),
    ]);
  }
}

class _LiveSlide extends StatelessWidget {
  final Shipment s;
  final VoidCallback onOpen;
  final VoidCallback? onExpand;
  const _LiveSlide(this.s, {required this.onOpen, this.onExpand});

  String _eta() {
    final e = estimatedArrival(s);
    return e == null ? '—' : DateFormat('HH:mm').format(e);
  }

  @override
  Widget build(BuildContext context) {
    final rtl = Directionality.of(context) == TextDirection.rtl;
    const ink = Colors.white;
    final soft = Colors.white.withValues(alpha: .78);
    Widget line(IconData i, String text) => Padding(
          padding: const EdgeInsets.only(top: 3),
          child: Row(children: [
            Icon(i, size: 13, color: soft),
            const SizedBox(width: 5),
            Expanded(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: soft, fontSize: 11.5))),
          ]),
        );
    return GestureDetector(
      onTap: onOpen,
      child: Stack(children: [
        Positioned.fill(child: CustomPaint(painter: _MapPainter(s, rtl: rtl))),
        PositionedDirectional(
          top: 8, bottom: 8, end: 8, width: 158,
          child: Container(
            padding: const EdgeInsets.fromLTRB(10, 6, 8, 6),
            decoration: BoxDecoration(
              color: const Color(0xE60B2A1D),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFF2FA36B).withValues(alpha: .45)),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
              Row(children: [
                Flexible(child: Text(s.ref, maxLines: 1, style: const TextStyle(color: ink, fontSize: 13.5, fontWeight: FontWeight.w700))),
                const SizedBox(width: 6),
                Flexible(child: StatusPill(s.status, onDark: true)),
              ]),
              const SizedBox(height: 3),
              Text(routeOf(s.pickupCity, s.dropCity), maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: ink, fontSize: 12.5, fontWeight: FontWeight.w600)),
              line(Icons.inventory_2_outlined, t(s.cargoLabel)),
              line(Icons.scale_outlined, '${tons(s.weightT)}${s.plate == null ? '' : ' · ${plateOf(s.plate!)}'}'),
              line(Icons.schedule_rounded, '${t('ETA')} ${_eta()}'),
            ]),
          ),
        ),
        if (onExpand != null)
          PositionedDirectional(
            start: 6, bottom: 6,
            child: Material(
              color: const Color(0xCC0B2A1D),
              shape: const CircleBorder(),
              child: IconButton(onPressed: onExpand, visualDensity: VisualDensity.compact, icon: const Icon(Icons.open_in_full_rounded, size: 16, color: Colors.white), tooltip: t('Open map')),
            ),
          ),
      ]),
    );
  }
}

/// How far along the route the truck is, 0..1, from its status.
/// How far along the road a load is, 0..1. Uses the truck's last GPS fix against the pickup and drop-off
/// points when the server has them, otherwise the reported status.
double journeyFraction(Shipment s) {
  final byStatus = switch (s.status) {
    'IN_TRANSIT' => .55,
    'AT_DROPOFF' => .97,
    'LOADED' => .06,
    _ => 0.0,
  };
  if (s.status != 'IN_TRANSIT' || s.lastLat == null || s.lastLng == null || s.pickupLat == null || s.pickupLng == null || s.dropLat == null || s.dropLng == null) {
    return byStatus;
  }
  final total = kmBetween(s.pickupLat!, s.pickupLng!, s.dropLat!, s.dropLng!);
  if (total < 1) return byStatus;
  final left = kmBetween(s.lastLat!, s.lastLng!, s.dropLat!, s.dropLng!);
  return (1 - left / total).clamp(.05, .95);
}

/// Great-circle distance in km.
double kmBetween(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0, d = math.pi / 180;
  final a = math.pow(math.sin((lat2 - lat1) * d / 2), 2) + math.cos(lat1 * d) * math.cos(lat2 * d) * math.pow(math.sin((lng2 - lng1) * d / 2), 2);
  return 2 * r * math.asin(math.sqrt(a));
}

/// Estimated arrival at drop-off from the route distance, progress and a 65 km/h average; null when the
/// distance is not known (no guessing).
DateTime? estimatedArrival(Shipment s) {
  final km = s.distanceKm;
  if (km == null || s.status == 'DELIVERED' || s.status == 'CANCELLED') return null;
  if (s.status == 'ASSIGNED' && s.pickupAt != null && s.pickupAt!.isAfter(DateTime.now())) {
    return s.pickupAt!.add(Duration(minutes: (km / 65 * 60).round() + 60));
  }
  final mins = (km * (1 - journeyFraction(s)) / 65 * 60).round() + (const ['ASSIGNED', 'EN_ROUTE', 'AT_PICKUP'].contains(s.status) ? 45 : 0);
  return DateTime.now().add(Duration(minutes: math.max(5, mins)));
}

class _MapPainter extends CustomPainter {
  final Shipment? s;
  final bool rtl, focusAll;
  final double panelWidth;
  _MapPainter(this.s, {required this.rtl, this.focusAll = false, this.panelWidth = 172});

  @override
  void paint(Canvas canvas, Size size) {
    final dark = W.dark;
    // Fit the shipment's two cities (or the whole corridor) into the part of the card not under the panel.
    final panel = focusAll ? 0.0 : panelWidth;
    final top = size.height > 260 ? 70.0 : 26.0;
    final focus = rtl ? Rect.fromLTWH(panel + 24, top, size.width - panel - 48, size.height - top - 26) : Rect.fromLTWH(24, top, size.width - panel - 48, size.height - top - 26);
    final pts = s == null
        ? [cityCoords['Sohar']!, cityCoords['Muscat']!, cityCoords['Nizwa']!]
        : [cityCoords[s!.pickupCity] ?? cityCoords['Other']!, cityCoords[s!.dropCity] ?? cityCoords['Other']!];
    var minLat = pts.map((p) => p[0]).reduce(math.min), maxLat = pts.map((p) => p[0]).reduce(math.max);
    var minLng = pts.map((p) => p[1]).reduce(math.min), maxLng = pts.map((p) => p[1]).reduce(math.max);
    // Keep a sensible minimum span so short hops do not zoom in too far.
    const minSpan = .9;
    if (maxLat - minLat < minSpan) { final c = (maxLat + minLat) / 2; minLat = c - minSpan / 2; maxLat = c + minSpan / 2; }
    if (maxLng - minLng < minSpan) { final c = (maxLng + minLng) / 2; minLng = c - minSpan / 2; maxLng = c + minSpan / 2; }
    const k = .916; // cos(23.6°)
    final scale = math.min(focus.width / ((maxLng - minLng) * k), focus.height / (maxLat - minLat));
    final cx = (minLng + maxLng) / 2, cy = (minLat + maxLat) / 2;
    Offset p(List<double> ll) => Offset(focus.center.dx + (ll[1] - cx) * k * scale, focus.center.dy - (ll[0] - cy) * scale);

    // Land.
    final full = Offset.zero & size;
    canvas.drawRect(full, Paint()..shader = LinearGradient(begin: Alignment.bottomLeft, end: Alignment.topRight,
        colors: dark ? const [Color(0xFF1A1F1A), Color(0xFF232A22)] : const [Color(0xFFE9E3D3), Color(0xFFDCD6C2)]).createShader(full));
    // Hajar ridges: soft parallel strokes inland.
    final ridge = Paint()..style = PaintingStyle.stroke..strokeWidth = 1.1..color = (dark ? Colors.white : const Color(0xFF6E5E3A)).withValues(alpha: dark ? .05 : .10);
    for (var i = 0; i < 7; i++) {
      final path = Path();
      for (var j = 0; j <= 12; j++) {
        final lng = 56.0 + j * .35, lat = 23.35 - i * .12 - (j - 6).abs() * .05 + math.sin(j * 1.7 + i) * .04;
        final o = p([lat, lng]);
        j == 0 ? path.moveTo(o.dx, o.dy) : path.lineTo(o.dx, o.dy);
      }
      canvas.drawPath(path, ridge);
    }
    // Sea: the coast plus the far north-east corner.
    final sea = Path()..moveTo(p(_coast.first).dx, p(_coast.first).dy);
    for (final c in _coast.skip(1)) { final o = p(c); sea.lineTo(o.dx, o.dy); }
    final ne = p([27.5, 61.5]);
    sea..lineTo(ne.dx, p(_coast.last).dy)..lineTo(ne.dx, ne.dy)..lineTo(p(_coast.first).dx, ne.dy)..close();
    canvas.drawPath(sea, Paint()..shader = LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft,
        colors: dark ? const [Color(0xFF0B2533), Color(0xFF113445)] : const [Color(0xFF7FB7CF), Color(0xFFA9D3E2)]).createShader(full));
    canvas.drawPath(sea, Paint()..style = PaintingStyle.stroke..strokeWidth = 1.2..color = (dark ? Colors.white : Colors.white).withValues(alpha: dark ? .12 : .7));

    // Main roads between the corridor cities.
    final road = Paint()..style = PaintingStyle.stroke..strokeWidth = 1.4..color = (dark ? Colors.white : const Color(0xFF8C7A55)).withValues(alpha: dark ? .12 : .35);
    for (final (a, b) in [('Sohar', 'Barka'), ('Barka', 'Muscat'), ('Muscat', 'Nizwa'), ('Barka', 'Nizwa'), ('Muscat', 'Sur'), ('Sohar', 'Ibri'), ('Ibri', 'Nizwa')]) {
      canvas.drawLine(p(cityCoords[a]!), p(cityCoords[b]!), road);
    }

    void label(Offset at, String text, {bool strong = false}) {
      final tp = TextPainter(
        text: TextSpan(text: text, style: TextStyle(fontSize: strong ? 12 : 10.5, fontWeight: strong ? FontWeight.w700 : FontWeight.w500,
            color: strong ? Colors.white : (dark ? Colors.white70 : const Color(0xFF4A4234)), fontFamily: 'Inter', fontFamilyFallback: const ['PlexArabic'])),
        textDirection: TextDirection.ltr,
      )..layout();
      final r = RRect.fromRectAndRadius(Rect.fromCenter(center: at + Offset(0, strong ? -24 : 12), width: tp.width + (strong ? 14 : 0), height: tp.height + (strong ? 6 : 0)), const Radius.circular(99));
      if (strong) canvas.drawRRect(r, Paint()..color = const Color(0xE60B2A1D));
      tp.paint(canvas, r.center - Offset(tp.width / 2, tp.height / 2));
    }

    // Quiet city dots.
    final shown = <String>{if (s != null) s!.pickupCity, if (s != null) s!.dropCity};
    for (final c in ['Sohar', 'Barka', 'Muscat', 'Nizwa', 'Sur', 'Ibri']) {
      if (shown.contains(c)) continue;
      final o = p(cityCoords[c]!);
      if (!full.contains(o)) continue;
      if (panel > 0 && (rtl ? o.dx < panel + 20 : o.dx > size.width - panel - 20)) continue;
      canvas.drawCircle(o, 3, Paint()..color = dark ? Colors.white38 : const Color(0xFF8C7A55));
      label(o, t(c));
    }
    if (s == null) return;

    // Route with a soft glow, done part brighter, truck at its position.
    final a = p(cityCoords[s!.pickupCity] ?? cityCoords['Other']!), b = p(cityCoords[s!.dropCity] ?? cityCoords['Other']!);
    final mid = Offset((a.dx + b.dx) / 2, (a.dy + b.dy) / 2) + Offset(-(b.dy - a.dy), b.dx - a.dx) * .12;
    final route = Path()..moveTo(a.dx, a.dy)..quadraticBezierTo(mid.dx, mid.dy, b.dx, b.dy);
    canvas.drawPath(route, Paint()..style = PaintingStyle.stroke..strokeWidth = 10..strokeCap = StrokeCap.round..color = const Color(0xFF2FA36B).withValues(alpha: .22));
    canvas.drawPath(route, Paint()..style = PaintingStyle.stroke..strokeWidth = 3..strokeCap = StrokeCap.round..color = const Color(0xFF7FD9A5).withValues(alpha: dark ? .55 : .9));
    final f = journeyFraction(s!);
    Offset on(double t) => Offset(
          (1 - t) * (1 - t) * a.dx + 2 * (1 - t) * t * mid.dx + t * t * b.dx,
          (1 - t) * (1 - t) * a.dy + 2 * (1 - t) * t * mid.dy + t * t * b.dy);
    if (f > 0) {
      final done = Path()..moveTo(a.dx, a.dy);
      for (var i = 1; i <= 24; i++) { final o = on(f * i / 24); done.lineTo(o.dx, o.dy); }
      canvas.drawPath(done, Paint()..style = PaintingStyle.stroke..strokeWidth = 4..strokeCap = StrokeCap.round..color = const Color(0xFF176B43));
    }
    // Pins.
    void pin(Offset o, Color c) {
      canvas.drawCircle(o, 11, Paint()..color = c.withValues(alpha: .25));
      canvas.drawCircle(o, 6.5, Paint()..color = c);
      canvas.drawCircle(o, 6.5, Paint()..style = PaintingStyle.stroke..strokeWidth = 2..color = Colors.white);
    }
    pin(a, const Color(0xFF2FA36B));
    pin(b, const Color(0xFFE0A030));
    label(a, t(s!.pickupCity), strong: true);
    label(b, t(s!.dropCity), strong: true);
    if (s!.id.isEmpty) return;
    // Truck.
    final tr = s!.lastLat != null && s!.lastLng != null && s!.status == 'IN_TRANSIT' ? p([s!.lastLat!, s!.lastLng!]) : on(f);
    canvas.drawCircle(tr, 16, Paint()..color = const Color(0xFF2FA36B).withValues(alpha: .25));
    canvas.drawCircle(tr, 12, Paint()..color = Colors.white);
    final icon = Icons.local_shipping_rounded;
    final tp = TextPainter(
      text: TextSpan(text: String.fromCharCode(icon.codePoint), style: TextStyle(fontSize: 15, fontFamily: icon.fontFamily, package: icon.fontPackage, color: const Color(0xFF176B43))),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, tr - Offset(tp.width / 2, tp.height / 2));
  }

  @override
  bool shouldRepaint(covariant _MapPainter old) => old.s?.raw != s?.raw || old.rtl != rtl;
}

/// The same schematic corridor map, full size, for one shipment (tracking screen header).
class SchematicMap extends StatelessWidget {
  final Shipment s;
  const SchematicMap(this.s, {super.key});
  /// Just a route, before a shipment exists (booking form).
  SchematicMap.route(String from, String to, {super.key})
      : s = Shipment({'id': '', 'ref': '', 'status': 'BOOKED', 'pickupCity': from, 'dropCity': to, 'pickupAddress': '', 'dropAddress': '',
          'cargoType': 'OTHER', 'truckType': 'DYNA', 'weightT': 0});
  @override
  Widget build(BuildContext context) => CustomPaint(painter: _MapPainter(s, rtl: Directionality.of(context) == TextDirection.rtl, panelWidth: 0));
}

/// Horizontal status stepper: done steps filled, current one highlighted.
class TrackStepper extends StatelessWidget {
  final List<(String label, IconData icon)> steps;
  final int current; // index of the current step; steps.length when all done
  const TrackStepper({super.key, required this.steps, required this.current});
  @override
  Widget build(BuildContext context) {
    const green = Color(0xFF176B43);
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (var i = 0; i < steps.length; i++)
        Expanded(child: Column(children: [
          Row(children: [
            Expanded(child: i == 0 ? const SizedBox() : Container(height: 3, color: i <= current ? green : W.line)),
            Container(
              width: 30, height: 30,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: i < current ? green : i == current ? (W.dark ? const Color(0xFF1C3D2B) : const Color(0xFFDDF3E6)) : W.cardAlt,
                border: Border.all(color: i <= current ? green : W.line, width: i == current ? 2.5 : 1),
              ),
              child: Icon(i < current ? Icons.check_rounded : steps[i].$2, size: 16, color: i < current ? Colors.white : i == current ? green : W.muted),
            ),
            Expanded(child: i == steps.length - 1 ? const SizedBox() : Container(height: 3, color: i < current ? green : W.line)),
          ]),
          const SizedBox(height: 6),
          Text(steps[i].$1, textAlign: TextAlign.center, maxLines: 2,
              style: TextStyle(fontSize: 11, height: 1.2, fontWeight: i == current ? FontWeight.w700 : FontWeight.w500, color: i <= current ? W.ink : W.muted)),
        ])),
    ]);
  }
}

/// Label over value columns separated by hairlines (cargo, weight, distance, ETA).
class FactsRow extends StatelessWidget {
  final List<(IconData icon, String label, String value)> facts;
  const FactsRow(this.facts, {super.key});
  @override
  Widget build(BuildContext context) => IntrinsicHeight(
        child: Row(children: [
          for (var i = 0; i < facts.length; i++) ...[
            if (i > 0) VerticalDivider(width: 17, color: W.line),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Icon(facts[i].$1, size: 14, color: W.navy),
                const SizedBox(width: 4),
                Flexible(child: Text(facts[i].$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, color: W.muted))),
              ]),
              const SizedBox(height: 4),
              Text(facts[i].$3, maxLines: 2, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: W.ink)),
            ])),
          ],
        ]),
      );
}

/// Donut with a big number inside and a legend beside it.
class DonutCard extends StatelessWidget {
  final String title, center, centerLabel;
  final IconData icon;
  final List<(String label, int value, Color color)> parts;
  final Widget? footer;
  const DonutCard({super.key, required this.title, required this.icon, required this.center, required this.centerLabel, required this.parts, this.footer});
  @override
  Widget build(BuildContext context) {
    final total = parts.fold<int>(0, (a, p) => a + p.$2);
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: dashCard(),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(icon, size: 20, color: W.navy),
          const SizedBox(width: 8),
          Expanded(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: W.ink))),
        ]),
        const SizedBox(height: 12),
        Row(children: [
          SizedBox(
            width: 92, height: 92,
            child: CustomPaint(
              painter: _DonutPainter([for (final p in parts) (total == 0 ? 0.0 : p.$2 / total, p.$3)], W.line),
              child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text(center, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: W.ink, height: 1.1)),
                Text(centerLabel, style: TextStyle(fontSize: 10.5, color: W.muted)),
              ])),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(child: Column(children: [
            for (final p in parts)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(children: [
                  Container(width: 9, height: 9, decoration: BoxDecoration(color: p.$3, shape: BoxShape.circle)),
                  const SizedBox(width: 8),
                  Expanded(child: Text(p.$1, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: W.ink))),
                  Text('${p.$2}', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: W.ink)),
                ]),
              ),
          ])),
        ]),
        if (footer != null) ...[const SizedBox(height: 10), footer!],
      ]),
    );
  }
}

class _DonutPainter extends CustomPainter {
  final List<(double, Color)> parts;
  final Color track;
  _DonutPainter(this.parts, this.track);
  @override
  void paint(Canvas canvas, Size size) {
    final r = Rect.fromLTWH(6, 6, size.width - 12, size.height - 12);
    canvas.drawArc(r, 0, math.pi * 2, false, Paint()..style = PaintingStyle.stroke..strokeWidth = 11..color = track);
    var a = -math.pi / 2;
    for (final p in parts) {
      if (p.$1 <= 0) continue;
      final sweep = p.$1 * math.pi * 2;
      canvas.drawArc(r, a + .03, math.max(0, sweep - .06), false, Paint()..style = PaintingStyle.stroke..strokeWidth = 11..strokeCap = StrokeCap.round..color = p.$2);
      a += sweep;
    }
  }
  @override
  bool shouldRepaint(covariant _DonutPainter old) => true;
}

/// Compact row for an active shipment with a progress bar and status pill.
class ProgressShipmentRow extends StatelessWidget {
  final Shipment s;
  final VoidCallback? onTap;
  const ProgressShipmentRow(this.s, {super.key, this.onTap});
  @override
  Widget build(BuildContext context) {
    final (_, fg) = statusColors(s.status);
    final f = switch (s.status) { 'ASSIGNED' => .10, 'EN_ROUTE' => .15, 'AT_PICKUP' => .2, 'LOADED' => .35, 'IN_TRANSIT' => .6, 'AT_DROPOFF' => .9, 'DELIVERED' || 'DISPUTED' => 1.0, _ => .05 };
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        child: Row(children: [
          Container(width: 32, height: 32, decoration: BoxDecoration(color: W.navySoft, shape: BoxShape.circle),
              child: Icon(Icons.inventory_2_outlined, size: 16, color: W.navy)),
          const SizedBox(width: 10),
          Expanded(flex: 5, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.ref, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: W.ink)),
            Text(routeOf(s.pickupCity, s.dropCity), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, color: W.muted)),
          ])),
          Expanded(flex: 4, child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text('${(f * 100).round()}%', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: W.muted)),
            const SizedBox(height: 4),
            ClipRRect(borderRadius: BorderRadius.circular(99), child: LinearProgressIndicator(value: f, minHeight: 6, backgroundColor: W.line, color: fg)),
          ])),
          const SizedBox(width: 10),
          SizedBox(width: 84, child: Align(alignment: AlignmentDirectional.centerEnd, child: StatusPill(s.status))),
        ]),
      ),
    );
  }
}

/// Card with a title row and rows separated by hairlines.
class ListCard extends StatelessWidget {
  final String title;
  final IconData icon;
  final List<Widget> children;
  final VoidCallback? onAll;
  final Color? iconColor;
  const ListCard({super.key, required this.title, required this.icon, required this.children, this.onAll, this.iconColor});
  @override
  Widget build(BuildContext context) => Container(
        decoration: dashCard(),
        clipBehavior: Clip.antiAlias,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 4, 2, 0),
            child: Row(children: [
              Icon(icon, size: 18, color: iconColor ?? W.navy),
              const SizedBox(width: 6),
              Expanded(child: Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: W.ink))),
              if (onAll != null)
                TextButton(onPressed: onAll, style: TextButton.styleFrom(foregroundColor: W.navy, visualDensity: VisualDensity.compact),
                    child: Text(t('View all'), style: const TextStyle(fontWeight: FontWeight.w600))),
            ]),
          ),
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) Divider(height: 1, indent: 12, endIndent: 12, color: W.line),
            children[i],
          ],
          const SizedBox(height: 2),
        ]),
      );
}

String agoLabel(DateTime? d) {
  if (d == null) return '';
  final m = DateTime.now().difference(d).inMinutes;
  if (m < 0) return '';
  if (m < 60) return lx('$m min ago', 'منذ $m دقيقة', '$m منٹ پہلے');
  final h = m ~/ 60;
  if (h < 24) return lx('${h}h ago', 'منذ $h ساعة', '$h گھنٹے پہلے');
  return lx('${h ~/ 24}d ago', 'منذ ${h ~/ 24} يوم', '${h ~/ 24} دن پہلے');
}

// ---------------------------------------------------------------------------
// Bottom bar

class DashTab {
  final IconData icon, selectedIcon;
  final String label;
  const DashTab(this.icon, this.selectedIcon, this.label);
}

/// Dark green floating bar; when [onCenter] is set a round "+" sits in the middle.
class DashNavBar extends StatelessWidget {
  final List<DashTab> tabs;
  final int index;
  final ValueChanged<int> onTap;
  final VoidCallback? onCenter;
  final String centerTooltip;
  const DashNavBar({super.key, required this.tabs, required this.index, required this.onTap, this.onCenter, this.centerTooltip = ''});

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    final half = onCenter == null ? tabs.length : (tabs.length / 2).ceil();
    Widget item(int i) {
      final sel = i == index;
      final x = tabs[i];
      return Expanded(
        child: Semantics(
          selected: sel, button: true, label: x.label,
          child: InkResponse(
            onTap: () => onTap(i),
            radius: 36,
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 3),
                decoration: BoxDecoration(color: sel ? Colors.white.withValues(alpha: .16) : Colors.transparent, borderRadius: BorderRadius.circular(99)),
                child: Icon(sel ? x.selectedIcon : x.icon, size: 21, color: sel ? Colors.white : Colors.white.withValues(alpha: .72)),
              ),
              const SizedBox(height: 2),
              Text(x.label, maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 10.5, fontWeight: sel ? FontWeight.w700 : FontWeight.w500, color: sel ? Colors.white : Colors.white.withValues(alpha: .72))),
            ]),
          ),
        ),
      );
    }

    return Padding(
      padding: EdgeInsets.fromLTRB(8, 0, 8, math.max(bottom, 6)),
      child: SizedBox(
        height: 60,
        child: Stack(clipBehavior: Clip.none, alignment: Alignment.center, children: [
          Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter,
                  colors: W.dark ? const [Color(0xFF15402C), Color(0xFF0C2A1C)] : const [Color(0xFF125A39), Color(0xFF0B3A26)]),
              borderRadius: BorderRadius.circular(22),
              boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: .18), blurRadius: 12, offset: const Offset(0, 4))],
            ),
            child: Row(children: [
              for (var i = 0; i < half; i++) item(i),
              if (onCenter != null) const SizedBox(width: 64),
              for (var i = half; i < tabs.length; i++) item(i),
            ]),
          ),
          if (onCenter != null)
            Positioned(
              top: -14,
              child: Tooltip(
                message: centerTooltip,
                child: Container(
                  width: 56, height: 56,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(color: W.bg, width: 4),
                    gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFFE2B65A), Color(0xFFC08A2E)]),
                    boxShadow: [BoxShadow(color: const Color(0xFF8A6116).withValues(alpha: .35), blurRadius: 12, offset: const Offset(0, 5))],
                  ),
                  child: Material(
                    type: MaterialType.transparency,
                    child: InkWell(customBorder: const CircleBorder(), onTap: onCenter,
                        child: const Icon(Icons.add_rounded, size: 30, color: Colors.white)),
                  ),
                ),
              ),
            ),
        ]),
      ),
    );
  }
}

/// Sheet of shortcuts opened from the centre "+".
Future<void> showActionSheet(BuildContext context, String title, List<QuickAction> actions) => showModalBottomSheet(
      context: context,
      showDragHandle: true,
      backgroundColor: W.card,
      builder: (c) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 12),
                child: Text(title, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: W.ink))),
            for (final a in actions)
              ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                leading: Container(width: 42, height: 42, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(12)),
                    child: Icon(a.icon, color: W.navy)),
                title: Text(a.label, style: const TextStyle(fontWeight: FontWeight.w600)),
                trailing: a.badge > 0 ? Badge(label: Text('${a.badge}')) : null,
                onTap: () { Navigator.pop(c); a.onTap?.call(); },
              ),
          ]),
        ),
      ),
    );

/// One alert in an [AttentionStrip]: a count, a short label and where tapping goes.
class Alert {
  final IconData icon;
  final int count;
  final String label;
  final Color color;
  final VoidCallback onTap;
  const Alert(this.icon, this.count, this.label, this.color, this.onTap);
}

/// "Needs attention": a single row of tappable alert chips (44dp tall) that
/// replaces a large heading. Shows a quiet "All clear" when nothing is due.
class AttentionStrip extends StatelessWidget {
  final List<Alert> alerts;
  const AttentionStrip(this.alerts, {super.key});
  @override
  Widget build(BuildContext context) {
    final due = alerts.where((a) => a.count > 0).toList();
    if (due.isEmpty) {
      return Container(
        height: 44,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(color: const Color(0xFF2FA36B).withValues(alpha: W.dark ? .16 : .08), borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          Icon(Icons.check_circle_rounded, size: 18, color: const Color(0xFF2FA36B)),
          const SizedBox(width: 8),
          Text(t('All clear, nothing needs you now'), style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: W.ink)),
        ]),
      );
    }
    return Wrap(spacing: 6, runSpacing: 6, children: [
      for (final a in due)
        Material(
          color: a.color.withValues(alpha: W.dark ? .20 : .10),
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: a.onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  Icon(a.icon, size: 17, color: a.color),
                  const SizedBox(width: 6),
                  Text('${a.count}', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: a.color)),
                  const SizedBox(width: 5),
                  Text(a.label, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: W.ink)),
                ]),
              ),
            ),
          ),
        ),
    ]);
  }
}
