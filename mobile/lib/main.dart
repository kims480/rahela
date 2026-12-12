import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'i18n.dart';
import 'screens/carrier/carrier_home.dart';
import 'screens/driver/driver_home.dart';
import 'screens/login.dart';
import 'screens/ops/ops_home.dart';
import 'screens/shipper/shipper_home.dart';
import 'session.dart';
import 'theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final session = Session(Api())..restore();
  loadThemeMode();
  runApp(ChangeNotifierProvider.value(value: session, child: const WaslApp()));
}

class WaslApp extends StatelessWidget {
  const WaslApp({super.key});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<ThemeMode>(
        valueListenable: themeMode,
        builder: (_, mode, __) => ValueListenableBuilder<Locale>(
        valueListenable: L.locale,
        builder: (_, locale, __) => MaterialApp(
          title: 'Rahelah',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(false),
          darkTheme: buildTheme(true),
          themeMode: mode,
          builder: (context, child) {
            final dark = Theme.of(context).brightness == Brightness.dark;
            if (W.dark != dark) {
              W.dark = dark;
              WidgetsBinding.instance.addPostFrameCallback((_) => rebuildAll(context));
            }
            // Cap very large system font sizes so dashboards keep their layout.
            return MediaQuery.withClampedTextScaling(maxScaleFactor: 1.12, child: child!);
          },
          locale: locale,
          supportedLocales: const [Locale('en'), Locale('ar'), Locale('ur')],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: const _Root(),
        ),
      ),
      );
}

/// Routes by role: every role gets its own app shell.
class _Root extends StatelessWidget {
  const _Root();
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    if (!s.ready) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    return switch (s.role) {
      'SHIPPER' => const ShipperHome(),
      'DRIVER' => const DriverHome(),
      'CARRIER_ADMIN' => const CarrierHome(),
      'DISPATCHER' => const OpsHome(admin: false),
      'ADMIN' => const OpsHome(admin: true),
      null => const LoginScreen(),
      _ => const _WrongApp(),
    };
  }
}

class _WrongApp extends StatelessWidget {
  const _WrongApp();
  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text(t('This account type is not supported in the app yet. Use the Rahelah web console.'), textAlign: TextAlign.center),
              const SizedBox(height: 16),
              OutlinedButton(onPressed: () => context.read<Session>().signOut(), child: Text(t('Sign out'))),
            ]),
          ),
        ),
      );
}
