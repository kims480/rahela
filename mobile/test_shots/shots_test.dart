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
import 'package:wasl_mobile/screens/driver/driver_home.dart';
import 'package:wasl_mobile/widgets/location_explainer.dart';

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
    final img = await b.toImage(pixelRatio: double.parse(const String.fromEnvironment('SCALE', defaultValue: '2')));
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
  'account': ('SHIPPER', (tester, tag) async {
    await tap(tester, find.text(t('Account')).last);
    await tap(tester, find.text(t('Sign-in and security')));
    await tester.drag(find.byType(Scrollable).last, const Offset(0, -600));
    await shot(tester, '$tag-account-security');
    await tap(tester, find.text(t('Delete my account')));
    await shot(tester, '$tag-account-delete');
  }),
  'login': ('', (tester, tag) async {
    await shot(tester, '$tag-login');
    await tap(tester, find.text(t('New business? Create an account')));
    await shot(tester, '$tag-signup');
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
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -600));
    await shot(tester, '$tag-shipper-home2');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 1200));
    await settle(tester);
    await tap(tester, find.text(lx('Book a truck', 'احجز شاحنة', 'ٹرک بک کریں')).first);
    await tap(tester, find.text(lx('Dyna', 'دينا', 'ڈائنا')));
    await shot(tester, '$tag-book-1-truck');
    final next = find.text(lx('Next', 'التالي', 'آگے'));
    await tap(tester, next);
    await tap(tester, find.text(t('Barka')));
    await tester.enterText(find.byType(TextField).first, lx('Industrial area, gate 3', 'المنطقة الصناعية، البوابة ٣', 'صنعتی علاقہ، گیٹ 3'));
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await shot(tester, '$tag-book-2-from');
    await tap(tester, next);
    await tap(tester, find.text(t('Sohar')));
    await tester.enterText(find.byType(TextField).first, lx('Port warehouse 12', 'مستودع الميناء ١٢', 'پورٹ گودام 12'));
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tap(tester, next);
    await tap(tester, find.text(lx('Steel', 'حديد', 'سریا / اسٹیل')));
    await shot(tester, '$tag-book-4-cargo');
    await tap(tester, next);
    await tap(tester, find.text(lx('Tomorrow', 'غداً', 'کل')));
    await shot(tester, '$tag-book-5-when');
    await tap(tester, next);
    await tester.enterText(find.byType(TextField).first, lx('Salim Al Harthy', 'سالم الحارثي', 'سالم الحارثی'));
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await shot(tester, '$tag-book-6-receiver');
    await tap(tester, next);
    await shot(tester, '$tag-book-7-review');
    await tap(tester, find.text(lx('Send request', 'أرسل الطلب', 'درخواست بھیجیں')));
    await shot(tester, '$tag-book-8-sent');
    await tap(tester, find.text(lx('OK', 'حسناً', 'ٹھیک ہے')));
    await shot(tester, '$tag-book-9-after');
    await tester.pump(const Duration(seconds: 10));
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
    explainLocation(tester.element(find.byType(DriverHome)));
    await shot(tester, '$tag-driver-location');
    await back(tester);
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -700));
    await shot(tester, '$tag-driver-home2');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 1400));
    await settle(tester);
    await tap(tester, find.text(lx('Open my job', 'افتح مهمتي', 'میری جاب کھولیں')).first);
    await shot(tester, '$tag-driver-job');
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -600));
    await shot(tester, '$tag-driver-job2');
    await tap(tester, find.text(lx("I've arrived", 'وصلت', 'میں پہنچ گیا')).first);
    await shot(tester, '$tag-driver-deliver');
    await tap(tester, find.text(lx('All good', 'كل شيء سليم', 'سب ٹھیک')).first);
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -500));
    await shot(tester, '$tag-driver-deliver2');
  }),
};

void main() {
  setUpAll(_fonts);
  for (final (dark, lang) in [(false, 'en'), (true, 'en'), (false, 'ar'), (false, 'ur')]) {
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
