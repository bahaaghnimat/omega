# Omega Learning Platform

A static website (no build step). Everything runs in the browser.
موقع ثابت بدون أي أدوات بناء، كل شي بيشتغل بالمتصفح.

## Files / الملفات
- `index.html`: the whole site (HTML, CSS, JS) / الموقع كامل
- `assets/bahaa.webp`: founder photo / صورة المؤسس
- `favicon.svg`: site icon / أيقونة الموقع
- `.nojekyll`: tells GitHub Pages not to process the files / بيمنع معالجة GitHub للملفات

## Publish on GitHub Pages / النشر على GitHub Pages
1. Create a new repository on GitHub (for example `omega`). / أنشئ مستودع جديد.
2. Click **Add file > Upload files**, drag **the contents** of this folder (so `index.html` sits at the repo root, not inside a sub-folder), then **Commit changes**. / ارفع محتويات المجلد بحيث يكون `index.html` بجذر المستودع.
3. Go to **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**. / من Settings ثم Pages اختر main و root.
4. After 1 to 2 minutes the site is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`. / بعد دقيقة أو دقيقتين بيشتغل الموقع.

## Edit the content / تعديل المحتوى
Open `index.html` and search for:
- `LABS` : the Math 291 labs, their YouTube video IDs and practice questions / اللابات وفيديوهاتها وأسئلتها
- `BANK` : the midterm quiz questions (10 random ones are picked each attempt) / أسئلة اختبار الميد
- `PLAYLIST` : the YouTube playlist link / رابط قائمة يوتيوب

## Important notes / ملاحظات مهمة
- **Student login is a demo.** Accounts and progress are stored only in the student's own browser (localStorage). No password is saved. For real accounts you need a backend such as Supabase or Firebase. / تسجيل الدخول تجريبي، البيانات بجهاز الطالب فقط. للحسابات الحقيقية لازم خدمة مثل Supabase.
- Fonts load from Google Fonts, so the first visit needs internet. / الخطوط من Google Fonts.
- YouTube videos open on YouTube in a new tab. / الفيديوهات بتفتح على يوتيوب.
