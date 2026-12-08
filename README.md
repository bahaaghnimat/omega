# Omega Learning Platform

A static website (no build step). Everything runs in the browser.
موقع ثابت بدون أي أدوات بناء، كل شي بيشتغل بالمتصفح.

## Files / الملفات
- `index.html`: the whole site (HTML, CSS, JS) / الموقع كامل
- `assets/bahaa.webp`: founder photo / صورة المؤسس
- `assets/library/`: Math 291 PDF files and their cover images / ملفات مكتبة المساق وصور أغلفتها
- `favicon.svg`: site icon / أيقونة الموقع
- `.nojekyll`: tells GitHub Pages not to process the files / بيمنع معالجة GitHub للملفات

## Publish on GitHub Pages / النشر على GitHub Pages
1. Create a new repository on GitHub (for example `omega`). / أنشئ مستودع جديد.
2. Click **Add file > Upload files**, drag **the contents** of this folder (so `index.html` sits at the repo root, not inside a sub-folder), then **Commit changes**. / ارفع محتويات المجلد بحيث يكون `index.html` بجذر المستودع.
3. Go to **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**. / من Settings ثم Pages اختر main و root.
4. After 1 to 2 minutes the site is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`. / بعد دقيقة أو دقيقتين بيشتغل الموقع.

## What is inside / شو بالموقع
- Math 291 course: 5 YouTube lab videos, 44 practice questions with answers, progress tracking per student.
- Command finder (`#math291-commands`): 52 Maple commands from Labs 1 to 4, each with its form, an example with output, and common mistakes. Search in Arabic or English, filter by lab or by package. / باحث أوامر فيه 52 أمر مع الفورم والمثال والأخطاء الشائعة.
- Library (`#math291-library`): Lab 1, Lab 2, Lab 3, Lab 4, the midterm review and the Quiz 1 handwritten notes, to open or download. / مكتبة ملفات المساق.
- Midterm exam: 50 minutes, 20 questions (explain code and result, find the error, write code), self-grading with model answers.
- Quick quiz: 10 multiple-choice questions with points and streaks.
- Student accounts (local, see notes), dashboard, Arabic / English switch.

## Edit the content / تعديل المحتوى
Open `index.html` and search for:
- `LABS` : the Math 291 labs, their YouTube video IDs, practice questions and the exam question pool / اللابات وفيديوهاتها وأسئلتها (وأسئلة الاختبار منها)
- `BANK` : the quick quiz questions / أسئلة التدريب السريع
- `PLAYLIST` / `COURSE` : course title and playlist / عنوان المساق
- `CMDS` : the command finder entries (form, example, mistakes) / أوامر باحث الأوامر
- `LIBRARY` : the library files. To add a file, put the PDF in `assets/library/` and add one line here. / لإضافة ملف للمكتبة حطه بمجلد assets/library وزيد سطر هون

## Important notes / ملاحظات مهمة
- **Accounts are local to each browser.** Passwords are hashed (PBKDF2) and stored in the student's own browser (localStorage). Nothing is sent to a server, so an account created on one device does not exist on another. For real accounts you need a backend such as Supabase or Firebase. / الحسابات محلية لكل متصفح، وما بتنتقل بين الأجهزة. للحسابات الحقيقية لازم Supabase أو Firebase.
- Fonts load from Google Fonts, so the first visit needs internet. / الخطوط من Google Fonts.
- YouTube videos open on YouTube in a new tab. / الفيديوهات بتفتح على يوتيوب.
