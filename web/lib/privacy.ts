import type { Lang } from './i18n';

/** Privacy policy and deletion terms. Must match what the API stores and AccountDeletionService erases. */
export const PRIVACY_UPDATED = '2026-12-28';

type Section = { h: string; p?: string; li?: string[] };
type Doc = { title: string; intro: string; updated: string; sections: Section[]; del: { title: string; intro: string; erasedH: string; erased: string[]; keptH: string; kept: string[]; note: string; formH: string; confirm: string; button: string; done: string; staff: string } };

export const PRIVACY: Record<Lang, Doc> = {
  en: {
    title: 'Privacy policy',
    intro: 'Rahelah (راحلة) is a freight platform for shippers, carriers and drivers in Oman. This policy covers the Rahelah mobile app and website. We handle personal data under Oman\'s Personal Data Protection Law (Royal Decree 6/2022).',
    updated: 'Last updated',
    sections: [
      { h: 'What we collect', li: [
        'Account: your name, mobile number, company, city, role, and an email, username or password if you add them. Passwords are stored only as a one-way hash.',
        'Company and driver documents that carriers upload: commercial registration, licences, insurance and vehicle papers.',
        'Shipments: pickup and delivery addresses, contact names and numbers, cargo details, photos of cargo, delivery signatures, quotes, invoices and payment status. We do not store card numbers.',
        'Driver location: precise location, about once a minute, only while the driver is online with an active job and the app is open. It is not collected in the background or between jobs.',
        'Technical data: device type, IP address and sign-in times, used to protect accounts, and any feedback you send us.',
      ] },
      { h: 'Why we use it', li: [
        'To arrange, track and document transport, and to issue consignment notes and invoices.',
        'To verify carriers and drivers, prevent misuse and keep accounts safe.',
        'To send sign-in codes and shipment updates. Offers are sent only if you opted in, and you can opt out at any time.',
      ] },
      { h: 'Who sees it', p: 'We do not sell personal data and the app has no advertising. We share only what each party needs:', li: [
        'The shipper, carrier, driver and receiver of a shipment see the details of that shipment, including contact details and the truck\'s position during the job.',
        'Service providers that carry our messages, payments, hosting and maps. Map images come from OpenStreetMap, which receives your IP address.',
        'Government bodies in Oman, such as the Ministry of Transport, Communications and Information Technology, where transport rules require it.',
      ] },
      { h: 'How we protect it', li: [
        'All traffic between the app and our servers is encrypted.',
        'Documents and photos open only through signed links that expire, and staff access is logged.',
      ] },
      { h: 'How long we keep it', p: 'We keep your account data while your account is open. When you delete your account we erase it as described on the account deletion page. Consignment notes, invoices and security logs are kept for as long as Omani law requires.' },
      { h: 'Your choices', li: [
        'See and correct your data in the app, or ask us for a copy.',
        'Turn off location or camera access in your phone settings. Drivers can still work, but shippers will not see live tracking.',
        'Delete your account in the app under Sign-in and security, or on the account deletion page.',
      ] },
      { h: 'Children', p: 'Rahelah is a business service for adults. We do not knowingly collect data from anyone under 18.' },
      { h: 'Contact', p: 'For any privacy question or request, write to us with the contact form below. If this policy changes, we will update this page and its date.' },
    ],
    del: {
      title: 'Delete your Rahelah account',
      intro: 'Confirm your mobile number to delete your account and its data. You do not need the app. In the app, the same option is under Sign-in and security.',
      erasedH: 'Erased at once', erased: ['Name, mobile number, email, username and password', 'Your uploaded documents and licences', 'Notifications, message history and signed-in devices', 'If you are the last user of your company: its uploaded documents'],
      keptH: 'Kept, because the law requires it', kept: ['Consignment notes, delivery records and invoices of past shipments, which may name you as they were issued', 'The security log, without your name or number'],
      note: 'Finish or cancel open shipments first. Deletion cannot be undone.',
      formH: 'Delete my account', confirm: 'I understand that this cannot be undone.', button: 'Delete my account and data',
      done: 'Your account and personal data are deleted.', staff: 'Staff accounts are removed by a Rahelah admin.',
    },
  },
  ar: {
    title: 'سياسة الخصوصية',
    intro: 'راحلة (Rahelah) منصة شحن للشاحنين وشركات النقل والسائقين في عُمان. تشمل هذه السياسة تطبيق راحلة وموقعها. نعالج البيانات الشخصية وفق قانون حماية البيانات الشخصية العُماني (المرسوم السلطاني 6/2022).',
    updated: 'آخر تحديث',
    sections: [
      { h: 'ما نجمعه', li: [
        'الحساب: اسمك ورقم هاتفك وشركتك ومدينتك ودورك، والبريد الإلكتروني أو اسم المستخدم أو كلمة المرور إن أضفتها. تُحفظ كلمات المرور مشفّرة باتجاه واحد فقط.',
        'مستندات الشركات والسائقين التي ترفعها شركات النقل: السجل التجاري والتراخيص والتأمين وأوراق المركبات.',
        'الشحنات: عناوين التحميل والتسليم، وأسماء جهات الاتصال وأرقامها، وتفاصيل البضاعة وصورها، وتوقيعات الاستلام، والعروض والفواتير وحالة الدفع. لا نحفظ أرقام البطاقات.',
        'موقع السائق: الموقع الدقيق مرة كل دقيقة تقريباً، فقط أثناء اتصال السائق ولديه مهمة نشطة والتطبيق مفتوح. لا يُجمع في الخلفية ولا بين المهام.',
        'بيانات تقنية: نوع الجهاز وعنوان IP وأوقات الدخول لحماية الحسابات، وأي ملاحظات ترسلها إلينا.',
      ] },
      { h: 'لماذا نستخدمه', li: [
        'لترتيب النقل وتتبعه وتوثيقه، وإصدار وثائق النقل والفواتير.',
        'للتحقق من شركات النقل والسائقين ومنع إساءة الاستخدام وحماية الحسابات.',
        'لإرسال رموز الدخول وتحديثات الشحنات. لا تُرسل العروض إلا بموافقتك، ويمكنك إيقافها في أي وقت.',
      ] },
      { h: 'من يطّلع عليه', p: 'لا نبيع البيانات الشخصية ولا توجد إعلانات في التطبيق. نشارك فقط ما يحتاجه كل طرف:', li: [
        'يرى الشاحن وشركة النقل والسائق والمستلم تفاصيل شحنتهم، ومنها بيانات الاتصال وموقع الشاحنة أثناء المهمة.',
        'مزودو الخدمات الذين ينقلون رسائلنا ومدفوعاتنا ويوفرون الاستضافة والخرائط. تأتي صور الخرائط من OpenStreetMap الذي يستقبل عنوان IP الخاص بك.',
        'الجهات الحكومية في عُمان، مثل وزارة النقل والاتصالات وتقنية المعلومات، حيث تتطلب أنظمة النقل ذلك.',
      ] },
      { h: 'كيف نحميه', li: [
        'جميع الاتصالات بين التطبيق وخوادمنا مشفّرة.',
        'لا تُفتح المستندات والصور إلا بروابط موقّعة تنتهي صلاحيتها، ويُسجَّل اطلاع الموظفين.',
      ] },
      { h: 'مدة الاحتفاظ', p: 'نحتفظ ببيانات حسابك ما دام مفتوحاً. عند حذف الحساب نمحوها كما هو موضح في صفحة حذف الحساب. تُحفظ وثائق النقل والفواتير وسجلات الأمان للمدة التي يتطلبها القانون العُماني.' },
      { h: 'خياراتك', li: [
        'الاطلاع على بياناتك وتصحيحها في التطبيق، أو طلب نسخة منها.',
        'إيقاف إذن الموقع أو الكاميرا من إعدادات الهاتف. يمكن للسائق مواصلة العمل، لكن الشاحن لن يرى التتبع المباشر.',
        'حذف حسابك من التطبيق ضمن الدخول والأمان، أو من صفحة حذف الحساب.',
      ] },
      { h: 'الأطفال', p: 'راحلة خدمة أعمال للبالغين. لا نجمع عن علم بيانات من هم دون 18 عاماً.' },
      { h: 'التواصل', p: 'لأي سؤال أو طلب يخص الخصوصية، راسلنا عبر نموذج التواصل أدناه. إذا تغيّرت هذه السياسة فسنحدّث هذه الصفحة وتاريخها.' },
    ],
    del: {
      title: 'حذف حسابك في راحلة',
      intro: 'أكّد رقم هاتفك لحذف حسابك وبياناته. لا تحتاج إلى التطبيق. وفي التطبيق تجد الخيار نفسه ضمن الدخول والأمان.',
      erasedH: 'يُمحى فوراً', erased: ['الاسم ورقم الهاتف والبريد الإلكتروني واسم المستخدم وكلمة المرور', 'المستندات والرخص التي رفعتها', 'الإشعارات وسجل الرسائل والأجهزة المسجّلة', 'إذا كنت آخر مستخدم في شركتك: المستندات التي رفعتها الشركة'],
      keptH: 'يُحفظ لأن القانون يتطلبه', kept: ['وثائق النقل وسجلات التسليم وفواتير الشحنات السابقة، وقد تحمل اسمك كما صدرت', 'سجل الأمان، دون اسمك أو رقمك'],
      note: 'أنهِ الشحنات المفتوحة أو ألغِها أولاً. لا يمكن التراجع عن الحذف.',
      formH: 'احذف حسابي', confirm: 'أفهم أنه لا يمكن التراجع عن ذلك.', button: 'احذف حسابي وبياناتي',
      done: 'تم حذف حسابك وبياناتك الشخصية.', staff: 'يحذف مسؤول راحلة حسابات الموظفين.',
    },
  },
  ur: {
    title: 'رازداری کی پالیسی',
    intro: 'راحلہ (Rahelah) عمان میں شپرز، کیریئرز اور ڈرائیوروں کے لیے مال برداری کا پلیٹ فارم ہے۔ یہ پالیسی راحلہ کی موبائل ایپ اور ویب سائٹ پر لاگو ہے۔ ہم ذاتی معلومات کو عمان کے ذاتی ڈیٹا کے تحفظ کے قانون (شاہی فرمان 6/2022) کے مطابق استعمال کرتے ہیں۔',
    updated: 'آخری تبدیلی',
    sections: [
      { h: 'ہم کیا جمع کرتے ہیں', li: [
        'اکاؤنٹ: آپ کا نام، موبائل نمبر، کمپنی، شہر، کردار، اور اگر آپ شامل کریں تو ای میل، صارف نام یا پاس ورڈ۔ پاس ورڈ صرف یک طرفہ ہیش کی صورت میں محفوظ ہوتا ہے۔',
        'کیریئرز کی اپ لوڈ کردہ کمپنی اور ڈرائیور کی دستاویزات: کمرشل رجسٹریشن، لائسنس، انشورنس اور گاڑی کے کاغذات۔',
        'شپمنٹس: پک اپ اور ڈیلیوری کے پتے، رابطے کے نام اور نمبر، سامان کی تفصیل اور تصاویر، وصولی کے دستخط، کوٹس، انوائس اور ادائیگی کی حالت۔ ہم کارڈ نمبر محفوظ نہیں کرتے۔',
        'ڈرائیور کا مقام: درست مقام، تقریباً ہر منٹ میں ایک بار، صرف جب ڈرائیور آن لائن ہو، جاب جاری ہو اور ایپ کھلی ہو۔ یہ پس منظر میں یا جابز کے درمیان جمع نہیں ہوتا۔',
        'تکنیکی معلومات: ڈیوائس کی قسم، IP ایڈریس اور سائن ان کے اوقات، اکاؤنٹ کی حفاظت کے لیے، اور آپ کی بھیجی ہوئی رائے۔',
      ] },
      { h: 'ہم اسے کیوں استعمال کرتے ہیں', li: [
        'ٹرانسپورٹ کا انتظام، ٹریکنگ اور ریکارڈ کرنے، اور ٹرانسپورٹ دستاویزات اور انوائس جاری کرنے کے لیے۔',
        'کیریئرز اور ڈرائیوروں کی تصدیق، غلط استعمال کی روک تھام اور اکاؤنٹس کی حفاظت کے لیے۔',
        'سائن ان کوڈ اور شپمنٹ کی اطلاعات بھیجنے کے لیے۔ آفرز صرف آپ کی اجازت سے بھیجی جاتی ہیں اور آپ انہیں کسی بھی وقت بند کر سکتے ہیں۔',
      ] },
      { h: 'اسے کون دیکھتا ہے', p: 'ہم ذاتی معلومات نہیں بیچتے اور ایپ میں اشتہارات نہیں ہیں۔ ہم ہر فریق کو صرف ضروری معلومات دیتے ہیں:', li: [
        'شپمنٹ کا شپر، کیریئر، ڈرائیور اور وصول کنندہ اس شپمنٹ کی تفصیل دیکھتے ہیں، بشمول رابطے کی معلومات اور جاب کے دوران ٹرک کا مقام۔',
        'سروس فراہم کنندگان جو ہمارے پیغامات، ادائیگیاں، ہوسٹنگ اور نقشے فراہم کرتے ہیں۔ نقشے کی تصاویر OpenStreetMap سے آتی ہیں، جسے آپ کا IP ایڈریس ملتا ہے۔',
        'عمان کے سرکاری ادارے، جیسے وزارت ٹرانسپورٹ، مواصلات اور انفارمیشن ٹیکنالوجی، جہاں ٹرانسپورٹ کے قواعد اس کا تقاضا کریں۔',
      ] },
      { h: 'ہم اسے کیسے محفوظ رکھتے ہیں', li: [
        'ایپ اور ہمارے سرورز کے درمیان تمام رابطہ انکرپٹڈ ہے۔',
        'دستاویزات اور تصاویر صرف دستخط شدہ لنکس سے کھلتی ہیں جن کی میعاد ختم ہو جاتی ہے، اور عملے کی رسائی کا ریکارڈ رکھا جاتا ہے۔',
      ] },
      { h: 'ہم اسے کب تک رکھتے ہیں', p: 'جب تک آپ کا اکاؤنٹ کھلا ہے ہم اس کی معلومات رکھتے ہیں۔ اکاؤنٹ حذف کرنے پر ہم انہیں اکاؤنٹ حذف کرنے کے صفحے پر دی گئی تفصیل کے مطابق مٹا دیتے ہیں۔ ٹرانسپورٹ دستاویزات، انوائس اور سیکیورٹی ریکارڈ عمانی قانون کے مطابق مدت تک رکھے جاتے ہیں۔' },
      { h: 'آپ کے اختیارات', li: [
        'ایپ میں اپنی معلومات دیکھیں اور درست کریں، یا ہم سے ان کی نقل مانگیں۔',
        'فون کی سیٹنگز میں مقام یا کیمرے کی اجازت بند کریں۔ ڈرائیور پھر بھی کام کر سکتے ہیں، لیکن شپر کو لائیو ٹریکنگ نظر نہیں آئے گی۔',
        'ایپ میں سائن ان اور سیکیورٹی کے تحت، یا اکاؤنٹ حذف کرنے کے صفحے پر اپنا اکاؤنٹ حذف کریں۔',
      ] },
      { h: 'بچے', p: 'راحلہ بالغوں کے لیے کاروباری سروس ہے۔ ہم جان بوجھ کر 18 سال سے کم عمر کسی فرد کی معلومات جمع نہیں کرتے۔' },
      { h: 'رابطہ', p: 'رازداری سے متعلق کسی بھی سوال یا درخواست کے لیے نیچے دیے گئے رابطہ فارم سے ہمیں لکھیں۔ اگر یہ پالیسی بدلی تو ہم اس صفحے اور اس کی تاریخ کو اپ ڈیٹ کریں گے۔' },
    ],
    del: {
      title: 'اپنا راحلہ اکاؤنٹ حذف کریں',
      intro: 'اپنا اکاؤنٹ اور اس کی معلومات حذف کرنے کے لیے اپنے موبائل نمبر کی تصدیق کریں۔ ایپ کی ضرورت نہیں۔ ایپ میں یہی اختیار سائن ان اور سیکیورٹی کے تحت ہے۔',
      erasedH: 'فوراً مٹا دیا جاتا ہے', erased: ['نام، موبائل نمبر، ای میل، صارف نام اور پاس ورڈ', 'آپ کی اپ لوڈ کردہ دستاویزات اور لائسنس', 'اطلاعات، پیغامات کا ریکارڈ اور سائن ان ڈیوائسز', 'اگر آپ اپنی کمپنی کے آخری صارف ہیں: کمپنی کی اپ لوڈ کردہ دستاویزات'],
      keptH: 'رکھا جاتا ہے، کیونکہ قانون کا تقاضا ہے', kept: ['پچھلی شپمنٹس کی ٹرانسپورٹ دستاویزات، ڈیلیوری ریکارڈ اور انوائس، جن پر جاری ہونے کے وقت کا آپ کا نام ہو سکتا ہے', 'سیکیورٹی ریکارڈ، آپ کے نام یا نمبر کے بغیر'],
      note: 'پہلے کھلی شپمنٹس مکمل یا منسوخ کریں۔ حذف کرنا واپس نہیں ہو سکتا۔',
      formH: 'میرا اکاؤنٹ حذف کریں', confirm: 'میں سمجھتا/سمجھتی ہوں کہ یہ واپس نہیں ہو سکتا۔', button: 'میرا اکاؤنٹ اور معلومات حذف کریں',
      done: 'آپ کا اکاؤنٹ اور ذاتی معلومات حذف ہو گئیں۔', staff: 'عملے کے اکاؤنٹ راحلہ کا ایڈمن ہٹاتا ہے۔',
    },
  },
};
