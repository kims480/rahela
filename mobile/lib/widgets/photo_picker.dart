import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

import '../i18n.dart';
import '../theme.dart';

/// Asks "Camera or gallery?", opens the picker and turns every picker failure
/// (permission denied, no camera app, picker already open) into a visible
/// message. Returns null when the user cancels or picking failed.
Future<XFile?> pickPhoto(BuildContext context, {double maxWidth = 1600, int quality = 75}) async {
  final source = await showModalBottomSheet<ImageSource>(
    context: context,
    showDragHandle: true,
    backgroundColor: W.bg,
    builder: (c) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        ListTile(
          leading: Icon(Icons.photo_camera_outlined, color: W.navy),
          title: Text(lx('Take a photo', 'التقط صورة', 'تصویر لیں')),
          onTap: () => Navigator.pop(c, ImageSource.camera),
        ),
        ListTile(
          leading: Icon(Icons.photo_library_outlined, color: W.navy),
          title: Text(lx('Choose from gallery', 'اختر من المعرض', 'گیلری سے منتخب کریں')),
          onTap: () => Navigator.pop(c, ImageSource.gallery),
        ),
        const SizedBox(height: 8),
      ]),
    ),
  );
  if (source == null || !context.mounted) return null;
  try {
    return await ImagePicker().pickImage(source: source, maxWidth: maxWidth, imageQuality: quality);
  } on PlatformException catch (e) {
    if (context.mounted) _say(context, _message(e.code));
  } catch (e) {
    debugPrint('pickPhoto failed: $e');
    if (context.mounted) _say(context, _message(''));
  }
  return null;
}

/// On Android the system may close the app while the camera is open.
/// Call this when the screen opens again to get the photo that was taken.
Future<List<XFile>> recoverLostPhotos() async {
  if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return const [];
  try {
    final r = await ImagePicker().retrieveLostData();
    if (r.isEmpty) return const [];
    return r.files ?? (r.file == null ? const [] : [r.file!]);
  } catch (_) {
    return const [];
  }
}

String _message(String code) => switch (code) {
      'camera_access_denied' || 'photo_access_denied' => lx(
          'Camera access is off. Allow it in Settings > Apps > Rahelah > Permissions, or choose from the gallery.',
          'الوصول إلى الكاميرا مغلق. فعّله من الإعدادات > التطبيقات > راحلة > الأذونات، أو اختر من المعرض.',
          'کیمرہ کی اجازت بند ہے۔ سیٹنگز > ایپس > Rahelah > اجازتیں میں اسے آن کریں، یا گیلری سے منتخب کریں۔'),
      'no_available_camera' => lx(
          'No camera app was found. Choose a photo from the gallery instead.',
          'لم يتم العثور على تطبيق كاميرا. اختر صورة من المعرض.',
          'کوئی کیمرہ ایپ نہیں ملی۔ گیلری سے تصویر منتخب کریں۔'),
      'already_active' => lx('The camera is already open.', 'الكاميرا مفتوحة بالفعل.', 'کیمرہ پہلے سے کھلا ہے۔'),
      _ => lx('Could not open the camera. Please try again.', 'تعذر فتح الكاميرا. حاول مرة أخرى.', 'کیمرہ نہیں کھل سکا۔ دوبارہ کوشش کریں۔'),
    };

void _say(BuildContext context, String text) => ScaffoldMessenger.of(context)
    .showSnackBar(SnackBar(content: Text(text), behavior: SnackBarBehavior.floating, duration: const Duration(seconds: 6)));

/// MIME type from the file's first bytes, so a PNG from the gallery is not sent as JPEG.
String photoMime(Uint8List b) {
  if (b.length > 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return 'image/png';
  if (b.length > 12 && b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 && b[8] == 0x57 && b[9] == 0x45) return 'image/webp';
  return 'image/jpeg';
}
