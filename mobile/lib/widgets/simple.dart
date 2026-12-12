import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../i18n.dart';
import '../theme.dart';

/// Simple kit for the shipper and driver apps (Dec 2026).
/// Many shippers and drivers read little, so these screens follow four rules:
/// one clear next action per screen, a big picture for every choice,
/// a few words at most, and a small celebration when a step is done.
/// Staff, carrier-admin and ops screens keep the dense dashboard kit (dash.dart).

const simpleGreen = Color(0xFF176B43);
const simpleGold = Color(0xFFE0A93B);
const simpleRed = Color(0xFFD0453A);
const simpleBlue = Color(0xFF2F6FB0);

/// Reads a short hint aloud in the app's language. Silent if the phone has no voice for it.
class Voice {
  static FlutterTts? _tts;
  static Future<void> say(String text) async {
    try {
      HapticFeedback.selectionClick();
      final tts = _tts ??= FlutterTts();
      await tts.stop();
      await tts.setLanguage(L.isAr ? 'ar' : L.isUr ? 'ur-PK' : 'en-US');
      await tts.setSpeechRate(.45);
      await tts.speak(text);
    } catch (_) {
      // No speech engine or no voice for this language: the words are on screen anyway.
    }
  }

  static Future<void> stop() async {
    try {
      await _tts?.stop();
    } catch (_) {}
  }
}

/// Round "listen" button that reads [text] aloud.
class SpeakButton extends StatelessWidget {
  final String text;
  final bool onDark;
  const SpeakButton(this.text, {super.key, this.onDark = false});
  @override
  Widget build(BuildContext context) => Tooltip(
        message: lx('Listen', 'استمع', 'سنیں'),
        child: Material(
          color: onDark ? Colors.white.withValues(alpha: .14) : W.navySoft,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: () => Voice.say(text),
            child: SizedBox(width: 48, height: 48,
                child: Icon(Icons.volume_up_rounded, size: 24, color: onDark ? Colors.white : W.navy)),
          ),
        ),
      );
}

/// Full-width 64dp button with an icon: the one action on a screen.
class BigButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback? onTap;
  final Color? color;
  final bool busy;
  final double height;
  const BigButton(this.label, this.icon, this.onTap, {super.key, this.color, this.busy = false, this.height = 64});
  @override
  Widget build(BuildContext context) {
    final c = color ?? simpleGreen;
    return SizedBox(
      height: height,
      child: FilledButton(
        style: FilledButton.styleFrom(
          backgroundColor: c, foregroundColor: Colors.white,
          disabledBackgroundColor: c.withValues(alpha: .35), disabledForegroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          textStyle: Theme.of(context).textTheme.labelLarge?.copyWith(fontSize: 19, fontWeight: FontWeight.w700),
          padding: const EdgeInsets.symmetric(horizontal: 18),
        ),
        onPressed: busy ? null : () {
          HapticFeedback.mediumImpact();
          onTap?.call();
        },
        child: busy
            ? const SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white))
            : Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(icon, size: 28),
                const SizedBox(width: 12),
                Flexible(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis)),
              ]),
      ),
    );
  }
}

/// Quiet second choice under a [BigButton], still 52dp tall.
class SoftButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback? onTap;
  final Color? color;
  const SoftButton(this.label, this.icon, this.onTap, {super.key, this.color});
  @override
  Widget build(BuildContext context) => SizedBox(
        height: 52,
        child: OutlinedButton.icon(
          style: OutlinedButton.styleFrom(
            foregroundColor: color ?? W.ink,
            side: BorderSide(color: W.line, width: 1.5),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            textStyle: Theme.of(context).textTheme.labelLarge?.copyWith(fontSize: 16, fontWeight: FontWeight.w600),
          ),
          onPressed: onTap,
          icon: Icon(icon, size: 22),
          label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
      );
}

/// A big picture tile for a choice: truck type, city, cargo, day.
class ChoiceTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final String? sub;
  final bool selected;
  final VoidCallback? onTap;
  final Color? color;
  final bool wide;
  const ChoiceTile({super.key, required this.icon, required this.label, this.sub, required this.selected, this.onTap, this.color, this.wide = false});
  @override
  Widget build(BuildContext context) {
    final c = color ?? simpleGreen;
    final fg = selected ? c : W.ink;
    final iconBox = AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      width: wide ? 64 : 56, height: wide ? 64 : 56,
      decoration: BoxDecoration(color: selected ? c : c.withValues(alpha: W.dark ? .22 : .10), shape: BoxShape.circle),
      child: Icon(icon, size: wide ? 34 : 30, color: selected ? Colors.white : c),
    );
    final text = Column(
      crossAxisAlignment: wide ? CrossAxisAlignment.start : CrossAxisAlignment.center,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(label, maxLines: 2, textAlign: wide ? TextAlign.start : TextAlign.center, overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: wide ? 18 : 15.5, fontWeight: FontWeight.w700, color: fg, height: 1.2)),
        if (sub != null) ...[
          const SizedBox(height: 2),
          Text(sub!, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: wide ? TextAlign.start : TextAlign.center,
              style: TextStyle(fontSize: 13.5, color: W.muted)),
        ],
      ],
    );
    return AnimatedScale(
      duration: const Duration(milliseconds: 180),
      scale: selected ? 1.0 : .97,
      child: Material(
        color: selected ? c.withValues(alpha: W.dark ? .20 : .08) : W.card,
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(22), side: BorderSide(color: selected ? c : W.line, width: selected ? 2.5 : 1.2)),
        child: InkWell(
          borderRadius: BorderRadius.circular(22),
          onTap: onTap == null ? null : () {
            HapticFeedback.selectionClick();
            onTap!();
          },
          child: Stack(children: [
            Padding(
              padding: EdgeInsets.all(wide ? 14 : 12),
              child: wide
                  ? Row(children: [iconBox, const SizedBox(width: 16), Expanded(child: text)])
                  : Column(mainAxisAlignment: MainAxisAlignment.center, children: [iconBox, const SizedBox(height: 8), Flexible(child: text)]),
            ),
            if (selected)
              PositionedDirectional(top: 8, end: 8, child: Container(
                width: 26, height: 26,
                decoration: BoxDecoration(color: c, shape: BoxShape.circle),
                child: const Icon(Icons.check_rounded, size: 18, color: Colors.white),
              )),
          ]),
        ),
      ),
    );
  }
}

/// Grid of [ChoiceTile]s, two per row.
class ChoiceGrid extends StatelessWidget {
  final List<Widget> tiles;
  final double height;
  final int columns;
  const ChoiceGrid(this.tiles, {super.key, this.height = 138, this.columns = 2});
  @override
  Widget build(BuildContext context) => Column(children: [
        for (var r = 0; r < tiles.length; r += columns) ...[
          if (r > 0) const SizedBox(height: 12),
          SizedBox(height: height, child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (var i = r; i < r + columns; i++) ...[
              if (i > r) const SizedBox(width: 12),
              Expanded(child: i < tiles.length ? tiles[i] : const SizedBox()),
            ],
          ])),
        ],
      ]);
}

/// Minus / value / plus with 56dp buttons, so nobody needs the keyboard.
class BigCounter extends StatelessWidget {
  final IconData icon;
  final String label;
  final double value, step, min, max;
  final String Function(double) format;
  final ValueChanged<double> onChanged;
  const BigCounter({super.key, required this.icon, required this.label, required this.value, required this.onChanged,
      this.step = 1, this.min = 1, this.max = 999, required this.format});
  @override
  Widget build(BuildContext context) {
    Widget btn(IconData i, bool enabled, double next) => Material(
          color: enabled ? W.navySoft : W.cardAlt,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: enabled ? () {
              HapticFeedback.selectionClick();
              onChanged(next);
            } : null,
            child: SizedBox(width: 56, height: 56, child: Icon(i, size: 30, color: enabled ? W.navy : W.muted)),
          ),
        );
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 12, 12),
      decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(22), border: Border.all(color: W.line, width: 1.2)),
      child: Row(children: [
        Icon(icon, size: 30, color: W.navy),
        const SizedBox(width: 12),
        Expanded(child: Text(label, maxLines: 2, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: W.ink))),
        btn(Icons.remove_rounded, value - step >= min - 1e-9, (value - step).clamp(min, max)),
        SizedBox(width: 78, child: Text(format(value), textAlign: TextAlign.center,
            style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: W.ink))),
        btn(Icons.add_rounded, value + step <= max + 1e-9, (value + step).clamp(min, max)),
      ]),
    );
  }
}

/// Row of picture dots: done steps ticked, the current one big and pulsing.
class PictureSteps extends StatelessWidget {
  final List<IconData> icons;
  final int current;
  final Color? color;
  final bool onDark;
  const PictureSteps({super.key, required this.icons, required this.current, this.color, this.onDark = false});
  @override
  Widget build(BuildContext context) {
    final c = color ?? simpleGreen;
    final idle = onDark ? Colors.white.withValues(alpha: .25) : W.line;
    return Row(children: [
      for (var i = 0; i < icons.length; i++) ...[
        if (i > 0) Expanded(child: AnimatedContainer(
            duration: const Duration(milliseconds: 300), height: 4,
            decoration: BoxDecoration(color: i <= current ? c : idle, borderRadius: BorderRadius.circular(2)))),
        AnimatedContainer(
          duration: const Duration(milliseconds: 300),
          width: i == current ? 40 : 30, height: i == current ? 40 : 30,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: i < current ? c : i == current ? (onDark ? Colors.white : c.withValues(alpha: W.dark ? .25 : .12)) : (onDark ? Colors.transparent : W.card),
            border: Border.all(color: i <= current ? c : idle, width: i == current ? 3 : 1.5),
          ),
          child: Icon(i < current ? Icons.check_rounded : icons[i], size: i == current ? 22 : 16,
              color: i < current ? Colors.white : i == current ? c : (onDark ? Colors.white70 : W.muted)),
        ),
      ],
    ]);
  }
}

/// A big icon in a circle with a soft pulsing ring: "this is what to do now".
class PulseIcon extends StatefulWidget {
  final IconData icon;
  final Color color;
  final double size;
  const PulseIcon(this.icon, {super.key, this.color = simpleGreen, this.size = 104});
  @override
  State<PulseIcon> createState() => _PulseIconState();
}

class _PulseIconState extends State<PulseIcon> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.size;
    return SizedBox(
      width: s * 1.45, height: s * 1.45,
      child: AnimatedBuilder(
        animation: _c,
        builder: (_, child) => Stack(alignment: Alignment.center, children: [
          for (final k in [0.0, .5])
            Builder(builder: (_) {
              final v = (_c.value + k) % 1;
              return Container(
                width: s * (1 + .45 * v), height: s * (1 + .45 * v),
                decoration: BoxDecoration(shape: BoxShape.circle, color: widget.color.withValues(alpha: .22 * (1 - v))),
              );
            }),
          child!,
        ]),
        child: Container(
          width: s, height: s,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight,
                colors: [Color.lerp(widget.color, Colors.white, .18)!, widget.color]),
            boxShadow: [BoxShadow(color: widget.color.withValues(alpha: .35), blurRadius: 18, offset: const Offset(0, 8))],
          ),
          child: Icon(widget.icon, size: s * .5, color: Colors.white),
        ),
      ),
    );
  }
}

/// The one thing to do now, as a big coloured card with a picture and a button.
class NextCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? sub;
  final Widget? body;
  final String action;
  final IconData actionIcon;
  final VoidCallback? onAction;
  final String? second;
  final IconData? secondIcon;
  final VoidCallback? onSecond;
  final Color color;
  final bool busy;
  final bool pulse;
  const NextCard({super.key, required this.icon, required this.title, this.sub, this.body, required this.action,
      this.actionIcon = Icons.arrow_forward_rounded, this.onAction, this.second, this.secondIcon, this.onSecond,
      this.color = simpleGreen, this.busy = false, this.pulse = true});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(18, 18, 18, 18),
        decoration: BoxDecoration(
          color: W.card,
          borderRadius: BorderRadius.circular(26),
          border: Border.all(color: color.withValues(alpha: .45), width: 2),
          boxShadow: [BoxShadow(color: color.withValues(alpha: W.dark ? 0 : .12), blurRadius: 22, offset: const Offset(0, 8))],
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            pulse ? PulseIcon(icon, color: color, size: 58) : Container(
              width: 64, height: 64, decoration: BoxDecoration(color: color, shape: BoxShape.circle),
              child: Icon(icon, color: Colors.white, size: 34)),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: W.ink, height: 1.2, letterSpacing: -.3)),
              if (sub != null) ...[
                const SizedBox(height: 4),
                Text(sub!, style: TextStyle(fontSize: 15, color: W.muted, height: 1.3)),
              ],
            ])),
            SpeakButton([title, if (sub != null) sub!].join('. ')),
          ]),
          if (body != null) ...[const SizedBox(height: 14), body!],
          const SizedBox(height: 16),
          BigButton(action, actionIcon, onAction, color: color, busy: busy),
          if (second != null) ...[
            const SizedBox(height: 10),
            SoftButton(second!, secondIcon ?? Icons.close_rounded, busy ? null : onSecond),
          ],
        ]),
      );
}

/// Short line with an icon, for facts on a card: "6 t", "Tomorrow 7:00".
class Fact extends StatelessWidget {
  final IconData icon;
  final String text;
  final Color? color;
  const Fact(this.icon, this.text, {super.key, this.color});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(color: W.cardAlt, borderRadius: BorderRadius.circular(12)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 20, color: color ?? W.navy),
          const SizedBox(width: 6),
          Text(text, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: W.ink)),
        ]),
      );
}

/// Section heading with a picture, used on the simple home screens.
class SimpleTitle extends StatelessWidget {
  final String text;
  final IconData icon;
  final VoidCallback? onAll;
  const SimpleTitle(this.text, this.icon, {super.key, this.onAll});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 20, 0, 10),
        child: Row(children: [
          Icon(icon, size: 24, color: W.navy),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: W.ink))),
          if (onAll != null)
            TextButton(onPressed: onAll, style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                child: Text(lx('See all', 'الكل', 'سب دیکھیں'), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: W.navy))),
        ]),
      );
}

/// Celebrations: a quick tick after each step, confetti when a job or booking is complete.
class Celebrate {
  /// Small, fast "done" pop that closes itself.
  static Future<void> tick(BuildContext context, String text, {IconData icon = Icons.check_rounded}) async {
    HapticFeedback.lightImpact();
    final nav = Navigator.of(context);
    var open = true;
    Future.delayed(const Duration(milliseconds: 1100), () {
      if (open && nav.mounted) nav.pop();
    });
    await showGeneralDialog(
      context: context,
      barrierDismissible: true,
      barrierLabel: text,
      barrierColor: Colors.black26,
      transitionDuration: const Duration(milliseconds: 220),
      pageBuilder: (_, a, b) => Center(child: _TickCard(text: text, icon: icon)),
      transitionBuilder: (_, a, b, child) => ScaleTransition(
          scale: CurvedAnimation(parent: a, curve: Curves.easeOutBack), child: FadeTransition(opacity: a, child: child)),
    );
    open = false;
  }

  /// Full-screen celebration with confetti and one button to carry on.
  static Future<void> big(BuildContext context, {required String title, String? sub, required String action, IconData icon = Icons.celebration_rounded}) async {
    HapticFeedback.heavyImpact();
    Voice.say([title, if (sub != null) sub].join('. '));
    await Navigator.of(context).push(PageRouteBuilder(
            transitionDuration: const Duration(milliseconds: 260),
      pageBuilder: (_, a, b) => _BigCelebration(title: title, sub: sub, action: action, icon: icon),
      transitionsBuilder: (_, a, b, child) => FadeTransition(opacity: a, child: child),
    ));
  }
}

class _TickCard extends StatelessWidget {
  final String text;
  final IconData icon;
  const _TickCard({required this.text, required this.icon});
  @override
  Widget build(BuildContext context) => Material(
        color: Colors.transparent,
        child: Container(
          width: 220,
          padding: const EdgeInsets.fromLTRB(20, 26, 20, 22),
          decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(28),
              boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 30)]),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: 1),
              duration: const Duration(milliseconds: 500),
              curve: Curves.elasticOut,
              builder: (_, v, child) => Transform.scale(scale: v, child: child),
              child: Container(
                width: 84, height: 84,
                decoration: const BoxDecoration(color: simpleGreen, shape: BoxShape.circle),
                child: Icon(icon, size: 52, color: Colors.white),
              ),
            ),
            const SizedBox(height: 14),
            Text(text, textAlign: TextAlign.center, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: W.ink)),
          ]),
        ),
      );
}

class _BigCelebration extends StatefulWidget {
  final String title, action;
  final String? sub;
  final IconData icon;
  const _BigCelebration({required this.title, this.sub, required this.action, required this.icon});
  @override
  State<_BigCelebration> createState() => _BigCelebrationState();
}

class _BigCelebrationState extends State<_BigCelebration> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2600))..forward();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: simpleGreen,
        body: Stack(children: [
          Positioned.fill(child: IgnorePointer(child: AnimatedBuilder(
              animation: _c, builder: (_, _) => CustomPaint(painter: ConfettiPainter(_c.value))))),
          SafeArea(child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
            child: Column(children: [
              const Spacer(),
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 1),
                duration: const Duration(milliseconds: 800),
                curve: Curves.elasticOut,
                builder: (_, v, child) => Transform.scale(scale: v, child: child),
                child: Container(
                  width: 150, height: 150,
                  decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle,
                      boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: .18), blurRadius: 30, offset: const Offset(0, 12))]),
                  child: Icon(widget.icon, size: 84, color: simpleGreen),
                ),
              ),
              const SizedBox(height: 28),
              Text(widget.title, textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: Colors.white, height: 1.2)),
              if (widget.sub != null) ...[
                const SizedBox(height: 12),
                Text(widget.sub!, textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 18, color: Colors.white.withValues(alpha: .9), height: 1.35)),
              ],
              const Spacer(),
              SizedBox(
                height: 64, width: double.infinity,
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: simpleGreen,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                      textStyle: Theme.of(context).textTheme.labelLarge?.copyWith(fontSize: 19, fontWeight: FontWeight.w800)),
                  onPressed: () => Navigator.pop(context),
                  child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    const Icon(Icons.thumb_up_alt_rounded, size: 26),
                    const SizedBox(width: 10),
                    Text(widget.action),
                  ]),
                ),
              ),
            ]),
          )),
        ]),
      );
}

/// Falling paper confetti, drawn without any image or package.
class ConfettiPainter extends CustomPainter {
  final double t;
  ConfettiPainter(this.t);
  static const _colors = [Color(0xFFFFD166), Color(0xFFFFFFFF), Color(0xFF6FE3A3), Color(0xFFFF8A65), Color(0xFF8EC5FF)];
  @override
  void paint(Canvas canvas, Size size) {
    final r = math.Random(7);
    final p = Paint();
    for (var i = 0; i < 90; i++) {
      final x0 = r.nextDouble() * size.width;
      final delay = r.nextDouble() * .35;
      final speed = .7 + r.nextDouble() * .6;
      final v = ((t - delay) / (1 - delay)).clamp(0.0, 1.0);
      if (v <= 0) continue;
      final y = -20 + v * speed * (size.height + 60);
      final x = x0 + math.sin(v * 9 + i) * 24;
      p.color = _colors[i % _colors.length].withValues(alpha: (1 - v * .6));
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(v * 10 + i);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: 9, height: 5 + (i % 3) * 3), const Radius.circular(2)), p);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(ConfettiPainter old) => old.t != t;
}
