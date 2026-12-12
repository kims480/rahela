// Screenshot harness for design reviews (not part of CI):
//   flutter test test_shots/shots_test.dart --dart-define=OUT=/tmp/shots
// Renders the in-memory test backend for each role, in light/dark and en/ar, at phone size.
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:wasl_mobile/api/api_client.dart';
import 'package:wasl_mobile/i18n.dart';
import 'package:wasl_mobile/main.dart';
import 'package:wasl_mobile/session.dart';
import 'package:wasl_mobile/theme.dart';

import '../test/fake_backend.dart';

const out = String.fromEnvironment('OUT', defaultValue: '/tmp/shots');
const only = String.fromEnvironment('ONLY');

Future<void> _fonts() async {
  Future<void> load(String family, List<String> files) async {
    final l = FontLoader(family);
    for (final f in files) {
      l.addFont(Future.value(ByteData.sublistView(File(f).readAsBytesSync())));
    }
    await l.load();
  }
  await load('Inter', ['assets/fonts/Inter-400.ttf', 'assets/fonts/Inter-500.ttf', 'assets/fonts/Inter-600.ttf', 'assets/fonts/Inter-700.ttf']);
  await load('PlexArabic', ['assets/fonts/PlexArabic-400.ttf', 'assets/fonts/PlexArabic-600.ttf']);
  await load('NastaliqUrdu', ['assets/fonts/NotoNastaliqUrdu.ttf']);
  final root = Platform.environment['FLUTTER_ROOT'] ?? '/opt/flutterx/flutter';
  await load('MaterialIcons', ['$root/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf']);
}

final _key = GlobalKey();

Future<void> shot(WidgetTester tester, String name) async {
  await settle(tester);
  await tester.runAsync(() async {
    final b = _key.currentContext!.findRenderObject() as RenderRepaintBoundary;
    final img = await b.toImage(pixelRatio: 2);
    final png = await img.toByteData(format: ui.ImageByteFormat.png);
    Directory(out).createSync(recursive: true);
    File('$out/$name.png').writeAsBytesSync(png!.buffer.asUint8List());
  });
}

Future<void> settle(WidgetTester tester, [int ms = 900]) async {
  for (var i = 0; i < 4; i++) {
    await tester.runAsync(() => Future.delayed(Duration(milliseconds: ms ~/ 4)));
    await tester.pump(const Duration(milliseconds: 300));
  }
}

Future<void> boot(WidgetTester tester, String role, {bool dark = false, String lang = 'en'}) async {
  tester.view.physicalSize = const Size(824, 1830);
  tester.view.devicePixelRatio = 2;
  // ignore: invalid_use_of_visible_for_testing_member
  SharedPreferences.setMockInitialValues({'themeMode': dark ? 'dark' : 'light'});
  L.set(lang);
  themeMode.value = dark ? ThemeMode.dark : ThemeMode.light;
  late Session session;
  await tester.runAsync(() async {
    session = Session(Api());
    await session.restore();
    if (role.isNotEmpty) {
      final fake = DemoBackend(role);
      // ignore: invalid_use_of_visible_for_testing_member
      session.useFakeBackend(fake.client, fake.user);
    }
  });
  await tester.pumpWidget(RepaintBoundary(key: _key, child: ChangeNotifierProvider.value(value: session, child: const WaslApp())));
  await tester.runAsync(() async {
    for (final e in tester.allElements.where((e) => e.widget is Image)) {
      await precacheImage((e.widget as Image).image, e);
    }
  });
  await settle(tester, 1600);
}

Future<void> tap(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f.first);
  await tester.pump();
  await tester.tap(f.first, warnIfMissed: false);
  await settle(tester);
}

typedef Flow = Future<void> Function(WidgetTester tester, String tag);

Future<void> back(WidgetTester tester) async {
  final nav = tester.state<NavigatorState>(find.byType(Navigator).last);
  nav.pop();
  await settle(tester);
}

final flows = <String, (String role, Flow flow)>{
  'login': ('', (tester, tag) async {
    await shot(tester, '$tag-login');
  }),
  'ops': ('ADMIN', (tester, tag) async {
    await shot(tester, '$tag-ops-home');
    await tap(tester, find.text(t('Dispatch')));
    await shot(tester, '$tag-ops-dispatch');
    await tap(tester, find.text(t('Issue quote')));
    await shot(tester, '$tag-ops-shipment');
    await back(tester);
    await tap(tester, find.text(t('MTCIT')).last);
    await shot(tester, '$tag-ops-mtcit');
  }),
  'shipper': ('SHIPPER', (tester, tag) async {
    await shot(tester, '$tag-shipper-home');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -700));
    await shot(tester, '$tag-shipper-home2');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 1400));
    await settle(tester);
    await tap(tester, find.text(t('Track shipment')));
    await shot(tester, '$tag-shipper-tracking');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -500));
    await shot(tester, '$tag-shipper-tracking2');
    await back(tester);
    await tap(tester, find.text(t('Request a truck')).first);
    await shot(tester, '$tag-shipper-request');
    await back(tester);
    await tap(tester, find.text(t('Shipments')).last);
    await shot(tester, '$tag-shipper-list');
    await tap(tester, find.text(t('Invoices')).last);
    await shot(tester, '$tag-shipper-invoices');
    await tap(tester, find.text(t('Account')).last);
    await shot(tester, '$tag-shipper-account');
  }),
  'carrier': ('CARRIER_ADMIN', (tester, tag) async {
    await shot(tester, '$tag-carrier-home');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -800));
    await shot(tester, '$tag-carrier-home2');
    await tap(tester, find.text(t('Fleet')).last);
    await shot(tester, '$tag-carrier-fleet');
  }),
  'driver': ('DRIVER', (tester, tag) async {
    await shot(tester, '$tag-driver-home');
    await tap(tester, find.text('Barka → Sohar').first);
    await shot(tester, '$tag-driver-job');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -500));
    await settle(tester);
    await shot(tester, '$tag-driver-job2');
    await tap(tester, find.text(lx('Report a problem', 'الإبلاغ عن مشكلة', 'مسئلہ رپورٹ کریں')).first);
    await shot(tester, '$tag-driver-report');
  }),
};

void main() {
  setUpAll(_fonts);
  for (final (dark, lang) in [(false, 'en'), (true, 'en'), (false, 'ar')]) {
    for (final e in flows.entries) {
      final tag = '${lang}-${dark ? 'dark' : 'light'}';
      if (only.isNotEmpty && !'$tag-${e.key}'.contains(only)) continue;
      testWidgets('$tag ${e.key}', (tester) async {
        await boot(tester, e.value.$1, dark: dark, lang: lang);
        await e.value.$2(tester, tag);
        await tester.pumpWidget(const SizedBox());
        await settle(tester, 200);
      });
    }
  }
}
