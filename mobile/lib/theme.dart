import 'package:flutter/material.dart';

/// Wasl brand: deep sea blue + amber, matching the presented prototype.
class W {
  static const navy = Color(0xFF0E3B53);
  static const navyDark = Color(0xFF10202B);
  static const navySoft = Color(0xFFEAF1F5);
  static const amber = Color(0xFFF2A541);
  static const onAmber = Color(0xFF2A1A00);
  static const ink = Color(0xFF14212B);
  static const muted = Color(0xFF55636E);
  static const line = Color(0xFFE1E6EA);
  static const bg = Color(0xFFF4F6F7);
  static const info = Color(0xFF1A4E8C);
  static const infoSoft = Color(0xFFE3EEFA);
  static const warnSoft = Color(0xFFFDEBCB);
  static const warn = Color(0xFF7A4A00);
}

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: W.navy, primary: W.navy, secondary: W.amber, surface: Colors.white),
    scaffoldBackgroundColor: W.bg,
    fontFamily: 'Inter',
    fontFamilyFallback: const ['PlexArabic'],
  );
  return base.copyWith(
    appBarTheme: const AppBarTheme(backgroundColor: Colors.white, foregroundColor: W.ink, elevation: 0, centerTitle: false,
        titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: W.ink)),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
      backgroundColor: W.navy, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(50),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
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
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFD5DBE0))),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFD5DBE0))),
    ),
    cardTheme: CardThemeData(color: Colors.white, elevation: 0, margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: W.line))),
  );
}

/// Primary call-to-action in amber.
ButtonStyle amberButton() => FilledButton.styleFrom(backgroundColor: W.amber, foregroundColor: W.onAmber);
