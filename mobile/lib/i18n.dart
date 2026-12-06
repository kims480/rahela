import 'package:flutter/widgets.dart';

/// Lightweight English/Arabic strings. Add keys here as screens grow.
const _ar = <String, String>{
  'Request a truck': 'اطلب شاحنة',
  'Where is your next load going?': 'إلى أين شحنتك القادمة؟',
  'Active shipments': 'الشحنات النشطة',
  'Recent': 'الأخيرة',
  'Home': 'الرئيسية',
  'Shipments': 'الشحنات',
  'Invoices': 'الفواتير',
  'Account': 'الحساب',
  'New freight request': 'طلب شحن جديد',
  'Pickup': 'الاستلام',
  'Drop-off': 'التسليم',
  'Cargo type': 'نوع الحمولة',
  'Truck': 'الشاحنة',
  'Weight (t)': 'الوزن (طن)',
  'Pickup date': 'تاريخ الاستلام',
  'Submit request': 'إرسال الطلب',
  'Your quote is ready': 'عرض السعر جاهز',
  'Approve & book': 'موافقة وحجز',
  'Decline': 'رفض',
  'Accept': 'قبول',
  'Offers': 'العروض',
  'Active job': 'المهمة الحالية',
  'Sign in': 'تسجيل الدخول',
  'Mobile number': 'رقم الهاتف',
  'Send code': 'إرسال الرمز',
  'Verification code': 'رمز التحقق',
  'Sign out': 'تسجيل الخروج',
  'Language': 'اللغة',
  'Waiting for quote': 'بانتظار عرض السعر',
  'No shipments yet': 'لا توجد شحنات بعد',
  'Notifications': 'الإشعارات',
  'Create account': 'إنشاء حساب',
  'Pay': 'ادفع',
  'Rate this delivery': 'قيّم هذا التوصيل',
  'Cancel shipment': 'إلغاء الشحنة',
  'Mark all read': 'تحديد الكل كمقروء',
};

class L {
  static final locale = ValueNotifier<Locale>(const Locale('en'));
  static bool get isAr => locale.value.languageCode == 'ar';
  static void toggle() => locale.value = isAr ? const Locale('en') : const Locale('ar');
}

/// Translate a UI string; falls back to English.
String t(String en) => L.isAr ? (_ar[en] ?? en) : en;
