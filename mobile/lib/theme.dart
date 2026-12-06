import 'package:flutter/material.dart';

/// Rahela | راحلة brand: midnight navy + camel, taken from the camel logo.
class W {
  static const navy = Color(0xFF1C2254);
  static const navyDark = Color(0xFF12163A);
  static const navySoft = Color(0xFFEEEFF7);
  static const amber = Color(0xFFE9A54F); // camel
  static const camelSoft = Color(0xFFFCF1E2);
  static const onAmber = Color(0xFF2B1A05);
  static const ink = Color(0xFF161A33);
  static const muted = Color(0xFF6B6F80);
  static const line = Color(0xFFECEAE5);
  static const bg = Color(0xFFFAF9F6);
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
      foregroundColor: W.ink, minimumSize: const Size.fromHeight(50), side: const BorderSide(color: Color(0xFFC3CDD4)),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
    )),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: Colors.white, isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE4E2DC))),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE4E2DC))),
    ),
    cardTheme: CardThemeData(color: Colors.white, elevation: 0, margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: W.line))),
  );
}

/// Primary call-to-action in amber.
ButtonStyle amberButton() => FilledButton.styleFrom(backgroundColor: W.amber, foregroundColor: W.onAmber);

/// Small uppercase section label in camel, as on the booking screen.
class Eyebrow extends StatelessWidget {
  final String text;
  const Eyebrow(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Text(text.toUpperCase(),
      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: Color(0xFFC27F2A)));
}
