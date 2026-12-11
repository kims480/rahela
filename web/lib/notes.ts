import { getLang, tr } from './i18n';

/**
 * In-app notifications are stored in English by the API. In Arabic, rewrite the known
 * sentence shapes and city names so the bell menu reads naturally. Unknown text is shown as is.
 */
const RULES: [RegExp, string][] = [
  [/^Quote accepted (\S+)$/, 'تم قبول العرض $1'],
  [/^New job offer (\S+)$/, 'عرض مهمة جديد $1'],
  [/^Job (\S+) assigned to you$/, 'تم إسناد المهمة $1 إليك'],
  [/^Delivered (\S+)$/, 'تم تسليم $1'],
  [/^Cancelled (\S+)$/, 'تم إلغاء $1'],
  [/^Website enquiry \((\w+)\)$/, 'استفسار من الموقع'],
  [/^(\S+) (.+?)\. Review and approve to book\.$/, '$1 $2. راجعه ووافق للحجز.'],
  [/^(.+?) is booked$/, 'تم حجز $1'],
  [/^(.+?)\. Accept it in the app\.$/, '$1. اقبلها من التطبيق.'],
  [/^(\S+): (.+) is assigned$/, '$1: تم إسناد السائق $2'],
  [/^(\S+) driver has arrived$/, '$1: وصل السائق'],
  [/^(\S+) loaded with photos$/, '$1: تم التحميل مع الصور'],
  [/^(\S+) (.+?) is in transit$/, '$1 $2 في الطريق'],
  [/^(\S+) truck is at the destination$/, '$1: الشاحنة في الوجهة'],
  [/^Payout scheduled within 7 days$/, 'جُدولت الدفعة خلال 7 أيام'],
  [/^(\S+) delivered with signed proof\. Invoice issued\.$/, '$1: تم التسليم بإثبات موقّع، وصدرت الفاتورة.'],
];
const CITIES = ['Muscat', 'Barka', 'Sohar', 'Nizwa', 'Duqm', 'Salalah', 'Sur', 'Ibri'];

export function noteText(s: string): string {
  if (getLang() !== 'ar' || !s) return s;
  const direct = tr(s);
  if (direct !== s) return direct;
  let out = s;
  for (const [re, ar] of RULES) if (re.test(out)) { out = out.replace(re, ar); break; }
  for (const c of CITIES) out = out.split(c).join(tr(c));
  return out;
}
