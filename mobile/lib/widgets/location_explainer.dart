import 'package:flutter/material.dart';

import '../i18n.dart';
import '../theme.dart';
import 'simple.dart';

/// Shown before Android's location question (Google Play "prominent disclosure"). Closing it any other way is a no.
Future<bool> explainLocation(BuildContext context) async {
  final title = lx('Show the shipper where the truck is', 'أظهر للشاحن مكان الشاحنة', 'شپر کو دکھائیں کہ ٹرک کہاں ہے');
  final body = lx(
      'Rahelah collects your location and shares it with the shipper and your company, so they can follow the load. Only while you are online with a job and the app is open.',
      'تجمع راحلة موقعك وتشاركه مع الشاحن وشركتك ليتابعوا الحمولة. فقط وأنت متصل ولديك مهمة والتطبيق مفتوح.',
      'راحلہ آپ کا مقام جمع کر کے شپر اور آپ کی کمپنی کو دکھاتا ہے تاکہ وہ سامان پر نظر رکھ سکیں۔ صرف جب آپ آن لائن ہوں، جاب جاری ہو اور ایپ کھلی ہو۔');
  final yes = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    builder: (c) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            Container(width: 76, height: 76, decoration: const BoxDecoration(color: simpleGreen, shape: BoxShape.circle),
                child: const Icon(Icons.my_location_rounded, color: Colors.white, size: 40)),
            const SizedBox(width: 14),
            SpeakButton('$title. $body'),
          ]),
          const SizedBox(height: 16),
          Text(title, textAlign: TextAlign.center, style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: W.ink)),
          const SizedBox(height: 8),
          Text(body, textAlign: TextAlign.center, style: TextStyle(fontSize: 15.5, height: 1.5, color: W.muted)),
          const SizedBox(height: 20),
          BigButton(lx('Continue', 'متابعة', 'جاری رکھیں'), Icons.check_rounded, () => Navigator.pop(c, true)),
          const SizedBox(height: 6),
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(lx('Not now', 'ليس الآن', 'ابھی نہیں'))),
        ]),
      ),
    ),
  );
  Voice.stop();
  return yes ?? false;
}
