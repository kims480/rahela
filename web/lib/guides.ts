/**
 * Guide content: one guide per workflow. Each step matches one recorded frame pair
 * in public/guide/<lang>/<id>-<n>{a,b}.webp (see scripts/guide-capture.js).
 * Text is { en, ar, ur }; a missing language falls back to English.
 */
export type Txt = { en: string; ar: string; ur?: string };
export type Role = 'shipper' | 'carrier' | 'driver' | 'dispatcher' | 'admin';
export type Guide = {
  id: string; role: Role; icon: string; device?: 'web' | 'phone';
  title: Txt; intro: Txt; steps: Txt[]; tips?: Txt[];
  /** Where the workflow lives in the product, for the "Open" button. */
  open?: string;
  /** Screens that show a "?" linking here. */
  paths?: string[];
};

export const ROLES: { id: Role; label: Txt; icon: string }[] = [
  { id: 'shipper', label: { en: 'Shippers', ar: 'الشاحنون', ur: 'شپرز' }, icon: 'apartment' },
  { id: 'carrier', label: { en: 'Carriers', ar: 'شركات النقل', ur: 'کیریئرز' }, icon: 'local_shipping' },
  { id: 'driver', label: { en: 'Drivers', ar: 'السائقون', ur: 'ڈرائیورز' }, icon: 'badge' },
  { id: 'dispatcher', label: { en: 'Dispatchers', ar: 'موظفو التوزيع', ur: 'ڈسپیچرز' }, icon: 'support_agent' },
  { id: 'admin', label: { en: 'Administrators', ar: 'المشرفون', ur: 'ایڈمنسٹریٹرز' }, icon: 'admin_panel_settings' },
];

export const GUIDES: Guide[] = [
  // ───────────────────────────── Shipper
  {
    id: 'shipper-sign-in', role: 'shipper', icon: 'login', open: '/login', paths: ['/login'],
    title: { en: 'Sign in with your mobile number', ar: 'تسجيل الدخول برقم الهاتف', ur: 'اپنے موبائل نمبر سے سائن ان کریں' },
    intro: { en: 'Rahelah signs you in with a one-time code sent to your phone. You can also set a password later.', ar: 'تسجّل راحلة دخولك برمز لمرة واحدة يصل إلى هاتفك، ويمكنك تعيين كلمة مرور لاحقاً.', ur: 'راحلہ آپ کے فون پر بھیجے گئے ایک بار کے کوڈ سے سائن ان کرتی ہے۔ بعد میں پاس ورڈ بھی بنا سکتے ہیں۔' },
    steps: [
      { en: 'Type your Omani mobile number.', ar: 'اكتب رقم هاتفك العُماني.', ur: 'اپنا عمانی موبائل نمبر لکھیں۔' },
      { en: 'Tap Send code. A 6-digit code arrives by WhatsApp or SMS.', ar: 'اضغط إرسال الرمز. يصلك رمز من 6 أرقام عبر واتساب أو رسالة نصية.', ur: 'کوڈ بھیجیں دبائیں۔ 6 ہندسوں کا کوڈ واٹس ایپ یا SMS پر آئے گا۔' },
      { en: 'Enter the code.', ar: 'أدخل الرمز.', ur: 'کوڈ درج کریں۔' },
      { en: 'Tap Verify. Your dashboard opens with every load at a glance.', ar: 'اضغط تحقق. تفتح لوحتك وفيها كل شحناتك.', ur: 'تصدیق کریں دبائیں۔ آپ کا ڈیش بورڈ تمام لوڈز کے ساتھ کھل جائے گا۔' },
    ],
    tips: [{ en: 'Prefer a password? Open your profile at the bottom of the menu and choose Sign-in and security.', ar: 'تفضّل كلمة مرور؟ افتح ملفك أسفل القائمة واختر الدخول والأمان.', ur: 'پاس ورڈ چاہیے؟ مینو کے نیچے اپنی پروفائل کھولیں اور سائن ان اور سیکیورٹی منتخب کریں۔' }],
  },
  {
    id: 'shipper-request', role: 'shipper', icon: 'add_road', open: '/app/new', paths: ['/app/new'],
    title: { en: 'Request a truck', ar: 'اطلب شاحنة', ur: 'ٹرک کی درخواست کریں' },
    intro: { en: 'Tell us the route, cargo and truck. A dispatcher sends one fixed price, usually within 20 minutes.', ar: 'أخبرنا بالمسار والبضاعة والشاحنة، ويرسل لك موظف التوزيع سعراً ثابتاً خلال 20 دقيقة عادةً.', ur: 'روٹ، سامان اور ٹرک بتائیں۔ ڈسپیچر عموماً 20 منٹ میں ایک طے شدہ قیمت بھیجتا ہے۔' },
    steps: [
      { en: 'From the dashboard, choose Request a truck.', ar: 'من لوحة التحكم اختر اطلب شاحنة.', ur: 'ڈیش بورڈ سے ٹرک کی درخواست منتخب کریں۔' },
      { en: 'Pick the pickup and drop-off cities.', ar: 'اختر مدينتي الاستلام والتسليم.', ur: 'پک اپ اور ڈراپ آف کے شہر منتخب کریں۔' },
      { en: 'Add the exact addresses: area, plot or landmark.', ar: 'أضف العنوانين بدقة: المنطقة أو رقم القطعة أو معلم قريب.', ur: 'درست پتے لکھیں: علاقہ، پلاٹ یا نشانی۔' },
      { en: 'Choose the cargo type.', ar: 'اختر نوع البضاعة.', ur: 'سامان کی قسم منتخب کریں۔' },
      { en: 'Choose the truck, then the weight and pickup time.', ar: 'اختر الشاحنة ثم الوزن وموعد الاستلام.', ur: 'ٹرک منتخب کریں، پھر وزن اور پک اپ کا وقت۔' },
      { en: 'Fill the transport document: who receives the goods and what they are.', ar: 'املأ بيانات وثيقة النقل: من يستلم البضاعة وما هي.', ur: 'ٹرانسپورٹ دستاویز بھریں: سامان کون وصول کرے گا اور سامان کیا ہے۔' },
      { en: 'Add quantity, unit and declared value, required by the Ministry of Transport.', ar: 'أضف الكمية والوحدة والقيمة المصرّح بها، وهي مطلوبة من وزارة النقل.', ur: 'مقدار، اکائی اور اعلان کردہ قیمت لکھیں، یہ وزارت ٹرانسپورٹ کو درکار ہے۔' },
      { en: 'Submit. The request goes straight to the dispatch desk.', ar: 'أرسل الطلب، فيصل مباشرة إلى مكتب التوزيع.', ur: 'جمع کریں۔ درخواست سیدھی ڈسپیچ ڈیسک تک جاتی ہے۔' },
    ],
    tips: [{ en: 'Hazardous or oversized cargo is always handled by a dispatcher, who may call you.', ar: 'البضائع الخطرة أو كبيرة الحجم يتولاها موظف التوزيع دائماً وقد يتصل بك.', ur: 'خطرناک یا بڑے سائز کا سامان ہمیشہ ڈسپیچر سنبھالتا ہے، جو آپ کو کال کر سکتا ہے۔' }],
  },
  {
    id: 'shipper-quote', role: 'shipper', icon: 'request_quote', open: '/app', paths: ['/app/shipments/'],
    title: { en: 'Approve a quote', ar: 'اعتماد عرض السعر', ur: 'کوٹیشن منظور کریں' },
    intro: { en: 'When the price is ready you get a WhatsApp message and a dashboard notice.', ar: 'عندما يجهز السعر تصلك رسالة واتساب وتنبيه في لوحتك.', ur: 'قیمت تیار ہونے پر آپ کو واٹس ایپ پیغام اور ڈیش بورڈ پر اطلاع ملتی ہے۔' },
    steps: [
      { en: 'Open the shipment marked Quote ready.', ar: 'افتح الشحنة المعلّمة بأن العرض جاهز.', ur: 'کوٹیشن تیار والی شپمنٹ کھولیں۔' },
      { en: 'Check the price with VAT and the arrival window, then Approve & book.', ar: 'راجع السعر مع الضريبة ونافذة الوصول، ثم اضغط اعتماد وحجز.', ur: 'VAT کے ساتھ قیمت اور آمد کا وقت دیکھیں، پھر منظور اور بک کریں۔' },
    ],
  },
  {
    id: 'shipper-track', role: 'shipper', icon: 'route', open: '/app/shipments',
    title: { en: 'Track a shipment and its documents', ar: 'تتبّع الشحنة ووثائقها', ur: 'شپمنٹ اور اس کی دستاویزات ٹریک کریں' },
    intro: { en: 'Follow the truck live and see every milestone, photo and signature.', ar: 'تابع الشاحنة مباشرة وشاهد كل مرحلة وصورة وتوقيع.', ur: 'ٹرک کو براہ راست دیکھیں اور ہر مرحلہ، تصویر اور دستخط دیکھیں۔' },
    steps: [
      { en: 'Open a shipment that is on the road.', ar: 'افتح شحنة في الطريق.', ur: 'راستے میں موجود شپمنٹ کھولیں۔' },
      { en: 'The timeline shows each step with its time: confirmed, loaded, in transit, delivered.', ar: 'يعرض الخط الزمني كل مرحلة بوقتها: تأكيد، تحميل، في الطريق، تسليم.', ur: 'ٹائم لائن ہر مرحلہ وقت کے ساتھ دکھاتی ہے: تصدیق، لوڈنگ، راستے میں، ڈیلیوری۔' },
      { en: 'Open the transport document to print or save it as PDF.', ar: 'افتح وثيقة النقل لطباعتها أو حفظها PDF.', ur: 'ٹرانسپورٹ دستاویز کھول کر پرنٹ یا PDF محفوظ کریں۔' },
    ],
  },
  {
    id: 'shipper-invoices', role: 'shipper', icon: 'receipt_long', open: '/app/invoices', paths: ['/app/invoices'],
    title: { en: 'Pay an invoice', ar: 'سداد فاتورة', ur: 'انوائس ادا کریں' },
    intro: { en: 'An invoice is issued as soon as the receiver signs.', ar: 'تصدر الفاتورة فور توقيع المستلم.', ur: 'وصول کنندہ کے دستخط ہوتے ہی انوائس جاری ہو جاتی ہے۔' },
    steps: [
      { en: 'Print or save any tax invoice.', ar: 'اطبع أي فاتورة ضريبية أو احفظها.', ur: 'کوئی بھی ٹیکس انوائس پرنٹ یا محفوظ کریں۔' },
      { en: 'Pay by card, or choose bank transfer for the account details.', ar: 'ادفع بالبطاقة، أو اختر التحويل البنكي لعرض بيانات الحساب.', ur: 'کارڈ سے ادائیگی کریں، یا اکاؤنٹ کی تفصیل کے لیے بینک ٹرانسفر منتخب کریں۔' },
    ],
  },
  {
    id: 'feedback', role: 'shipper', icon: 'feedback',
    title: { en: 'Report a problem or an idea', ar: 'الإبلاغ عن مشكلة أو فكرة', ur: 'مسئلہ یا تجویز بھیجیں' },
    intro: { en: 'Available on every screen, for every account.', ar: 'متاح في كل شاشة ولكل الحسابات.', ur: 'ہر اسکرین پر، ہر اکاؤنٹ کے لیے دستیاب۔' },
    steps: [
      { en: 'Tap the feedback icon at the top.', ar: 'اضغط أيقونة الملاحظات في الأعلى.', ur: 'اوپر فیڈبیک آئیکن دبائیں۔' },
      { en: 'Describe what happened and what you expected.', ar: 'صف ما حدث وما كنت تتوقعه.', ur: 'بتائیں کیا ہوا اور آپ کیا توقع کر رہے تھے۔' },
      { en: 'Send. The team sees it at once; personal details are removed.', ar: 'أرسل. يراها الفريق فوراً بعد حذف البيانات الشخصية.', ur: 'بھیجیں۔ ٹیم فوراً دیکھتی ہے؛ ذاتی معلومات ہٹا دی جاتی ہیں۔' },
    ],
  },
  // ───────────────────────────── Carrier
  {
    id: 'carrier-sign-up', role: 'carrier', icon: 'how_to_reg', open: '/signup?as=carrier', paths: ['/signup'],
    title: { en: 'Register your transport company', ar: 'سجّل شركة النقل', ur: 'اپنی ٹرانسپورٹ کمپنی رجسٹر کریں' },
    intro: { en: 'Free to join. Operations verify you before the first job.', ar: 'التسجيل مجاني، وتتحقق العمليات منك قبل أول رحلة.', ur: 'شمولیت مفت ہے۔ پہلی جاب سے پہلے آپریشنز تصدیق کرتے ہیں۔' },
    steps: [
      { en: 'Choose “I own trucks”.', ar: 'اختر «أملك شاحنات».', ur: '"میرے پاس ٹرک ہیں" منتخب کریں۔' },
      { en: 'Enter your name and company name.', ar: 'أدخل اسمك واسم الشركة.', ur: 'اپنا نام اور کمپنی کا نام لکھیں۔' },
      { en: 'Add your mobile and confirm with the code you receive.', ar: 'أضف رقم هاتفك وأكّده بالرمز الذي يصلك.', ur: 'اپنا موبائل نمبر لکھیں اور موصول کوڈ سے تصدیق کریں۔' },
    ],
  },
  {
    id: 'carrier-documents', role: 'carrier', icon: 'description', open: '/carrier/documents', paths: ['/carrier/documents'],
    title: { en: 'Upload licences and documents', ar: 'رفع التراخيص والمستندات', ur: 'لائسنس اور دستاویزات اپ لوڈ کریں' },
    intro: { en: 'CR, Naql card, insurance and each truck’s operating card keep you eligible for jobs.', ar: 'السجل التجاري وبطاقة نقل والتأمين وبطاقة تشغيل كل شاحنة تبقيك مؤهلاً للرحلات.', ur: 'CR، نقل کارڈ، انشورنس اور ہر ٹرک کا آپریٹنگ کارڈ آپ کو جابز کا اہل رکھتے ہیں۔' },
    steps: [
      { en: 'Type the document number.', ar: 'اكتب رقم المستند.', ur: 'دستاویز کا نمبر لکھیں۔' },
      { en: 'Set the expiry date. We remind you before it runs out.', ar: 'حدّد تاريخ الانتهاء، وسنذكّرك قبل انتهائه.', ur: 'میعاد ختم ہونے کی تاریخ لکھیں۔ ہم پہلے یاد دلائیں گے۔' },
      { en: 'Attach a photo or PDF.', ar: 'أرفق صورة أو ملف PDF.', ur: 'تصویر یا PDF منسلک کریں۔' },
      { en: 'Submit. Operations review it, usually the same day.', ar: 'أرسل، وتراجعه العمليات في اليوم نفسه عادةً.', ur: 'جمع کریں۔ آپریشنز عموماً اسی دن جائزہ لیتے ہیں۔' },
    ],
  },
  {
    id: 'carrier-fleet', role: 'carrier', icon: 'airport_shuttle', open: '/carrier/fleet', paths: ['/carrier/fleet', '/carrier/drivers'],
    title: { en: 'Add trucks and drivers', ar: 'إضافة الشاحنات والسائقين', ur: 'ٹرک اور ڈرائیور شامل کریں' },
    intro: { en: 'Only active trucks and drivers can be assigned to jobs.', ar: 'لا يمكن تعيين سوى الشاحنات والسائقين النشطين للرحلات.', ur: 'صرف فعال ٹرک اور ڈرائیور جابز پر لگائے جا سکتے ہیں۔' },
    steps: [
      { en: 'Pick the truck type.', ar: 'اختر نوع الشاحنة.', ur: 'ٹرک کی قسم منتخب کریں۔' },
      { en: 'Enter the plate number.', ar: 'أدخل رقم اللوحة.', ur: 'نمبر پلیٹ لکھیں۔' },
      { en: 'Add the truck, then upload its registration under Documents.', ar: 'أضف الشاحنة ثم ارفع ملكيتها من المستندات.', ur: 'ٹرک شامل کریں، پھر دستاویزات میں اس کی رجسٹریشن اپ لوڈ کریں۔' },
      { en: 'On Drivers, type the driver’s name and mobile.', ar: 'في صفحة السائقين اكتب اسم السائق ورقمه.', ur: 'ڈرائیورز میں ڈرائیور کا نام اور موبائل لکھیں۔' },
      { en: 'Add the driver. They sign in to the app with that number.', ar: 'أضف السائق، وسيدخل التطبيق بهذا الرقم.', ur: 'ڈرائیور شامل کریں۔ وہ اسی نمبر سے ایپ میں سائن ان کرے گا۔' },
    ],
  },
  {
    id: 'carrier-assign', role: 'carrier', icon: 'work', open: '/carrier/jobs', paths: ['/carrier/jobs'],
    title: { en: 'Accept a job and assign a driver', ar: 'قبول رحلة وتعيين سائق', ur: 'جاب قبول کریں اور ڈرائیور مقرر کریں' },
    intro: { en: 'Booked loads for your company appear under Offers.', ar: 'تظهر الشحنات المحجوزة لشركتك تحت العروض.', ur: 'آپ کی کمپنی کے بک شدہ لوڈز آفرز میں نظر آتے ہیں۔' },
    steps: [
      { en: 'Open Offers.', ar: 'افتح العروض.', ur: 'آفرز کھولیں۔' },
      { en: 'Choose the driver.', ar: 'اختر السائق.', ur: 'ڈرائیور منتخب کریں۔' },
      { en: 'Choose a truck that matches the job.', ar: 'اختر شاحنة تناسب الرحلة.', ur: 'جاب کے مطابق ٹرک منتخب کریں۔' },
      { en: 'Assign. The driver is notified and the shipper sees the truck.', ar: 'عيّن، فيصل إشعار للسائق ويرى الشاحن الشاحنة.', ur: 'مقرر کریں۔ ڈرائیور کو اطلاع ملتی ہے اور شپر ٹرک دیکھتا ہے۔' },
    ],
  },
  {
    id: 'carrier-payouts', role: 'carrier', icon: 'payments', open: '/carrier/payouts', paths: ['/carrier/payouts'],
    title: { en: 'Follow your payouts', ar: 'متابعة مستحقاتك', ur: 'اپنی ادائیگیاں دیکھیں' },
    intro: { en: 'Each delivered job is paid within 7 days of the signed proof of delivery.', ar: 'تُدفع كل رحلة مُسلّمة خلال 7 أيام من إثبات التسليم الموقّع.', ur: 'ہر ڈیلیور شدہ جاب کی ادائیگی دستخط شدہ ثبوت کے 7 دن کے اندر ہوتی ہے۔' },
    steps: [{ en: 'See what is scheduled and what is paid, job by job.', ar: 'شاهد المجدول والمدفوع لكل رحلة.', ur: 'ہر جاب کے لیے شیڈول شدہ اور ادا شدہ رقم دیکھیں۔' }],
  },
  // ───────────────────────────── Driver (mobile app)
  {
    id: 'driver-job', role: 'driver', icon: 'phone_iphone', device: 'phone',
    title: { en: 'Accept a job in the app', ar: 'قبول رحلة في التطبيق', ur: 'ایپ میں جاب قبول کریں' },
    intro: { en: 'Drivers use the Rahelah mobile app. New offers arrive with a notification.', ar: 'يستخدم السائقون تطبيق راحلة، وتصل العروض الجديدة بإشعار.', ur: 'ڈرائیور راحلہ موبائل ایپ استعمال کرتے ہیں۔ نئی آفرز نوٹیفکیشن کے ساتھ آتی ہیں۔' },
    steps: [
      { en: 'Open the app and sign in with your number.', ar: 'افتح التطبيق وسجّل الدخول برقمك.', ur: 'ایپ کھولیں اور اپنے نمبر سے سائن ان کریں۔' },
      { en: 'Your next job is at the top with route, cargo and pickup time.', ar: 'رحلتك التالية في الأعلى مع المسار والبضاعة وموعد الاستلام.', ur: 'اگلی جاب اوپر ہے: روٹ، سامان اور پک اپ کا وقت۔' },
      { en: 'Open the job and accept it.', ar: 'افتح الرحلة واقبلها.', ur: 'جاب کھولیں اور قبول کریں۔' },
    ],
  },
  {
    id: 'driver-deliver', role: 'driver', icon: 'task_alt', device: 'phone',
    title: { en: 'Load, drive and deliver', ar: 'التحميل والقيادة والتسليم', ur: 'لوڈ، سفر اور ڈیلیوری' },
    intro: { en: 'Each tap updates the shipper and the dispatcher. Your location is shared only during an active job.', ar: 'كل ضغطة تُحدّث الشاحن وموظف التوزيع، ولا يُشارك موقعك إلا أثناء الرحلة.', ur: 'ہر ٹیپ شپر اور ڈسپیچر کو اپ ڈیٹ کرتا ہے۔ آپ کی لوکیشن صرف فعال جاب کے دوران شیئر ہوتی ہے۔' },
    steps: [
      { en: 'Mark arrival at pickup.', ar: 'سجّل الوصول إلى موقع الاستلام.', ur: 'پک اپ پر پہنچنا درج کریں۔' },
      { en: 'At loading, take photos and note any reservations about the cargo. This issues the transport document.', ar: 'عند التحميل التقط الصور وسجّل أي تحفظات على البضاعة، وبه تصدر وثيقة النقل.', ur: 'لوڈنگ پر تصاویر لیں اور سامان سے متعلق تحفظات لکھیں۔ اسی سے ٹرانسپورٹ دستاویز جاری ہوتی ہے۔' },
      { en: 'Drive. Tap Arrived at drop-off when you reach the receiver.', ar: 'انطلق، واضغط وصلت للتسليم عند الوصول إلى المستلم.', ur: 'سفر کریں۔ وصول کنندہ تک پہنچ کر ڈراپ آف پر پہنچ گیا دبائیں۔' },
      { en: 'The receiver signs on your phone. Delivery is complete.', ar: 'يوقّع المستلم على هاتفك، ويكتمل التسليم.', ur: 'وصول کنندہ آپ کے فون پر دستخط کرتا ہے۔ ڈیلیوری مکمل۔' },
    ],
  },
  // ───────────────────────────── Dispatcher
  {
    id: 'dispatch-quote', role: 'dispatcher', icon: 'request_quote', open: '/ops/dispatch', paths: ['/ops/dispatch'],
    title: { en: 'Quote a request', ar: 'تسعير طلب', ur: 'درخواست کی قیمت لگائیں' },
    intro: { en: 'New requests wait at the top of the dispatch board.', ar: 'تنتظر الطلبات الجديدة أعلى لوحة التوزيع.', ur: 'نئی درخواستیں ڈسپیچ بورڈ کے اوپر انتظار کرتی ہیں۔' },
    steps: [
      { en: 'Select a request marked Needs quote.', ar: 'اختر طلباً يحتاج عرض سعر.', ur: 'کوٹیشن درکار والی درخواست منتخب کریں۔' },
      { en: 'Pick a verified carrier with a matching truck.', ar: 'اختر ناقلاً موثّقاً لديه شاحنة مناسبة.', ur: 'مماثل ٹرک والا تصدیق شدہ کیریئر منتخب کریں۔' },
      { en: 'Enter the carrier cost you agreed.', ar: 'أدخل تكلفة الناقل المتفق عليها.', ur: 'کیریئر کے ساتھ طے شدہ لاگت لکھیں۔' },
      { en: 'Check the take rate. Price, VAT and contribution update instantly.', ar: 'راجع نسبة العمولة، فيتحدّث السعر والضريبة والعائد فوراً.', ur: 'ٹیک ریٹ دیکھیں۔ قیمت، VAT اور منافع فوراً اپ ڈیٹ ہوتے ہیں۔' },
      { en: 'Send the quote. The shipper gets it on WhatsApp.', ar: 'أرسل العرض، فيصل الشاحن عبر واتساب.', ur: 'کوٹیشن بھیجیں۔ شپر کو واٹس ایپ پر ملتی ہے۔' },
    ],
  },
  {
    id: 'dispatch-assign', role: 'dispatcher', icon: 'assignment_ind', open: '/ops/dispatch',
    title: { en: 'Assign a driver directly', ar: 'تعيين سائق مباشرة', ur: 'ڈرائیور براہ راست مقرر کریں' },
    intro: { en: 'If no driver accepts in time, assign one yourself.', ar: 'إذا لم يقبل أي سائق في الوقت المناسب، عيّن أنت سائقاً.', ur: 'اگر کوئی ڈرائیور وقت پر قبول نہ کرے تو خود مقرر کریں۔' },
    steps: [
      { en: 'Select a booked shipment.', ar: 'اختر شحنة محجوزة.', ur: 'بک شدہ شپمنٹ منتخب کریں۔' },
      { en: 'Choose the driver and truck.', ar: 'اختر السائق والشاحنة.', ur: 'ڈرائیور اور ٹرک منتخب کریں۔' },
      { en: 'Assign and notify. Everyone is told at once.', ar: 'عيّن وأبلغ، فيُخطر الجميع فوراً.', ur: 'مقرر کریں اور اطلاع دیں۔ سب کو فوراً بتا دیا جاتا ہے۔' },
    ],
  },
  {
    id: 'dispatch-live', role: 'dispatcher', icon: 'route', open: '/ops/live', paths: ['/ops/live'],
    title: { en: 'Watch live shipments', ar: 'متابعة الشحنات المباشرة', ur: 'لائیو شپمنٹس دیکھیں' },
    intro: { en: 'Every truck on the road, with its last position and status.', ar: 'كل شاحنة على الطريق مع آخر موقع وحالة.', ur: 'سڑک پر ہر ٹرک، آخری مقام اور حالت کے ساتھ۔' },
    steps: [{ en: 'Late or stopped trucks stand out so you can call the driver early.', ar: 'تبرز الشاحنات المتأخرة أو المتوقفة لتتصل بالسائق مبكراً.', ur: 'دیر سے یا رکے ہوئے ٹرک نمایاں ہوتے ہیں تاکہ آپ جلد ڈرائیور کو کال کریں۔' }],
  },
  {
    id: 'dispatch-charges', role: 'dispatcher', icon: 'add_card', paths: ['/waybill/'],
    title: { en: 'Add an extra charge', ar: 'إضافة رسوم إضافية', ur: 'اضافی چارج شامل کریں' },
    intro: { en: 'Waiting time, extra loading or tolls are added to the issued transport document.', ar: 'تُضاف رسوم الانتظار أو التحميل الإضافي أو الطرق إلى وثيقة النقل الصادرة.', ur: 'انتظار، اضافی لوڈنگ یا ٹول جاری شدہ ٹرانسپورٹ دستاویز میں شامل ہوتے ہیں۔' },
    steps: [
      { en: 'Open the transport document and describe the expense.', ar: 'افتح وثيقة النقل وصف المصروف.', ur: 'ٹرانسپورٹ دستاویز کھولیں اور خرچ بیان کریں۔' },
      { en: 'Enter the amount in OMR.', ar: 'أدخل المبلغ بالريال العُماني.', ur: 'رقم عمانی ریال میں لکھیں۔' },
      { en: 'Add. It prints on all three originals.', ar: 'أضف، فيُطبع على النسخ الأصلية الثلاث.', ur: 'شامل کریں۔ یہ تینوں اصل نقول پر چھپتا ہے۔' },
    ],
  },
  {
    id: 'dispatch-approvals', role: 'dispatcher', icon: 'verified_user', open: '/ops/carriers', paths: ['/ops/carriers'],
    title: { en: 'Approve a carrier', ar: 'اعتماد ناقل', ur: 'کیریئر منظور کریں' },
    intro: { en: 'New carriers stay pending until each document is checked.', ar: 'يبقى الناقل الجديد قيد المراجعة حتى يُتحقق من كل مستند.', ur: 'نئے کیریئر ہر دستاویز کی جانچ تک زیر التوا رہتے ہیں۔' },
    steps: [
      { en: 'Open a carrier marked Pending review.', ar: 'افتح ناقلاً قيد المراجعة.', ur: 'زیر جائزہ کیریئر کھولیں۔' },
      { en: 'Approve or reject each document, then approve the carrier.', ar: 'اعتمد كل مستند أو ارفضه، ثم اعتمد الناقل.', ur: 'ہر دستاویز منظور یا مسترد کریں، پھر کیریئر منظور کریں۔' },
    ],
  },
  // ───────────────────────────── Admin
  {
    id: 'admin-overview', role: 'admin', icon: 'insights', open: '/ops', paths: ['/ops'],
    title: { en: 'Read the executive overview', ar: 'قراءة النظرة التنفيذية', ur: 'ایگزیکٹو جائزہ پڑھیں' },
    intro: { en: 'Today’s numbers, lanes on the Oman map and the monthly trend in one page.', ar: 'أرقام اليوم والمسارات على خريطة عُمان والاتجاه الشهري في صفحة واحدة.', ur: 'آج کے اعداد، عمان کے نقشے پر روٹس اور ماہانہ رجحان ایک صفحے پر۔' },
    steps: [
      { en: 'The chips show what needs attention now.', ar: 'تُظهر الشارات ما يحتاج انتباهك الآن.', ur: 'چِپس بتاتی ہیں کہ ابھی کس چیز پر توجہ چاہیے۔' },
      { en: 'Jump to the dispatch board to act.', ar: 'انتقل إلى لوحة التوزيع لاتخاذ الإجراء.', ur: 'کارروائی کے لیے ڈسپیچ بورڈ پر جائیں۔' },
    ],
  },
  {
    id: 'admin-mtcit-policies', role: 'admin', icon: 'gavel', open: '/ops/mtcit', paths: ['/ops/mtcit'],
    title: { en: 'Track MTCIT compliance', ar: 'متابعة الامتثال لوزارة النقل', ur: 'MTCIT تعمیل ٹریک کریں' },
    intro: { en: 'Every requirement of Ministerial Decision 114/2021 with live checks.', ar: 'كل متطلبات القرار الوزاري 114/2021 مع فحص مباشر.', ur: 'وزارتی فیصلہ 114/2021 کی ہر شرط، براہ راست جانچ کے ساتھ۔' },
    steps: [
      { en: 'Tap a status tile to filter, for example Not yet.', ar: 'اضغط مربع حالة للتصفية، مثل «لم يُنفّذ بعد».', ur: 'فلٹر کے لیے اسٹیٹس ٹائل دبائیں، مثلاً "ابھی نہیں"۔' },
      { en: 'Edit a requirement.', ar: 'عدّل أحد المتطلبات.', ur: 'کسی شرط میں ترمیم کریں۔' },
      { en: 'Set its status, owner and next action, then save.', ar: 'حدّد حالته والمسؤول والإجراء التالي ثم احفظ.', ur: 'اس کی حالت، ذمہ دار اور اگلا قدم لکھیں، پھر محفوظ کریں۔' },
    ],
  },
  {
    id: 'admin-mtcit-registrations', role: 'admin', icon: 'verified', open: '/ops/mtcit/registrations', paths: ['/ops/mtcit/registrations'],
    title: { en: 'Manage mandatory registrations', ar: 'إدارة التسجيلات الإلزامية', ur: 'لازمی رجسٹریشنز کا انتظام' },
    intro: { en: 'Licences, approvals and certificates with documents, history and expiry reminders.', ar: 'التراخيص والموافقات والشهادات مع المستندات والسجل وتذكير الانتهاء.', ur: 'لائسنس، منظوریاں اور سرٹیفکیٹس، دستاویزات، تاریخ اور میعاد کی یاد دہانی کے ساتھ۔' },
    steps: [
      { en: 'Open a registration.', ar: 'افتح أحد التسجيلات.', ur: 'کوئی رجسٹریشن کھولیں۔' },
      { en: 'Record the reference number, dates and fee, and upload the documents.', ar: 'سجّل الرقم المرجعي والتواريخ والرسوم وارفع المستندات.', ur: 'حوالہ نمبر، تاریخیں اور فیس درج کریں، اور دستاویزات اپ لوڈ کریں۔' },
      { en: 'Carrier, vehicle and driver tabs show every provider’s licence, card and training.', ar: 'تعرض تبويبات الناقلين والمركبات والسائقين تراخيص وبطاقات وتدريب كل مزوّد.', ur: 'کیریئر، گاڑی اور ڈرائیور ٹیبز ہر فراہم کنندہ کا لائسنس، کارڈ اور تربیت دکھاتی ہیں۔' },
    ],
  },
  {
    id: 'admin-settings', role: 'admin', icon: 'settings', open: '/ops/settings', paths: ['/ops/settings'],
    title: { en: 'Configure settings and integrations', ar: 'ضبط الإعدادات والتكاملات', ur: 'سیٹنگز اور انٹیگریشنز ترتیب دیں' },
    intro: { en: 'Messaging, sign-in, payments, email and compliance, without a redeploy.', ar: 'الرسائل والدخول والمدفوعات والبريد والامتثال دون إعادة نشر.', ur: 'پیغامات، سائن ان، ادائیگیاں، ای میل اور تعمیل، بغیر دوبارہ تعیناتی کے۔' },
    steps: [
      { en: 'Open WhatsApp and SMS to choose providers and send a test.', ar: 'افتح واتساب والرسائل لاختيار المزوّد وإرسال تجربة.', ur: 'فراہم کنندہ چننے اور ٹیسٹ بھیجنے کے لیے واٹس ایپ اور SMS کھولیں۔' },
      { en: 'Open MTCIT compliance to choose warn or block for provider records.', ar: 'افتح امتثال وزارة النقل لاختيار التنبيه أو المنع لسجلات المزوّدين.', ur: 'فراہم کنندگان کے ریکارڈ کے لیے انتباہ یا روک منتخب کرنے کو MTCIT تعمیل کھولیں۔' },
    ],
    tips: [{ en: 'Secrets are stored encrypted and never shown again after saving.', ar: 'تُحفظ البيانات السرية مشفّرة ولا تظهر مجدداً بعد الحفظ.', ur: 'خفیہ معلومات خفیہ کاری سے محفوظ ہوتی ہیں اور محفوظ کرنے کے بعد دوبارہ نظر نہیں آتیں۔' }],
  },
  {
    id: 'admin-api', role: 'admin', icon: 'hub', open: '/ops/integrations', paths: ['/ops/integrations'],
    title: { en: 'Give the Ministry an API key', ar: 'منح الوزارة مفتاح API', ur: 'وزارت کو API کلید دیں' },
    intro: { en: 'Read-only access to trucks, tracking, shipments and transport documents, logged call by call.', ar: 'وصول للقراءة فقط إلى الشاحنات والتتبع والشحنات ووثائق النقل، مع سجل لكل طلب.', ur: 'ٹرکوں، ٹریکنگ، شپمنٹس اور ٹرانسپورٹ دستاویزات تک صرف پڑھنے کی رسائی، ہر کال کا ریکارڈ۔' },
    steps: [
      { en: 'Choose New API key.', ar: 'اختر مفتاح API جديد.', ur: 'نئی API کلید منتخب کریں۔' },
      { en: 'Name the client, pick the scopes and the allowed IP addresses.', ar: 'سمِّ الجهة واختر الصلاحيات وعناوين IP المسموحة.', ur: 'کلائنٹ کا نام، اسکوپس اور اجازت یافتہ IP پتے منتخب کریں۔' },
    ],
  },
  {
    id: 'admin-data', role: 'admin', icon: 'database', open: '/ops/data', paths: ['/ops/data'],
    title: { en: 'Edit any record', ar: 'تعديل أي سجل', ur: 'کوئی بھی ریکارڈ ترمیم کریں' },
    intro: { en: 'Companies, users, vehicles, documents, shipments and money, with a full audit trail.', ar: 'الشركات والمستخدمون والمركبات والمستندات والشحنات والمبالغ، مع سجل تدقيق كامل.', ur: 'کمپنیاں، صارفین، گاڑیاں، دستاویزات، شپمنٹس اور رقوم، مکمل آڈٹ کے ساتھ۔' },
    steps: [
      { en: 'Pick a table, for example Vehicles.', ar: 'اختر جدولاً، مثل المركبات.', ur: 'کوئی ٹیبل منتخب کریں، مثلاً گاڑیاں۔' },
      { en: 'Edit a row and save. Records in use are suspended, never deleted.', ar: 'عدّل صفاً واحفظ. السجلات المستخدمة تُعلّق ولا تُحذف.', ur: 'قطار میں ترمیم کریں اور محفوظ کریں۔ زیر استعمال ریکارڈ معطل ہوتے ہیں، حذف نہیں۔' },
    ],
  },
  {
    id: 'admin-social-post', role: 'admin', icon: 'campaign', open: '/ops/social/posts', paths: ['/ops/social/posts', '/ops/social'],
    title: { en: 'Publish a social media post', ar: 'نشر منشور على منصات التواصل', ur: 'سوشل میڈیا پوسٹ شائع کریں' },
    intro: { en: 'Write once in Arabic, English and Urdu and post to Facebook, Instagram, TikTok and Snapchat together.', ar: 'اكتب مرة واحدة بالعربية والإنجليزية والأردية وانشر على فيسبوك وإنستغرام وتيك توك وسناب شات معًا.', ur: 'ایک بار عربی، انگریزی اور اردو میں لکھیں اور فیس بک، انسٹاگرام، ٹک ٹاک اور اسنیپ چیٹ پر ایک ساتھ پوسٹ کریں۔' },
    steps: [
      { en: 'Open Posts and press New post.', ar: 'افتح المنشورات واضغط منشور جديد.', ur: 'پوسٹس کھولیں اور نئی پوسٹ دبائیں۔' },
      { en: 'Name it and pick the campaign, so clicks and sign-ups are counted.', ar: 'سمِّه واختر الحملة لتُحسب النقرات والتسجيلات.', ur: 'نام دیں اور مہم منتخب کریں تاکہ کلکس اور سائن اپس گنے جائیں۔' },
      { en: 'Write the text in each language you want to use.', ar: 'اكتب النص بكل لغة تريد استخدامها.', ur: 'ہر اس زبان میں متن لکھیں جو آپ استعمال کرنا چاہتے ہیں۔' },
      { en: 'Add a JPEG picture or an upright video.', ar: 'أضف صورة JPEG أو فيديو عموديًا.', ur: 'JPEG تصویر یا عمودی ویڈیو شامل کریں۔' },
      { en: 'Check the preview for each network; a yellow dot means something to fix.', ar: 'راجع المعاينة لكل منصة؛ النقطة الصفراء تعني شيئًا يحتاج إصلاحًا.', ur: 'ہر نیٹ ورک کا پیش منظر دیکھیں؛ پیلا نقطہ یعنی کچھ درست کرنا ہے۔' },
      { en: 'Publish now, or pick a time and schedule it. Results appear here as the networks report them.', ar: 'انشر الآن أو اختر وقتًا وجدوله. تظهر النتائج هنا كما تعلنها المنصات.', ur: 'ابھی شائع کریں یا وقت منتخب کر کے شیڈول کریں۔ نتائج یہاں نظر آئیں گے جیسے نیٹ ورکس بتائیں۔' },
    ],
    tips: [{ en: 'In demo mode nothing reaches the networks. Switch to Live in Settings > Social media once the accounts are approved.', ar: 'في الوضع التجريبي لا يصل شيء إلى المنصات. انتقل إلى المباشر من الإعدادات > التواصل الاجتماعي بعد اعتماد الحسابات.', ur: 'ڈیمو موڈ میں نیٹ ورکس تک کچھ نہیں جاتا۔ اکاؤنٹس منظور ہونے پر سیٹنگز > سوشل میڈیا میں لائیو کریں۔' }],
  },
  {
    id: 'admin-promotions', role: 'admin', icon: 'sell', open: '/ops/social/promotions', paths: ['/ops/social/promotions', '/ops/social/campaigns'],
    title: { en: 'Create a promo code', ar: 'إنشاء رمز خصم', ur: 'پرومو کوڈ بنائیں' },
    intro: { en: 'A discount off the freight price before VAT, shown on the quote and the invoice. The carrier is paid in full.', ar: 'خصم من سعر النقل قبل الضريبة يظهر في عرض السعر والفاتورة، ويُدفع للناقل كامل المبلغ.', ur: 'VAT سے پہلے کرایے پر رعایت، کوٹیشن اور انوائس پر دکھائی جاتی ہے۔ کیریئر کو پوری ادائیگی ہوتی ہے۔' },
    steps: [
      { en: 'Open Promotions and press New promo code.', ar: 'افتح العروض الترويجية واضغط رمز خصم جديد.', ur: 'پروموشنز کھولیں اور نیا پرومو کوڈ دبائیں۔' },
      { en: 'Type the code, a name and the discount: a percentage or an amount in OMR.', ar: 'اكتب الرمز والاسم وقيمة الخصم: نسبة أو مبلغًا بالريال.', ur: 'کوڈ، نام اور رعایت لکھیں: فیصد یا OMR میں رقم۔' },
      { en: 'Limit it to routes, vehicles, dates or new customers if you want.', ar: 'حدده بمسارات أو مركبات أو تواريخ أو للعملاء الجدد إن أردت.', ur: 'چاہیں تو اسے روٹس، گاڑیوں، تاریخوں یا نئے صارفین تک محدود کریں۔' },
      { en: 'Save. Shippers enter the code when they request a truck, and the dispatcher sees the discount in the quote.', ar: 'احفظ. يدخل الشاحن الرمز عند طلب الشاحنة، ويرى المنسق الخصم في عرض السعر.', ur: 'محفوظ کریں۔ شپر ٹرک کی درخواست پر کوڈ لکھتا ہے، اور ڈسپیچر کوٹیشن میں رعایت دیکھتا ہے۔' },
    ],
  },
  {
    id: 'admin-whatsapp-offer', role: 'admin', icon: 'forum', open: '/ops/social/audiences', paths: ['/ops/social/audiences'],
    title: { en: 'Send a WhatsApp offer', ar: 'إرسال عرض عبر واتساب', ur: 'واٹس ایپ آفر بھیجیں' },
    intro: { en: 'Approved WhatsApp templates to shippers who opted in, with a one-tap opt-out.', ar: 'قوالب واتساب معتمدة للشاحنين المشتركين، مع إلغاء الاشتراك بضغطة واحدة.', ur: 'رضامند شپرز کو منظور شدہ واٹس ایپ ٹیمپلیٹس، ایک ٹیپ میں بند کرنے کی سہولت کے ساتھ۔' },
    steps: [
      { en: 'Open WhatsApp offers and press New offer.', ar: 'افتح عروض واتساب واضغط عرض جديد.', ur: 'واٹس ایپ آفرز کھولیں اور نئی آفر دبائیں۔' },
      { en: 'Name it, pick the audience and type the approved template name.', ar: 'سمِّه واختر الجمهور واكتب اسم القالب المعتمد.', ur: 'نام دیں، سامعین منتخب کریں اور منظور شدہ ٹیمپلیٹ کا نام لکھیں۔' },
      { en: 'Save it as a draft.', ar: 'احفظه كمسودة.', ur: 'اسے مسودے کے طور پر محفوظ کریں۔' },
      { en: 'Send it now or schedule it. Only shippers who opted in receive it.', ar: 'أرسله الآن أو جدوله. يستلمه المشتركون فقط.', ur: 'ابھی بھیجیں یا شیڈول کریں۔ صرف رضامند شپرز کو ملے گی۔' },
    ],
  },
  {
    id: 'admin-feedback', role: 'admin', icon: 'feedback', open: '/ops/feedback', paths: ['/ops/feedback'],
    title: { en: 'Triage feedback', ar: 'فرز الملاحظات', ur: 'فیڈبیک کی چھانٹی' },
    intro: { en: 'Reports from customers, carriers and drivers in one list.', ar: 'بلاغات العملاء والناقلين والسائقين في قائمة واحدة.', ur: 'صارفین، کیریئرز اور ڈرائیوروں کی رپورٹس ایک فہرست میں۔' },
    steps: [{ en: 'Move each report from New to Triaged, Fixed and Closed.', ar: 'انقل كل بلاغ من جديد إلى تم الفرز ثم تم الإصلاح ثم مغلق.', ur: 'ہر رپورٹ کو نئی سے چھانٹی، درست اور بند تک لے جائیں۔' }],
  },
  {
    id: 'admin-invoices', role: 'admin', icon: 'receipt_long', open: '/ops/finance', paths: ['/ops/finance'],
    title: { en: 'Print or email an invoice', ar: 'طباعة فاتورة أو إرسالها بالبريد', ur: 'انوائس پرنٹ یا ای میل کریں' },
    intro: { en: 'Bilingual tax invoices with VAT, ready to print, save or email.', ar: 'فواتير ضريبية ثنائية اللغة مع الضريبة، جاهزة للطباعة أو الحفظ أو البريد.', ur: 'VAT کے ساتھ دو لسانی ٹیکس انوائسز، پرنٹ، محفوظ یا ای میل کے لیے تیار۔' },
    steps: [{ en: 'Open any invoice from Invoices & payouts.', ar: 'افتح أي فاتورة من الفواتير والمدفوعات.', ur: 'انوائسز اور ادائیگیاں سے کوئی بھی انوائس کھولیں۔' }],
  },
  {
    id: 'admin-staff', role: 'admin', icon: 'manage_accounts', open: '/ops/staff', paths: ['/ops/staff'],
    title: { en: 'Add a team member', ar: 'إضافة عضو للفريق', ur: 'ٹیم ممبر شامل کریں' },
    intro: { en: 'Dispatchers and administrators sign in with their own mobile number.', ar: 'يدخل موظفو التوزيع والمشرفون بأرقامهم الخاصة.', ur: 'ڈسپیچرز اور ایڈمنز اپنے موبائل نمبر سے سائن ان کرتے ہیں۔' },
    steps: [
      { en: 'Enter the name and mobile, and choose the role.', ar: 'أدخل الاسم والرقم واختر الدور.', ur: 'نام اور موبائل لکھیں اور کردار منتخب کریں۔' },
      { en: 'Add. Every action they take appears in the audit log.', ar: 'أضف، وسيظهر كل إجراء يقومون به في سجل التدقيق.', ur: 'شامل کریں۔ ان کا ہر عمل آڈٹ لاگ میں نظر آتا ہے۔' },
    ],
  },
];

export const PUBLIC_ROLES: Role[] = ['shipper', 'carrier', 'driver'];
export const byId = (id: string) => GUIDES.find((g) => g.id === id);
/** The guide for the current screen, if any: the longest matching path wins. */
export function guideFor(path: string): Guide | undefined {
  let best: Guide | undefined; let len = -1;
  for (const g of GUIDES) for (const p of g.paths ?? []) {
    const hit = p.endsWith('/') ? path.startsWith(p) : path === p;
    if (hit && p.length > len) { best = g; len = p.length; }
  }
  return best;
}
