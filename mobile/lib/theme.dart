import 'package:flutter/material.dart';

/// Rahelah | راحلة brand, per PRD v0.1 section 9: primary green #176B43,
/// secondary #104B35, background #F7F9F7. (Field names kept for history:
/// `navy` is the primary, `amber` is the bright accent.)
class W {
  static const navy = Color(0xFF176B43); // primary green
  static const navyDark = Color(0xFF104B35); // secondary green
  static const navySoft = Color(0xFFE6F1EA);
  static const amber = Color(0xFF3FB97A); // bright accent green
  static const camelSoft = Color(0xFFE8F5EE);
  static const onAmber = Color(0xFF0A2C1E);
  static const ink = Color(0xFF14231B);
  static const muted = Color(0xFF66736C);
  static const line = Color(0xFFE3E9E5);
  static const bg = Color(0xFFF7F9F7);
  static const info = Color(0xFF1A4E8C);
  static const infoSoft = Color(0xFFE3EEFA);
  static const warnSoft = Color(0xFFFDEBCB);
  static const warn = Color(0xFF7A4A00);
}

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: W.navy, primary: W.navy, secondary: W.amber, surface: Colors.white),
    splashFactory: InkSparkle.splashFactory,
    scaffoldBackgroundColor: W.bg,
    fontFamily: 'Inter',
    fontFamilyFallback: const ['PlexArabic'],
  );
  return base.copyWith(
    appBarTheme: const AppBarTheme(backgroundColor: Colors.white, foregroundColor: W.ink, elevation: 0, centerTitle: false,
        titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: W.ink)),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
      backgroundColor: W.navy, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(50),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
    )),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
      foregroundColor: W.ink, minimumSize: const Size.fromHeight(50), side: const BorderSide(color: Color(0xFFC9D3CD)),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
    )),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: Colors.white, isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFDDE5E0))),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFDDE5E0))),
    ),
    cardTheme: CardThemeData(color: Colors.white, elevation: 0, margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide.none)),
  );
}

/// Primary call-to-action in the brand green.
ButtonStyle amberButton() => FilledButton.styleFrom(backgroundColor: W.navy, foregroundColor: Colors.white);

/// Small uppercase section label in green, as on the booking screen.
class Eyebrow extends StatelessWidget {
  final String text;
  const Eyebrow(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Text(text.toUpperCase(),
      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: Color(0xFF176B43)));
}
