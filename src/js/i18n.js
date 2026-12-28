/* Languages. English texts are the keys: IPTV.t('Season {0}', 2). A text without a translation stays English.
 * Loaded first, in <head>: it also sets the direction of the page and picks the stylesheet.
 * css/app-rtl.css is app.css mirrored by tools/make-rtl.js; never edit it by hand. */
(function () {
  'use strict';
  var IPTV = window.IPTV = window.IPTV || {};

  var AR = {
    ', ': '، ',
    /* menu and general */
    'Home': 'الرئيسية', 'Live TV': 'البث المباشر', 'Movies': 'أفلام', 'Series': 'مسلسلات', 'My PC': 'الكمبيوتر', 'Search': 'بحث', 'Settings': 'الإعدادات',
    'Loading…': 'جارٍ التحميل…', 'Connecting…': 'جارٍ الاتصال…', 'Unknown error': 'خطأ غير معروف',
    'Try again': 'حاول مرة أخرى', 'Close': 'إغلاق', 'Back': 'رجوع', 'Cancel': 'إلغاء', 'Edit': 'تعديل', 'Delete': 'حذف', 'Clear': 'مسح', 'Continue': 'متابعة',
    '{0} h': '{0} س', '{0} min': '{0} د', '{0} left': 'باقي {0}', 'Exit {0}?': 'الخروج من {0}؟', 'Exit': 'خروج',
    'Rated {0}': 'التقييم {0}', 'Season {0}': 'الموسم {0}', 'Episode {0}': 'الحلقة {0}', 'Season {0}, episode {1}': 'الموسم {0}، الحلقة {1}', 'S{0} E{1}': 'م{0} ح{1}',
    /* playlists */
    'Your channels, movies and series in one place.': 'قنواتك وأفلامك ومسلسلاتك في مكان واحد.',
    'Your playlists': 'قوائم التشغيل', 'Choose a playlist to watch. {0} does not include or sell channels.': 'اختر قائمة للمشاهدة. لا يحتوي {0} على قنوات ولا يبيعها.',
    'M3U link': 'رابط M3U', 'Computer': 'كمبيوتر', 'Add playlist': 'إضافة قائمة', 'Edit or delete': 'تعديل أو حذف', 'Edit playlists': 'تعديل القوائم',
    'Choose a playlist to edit or delete it.': 'اختر قائمة لتعديلها أو حذفها.', 'What do you want to do with this playlist?': 'ماذا تريد أن تفعل بهذه القائمة؟', 'No playlists.': 'لا توجد قوائم.',
    'Edit playlist': 'تعديل القائمة', 'Watch from your PC': 'شاهد من الكمبيوتر', 'Add your playlist': 'أضف قائمة التشغيل',
    'Play the videos stored on your own computer.': 'شغّل الفيديوهات المحفوظة على الكمبيوتر الخاص بك.',
    'Enter the details from your TV provider. {0} does not include or sell channels.': 'أدخل البيانات التي حصلت عليها من مزود الخدمة. لا يحتوي {0} على قنوات ولا يبيعها.',
    'Videos go straight from your PC to this TV and never leave your home network.': 'تنتقل الفيديوهات من الكمبيوتر إلى التلفزيون مباشرة ولا تخرج من شبكة منزلك.',
    'Your login stays on this TV and is sent only to the server of your provider.': 'تبقى بيانات الدخول على هذا التلفزيون ولا تُرسل إلا إلى خادم مزود الخدمة.',
    'Save and connect': 'حفظ واتصال', 'Try the demo': 'جرّب العرض', 'Privacy policy': 'سياسة الخصوصية',
    'You need the free program Ellie for PC on your Windows computer. The next page shows how to connect it. You do not need a playlist.': 'تحتاج إلى البرنامج المجاني Ellie for PC على كمبيوتر ويندوز. توضح الصفحة التالية طريقة توصيله. لا تحتاج إلى قائمة تشغيل.',
    'Playlist name': 'اسم القائمة', 'My playlist': 'قائمتي', 'Server address': 'عنوان الخادم', 'Username': 'اسم المستخدم', 'Password': 'كلمة المرور',
    'Enter the M3U link': 'أدخل رابط M3U', 'Enter server, username and password': 'أدخل عنوان الخادم واسم المستخدم وكلمة المرور', 'M3U playlist': 'قائمة M3U', 'Demo': 'عرض تجريبي',
    'Could not connect': 'تعذر الاتصال', 'Your provider reports a problem': 'أبلغ مزود الخدمة عن مشكلة', 'Loading your playlist…': 'جارٍ تحميل القائمة…', 'Playlist is up to date': 'تم تحديث القائمة',
    /* home */
    'Watch the videos of your computer.': 'شاهد فيديوهات الكمبيوتر.', 'Your playlist is ready. Movies you start and channels you watch will appear here.': 'قائمتك جاهزة. ستظهر هنا الأفلام التي تبدأها والقنوات التي تشاهدها.',
    'On {0}': 'على {0}', 'your PC': 'الكمبيوتر', 'Resume, {0}': 'متابعة، {0}', 'Play next episode': 'تشغيل الحلقة التالية', 'All PC videos': 'كل فيديوهات الكمبيوتر', 'Details': 'التفاصيل',
    'Open My PC': 'فتح الكمبيوتر', 'Watch live TV': 'مشاهدة البث المباشر', 'Browse movies': 'تصفح الأفلام', 'On now until {0}': 'يُعرض الآن حتى {0}',
    'New movies': 'أحدث الأفلام', 'New series': 'أحدث المسلسلات', 'Top rated movies': 'أفلام الأعلى تقييمًا', 'Top rated series': 'مسلسلات الأعلى تقييمًا',
    'Continue watching': 'متابعة المشاهدة', 'Favorite channels': 'القنوات المفضلة', 'Recent channels': 'آخر القنوات', 'My favorites': 'المفضلة', 'Recently watched': 'شوهد مؤخرًا',
    /* browse and details */
    'Provider order': 'ترتيب المزود', 'Newest first': 'الأحدث أولًا', 'Top rated': 'الأعلى تقييمًا', 'A to Z': 'أبجدي', 'Best match': 'الأنسب', 'Sort: {0}': 'الترتيب: {0}',
    'Watch': 'مشاهدة', 'Add or remove favorite': 'إضافة إلى المفضلة أو إزالة', 'Page up or down': 'صفحة لأعلى أو لأسفل',
    'Loading channels…': 'جارٍ تحميل القنوات…', 'Loading movies…': 'جارٍ تحميل الأفلام…', 'Loading series…': 'جارٍ تحميل المسلسلات…', 'Loading episodes…': 'جارٍ تحميل الحلقات…', 'Loading episode…': 'جارٍ تحميل الحلقة…',
    'Could not load {0}': 'تعذر تحميل {0}', 'All': 'الكل', 'Favorites': 'المفضلة', 'Channel {0}': 'قناة {0}',
    'No favorites yet. Press the yellow button on a channel to add it.': 'لا توجد قنوات مفضلة بعد. اضغط الزر الأصفر على أي قناة لإضافتها.', 'No favorites yet. Open a title and choose Favorite.': 'لا توجد مفضلات بعد. افتح أي عنوان واختر المفضلة.', 'Nothing here.': 'لا يوجد شيء هنا.',
    'Favorite': 'المفضلة', 'In favorites': 'في المفضلة', 'Added to favorites': 'تمت الإضافة إلى المفضلة', 'Removed from favorites': 'تمت الإزالة من المفضلة',
    'No TV guide for this channel.': 'لا يوجد دليل برامج لهذه القناة.', 'No TV guide for this channel': 'لا يوجد دليل برامج لهذه القناة', 'On now': 'يُعرض الآن', 'Next': 'التالي',
    'Standard': 'عادي', 'Cinema recording': 'تصوير سينما', 'Dubbed': 'مدبلج', 'Subtitled': 'مترجم',
    'Stopped at {0}': 'توقفت عند {0}', 'Stopped at {0}, {1}': 'توقفت عند {0}، {1}', 'Resume': 'متابعة', 'From start': 'من البداية', 'Play': 'تشغيل', 'Watched': 'تمت المشاهدة', 'Mark watched': 'تحديد كمُشاهَد',
    'Continue {0}': 'متابعة {0}', 'Next: {0}': 'التالي: {0}', 'Play {0}': 'تشغيل {0}', 'No episodes available.': 'لا توجد حلقات.', 'Could not load series': 'تعذر تحميل المسلسل',
    /* search */
    'Movie, series or channel': 'فيلم أو مسلسل أو قناة', 'Press OK on the text box to use the keyboard of your TV.': 'اضغط OK على مربع النص لاستخدام لوحة مفاتيح التلفزيون.', 'Space': 'مسافة',
    'Preparing search…': 'جارٍ تجهيز البحث…', 'No results for “{0}”.': 'لا توجد نتائج لـ «{0}».', 'Showing results for “{0}”': 'عرض نتائج «{0}»', 'Recent searches': 'عمليات البحث الأخيرة',
    /* settings */
    'Playlist': 'قائمة التشغيل', 'You are only using the videos of your computer.': 'أنت تستخدم فيديوهات الكمبيوتر فقط.', 'Expires {0}': 'ينتهي في {0}', 'Subscription: {0}': 'الاشتراك: {0}', 'Active': 'فعّال',
    '1 device at a time': 'جهاز واحد في نفس الوقت', '{0} devices at a time': 'عدد الأجهزة في نفس الوقت: {0}',
    'Enter your PIN': 'أدخل الرقم السري', 'Create a parental PIN': 'إنشاء رقم سري للرقابة الأبوية', '4 digits': '4 أرقام', '6 digits': '6 أرقام', 'The PIN must be 4 digits': 'يجب أن يتكون الرقم السري من 4 أرقام', 'Wrong PIN': 'الرقم السري غير صحيح',
    'Adult categories stay visible until the app is closed.': 'تبقى أقسام الكبار ظاهرة حتى إغلاق التطبيق.', 'You must be 18 or older. This PIN will be needed each time to show adult categories.': 'يجب أن يكون عمرك 18 عامًا أو أكثر. سيُطلب هذا الرقم في كل مرة لإظهار أقسام الكبار.',
    'Switch playlist': 'تغيير القائمة', 'Reload lists': 'تحديث القوائم', 'Clear history': 'مسح السجل', 'Clear your history?': 'هل تريد مسح السجل؟', 'History cleared': 'تم مسح السجل',
    'Continue watching, recently watched, watched marks and recent searches of this playlist are removed. Favorites stay.': 'سيتم حذف متابعة المشاهدة وما شوهد مؤخرًا وعلامات المشاهدة وعمليات البحث الأخيرة لهذه القائمة. تبقى المفضلة.',
    'Connected to {0}': 'متصل بـ {0}', 'Disconnect': 'قطع الاتصال', 'Disconnect {0}?': 'قطع الاتصال بـ {0}؟', 'Your videos stay on the PC. To watch them here again you need a new code.': 'تبقى الفيديوهات على الكمبيوتر. ستحتاج إلى رمز جديد لمشاهدتها هنا مرة أخرى.',
    'Live TV format': 'صيغة البث المباشر', 'Change this only if channels do not play.': 'غيّر هذا فقط إذا كانت القنوات لا تعمل.', 'HLS (recommended)': 'HLS (موصى به)',
    'Adult categories': 'أقسام الكبار', 'Hidden until you enter your parental PIN.': 'مخفية حتى تُدخل الرقم السري.', 'Hidden': 'مخفية', 'Shown (PIN required)': 'ظاهرة (يتطلب الرقم السري)', 'About': 'حول التطبيق',
    '{0} is a media player. It does not include, sell or recommend any channels, playlists or content. Make sure you have the right to watch the content of the playlist you add.': '{0} هو مشغل وسائط. لا يحتوي على قنوات أو قوائم أو محتوى ولا يبيعها ولا يوصي بها. تأكد من أن لديك الحق في مشاهدة محتوى القائمة التي تضيفها.',
    /* privacy */
    'What is stored': 'ما الذي يُحفظ', 'Your playlists (server, username, password or M3U link), favorites, watch history, recent searches, settings, parental PIN and a copy of the playlist are stored only on this TV.': 'تُحفظ قوائمك (الخادم واسم المستخدم وكلمة المرور أو رابط M3U) والمفضلة وسجل المشاهدة وعمليات البحث الأخيرة والإعدادات والرقم السري ونسخة من القائمة على هذا التلفزيون فقط.',
    'If you connect a computer, videos go straight from it to this TV inside your home network. The TV keeps the name, address and connection key of the PC.': 'إذا وصّلت كمبيوتر، تنتقل الفيديوهات منه إلى هذا التلفزيون مباشرة داخل شبكة منزلك. يحتفظ التلفزيون باسم الكمبيوتر وعنوانه ومفتاح الاتصال.',
    'What is sent': 'ما الذي يُرسل', 'Your login is sent only to the server you entered, to load your lists and play streams. If its address starts with http://, that connection is not encrypted. Posters and logos load from the addresses in your playlist.': 'تُرسل بيانات الدخول فقط إلى الخادم الذي أدخلته، لتحميل قوائمك وتشغيل البث. إذا كان عنوانه يبدأ بـ http:// فالاتصال غير مشفّر. تُحمّل الصور والشعارات من العناوين الموجودة في قائمتك.',
    'What we collect': 'ما الذي نجمعه', '{0} has no account, ads, analytics or tracking. We do not receive or sell any of your data.': 'لا يحتوي {0} على حسابات أو إعلانات أو تحليلات أو تتبع. لا نتلقى أيًا من بياناتك ولا نبيعها.',
    'Delete your data': 'حذف بياناتك', 'Delete a playlist to remove its login, favorites and history. Uninstall the app to remove everything.': 'احذف القائمة لإزالة بيانات الدخول والمفضلة والسجل. أزل التطبيق لحذف كل شيء.', 'Contact': 'التواصل',
    /* player */
    'No internet connection': 'لا يوجد اتصال بالإنترنت', 'Slow connection. Buffering…': 'الاتصال بطيء. جارٍ التحميل…', 'No internet connection. Playback continues when it is back.': 'لا يوجد اتصال بالإنترنت. سيستمر التشغيل عند عودته.',
    'Trying again…': 'جارٍ المحاولة مرة أخرى…', 'Your provider is still closing the last channel. One moment…': 'ما زال مزود الخدمة يغلق القناة السابقة. لحظة واحدة…', 'Your provider says your subscription is in use. Waiting for it…': 'يقول مزود الخدمة إن اشتراكك مستخدم الآن. جارٍ الانتظار…', 'Reconnecting…': 'جارٍ إعادة الاتصال…',
    'Still reconnecting. Playback starts again by itself.': 'ما زلنا نعيد الاتصال. سيبدأ التشغيل من جديد تلقائيًا.', 'Still reconnecting. Your place is saved at {0}.': 'ما زلنا نعيد الاتصال. تم حفظ مكانك عند {0}.',
    'Choose another channel': 'اختيار قناة أخرى', 'Next video': 'الفيديو التالي', 'Next episode': 'الحلقة التالية',
    'Check the network of your TV. Playback starts again when the connection is back.': 'تحقق من اتصال التلفزيون بالشبكة. سيبدأ التشغيل من جديد عند عودة الاتصال.',
    'This channel is not available': 'هذه القناة غير متاحة', 'This video cannot be played': 'لا يمكن تشغيل هذا الفيديو', '“{0}” is probably offline. Try again later or choose another channel.': 'يبدو أن «{0}» متوقفة. حاول لاحقًا أو اختر قناة أخرى.',
    'This TV may not support the format of “{0}”, or the file was moved.': 'قد لا يدعم هذا التلفزيون صيغة «{0}»، أو تم نقل الملف.', 'The file may be missing from your provider, or this TV may not support its format.': 'قد يكون الملف غير موجود لدى مزود الخدمة، أو لا يدعم هذا التلفزيون صيغته.',
    'Your subscription may be in use': 'قد يكون اشتراكك مستخدمًا', 'Devices allowed at a time: {0}. Stop playback on the other device, wait a moment, then try again.': 'عدد الأجهزة المسموح في نفس الوقت: {0}. أوقف التشغيل على الجهاز الآخر وانتظر لحظة ثم حاول مرة أخرى.',
    'Your PC cannot be reached': 'تعذر الوصول إلى الكمبيوتر', 'Your PC reports a problem': 'أبلغ الكمبيوتر عن مشكلة', 'Play now': 'تشغيل الآن', 'Back to the series': 'العودة إلى المسلسل',
    '{0} of {1}': '{0} من {1}', 'Playing': 'يُعرض', 'Channels': 'القنوات', 'Videos': 'الفيديوهات', 'Episodes': 'الحلقات', 'Audio': 'الصوت', 'Subtitles': 'الترجمة', 'Off': 'إيقاف', 'On': 'مفعّل', 'Track {0}': 'المسار {0}',
    'Arabic': 'العربية', 'English': 'الإنجليزية', 'French': 'الفرنسية', 'German': 'الألمانية', 'Turkish': 'التركية', 'Spanish': 'الإسبانية', 'Italian': 'الإيطالية', 'The subtitle file could not be read': 'تعذرت قراءة ملف الترجمة',
    'until {0}': 'حتى {0}', 'Next at {0}: {1}': 'التالي {0}: {1}', 'Channel list': 'قائمة القنوات', 'Up / Down': 'أعلى / أسفل', 'Change channel': 'تغيير القناة', 'Left': 'يمين', 'Recent': 'آخر القنوات',
    'Go to': 'انتقال إلى', 'Ends at {0}': 'ينتهي {0}', 'Start': 'البداية', 'Go to this time': 'انتقال إلى هذا الوقت', '0 to 9': '0 إلى 9', 'Jump to 0% to 90%': 'انتقال من 0% إلى 90%', 'Channel {0} not found': 'القناة {0} غير موجودة',
    /* player options */
    'Its format: {0}.': 'صيغته: {0}.', 'No other channel was watched yet': 'لم تشاهد قناة أخرى بعد', 'Original': 'الأصلي', 'The whole picture in its own shape': 'الصورة كاملة بأبعادها', 'Zoom': 'تكبير', 'Fills the screen, the edges are cut': 'يملأ الشاشة مع قص الأطراف', 'Stretch': 'تمديد', 'Fills the screen, the shape changes': 'يملأ الشاشة مع تغيّر الأبعاد',
    'Size': 'الحجم', 'Small': 'صغير', 'Normal': 'عادي', 'Large': 'كبير', 'Very large': 'كبير جدًا', 'Color': 'اللون', 'White': 'أبيض', 'Yellow': 'أصفر', 'Green': 'أخضر', 'Light blue': 'أزرق فاتح', 'Background': 'الخلفية', 'None': 'بدون', 'Half transparent': 'شبه شفافة', 'Black': 'سوداء', 'Position': 'المكان', 'Bottom': 'أسفل', 'A little higher': 'أعلى قليلًا', 'Top': 'أعلى الشاشة',
    'Past programs': 'البرامج السابقة', 'Watch what was on before': 'شاهد ما عُرض من قبل', 'Last channel': 'القناة السابقة', 'Picture': 'الصورة', 'Subtitle style': 'شكل الترجمة', 'Sleep timer': 'مؤقت النوم', 'Repeat this video': 'تكرار هذا الفيديو', 'Video details': 'تفاصيل الفيديو', 'Options': 'خيارات', 'Change': 'تغيير', 'After this video': 'بعد هذا الفيديو', 'Stops at {0}': 'يتوقف عند {0}', 'In {0} minutes': 'بعد {0} دقيقة',
    'Are you still watching?': 'هل ما زلت تشاهد؟', 'The sleep timer stops playback in a moment.': 'سيوقف مؤقت النوم التشغيل بعد لحظات.', 'Stop now': 'إيقاف الآن', 'Keep watching': 'متابعة المشاهدة', 'The sleep timer is off': 'تم إيقاف مؤقت النوم',
    'This video has {0} sound, which many LG TVs cannot play. If you hear nothing, use a version with AAC or Dolby Digital sound.': 'صوت هذا الفيديو بصيغة {0} التي لا تدعمها أجهزة LG كثيرة. إذا لم تسمع شيئًا، استخدم نسخة بصوت AAC أو Dolby Digital.',
    'Name': 'الاسم', 'Resolution': 'الدقة', 'Picture format': 'صيغة الصورة', 'Sound format': 'صيغة الصوت', 'File': 'الملف', 'Length': 'المدة', 'Loaded ahead': 'المحمّل مسبقًا', '{0} seconds': '{0} ثانية', 'Today': 'اليوم', 'Yesterday': 'أمس', 'Nothing to watch': 'لا يوجد ما يُشاهد', 'Your provider has no past programs for this channel right now.': 'لا توجد لدى مزود الخدمة برامج سابقة لهذه القناة الآن.',
    'Program': 'برنامج', 'This is how subtitles look': 'هكذا تظهر الترجمة', 'Right': 'يسار',
    /* online subtitles */
    'Persian': 'الفارسية', 'Urdu': 'الأردية', 'Hindi': 'الهندية', 'Kurdish': 'الكردية', 'Russian': 'الروسية', 'Ukrainian': 'الأوكرانية', 'Portuguese': 'البرتغالية', 'Portuguese (Brazil)': 'البرتغالية (البرازيل)', 'Dutch': 'الهولندية', 'Polish': 'البولندية', 'Romanian': 'الرومانية', 'Greek': 'اليونانية', 'Swedish': 'السويدية',
    'Indonesian': 'الإندونيسية', 'Malay': 'الماليزية', 'Chinese': 'الصينية', 'Japanese': 'اليابانية', 'Korean': 'الكورية', 'Arabic and English': 'العربية والإنجليزية', 'Language': 'اللغة', 'Subtitle language': 'لغة الترجمة',
    'No answer. Trying once more…': 'لا يوجد رد. محاولة أخرى…', 'Failed': 'فشل', 'On this TV': 'على هذا التلفزيون', 'Adding the subtitle…': 'جارٍ إضافة الترجمة…', 'The search did not work': 'لم ينجح البحث', 'This subtitle could not be added': 'تعذرت إضافة هذه الترجمة', 'Press OK to try again, or choose another one.': 'اضغط OK للمحاولة مرة أخرى، أو اختر ترجمة أخرى.',
    'Nothing found': 'لم يتم العثور على شيء', 'Try the original English name, or another language.': 'جرّب الاسم الإنجليزي الأصلي أو لغة أخرى.', 'This subtitle file is damaged.': 'ملف الترجمة تالف.', 'Subtitle added': 'تمت إضافة الترجمة', 'Subtitle added. The next line comes at {0}.': 'تمت إضافة الترجمة. السطر التالي عند {0}.',
    'Subtitle added, but it looks made for another version of this video. If it does not fit, choose another one.': 'تمت إضافة الترجمة، لكنها تبدو لنسخة أخرى من هذا الفيديو. إذا لم تتطابق، اختر ترجمة أخرى.',
    'Search online…': 'بحث على الإنترنت…', 'Adjust timing…': 'ضبط التوقيت…', 'Online subtitles': 'الترجمة من الإنترنت', 'Searching…': 'جارٍ البحث…',
    'Search for another name': 'بحث باسم آخر', 'translated by a computer': 'ترجمة آلية', 'Made for this file': 'مطابقة لهذا الملف', 'Subtitles provided by OpenSubtitles.com': 'الترجمة مقدمة من OpenSubtitles.com', 'For an episode add its number, for example: Name S01E02': 'للحلقات أضف الرقم، مثل: Name S01E02',
    'With a free account of opensubtitles.com you get 20 a day.': 'بحساب مجاني على opensubtitles.com تحصل على 20 ترجمة يوميًا.',
    'Earlier': 'أبكر', 'Later': 'لاحقًا', 'seconds': 'ثانية', 'OK: done': 'OK: تم', 'Signed in to OpenSubtitles as {0}': 'تم تسجيل الدخول إلى OpenSubtitles باسم {0}', '5 downloads a day, more with a free account of opensubtitles.com.': '5 تنزيلات يوميًا، وأكثر بحساب مجاني على opensubtitles.com.', 'Sign out': 'تسجيل الخروج', 'Sign in': 'تسجيل الدخول',
    'Create the free account on your phone or computer at opensubtitles.com.': 'أنشئ الحساب المجاني من هاتفك أو الكمبيوتر على opensubtitles.com.', 'Sign in to OpenSubtitles': 'تسجيل الدخول إلى OpenSubtitles', 'Enter username and password': 'أدخل اسم المستخدم وكلمة المرور', 'Sign in again: the username or password has changed.': 'سجّل الدخول مرة أخرى: تغيّر اسم المستخدم أو كلمة المرور.',
    'Only when you search for subtitles, the name of the video, for PC videos also a code computed from the file, and your account of opensubtitles.com, if you sign in, are sent to OpenSubtitles.com. The account and the subtitles are kept on this TV.': 'فقط عند البحث عن ترجمة، يُرسل إلى OpenSubtitles.com اسم الفيديو، ولفيديوهات الكمبيوتر أيضًا رمز محسوب من الملف، وحسابك على opensubtitles.com إذا سجّلت الدخول. يُحفظ الحساب والترجمات على هذا التلفزيون.',
    'The subtitle service did not respond. Try again later.': 'لم تستجب خدمة الترجمة. حاول لاحقًا.', 'The subtitle service cannot be reached. Check your internet connection.': 'تعذر الوصول إلى خدمة الترجمة. تحقق من اتصال الإنترنت.', 'Too many requests. Wait a moment and try again.': 'طلبات كثيرة. انتظر لحظة ثم حاول مرة أخرى.', 'The subtitle service reports a problem ({0}).': 'أبلغت خدمة الترجمة عن مشكلة ({0}).',
    'The free downloads of today are used.': 'انتهت التنزيلات المجانية لليوم.', 'The downloads of your account are used for today. New ones in: {0}': 'انتهت تنزيلات حسابك لليوم. تتجدد بعد: {0}', 'The downloads of your account are used for today.': 'انتهت تنزيلات حسابك لليوم.',
    /* my pc */
    'Connecting to your PC…': 'جارٍ الاتصال بالكمبيوتر…', 'Connecting to {0}…': 'جارٍ الاتصال بـ {0}…', 'Search again': 'بحث مرة أخرى', 'Enter address': 'إدخال العنوان', 'On your Windows PC, get Ellie for PC': 'نزّل Ellie for PC على كمبيوتر ويندوز',
    'Add the folders where your videos are': 'أضف المجلدات التي بها الفيديوهات', 'Subfolders are included.': 'تشمل المجلدات الفرعية.', 'Choose your PC here and enter the code it shows': 'اختر الكمبيوتر هنا وأدخل الرمز الذي يظهر عليه', 'The PC and the TV must be on the same home network.': 'يجب أن يكون الكمبيوتر والتلفزيون على نفس الشبكة.',
    'Searching for your PC…': 'جارٍ البحث عن الكمبيوتر…', 'Connect': 'اتصال', 'Choose your PC': 'اختر الكمبيوتر', 'No PC found. Check that Ellie for PC is open on your computer.': 'لم يتم العثور على كمبيوتر. تأكد من أن Ellie for PC مفتوح عليه.',
    'PC address': 'عنوان الكمبيوتر', 'Ellie for PC shows it next to the name of your computer.': 'يظهر في Ellie for PC بجانب اسم الكمبيوتر.', 'Enter an address like 192.168.1.20': 'أدخل عنوانًا مثل 192.168.1.20', 'Connect to {0}': 'الاتصال بـ {0}',
    'Enter the code shown in Ellie for PC on your computer.': 'أدخل الرمز الظاهر في Ellie for PC على الكمبيوتر.', 'The code has 6 digits': 'يتكون الرمز من 6 أرقام', '{0} cannot be reached': 'تعذر الوصول إلى {0}', 'Connect another PC': 'توصيل كمبيوتر آخر',
    'Your PC is looking for videos': 'الكمبيوتر يبحث عن الفيديوهات', 'No videos yet': 'لا توجد فيديوهات بعد', 'This page updates by itself.': 'تتحدث هذه الصفحة تلقائيًا.', 'No videos were found in the shared folders.': 'لم يتم العثور على فيديوهات في المجلدات المشتركة.', 'Open Ellie for PC on your computer and add a folder with videos.': 'افتح Ellie for PC على الكمبيوتر وأضف مجلدًا به فيديوهات.',
    'Refresh': 'تحديث', 'All videos': 'كل الفيديوهات', 'Recently added': 'أضيف مؤخرًا', 'You stopped at {0}.': 'توقفت عند {0}.', 'Play from start': 'تشغيل من البداية',
    /* appearance */
    'Appearance': 'المظهر', 'Colors and layout of the app.': 'ألوان التطبيق وطريقة عرض المحتوى.', 'Change': 'تغيير', 'Colors': 'الألوان', 'Layout': 'طريقة العرض',
    'Midnight blue': 'أزرق داكن', 'Pink': 'وردي', 'Purple': 'بنفسجي', 'Green': 'أخضر', 'Warm red': 'أحمر دافئ', 'Pure black': 'أسود', 'Christmas': 'الكريسماس', 'Merry Christmas': 'عيد ميلاد مجيد',
    'Cinema': 'سينما', 'Classic': 'كلاسيكي', 'Simple': 'بسيط',
    'Large pictures and rows of posters. Best for movies and series.': 'صور كبيرة وصفوف من الملصقات. الأفضل للأفلام والمسلسلات.',
    'Menu at the side and lists of names. Best for large playlists.': 'القائمة على الجانب والمحتوى بالأسماء. الأفضل لقوائم التشغيل الكبيرة.',
    'A few big buttons and large text. Best for parents and children.': 'أزرار كبيرة قليلة وخط كبير. الأفضل للوالدين والأطفال.',
    'The Christmas colors come by themselves from December 20 to January 7.': 'تظهر ألوان الكريسماس تلقائيًا من 20 ديسمبر إلى 7 يناير.',
    'Merry Christmas! Your own color comes back after January 7.': 'عيد ميلاد مجيد! يعود اللون الذي اخترته بعد 7 يناير.',
    'Choose Christmas to use its colors until January 7.': 'اختر الكريسماس لاستخدام ألوانه حتى 7 يناير.',
    'Categories': 'الفئات', 'Category: {0}': 'الفئة: {0}', 'Choose a category': 'اختر فئة',
    'Movies and series you start will be here.': 'ستظهر هنا الأفلام والمسلسلات التي تبدأ مشاهدتها.',
    /* messages from the server code */
    'The server did not respond in time.': 'لم يستجب الخادم في الوقت المناسب.', 'Cannot reach the server. Check the address and your internet connection.': 'تعذر الوصول إلى الخادم. تحقق من العنوان واتصال الإنترنت.', 'Wrong username or password, or the subscription has expired.': 'اسم المستخدم أو كلمة المرور غير صحيحة، أو انتهى الاشتراك.',
    'Server error ({0}).': 'خطأ في الخادم ({0}).', 'This address answered with a web page, not an IPTV server. Use the exact server address from your provider (it often has a port, e.g. http://server.com:8080).': 'هذا العنوان لصفحة ويب وليس لخادم IPTV. استخدم عنوان الخادم كما حصلت عليه من مزود الخدمة (غالبًا به رقم منفذ، مثل http://server.com:8080).',
    'This does not look like an Xtream Codes server.': 'لا يبدو أن هذا خادم Xtream Codes.', 'Wrong username or password.': 'اسم المستخدم أو كلمة المرور غير صحيحة.', 'Subscription status: {0}': 'حالة الاشتراك: {0}', 'Subscription status: {0} (expires {1})': 'حالة الاشتراك: {0} (ينتهي في {1})', 'Expired': 'منتهي', 'Banned': 'محظور', 'Disabled': 'معطّل',
    'The playlist link must start with http:// or https://': 'يجب أن يبدأ الرابط بـ http:// أو https://', 'Could not download the playlist ({0}).': 'تعذر تنزيل القائمة ({0}).', 'This link is not a valid M3U playlist.': 'هذا الرابط ليس قائمة M3U صحيحة.',
    'Check that the PC is on, that Ellie for PC is running, and that the PC and the TV are on the same network.': 'تأكد من أن الكمبيوتر يعمل وأن Ellie for PC مفتوح وأن الكمبيوتر والتلفزيون على نفس الشبكة.', 'This TV was disconnected on the PC. Connect it again with a new code.': 'تم فصل هذا التلفزيون من الكمبيوتر. وصّله مرة أخرى برمز جديد.',
    'That code is not right. Check the code shown on your PC.': 'الرمز غير صحيح. تحقق من الرمز الظاهر على الكمبيوتر.', 'Too many wrong codes. Wait 30 seconds, then use the new code shown on your PC.': 'رموز خاطئة كثيرة. انتظر 30 ثانية ثم استخدم الرمز الجديد الظاهر على الكمبيوتر.',
    'Your PC answered with an error ({0}).': 'أبلغ الكمبيوتر عن خطأ ({0}).', 'No PC is connected.': 'لا يوجد كمبيوتر متصل.'
  };

  /** Chosen in Settings, else the language of the TV. Read here because storage.js is not loaded yet. */
  var lang = '';
  try { lang = (JSON.parse(localStorage.getItem('iptvp.settings')) || {}).lang; } catch (e) { /* nothing saved */ }
  if (lang !== 'ar' && lang !== 'en') lang = /^ar/i.test(navigator.language || '') ? 'ar' : 'en';
  var dict = lang === 'ar' ? AR : null, missing = {};

  IPTV.t = function (text) {
    var s = dict && dict[text], args = arguments;
    if (dict && !s) { missing[text] = 1; s = null; }
    if (s) s = s.replace(/https?:\/\/[\w.:]*/g, '\u200e$&\u200e');      // an address keeps its order inside an Arabic sentence
    return (s || text).replace(/\{(\d)\}/g, function (m, i) { return args[Number(i) + 1]; });
  };
  IPTV.i18n = { lang: lang, names: { en: 'English', ar: 'العربية' }, dict: AR, missing: missing };
  IPTV.rtl = lang === 'ar';

  document.documentElement.lang = lang;
  document.documentElement.dir = IPTV.rtl ? 'rtl' : 'ltr';
  document.write('<link rel="stylesheet" href="css/app' + (IPTV.rtl ? '-rtl' : '') + '.css">');
})();
