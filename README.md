# Omega Learning Platform

A static website (no build step). Everything runs in the browser.
موقع ثابت بدون أي أدوات بناء، كل شي بيشتغل بالمتصفح.

## Files / الملفات
- `index.html`: the whole site (HTML, CSS, JS) / الموقع كامل
- `assets/bahaa.webp`, `assets/abdulrahman.jpg`, `assets/ali.webp`: instructor photos / صور المعلمين
- `assets/library/`: the Math 291 PDF files and their cover images / ملفات مساق Math 291 وصور أغلفتها
- `favicon.svg`: site icon / أيقونة الموقع
- `.nojekyll`: tells GitHub Pages not to process the files / بيمنع معالجة GitHub للملفات

## Publish on GitHub Pages / النشر على GitHub Pages
1. Create a new repository on GitHub (for example `omega`). / أنشئ مستودع جديد.
2. Click **Add file > Upload files**, drag **the contents** of this folder (so `index.html` sits at the repo root, and the `assets` folder next to it), then **Commit changes**. / ارفع محتويات المجلد بحيث يكون `index.html` بجذر المستودع ومعه مجلد `assets`.
3. Go to **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**. / من Settings ثم Pages اختر main و root.
4. After 1 to 2 minutes the site is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`. / بعد دقيقة أو دقيقتين بيشتغل الموقع.

## Courses / المساقات
1. **Math 291** (Bahaa Ghnimat): 5 YouTube lab videos, 44 practice questions with answers, a Command Finder (`#math291-commands`, 52 Maple commands from Labs 1 to 4, each with its form, an example with output and common mistakes), a Library (`#math291-library`, 7 PDF files to open or download), a 50-minute midterm exam and a quick quiz.
2. **Pre Calculus** (Abdulrahman Al-Jarrah, leader and founder of the Zeta team): 21 YouTube video lessons with progress tracking.
3. **Real Analysis 1** (Ali Qananweh, leader and founder of the Zeta team): 37 YouTube video lessons with progress tracking (`#realanalysis`).
4. Coming soon cards: Calculus 1, Calculus 2 (Abdulrahman and Ali), Complex 1, Number Theory, Set Theory.

## Edit the content / تعديل المحتوى
Open `index.html` and search for:
- `PRE` : the 21 Pre Calculus YouTube video IDs (the part after `youtu.be/`) / روابط فيديوهات Pre Calculus
- `RA` : the 37 Real Analysis 1 YouTube video IDs / روابط فيديوهات Real Analysis 1
- `C2` : the header details (photo, tags, text) of the Pre Calculus and Real Analysis pages / تفاصيل ترويسة صفحتي Pre Calculus وReal Analysis
- `COURSES` : course titles, instructors and routes / المساقات والمعلمين
- `LABS` : the Math 291 labs, videos, practice questions and the exam question pool / لابات Math 291 وأسئلتها
- `CMDS` : the Command Finder entries (form, example, common mistakes) / أوامر باحث الأوامر
- `LIBRARY` : the library files. To add one, put the PDF and a cover `.webp` in `assets/library/` and add an entry here / لإضافة ملف للمكتبة حط الـ PDF وصورة غلاف بمجلد assets/library وزيد عنصر هون
- `BANK` : the quick quiz questions / أسئلة التدريب السريع
To replace a PDF or photo, upload a new file with the same name inside `assets/`. / لتغيير ملف أو صورة ارفع ملف جديد بنفس الاسم.

## Important notes / ملاحظات مهمة
- **Accounts are local to each browser.** Passwords are hashed (PBKDF2) and stored in the student's own browser (localStorage). Nothing is sent to a server, so an account created on one device does not exist on another. For real accounts you need a backend such as Supabase or Firebase. / الحسابات محلية لكل متصفح، وما بتنتقل بين الأجهزة. للحسابات الحقيقية لازم Supabase أو Firebase.
- Fonts load from Google Fonts, so the first visit needs internet. / الخطوط من Google Fonts.
- YouTube videos open on YouTube in a new tab. / الفيديوهات بتفتح على يوتيوب.
