import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'i18n.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Rahelah | راحلة brand, per PRD v0.1 section 9: primary green #176B43,
/// secondary #104B35, background #F7F9F7, with a Material 3 dark scheme generated
/// from the same seed. `W.dark` is switched by the app (see main.dart) and every
/// colour below follows it. (`navy` is the primary, `amber` the bright accent.)
class W {
  static bool dark = false;
  static Color _p(int light, int night) => Color(dark ? night : light);

  static Color get navy => _p(0xFF176B43, 0xFF93D5AA); // primary
  static Color get onNavy => _p(0xFFFFFFFF, 0xFF003920);
  static const navyDark = Color(0xFF104B35); // driver screens, both themes
  static Color get navySoft => _p(0xFFE6F1EA, 0xFF1F3A2B);
  static Color get amber => _p(0xFF3FB97A, 0xFF6FD39C);
  static Color get camelSoft => _p(0xFFE8F5EE, 0xFF1E3A2A);
  static const onAmber = Color(0xFF0A2C1E);
  static Color get ink => _p(0xFF14231B, 0xFFDFE4DD);
  static Color get muted => _p(0xFF66736C, 0xFFA9B4AB);
  static Color get line => _p(0xFFE3E9E5, 0xFF2E3530);
  static Color get bg => _p(0xFFF7F9F7, 0xFF0F1511);
  static Color get card => _p(0xFFFFFFFF, 0xFF1B211D);
  static Color get cardAlt => _p(0xFFEDF1EE, 0xFF262B27);
  static Color get info => _p(0xFF1A4E8C, 0xFFA8C8F0);
  static Color get infoSoft => _p(0xFFE3EEFA, 0xFF1D3A57);
  static Color get warnSoft => _p(0xFFFDEBCB, 0xFF5A3A12);
  static Color get warn => _p(0xFF7A4A00, 0xFFFFDCBE);
}

/// User's choice: system, light or dark. Saved on the phone.
final themeMode = ValueNotifier<ThemeMode>(ThemeMode.system);

Future<void> loadThemeMode() async {
  final v = (await SharedPreferences.getInstance()).getString('themeMode');
  themeMode.value = ThemeMode.values.firstWhere((m) => m.name == v, orElse: () => ThemeMode.system);
}

Future<void> setThemeMode(ThemeMode m) async {
  themeMode.value = m;
  (await SharedPreferences.getInstance()).setString('themeMode', m.name);
}

/// Every widget reads W.* while building, so after a theme switch rebuild them all.
void rebuildAll(BuildContext context) {
  void mark(Element e) { e.markNeedsBuild(); e.visitChildren(mark); }
  (context as Element).visitChildren(mark);
}

List<String> get _fallback => L.isUr ? const ['NastaliqUrdu', 'PlexArabic'] : const ['PlexArabic'];

ThemeData buildTheme([bool isDark = false]) {
  final was = W.dark;
  W.dark = isDark;
  final base = ThemeData(
    brightness: isDark ? Brightness.dark : Brightness.light,
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF176B43), brightness: isDark ? Brightness.dark : Brightness.light,
        primary: W.navy, onPrimary: W.onNavy, secondary: W.amber, surface: W.card, onSurface: W.ink),
    splashFactory: InkSparkle.splashFactory,
    scaffoldBackgroundColor: W.bg,
    fontFamily: 'Inter',
    // Urdu reads in Nastaliq; Arabic in IBM Plex Sans Arabic.
    fontFamilyFallback: L.isUr ? const ['NastaliqUrdu', 'PlexArabic'] : const ['PlexArabic'],
  );
  final theme = base.copyWith(
    // Pushed screens get the green bar of the dashboard hero.
    appBarTheme: AppBarTheme(backgroundColor: isDark ? const Color(0xFF0D3524) : const Color(0xFF125A39), foregroundColor: Colors.white,
        elevation: 0, scrolledUnderElevation: 0, centerTitle: false, surfaceTintColor: Colors.transparent,
        systemOverlayStyle: SystemUiOverlayStyle.light,
        titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: Colors.white, fontFamily: 'Inter', fontFamilyFallback: _fallback)),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: W.navy,
        textStyle: TextStyle(fontWeight: FontWeight.w600, fontFamily: 'Inter', fontFamilyFallback: _fallback))),
    chipTheme: ChipThemeData(backgroundColor: W.card, selectedColor: W.navy, side: BorderSide(color: W.line),
        shape: const StadiumBorder(), labelStyle: TextStyle(color: W.ink, fontWeight: FontWeight.w600, fontFamily: 'Inter', fontFamilyFallback: _fallback)),
    segmentedButtonTheme: SegmentedButtonThemeData(style: ButtonStyle(
      backgroundColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? W.navy : W.card),
      foregroundColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? W.onNavy : W.ink),
      iconColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? W.onNavy : W.ink),
      side: WidgetStatePropertyAll(BorderSide(color: W.line)),
      textStyle: WidgetStatePropertyAll(TextStyle(fontWeight: FontWeight.w600, fontFamily: 'Inter', fontFamilyFallback: _fallback)),
    )),
    floatingActionButtonTheme: FloatingActionButtonThemeData(backgroundColor: const Color(0xFFC99A3E), foregroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18))),
    navigationBarTheme: NavigationBarThemeData(backgroundColor: W.card, indicatorColor: W.navySoft),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: W.card),
    dialogTheme: DialogThemeData(backgroundColor: W.card),
    dividerColor: W.line,
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
      backgroundColor: W.navy, foregroundColor: W.onNavy, minimumSize: const Size.fromHeight(50),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      textStyle: TextStyle(fontWeight: FontWeight.w700, fontSize: 15, fontFamily: 'Inter', fontFamilyFallback: _fallback),
    )),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
      foregroundColor: W.ink, minimumSize: const Size.fromHeight(50), side: BorderSide(color: isDark ? const Color(0xFF414942) : const Color(0xFFC9D3CD)),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      textStyle: TextStyle(fontWeight: FontWeight.w600, fontSize: 15, fontFamily: 'Inter', fontFamilyFallback: _fallback),
    )),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: W.card, isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: W.navy, width: 1.6)),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: isDark ? const Color(0xFF414942) : const Color(0xFFDDE5E0))),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: isDark ? const Color(0xFF414942) : const Color(0xFFDDE5E0))),
    ),
    cardTheme: CardThemeData(color: W.card, elevation: 0, margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide.none)),
  );
  W.dark = was;
  return theme;
}

/// Primary call-to-action in the brand green.
ButtonStyle amberButton() => FilledButton.styleFrom(backgroundColor: W.navy, foregroundColor: W.onNavy);

/// Small uppercase section label in green, as on the booking screen.
class Eyebrow extends StatelessWidget {
  final String text;
  const Eyebrow(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Text(text.toUpperCase(),
      style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, letterSpacing: 1.1, color: W.navy));
}
