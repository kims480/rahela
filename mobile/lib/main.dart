import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'i18n.dart';
import 'screens/driver/driver_home.dart';
import 'screens/login.dart';
import 'screens/shipper/shipper_home.dart';
import 'session.dart';
import 'theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final session = Session(Api())..restore();
  runApp(ChangeNotifierProvider.value(value: session, child: const WaslApp()));
}

class WaslApp extends StatelessWidget {
  const WaslApp({super.key});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<Locale>(
        valueListenable: L.locale,
        builder: (_, locale, __) => MaterialApp(
          title: 'Wasl Freight',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(),
          locale: locale,
          supportedLocales: const [Locale('en'), Locale('ar')],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: const _Root(),
        ),
      );
}

/// Routes by role: shippers and drivers get their own app shell.
class _Root extends StatelessWidget {
  const _Root();
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    if (!s.ready) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    return switch (s.role) {
      'SHIPPER' => const ShipperHome(),
      'DRIVER' => const DriverHome(),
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
              Text(context.read<Session>().role == 'CARRIER_ADMIN'
                  ? 'Carrier company accounts are managed on the Wasl carrier web portal: fleet, drivers, documents and payouts. Your drivers use this app.'
                  : 'This account uses the operations console on the web.', textAlign: TextAlign.center),
              const SizedBox(height: 16),
              OutlinedButton(onPressed: () => context.read<Session>().signOut(), child: Text(t('Sign out'))),
            ]),
          ),
        ),
      );
}
