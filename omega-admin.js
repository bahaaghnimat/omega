(function(){
  var sb=(typeof omegaDB!=='undefined'&&omegaDB)?omegaDB:null;

  var S={
    loaded:false,
    loading:false,
    tab:'courses',
    statusFilter:'all',
    courseSearch:'',
    editingCourse:null,   // null | '__new__' | courseId
    contentCourseId:null,
    contentLoading:false,
    contentModules:[],
    contentLessons:[],
    editingModule:null,   // null | '__new__' | moduleId
    editingLesson:null,   // null | {mode:'new', moduleId:...} | {mode:'edit', id:...}
    batchOpen:false,
    enrollFilter:'all',
    enrollSearch:'',
    usersOpen:false,
    profiles:[],
    instructors:[],
    enrollments:[],
    siteRows:[],
    msg:'',
    msgErr:false,
    confirmKey:null,
    confirmTimer:null
  };

  var AVATAR_PRESETS=[
    {label:'Bahaa',url:'assets/bahaa.webp'},
    {label:'Abdulrahman',url:'assets/abdulrahman.jpg'},
    {label:'Ali',url:'assets/ali.webp'}
  ];

  function en(){return document.documentElement.lang==='en'}
  function L(a,e){return en()?e:a}
  function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}
  function isAdmin(){return !!(window.OMEGA&&OMEGA.isAdmin&&OMEGA.isAdmin())}
  function isStaff(){return !!(window.OMEGA&&OMEGA.isInstructor&&OMEGA.isInstructor())}
  function curUser(){return (window.OMEGA&&OMEGA.user)?OMEGA.user():null}
  function allCourses(){return (window.OMEGA&&OMEGA.getDbCourses)?OMEGA.getDbCourses():[]}

  function setMsg(txt,isErr){
    S.msg=txt||'';S.msgErr=!!isErr;
    var n=document.getElementById('admMsg');
    if(n){n.textContent=S.msg;n.className='amsg'+(S.msgErr?' err':'')}
  }

  function formatPrice(p){
    var n=Number(p);
    if(!n||isNaN(n))return L('مدفوع','Paid');
    return n+' '+L('د.أ','JOD');
  }

  function slugify(s){
    return String(s||'').trim().toLowerCase()
      .replace(/[^a-z0-9\s_-]/g,'')
      .replace(/[\s_]+/g,'-')
      .replace(/-+/g,'-')
      .replace(/^-|-$/g,'');
  }

  function extractYt(url){
    if(window.OmegaCMS&&OmegaCMS.extractYoutubeId)return OmegaCMS.extractYoutubeId(url);
    var s=String(url||'').trim();
    if(/^[a-zA-Z0-9_-]{11}$/.test(s))return s;
    var m=s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    return m?m[1]:'';
  }

  function manageableCourses(){
    var list=allCourses();
    if(isAdmin())return list;
    var u=curUser();
    if(!u)return [];
    var myInstIds={};
    S.instructors.forEach(function(i){if(i.user_id===u.id)myInstIds[i.id]=true});
    return list.filter(function(c){return c.instructor_id&&myInstIds[c.instructor_id]});
  }

  function findCourseById(id){
    var list=allCourses();
    for(var i=0;i<list.length;i++){if(String(list[i].id)===String(id))return list[i]}
    return null;
  }

  function coursePreviewHref(c){
    if(window.OmegaCMS&&OmegaCMS.courseHash)return OmegaCMS.courseHash(c.slug);
    return '#course/'+encodeURIComponent(c.slug||'');
  }

  function needConfirm(key,btn,origLabel){
    if(S.confirmKey===key){
      S.confirmKey=null;
      clearTimeout(S.confirmTimer);
      return true;
    }
    S.confirmKey=key;
    btn.textContent=L('تأكيد الحذف؟','Confirm delete?');
    clearTimeout(S.confirmTimer);
    S.confirmTimer=setTimeout(function(){
      if(S.confirmKey===key){
        S.confirmKey=null;
        if(btn&&btn.isConnected)btn.textContent=origLabel;
      }
    },3500);
    return false;
  }

  function syncAfterCourseChange(slug){
    if(window.OmegaCMS&&OmegaCMS.invalidate)OmegaCMS.invalidate(slug||null);
    var p1=(window.OMEGA&&OMEGA.refreshCourses)?OMEGA.refreshCourses():Promise.resolve();
    return p1.then(function(){
      if(slug&&window.OmegaCMS&&OmegaCMS.loadCourseBundle)return OmegaCMS.loadCourseBundle(slug,true);
    }).then(function(){
      try{window.dispatchEvent(new Event('omega:state'))}catch(e){}
      if(window.OMEGA&&OMEGA.renderDash)OMEGA.renderDash();
    });
  }

  /* ===== Data Loading ===== */
  function loadData(force){
    if(!sb||!isStaff())return Promise.resolve();
    if(S.loading&&!force)return Promise.resolve();
    S.loading=true;
    renderCurrent();

    var tasks=[
      (window.OMEGA&&OMEGA.refreshCourses)?OMEGA.refreshCourses():Promise.resolve(),
      sb.from('instructors').select('*').order('name')
    ];
    if(isAdmin()){
      tasks.push(sb.from('profiles').select('id,full_name,email,role,created_at').order('created_at',{ascending:false}));
      tasks.push(sb.from('enrollments').select('id,user_id,course_id,status').order('id',{ascending:false}));
      tasks.push(sb.from('site_content').select('*').order('section').order('key'));
    }

    return Promise.all(tasks).then(function(res){
      var iRes=res[1];
      if(iRes&&!iRes.error)S.instructors=iRes.data||[];
      if(isAdmin()){
        var pRes=res[2],eRes=res[3],scRes=res[4];
        if(pRes&&!pRes.error)S.profiles=pRes.data||[];
        else if(pRes&&pRes.error)setMsg(pRes.error.message,true);
        if(eRes&&!eRes.error)S.enrollments=eRes.data||[];
        else if(eRes&&eRes.error)setMsg(eRes.error.message,true);
        if(scRes&&!scRes.error)S.siteRows=scRes.data||[];
      }
      var mc=manageableCourses();
      if(mc.length&&(!S.contentCourseId||!findCourseById(S.contentCourseId))){
        S.contentCourseId=mc[0].id;
      }
      S.loaded=true;
      S.loading=false;
      if(S.tab==='content'&&S.contentCourseId){
        return loadCourseContent(S.contentCourseId).then(function(){renderCurrent()});
      }
      renderCurrent();
    }).catch(function(e){
      S.loading=false;
      setMsg(String(e&&e.message||e),true);
      renderCurrent();
    });
  }

  function loadCourseContent(courseId){
    if(!sb||!courseId){S.contentModules=[];S.contentLessons=[];return Promise.resolve()}
    S.contentLoading=true;
    return Promise.all([
      sb.from('course_modules').select('*').eq('course_id',courseId).order('order_index').order('created_at'),
      sb.from('lessons').select('*').eq('course_id',courseId).order('order_index').order('created_at')
    ]).then(function(res){
      S.contentModules=(res[0]&&!res[0].error&&res[0].data)?res[0].data:[];
      S.contentLessons=(res[1]&&!res[1].error&&res[1].data)?res[1].data:[];
      if(res[0]&&res[0].error)setMsg(res[0].error.message,true);
      if(res[1]&&res[1].error)setMsg(res[1].error.message,true);
      S.contentLoading=false;
    }).catch(function(e){
      S.contentLoading=false;
      setMsg(String(e&&e.message||e),true);
    });
  }

  function renderCurrent(){
    var sec=document.getElementById('adminSec');
    if(sec)render(sec);
  }

  /* ===== Helper: Form Field Builder ===== */
  function field(labelTxt,inputEl,full){
    var w=el('div','afld'+(full?' full':''));
    if(labelTxt)w.appendChild(el('label',null,labelTxt));
    w.appendChild(inputEl);
    return w;
  }
  function makeInput(val,ph,type,ltr){
    var i=el('input','ainp');
    i.type=type||'text';
    i.value=(val!=null)?String(val):'';
    if(ph)i.placeholder=ph;
    if(ltr)i.dir='ltr';
    return i;
  }
  function makeArea(val,ph,rows,ltr){
    var t=el('textarea','ainp atxt');
    t.rows=rows||3;
    t.value=(val!=null)?String(val):'';
    if(ph)t.placeholder=ph;
    if(ltr)t.dir='ltr';
    return t;
  }
  function makeSelect(opts,val){
    var s=el('select','asel');
    opts.forEach(function(o){
      var op=el('option',null,o[1]);op.value=String(o[0]);s.appendChild(op);
    });
    if(val!=null)s.value=String(val);
    return s;
  }
  function makeCheck(labelTxt,checked){
    var lb=el('label','achk');
    var cb=document.createElement('input');cb.type='checkbox';cb.checked=!!checked;
    lb.appendChild(cb);lb.appendChild(el('span',null,labelTxt));
    return {wrap:lb,input:cb};
  }

  /* =====================================================================
     TAB 1: COURSES STUDIO
     ===================================================================== */
  function renderCoursesTab(parent){
    var mc=manageableCourses();

    // Toolbar: status filter + search + "+ Create Course" (admin only)
    var bar=el('div','stbar');
    var chips=el('div','fchips');chips.style.margin='0';
    var counts={all:mc.length,published:0,coming_soon:0,draft:0};
    mc.forEach(function(c){var st=c.status||'published';if(counts[st]!=null)counts[st]++});
    [
      ['all',L('الكل','All')+' ('+counts.all+')'],
      ['published',L('منشور','Published')+' ('+counts.published+')'],
      ['coming_soon',L('قريباً','Coming soon')+' ('+counts.coming_soon+')'],
      ['draft',L('مسودة','Draft')+' ('+counts.draft+')']
    ].forEach(function(f){
      var b=el('button','mk'+(S.statusFilter===f[0]?' on':''),f[1]);b.type='button';
      b.addEventListener('click',function(){S.statusFilter=f[0];renderCurrent()});
      chips.appendChild(b);
    });
    bar.appendChild(chips);

    var right=el('div','lacts');
    var srch=makeInput(S.courseSearch,L('بحث عن مساق...','Search course...'),'search');
    srch.style.width='200px';
    srch.addEventListener('input',function(){S.courseSearch=srch.value;renderCurrent()});
    right.appendChild(srch);
    if(isAdmin()){
      var addBtn=el('button','btn p',S.editingCourse==='__new__'?L('إغلاق النموذج','Close form'):L('+ مساق جديد','+ New course'));
      addBtn.type='button';addBtn.style.cssText='padding:10px 20px;font-size:14px';
      addBtn.addEventListener('click',function(){
        S.editingCourse=(S.editingCourse==='__new__')?null:'__new__';
        renderCurrent();
      });
      right.appendChild(addBtn);
    }
    bar.appendChild(right);
    parent.appendChild(bar);

    // Inline Course Editor Panel (Create or Edit)
    if(S.editingCourse){
      var isNew=(S.editingCourse==='__new__');
      var editingObj=isNew?{
        title:'',slug:'',title_ar:'',title_en:'',description_ar:'',description_en:'',
        badge_ar:'مساق فيديو',badge_en:'VIDEO COURSE',status:'published',
        is_paid:false,price:0,display_order:(mc.length+1)*10,
        instructor_id:'',instructor_label:'',instructor_avatar:'assets/bahaa.webp',
        gradient_from:'#7c4dff',gradient_to:'#ff2e93',playlist_url:'',
        features:{library:false,reference:false,quiz:false,exam:false},
        reference_config:{}
      }:findCourseById(S.editingCourse);

      if(editingObj){
        parent.appendChild(buildCourseForm(editingObj,isNew));
      }
    }

    // Filtered Courses Grid
    var needle=S.courseSearch.trim().toLowerCase();
    var filtered=mc.filter(function(c){
      var st=c.status||'published';
      if(S.statusFilter!=='all'&&st!==S.statusFilter)return false;
      if(!needle)return true;
      return String(c.title||'').toLowerCase().indexOf(needle)>=0||
             String(c.slug||'').toLowerCase().indexOf(needle)>=0||
             String(c.title_ar||'').toLowerCase().indexOf(needle)>=0;
    });

    if(!filtered.length){
      parent.appendChild(el('div','empty',
        isAdmin()?L('لا توجد مساقات مطابقة للفلتر الحالي.','No courses match the current filter.'):
        L('لا توجد مساقات مرتبطة بحساب المعلم الخاص بك بعد. اطلب من الإدارة ربط مساقاتك.','No courses are linked to your instructor profile yet. Ask an admin to assign your courses.')
      ));
      return;
    }

    var grid=el('div','cg');
    filtered.forEach(function(c){
      var card=el('div','acard cstud');
      var accent=el('div','cacc');
      accent.style.background='linear-gradient(90deg,'+(c.gradient_from||'#7c4dff')+','+(c.gradient_to||'#ff2e93')+')';
      card.appendChild(accent);

      var top=el('div','actop');
      var tl=el('div',null);
      tl.appendChild(el('h4',null,c.title||c.slug));
      tl.appendChild(el('span','aslg',c.slug||''));
      top.appendChild(tl);

      var badges=el('div','cbadgs');
      var st=c.status||'published';
      var stCls=st==='published'?'act':st==='coming_soon'?'pnd':'rev';
      var stLbl=st==='published'?L('منشور','Published'):st==='coming_soon'?L('قريباً','Soon'):L('مسودة','Draft');
      badges.appendChild(el('span','st '+stCls,stLbl));
      badges.appendChild(el('span','st '+(c.is_paid?'rev':'free'),c.is_paid?formatPrice(c.price):L('مجاني','Free')));
      top.appendChild(badges);
      card.appendChild(top);

      if(c.instructor_label){
        var imeta=el('small','cinst',L('المعلم: ','Instructor: ')+c.instructor_label);
        card.appendChild(imeta);
      }
      var descTxt=en()?(c.description_en||c.description_ar||c.description||''):(c.description_ar||c.description_en||c.description||'');
      if(descTxt){
        var dp=el('p','cdesc',descTxt);card.appendChild(dp);
      }

      // Active modular tools chips
      var ft=c.features||{};
      var ftags=el('div','ftags');
      [
        ['library',L('مكتبة PDF','Library')],
        ['reference',L('باحث ذكي','Smart Finder')],
        ['quiz',L('كويز سريع','Quiz')],
        ['exam',L('اختبار كامل','Exam')]
      ].forEach(function(f){
        if(ft[f[0]])ftags.appendChild(el('span','ftag on',f[1]));
      });
      if(ftags.childNodes.length)card.appendChild(ftags);

      var acts=el('div','eacts');acts.style.marginTop='auto';
      var bEdit=el('button','btn p',L('تعديل الإعدادات','Edit settings'));bEdit.type='button';bEdit.style.cssText='padding:8px 16px;font-size:13px';
      bEdit.addEventListener('click',function(){
        S.editingCourse=(String(S.editingCourse)===String(c.id))?null:c.id;
        renderCurrent();
        var fm=document.getElementById('courseFormBox');
        if(fm)fm.scrollIntoView({behavior:'smooth',block:'nearest'});
      });
      acts.appendChild(bEdit);

      var bCnt=el('button','ebtn ok',L('الدروس والوحدات','Modules & Lessons'));bCnt.type='button';
      bCnt.addEventListener('click',function(){
        S.contentCourseId=c.id;
        S.editingModule=null;S.editingLesson=null;S.batchOpen=false;
        S.tab='content';
        loadCourseContent(c.id).then(function(){renderCurrent()});
      });
      acts.appendChild(bCnt);

      var bAss=el('button','ebtn',L('الاختبارات والأسئلة','Quizzes & Bank'));bAss.type='button';
      bAss.addEventListener('click',function(){
        S.contentCourseId=c.id;
        S.tab='assessments';
        renderCurrent();
      });
      acts.appendChild(bAss);

      if(st!=='coming_soon'){
        var bPre=el('a','ebtn',L('معاينة ↗','Preview ↗'));bPre.href=coursePreviewHref(c);bPre.style.textDecoration='none';
        acts.appendChild(bPre);
      }
      card.appendChild(acts);
      grid.appendChild(card);
    });
    parent.appendChild(grid);
  }

  function buildCourseForm(c,isNew){
    var box=el('div','qenr edbox');box.id='courseFormBox';
    var top=el('div','actop');
    top.appendChild(el('h4',null,isNew?L('إنشاء مساق جديد في Omega','Create a new course in Omega'):(L('تعديل المساق: ','Edit course: ')+(c.title||c.slug))));
    var closeB=el('button','ebtn',L('إغلاق ✕','Close ✕'));closeB.type='button';
    closeB.addEventListener('click',function(){S.editingCourse=null;renderCurrent()});
    top.appendChild(closeB);
    box.appendChild(top);

    var g=el('div','fgrid');
    var iTitle=makeInput(c.title,'Calculus 1','text',true);
    var iSlug=makeInput(c.slug,'calculus-1','text',true);
    if(!isNew)iSlug.readOnly=true;
    iTitle.addEventListener('input',function(){if(isNew&&!iSlug.dataset.manual)iSlug.value=slugify(iTitle.value)});
    iSlug.addEventListener('input',function(){iSlug.dataset.manual='1'});

    var iTitleAr=makeInput(c.title_ar,L('التفاضل والتكامل 1','Arabic subtitle'));
    var iTitleEn=makeInput(c.title_en,'Calculus 1','text',true);
    var iDescAr=makeArea(c.description_ar||c.description,L('وصف مختصر للمساق بالعربية يظهر على الكرت وداخل المساق...','Short Arabic description...'),2);
    var iDescEn=makeArea(c.description_en,L('Short English description...','Short English description...'),2,true);
    var iBadgeAr=makeInput(c.badge_ar||'مساق فيديو','مساق فيديو');
    var iBadgeEn=makeInput(c.badge_en||'VIDEO COURSE','VIDEO COURSE','text',true);

    var sStatus=makeSelect([
      ['published',L('منشور (يظهر ويمكن فتحه)','Published (live)')],
      ['coming_soon',L('قريباً (كرت قريباً في الرئيسية)','Coming soon (home teaser)')],
      ['draft',L('مسودة (مخفي عن الطلاب)','Draft (hidden)')]
    ],c.status||'published');
    var iOrder=makeInput(c.display_order!=null?c.display_order:10,'10','number',true);

    var sPaid=makeSelect([
      ['0',L('مجاني · مفتوح','Free · Open')],
      ['1',L('مدفوع · باشتراك','Paid · Locked')]
    ],c.is_paid?'1':'0');
    var iPrice=makeInput(Number(c.price)||0,'0','number',true);iPrice.min='0';iPrice.step='0.5';
    iPrice.disabled=!c.is_paid;
    sPaid.addEventListener('change',function(){iPrice.disabled=(sPaid.value==='0')});

    var instOpts=[['',L('— غير مرتبط بمعلم محدد —','— Unassigned —')]];
    S.instructors.forEach(function(ins){
      instOpts.push([ins.id,(ins.name||'Instructor')+(ins.name_ar?' · '+ins.name_ar:'')]);
    });
    var sInst=makeSelect(instOpts,c.instructor_id||'');
    var iInstLabel=makeInput(c.instructor_label,'Bahaa Ghnimat','text',true);
    var iInstAvatar=makeInput(c.instructor_avatar,'assets/bahaa.webp','text',true);
    var iPlaylist=makeInput(c.playlist_url,'https://www.youtube.com/playlist?list=...','url',true);

    // Gradient pickers + live preview
    var iG1=makeInput(c.gradient_from||'#7c4dff','#7c4dff','color');iG1.style.height='42px';iG1.style.padding='4px';
    var iG2=makeInput(c.gradient_to||'#ff2e93','#ff2e93','color');iG2.style.height='42px';iG2.style.padding='4px';
    var gPrev=el('div','gprev');
    function updGrad(){gPrev.style.background='linear-gradient(120deg,'+iG1.value+','+iG2.value+')';gPrev.textContent=(iTitle.value||'Omega Course')}
    iG1.addEventListener('input',updGrad);iG2.addEventListener('input',updGrad);iTitle.addEventListener('input',updGrad);
    updGrad();

    g.appendChild(field(L('اسم المساق الرئيسي (إنجليزي) *','Main course title *'),iTitle));
    g.appendChild(field(L('الرابط المختصر (Slug) *','Course slug *'),iSlug));
    g.appendChild(field(L('الاسم بالعربية','Arabic title'),iTitleAr));
    g.appendChild(field(L('الاسم الفرعي بالإنجليزية','English subtitle'),iTitleEn));
    g.appendChild(field(L('الوصف بالعربية','Arabic description'),iDescAr));
    g.appendChild(field(L('الوصف بالإنجليزية','English description'),iDescEn));
    g.appendChild(field(L('شارة الكرت (عربي)','Card badge (AR)'),iBadgeAr));
    g.appendChild(field(L('شارة الكرت (إنجليزي)','Card badge (EN)'),iBadgeEn));
    g.appendChild(field(L('حالة النشر','Publish status'),sStatus));
    g.appendChild(field(L('ترتيب العرض (الأصغر أولاً)','Display order'),iOrder));

    if(isAdmin()){
      g.appendChild(field(L('نوع المساق','Access type'),sPaid));
      g.appendChild(field(L('السعر (د.أ)','Price (JOD)'),iPrice));
      g.appendChild(field(L('ربط بصلاحيات معلم (Instructor)','Assign instructor owner'),sInst));
    }

    g.appendChild(field(L('اسم المعلم الظاهر على الكرت','Instructor display name'),iInstLabel));

    var avWrap=el('div',null);
    avWrap.appendChild(iInstAvatar);
    var avRow=el('div','eacts');avRow.style.marginTop='6px';
    AVATAR_PRESETS.forEach(function(pr){
      var pb=el('button','ebtn',pr.label);pb.type='button';pb.style.cssText='padding:4px 10px;font-size:11px';
      pb.addEventListener('click',function(){iInstAvatar.value=pr.url});
      avRow.appendChild(pb);
    });
    avWrap.appendChild(avRow);
    g.appendChild(field(L('صورة المعلم (رابط أو اختيار سريع)','Instructor photo'),avWrap));

    g.appendChild(field(L('رابط قائمة اليوتيوب الكاملة (اختياري)','YouTube playlist URL (optional)'),iPlaylist));
    g.appendChild(field(L('لون التدرج 1','Gradient color 1'),iG1));
    g.appendChild(field(L('لون التدرج 2','Gradient color 2'),iG2));
    g.appendChild(field(L('معاينة تدرج الكرت','Gradient preview'),gPrev,true));
    box.appendChild(g);

    // Modular Tools Section
    var ft=c.features||{};
    var rc=c.reference_config||{};
    var tBox=el('div','subbox');
    tBox.appendChild(el('h5',null,L('الأدوات والوحدات المفعّلة لهذا المساق (Modular Tools)','Modular Tools Enabled for This Course')));
    var chkRow=el('div','chkgrid');
    var cLib=makeCheck(L('مكتبة المساق (ملفات PDF)','Course Library (PDFs)'),ft.library);
    var cRef=makeCheck(L('الباحث الذكي (أوامر / نظريات / قوانين)','Smart Finder (Commands / Theorems)'),ft.reference);
    var cQz=makeCheck(L('كويز سريع (نقاط وسلاسل)','Quick Quiz (Points & Streaks)'),ft.quiz);
    var cEx=makeCheck(L('اختبار كامل (مؤقت مثل الميد)','Full Timed Exam'),ft.exam);
    [cLib,cRef,cQz,cEx].forEach(function(x){chkRow.appendChild(x.wrap)});
    tBox.appendChild(chkRow);

    // Smart Finder customizer (shown when Smart Finder is checked)
    var refBox=el('div','fgrid');refBox.style.marginTop='12px';
    var rBadge=makeInput(rc.badge||(c.title?c.title.toUpperCase()+' · FINDER':'SMART FINDER'),'MATH 291 · COMMANDS','text',true);
    var rCardAr=makeInput(rc.card_ar||rc.title_ar,L('مثلاً: دليل النظريات أو باحث الأوامر','e.g. Theorem Finder'));
    var rCardEn=makeInput(rc.card_en||rc.title_en,'Smart Finder','text',true);
    var rSubAr=makeInput(rc.sub_ar,L('وصف الأداة بالعربية...','Arabic subtitle...'));
    var rSubEn=makeInput(rc.sub_en,'Search key items, examples and common mistakes.','text',true);
    var rDepAr=makeInput(rc.dep_ar||'',L('فلتر إضافي (مثل: بحتاج حزمة / نظرية أساسية)','Optional tag filter (AR)'));
    var rDepEn=makeInput(rc.dep_en||'','Needs a package','text',true);
    refBox.appendChild(field(L('شارة الباحث (Badge)','Finder badge'),rBadge));
    refBox.appendChild(field(L('اسم الباحث بالعربية','Finder title (AR)'),rCardAr));
    refBox.appendChild(field(L('اسم الباحث بالإنجليزية','Finder title (EN)'),rCardEn));
    refBox.appendChild(field(L('وصف الباحث بالعربية','Finder description (AR)'),rSubAr));
    refBox.appendChild(field(L('وصف الباحث بالإنجليزية','Finder description (EN)'),rSubEn));
    refBox.appendChild(field(L('اسم فلتر التصفية (عربي)','Extra filter label (AR)'),rDepAr));
    refBox.appendChild(field(L('اسم فلتر التصفية (إنجليزي)','Extra filter label (EN)'),rDepEn));
    refBox.hidden=!cRef.input.checked;
    cRef.input.addEventListener('change',function(){refBox.hidden=!cRef.input.checked});
    tBox.appendChild(refBox);
    box.appendChild(tBox);

    // Form Actions
    var acts=el('div','lacts');
    var saveBtn=el('button','btn p',isNew?L('إنشاء المساق','Create course'):L('حفظ تعديلات المساق','Save course changes'));
    saveBtn.type='button';
    saveBtn.addEventListener('click',function(){
      var titleVal=iTitle.value.trim();
      var slugVal=slugify(iSlug.value);
      if(!titleVal){setMsg(L('يرجى كتابة اسم المساق الرئيسي.','Please enter the course title.'),true);return}
      if(!slugVal){setMsg(L('يرجى كتابة Slug صحيح بالإنجليزية (مثل: linear-algebra-1).','Please enter a valid English slug.'),true);return}

      var newFeatures={
        library:!!cLib.input.checked,
        reference:!!cRef.input.checked,
        quiz:!!cQz.input.checked,
        exam:!!cEx.input.checked
      };
      var newRefCfg=Object.assign({},rc,{
        badge:rBadge.value.trim()||'SMART FINDER',
        card_ar:rCardAr.value.trim()||rc.card_ar||'',
        card_en:rCardEn.value.trim()||rc.card_en||'',
        title_ar:rCardAr.value.trim()||rc.title_ar||'',
        title_en:rCardEn.value.trim()||rc.title_en||'',
        sub_ar:rSubAr.value.trim()||'',
        sub_en:rSubEn.value.trim()||'',
        dep_ar:rDepAr.value.trim()||'',
        dep_en:rDepEn.value.trim()||''
      });

      var payload={
        title:titleVal,
        title_ar:iTitleAr.value.trim()||null,
        title_en:iTitleEn.value.trim()||null,
        description:iDescAr.value.trim()||iDescEn.value.trim()||titleVal,
        description_ar:iDescAr.value.trim()||null,
        description_en:iDescEn.value.trim()||null,
        badge_ar:iBadgeAr.value.trim()||'مساق فيديو',
        badge_en:iBadgeEn.value.trim()||'VIDEO COURSE',
        status:sStatus.value||'published',
        display_order:Number(iOrder.value)||100,
        instructor_label:iInstLabel.value.trim()||null,
        instructor_avatar:iInstAvatar.value.trim()||null,
        gradient_from:iG1.value||'#7c4dff',
        gradient_to:iG2.value||'#ff2e93',
        playlist_url:iPlaylist.value.trim()||null,
        features:newFeatures,
        reference_config:newRefCfg
      };

      if(isAdmin()){
        payload.is_paid=(sPaid.value==='1');
        payload.price=payload.is_paid?Math.max(0,Number(iPrice.value)||0):0;
        payload.instructor_id=sInst.value?sInst.value:null;
      }

      saveBtn.disabled=true;
      var req=isNew
        ? sb.from('courses').insert(Object.assign({slug:slugVal},payload)).select('id,slug').single()
        : sb.from('courses').update(payload).eq('id',c.id).select('id,slug').single();

      req.then(function(res){
        saveBtn.disabled=false;
        if(res.error){setMsg(L('خطأ بالحفظ: ','Save error: ')+res.error.message,true);return}
        var savedSlug=(res.data&&res.data.slug)||slugVal;
        setMsg(isNew?L('تم إنشاء المساق بنجاح! يمكنك الآن إضافة وحداته ودروسه.','Course created! You can now add modules & lessons.'):L('تم حفظ إعدادات المساق بنجاح.','Course settings saved.'),false);
        S.editingCourse=null;
        if(isNew&&res.data&&res.data.id)S.contentCourseId=res.data.id;
        syncAfterCourseChange(savedSlug).then(function(){renderCurrent()});
      }).catch(function(e){
        saveBtn.disabled=false;
        setMsg(String(e&&e.message||e),true);
      });
    });
    acts.appendChild(saveBtn);

    if(!isNew&&isAdmin()){
      var delBtn=el('button','ebtn no',L('حذف المساق','Delete course'));delBtn.type='button';
      delBtn.addEventListener('click',function(){
        if(!needConfirm('del_course_'+c.id,delBtn,L('حذف المساق','Delete course')))return;
        delBtn.disabled=true;
        sb.from('courses').delete().eq('id',c.id).then(function(res){
          if(res.error){delBtn.disabled=false;setMsg(L('تعذر الحذف: ','Delete failed: ')+res.error.message,true);return}
          setMsg(L('تم حذف المساق نهائياً.','Course deleted.'),false);
          S.editingCourse=null;
          if(String(S.contentCourseId)===String(c.id))S.contentCourseId=null;
          syncAfterCourseChange(c.slug).then(function(){loadData(true)});
        });
      });
      acts.appendChild(delBtn);
    }
    box.appendChild(acts);
    return box;
  }

  /* =====================================================================
     TAB 2: CONTENT BUILDER (Modules + Videos/Embeds/Articles + Batch Import)
     ===================================================================== */
  function renderContentTab(parent){
    var mc=manageableCourses();
    if(!mc.length){
      parent.appendChild(el('div','empty',L('لا توجد مساقات متاحة للتحرير بعد.','No courses available to edit yet.')));
      return;
    }
    if(!S.contentCourseId||!findCourseById(S.contentCourseId)){
      S.contentCourseId=mc[0].id;
    }
    var curCourse=findCourseById(S.contentCourseId)||mc[0];

    // Top Course Selector & Actions Bar
    var bar=el('div','qenr');
    var row=el('div','cbar');
    var cSel=makeSelect(mc.map(function(c){
      var stTag=(c.status==='coming_soon')?' · '+L('قريباً','Soon'):(c.status==='draft')?' · '+L('مسودة','Draft'):'';
      return [c.id,(c.title||c.slug)+' ('+c.slug+')'+stTag];
    }),curCourse.id);
    cSel.addEventListener('change',function(){
      S.contentCourseId=cSel.value;
      S.editingModule=null;S.editingLesson=null;S.batchOpen=false;
      loadCourseContent(S.contentCourseId).then(function(){renderCurrent()});
    });
    row.appendChild(field(L('اختر المساق لتحرير محتواه','Select course to edit content'),cSel));

    var cActs=el('div','lacts');
    var bAddMod=el('button','btn p',S.editingModule==='__new__'?L('إغلاق','Close'):L('+ وحدة / لاب جديد','+ New module'));
    bAddMod.type='button';bAddMod.style.cssText='padding:10px 18px;font-size:14px';
    bAddMod.addEventListener('click',function(){
      S.editingModule=(S.editingModule==='__new__')?null:'__new__';
      S.batchOpen=false;renderCurrent();
    });
    cActs.appendChild(bAddMod);

    var bBatch=el('button','ebtn ok',S.batchOpen?L('إغلاق الاستيراد','Close batch'):L('+ استيراد يوتيوب دفعة واحدة','+ Batch YouTube import'));
    bBatch.type='button';
    bBatch.addEventListener('click',function(){
      S.batchOpen=!S.batchOpen;S.editingModule=null;renderCurrent();
    });
    cActs.appendChild(bBatch);

    var bOpen=el('a','ebtn',L('معاينة المساق ↗','Preview ↗'));
    bOpen.href=coursePreviewHref(curCourse);bOpen.style.textDecoration='none';
    cActs.appendChild(bOpen);
    row.appendChild(cActs);
    bar.appendChild(row);

    // Quick summary line
    var vCnt=S.contentLessons.filter(function(l){return (l.content_type||'video')==='video'}).length;
    var aCnt=S.contentLessons.length-vCnt;
    var smLine=el('div','lacts');
    smLine.appendChild(el('span','st free',S.contentModules.length+' '+L('وحدات','modules')));
    smLine.appendChild(el('span','st act',vCnt+' '+L('فيديو','videos')));
    if(aCnt)smLine.appendChild(el('span','st pnd',aCnt+' '+L('مقال / ملاحظة','articles/notes')));
    bar.appendChild(smLine);
    parent.appendChild(bar);

    if(S.contentLoading){
      parent.appendChild(el('div','empty',L('جاري تحميل وحدات ودروس المساق...','Loading modules and lessons...')));
      return;
    }

    // Inline: Add New Module Form
    if(S.editingModule==='__new__'){
      parent.appendChild(buildModuleForm(curCourse,{
        title_ar:'',title_en:'',description_ar:'',description_en:'',
        order_index:S.contentModules.length+1,is_published:true
      },true));
    }

    // Inline: Batch YouTube Import Box
    if(S.batchOpen){
      parent.appendChild(buildBatchImportBox(curCourse));
    }

    // Render Modules & Their Lessons
    var usedLessonIds={};
    if(!S.contentModules.length&&!S.contentLessons.length){
      parent.appendChild(el('div','empty',L('هذا المساق فارغ حالياً. اضغط "+ وحدة / لاب جديد" أو "+ استيراد يوتيوب دفعة واحدة" للبدء فوراً.','This course has no content yet. Click "+ New module" or "+ Batch YouTube import" to get started.')));
      return;
    }

    var modStack=el('div','mstack');
    S.contentModules.forEach(function(mod,mi){
      var mCard=el('div','mcard');
      var mLessons=S.contentLessons.filter(function(l){return l.module_id===mod.id});
      mLessons.forEach(function(l){usedLessonIds[l.id]=true});

      var mTop=el('div','mhead');
      var mLeft=el('div','mtitle');
      mLeft.appendChild(el('span','qn',String(mi+1)));
      var mtTxt=el('div',null);
      mtTxt.appendChild(el('b',null,mod.title_ar||mod.title_en));
      if(mod.title_en&&mod.title_en!==mod.title_ar)mtTxt.appendChild(el('small',null,mod.title_en));
      mLeft.appendChild(mtTxt);
      if(mod.is_published===false)mLeft.appendChild(el('span','st rev',L('مخفي','Hidden')));
      mLeft.appendChild(el('span','bdg',mLessons.length+' '+L('دروس','lessons')));
      mTop.appendChild(mLeft);

      var mActs=el('div','eacts');
      var bUp=el('button','ebtn','↑');bUp.type='button';bUp.disabled=(mi===0);bUp.title=L('تحريك لأعلى','Move up');
      bUp.addEventListener('click',function(){swapOrder('course_modules',S.contentModules,mi,mi-1,curCourse)});
      var bDn=el('button','ebtn','↓');bDn.type='button';bDn.disabled=(mi===S.contentModules.length-1);bDn.title=L('تحريك لأسفل','Move down');
      bDn.addEventListener('click',function(){swapOrder('course_modules',S.contentModules,mi,mi+1,curCourse)});
      mActs.appendChild(bUp);mActs.appendChild(bDn);

      var bEd=el('button','ebtn',L('تعديل','Edit'));bEd.type='button';
      bEd.addEventListener('click',function(){
        S.editingModule=(S.editingModule===mod.id)?null:mod.id;
        renderCurrent();
      });
      mActs.appendChild(bEd);

      var bAddL=el('button','ebtn ok',L('+ درس / فيديو','+ Lesson / Video'));bAddL.type='button';
      bAddL.addEventListener('click',function(){
        var same=S.editingLesson&&S.editingLesson.mode==='new'&&S.editingLesson.moduleId===mod.id;
        S.editingLesson=same?null:{mode:'new',moduleId:mod.id};
        renderCurrent();
      });
      mActs.appendChild(bAddL);

      var bDel=el('button','ebtn no',L('حذف','Delete'));bDel.type='button';
      bDel.addEventListener('click',function(){
        if(!needConfirm('del_mod_'+mod.id,bDel,L('حذف','Delete')))return;
        bDel.disabled=true;
        sb.from('course_modules').delete().eq('id',mod.id).then(function(res){
          if(res.error){bDel.disabled=false;setMsg(res.error.message,true);return}
          setMsg(L('تم حذف الوحدة.','Module deleted.'),false);
          S.editingModule=null;
          reloadContentAndSync(curCourse);
        });
      });
      mActs.appendChild(bDel);
      mTop.appendChild(mActs);
      mCard.appendChild(mTop);

      // Edit Module inline form
      if(S.editingModule===mod.id){
        mCard.appendChild(buildModuleForm(curCourse,mod,false));
      }

      // Add Lesson inline form inside this module
      if(S.editingLesson&&S.editingLesson.mode==='new'&&S.editingLesson.moduleId===mod.id){
        mCard.appendChild(buildLessonForm(curCourse,{
          module_id:mod.id,
          title_ar:'',title_en:'',description_ar:'',description_en:'',
          content_type:'video',provider:'youtube',video_url:'',video_ref:'',
          body_ar:'',body_en:'',duration_minutes:'',
          order_index:mLessons.length+1,is_free_preview:false,is_published:true
        },true));
      }

      // Lessons list inside this module
      if(!mLessons.length){
        var emL=el('div','mempty',L('لا توجد دروس داخل هذه الوحدة بعد. اضغط "+ درس / فيديو".','No lessons in this module yet. Click "+ Lesson / Video".'));
        mCard.appendChild(emL);
      }else{
        var lList=el('div','llist');
        mLessons.forEach(function(ls,li){
          lList.appendChild(buildLessonRow(curCourse,ls,li,mLessons));
          if(S.editingLesson&&S.editingLesson.mode==='edit'&&String(S.editingLesson.id)===String(ls.id)){
            lList.appendChild(buildLessonForm(curCourse,ls,false));
          }
        });
        mCard.appendChild(lList);
      }
      modStack.appendChild(mCard);
    });

    // Ungrouped lessons (if any)
    var ungrouped=S.contentLessons.filter(function(l){return !usedLessonIds[l.id]});
    if(ungrouped.length){
      var uCard=el('div','mcard');
      var uTop=el('div','mhead');
      uTop.appendChild(el('b',null,L('دروس غير مرتبطة بوحدة ('+ungrouped.length+')','Ungrouped lessons ('+ungrouped.length+')')));
      uCard.appendChild(uTop);
      var uList=el('div','llist');
      ungrouped.forEach(function(ls,li){
        uList.appendChild(buildLessonRow(curCourse,ls,li,ungrouped));
        if(S.editingLesson&&S.editingLesson.mode==='edit'&&String(S.editingLesson.id)===String(ls.id)){
          uList.appendChild(buildLessonForm(curCourse,ls,false));
        }
      });
      uCard.appendChild(uList);
      modStack.appendChild(uCard);
    }

    parent.appendChild(modStack);
  }

  function buildLessonRow(curCourse,ls,li,siblings){
    var row=el('div','lrow');
    var info=el('div','linfo');
    var ct=ls.content_type||'video';
    var prov=ls.provider||'youtube';
    var icon=ct==='article'?'📄':ct==='note'?'✎':prov==='youtube'?'▶':'🎬';
    info.appendChild(el('span','lic',icon));
    var tx=el('div',null);
    var head=el('div','lhead2');
    head.appendChild(el('b',null,(ls.order_index!=null?ls.order_index:(li+1))+'. '+(ls.title_ar||ls.title||ls.title_en||'—')));
    head.appendChild(el('span','bdg',ct==='video'?prov.toUpperCase():ct.toUpperCase()));
    if(ls.is_free_preview)head.appendChild(el('span','st act',L('معاينة مجانية','Free preview')));
    if(ls.is_published===false)head.appendChild(el('span','st rev',L('مخفي','Hidden')));
    tx.appendChild(head);
    if(ls.title_en&&ls.title_en!==ls.title_ar)tx.appendChild(el('small',null,ls.title_en));
    if(ct==='video'&&(ls.video_ref||ls.video_url)){
      var vr=el('small','aslg',ls.video_ref||ls.video_url);tx.appendChild(vr);
    }
    info.appendChild(tx);
    row.appendChild(info);

    var acts=el('div','eacts');
    var bUp=el('button','ebtn','↑');bUp.type='button';bUp.disabled=(li===0);
    bUp.addEventListener('click',function(){swapOrder('lessons',siblings,li,li-1,curCourse)});
    var bDn=el('button','ebtn','↓');bDn.type='button';bDn.disabled=(li===siblings.length-1);
    bDn.addEventListener('click',function(){swapOrder('lessons',siblings,li,li+1,curCourse)});
    acts.appendChild(bUp);acts.appendChild(bDn);

    var bEd=el('button','ebtn',L('تعديل','Edit'));bEd.type='button';
    bEd.addEventListener('click',function(){
      var same=S.editingLesson&&S.editingLesson.mode==='edit'&&String(S.editingLesson.id)===String(ls.id);
      S.editingLesson=same?null:{mode:'edit',id:ls.id};
      renderCurrent();
    });
    acts.appendChild(bEd);

    var bDel=el('button','ebtn no',L('حذف','Delete'));bDel.type='button';
    bDel.addEventListener('click',function(){
      if(!needConfirm('del_ls_'+ls.id,bDel,L('حذف','Delete')))return;
      bDel.disabled=true;
      sb.from('lessons').delete().eq('id',ls.id).then(function(res){
        if(res.error){bDel.disabled=false;setMsg(res.error.message,true);return}
        setMsg(L('تم حذف الدرس.','Lesson deleted.'),false);
        S.editingLesson=null;
        reloadContentAndSync(curCourse);
      });
    });
    acts.appendChild(bDel);
    row.appendChild(acts);
    return row;
  }

  function buildModuleForm(curCourse,mod,isNew){
    var box=el('div','subbox edsub');
    box.appendChild(el('h5',null,isNew?L('إضافة وحدة / لاب جديد','Add new module / lab'):L('تعديل الوحدة','Edit module')));
    var g=el('div','fgrid');
    var iAr=makeInput(mod.title_ar,L('مثلاً: اللاب 5: المصفوفات أو الوحدة 1: النهايات','e.g. Chapter 1: Limits'));
    var iEn=makeInput(mod.title_en,'Chapter 1: Limits','text',true);
    var iDAr=makeArea(mod.description_ar,L('ملاحظة أو مقدمة قصيرة عن الوحدة (اختياري)','Optional Arabic intro'),2);
    var iDEn=makeArea(mod.description_en,'Optional English intro',2,true);
    var iOrd=makeInput(mod.order_index!=null?mod.order_index:1,'1','number',true);
    var cPub=makeCheck(L('منشور وظاهر للطلاب','Published & visible'),mod.is_published!==false);

    g.appendChild(field(L('عنوان الوحدة (عربي) *','Module title (AR) *'),iAr));
    g.appendChild(field(L('عنوان الوحدة (إنجليزي)','Module title (EN)'),iEn));
    g.appendChild(field(L('وصف / مقدمة (عربي)','Description (AR)'),iDAr));
    g.appendChild(field(L('وصف / مقدمة (إنجليزي)','Description (EN)'),iDEn));
    g.appendChild(field(L('الترتيب','Order'),iOrd));
    g.appendChild(field(L('الحالة','Visibility'),cPub.wrap));
    box.appendChild(g);

    var acts=el('div','lacts');acts.style.marginTop='10px';
    var sv=el('button','btn p',isNew?L('إضافة الوحدة','Add module'):L('حفظ الوحدة','Save module'));sv.type='button';sv.style.cssText='padding:9px 20px;font-size:14px';
    sv.addEventListener('click',function(){
      var ta=iAr.value.trim();
      if(!ta){setMsg(L('اكتب عنوان الوحدة بالعربي أولاً.','Enter the module Arabic title first.'),true);return}
      var payload={
        course_id:curCourse.id,
        title_ar:ta,
        title_en:iEn.value.trim()||ta,
        description_ar:iDAr.value.trim()||null,
        description_en:iDEn.value.trim()||null,
        order_index:Number(iOrd.value)||1,
        is_published:!!cPub.input.checked
      };
      sv.disabled=true;
      var req=isNew?sb.from('course_modules').insert(payload):sb.from('course_modules').update(payload).eq('id',mod.id);
      req.then(function(res){
        sv.disabled=false;
        if(res.error){setMsg(res.error.message,true);return}
        setMsg(isNew?L('تمت إضافة الوحدة بنجاح.','Module added.'):L('تم تحديث الوحدة بنجاح.','Module updated.'),false);
        S.editingModule=null;
        reloadContentAndSync(curCourse);
      });
    });
    var cn=el('button','ebtn',L('إلغاء','Cancel'));cn.type='button';
    cn.addEventListener('click',function(){S.editingModule=null;renderCurrent()});
    acts.appendChild(sv);acts.appendChild(cn);
    box.appendChild(acts);
    return box;
  }

  function buildLessonForm(curCourse,ls,isNew){
    var box=el('div','subbox edsub');
    box.appendChild(el('h5',null,isNew?L('إضافة درس / فيديو جديد','Add new lesson / video'):L('تعديل الدرس','Edit lesson')));

    var g=el('div','fgrid');
    var sType=makeSelect([
      ['video',L('فيديو (YouTube / مشغل محمي / Embed)','Video (YouTube / Protected / Embed)')],
      ['article',L('شرح نصي / مقال','Written article / lesson')],
      ['note',L('ملاحظة / ملخص سريع','Quick note / summary')]
    ],ls.content_type||'video');

    var modOpts=[['',L('— بدون وحدة —','— Ungrouped —')]];
    S.contentModules.forEach(function(m,i){modOpts.push([m.id,(i+1)+'. '+(m.title_ar||m.title_en)])});
    var sMod=makeSelect(modOpts,ls.module_id||'');

    var iAr=makeInput(ls.title_ar||ls.title,L('مثلاً: الدرس 1 — مقدمة في النهايات','e.g. Lesson 1 — Intro'));
    var iEn=makeInput(ls.title_en,'Lesson 1 — Intro','text',true);
    var iDAr=makeInput(ls.description_ar,L('وصف سطر واحد تحت العنوان (اختياري)','Optional one-line Arabic subtitle'));
    var iDEn=makeInput(ls.description_en,'Optional English subtitle','text',true);
    var iOrd=makeInput(ls.order_index!=null?ls.order_index:1,'1','number',true);

    // Video-specific inputs
    var sProv=makeSelect([
      ['youtube','YouTube'],
      ['bunny','Bunny Stream (Embed)'],
      ['vdocipher','VdoCipher (Embed)'],
      ['embed',L('رابط Embed عام','Generic Embed iframe')],
      ['link',L('رابط فيديو خارجي','External video link')]
    ],ls.provider||'youtube');
    var iUrl=makeInput(ls.video_url||(ls.video_ref&&ls.provider==='youtube'?'https://youtu.be/'+ls.video_ref:''),'https://youtu.be/... or Embed URL','url',true);
    var ytHint=el('small','aslg','');
    var iRef=makeInput(ls.video_ref,'','text',true);
    var iDur=makeInput(ls.duration_minutes!=null?ls.duration_minutes:'','15','number',true);

    function syncYtDetect(){
      if(sProv.value==='youtube'){
        var id=extractYt(iUrl.value);
        if(id){ytHint.textContent='✓ YouTube ID: '+id;iRef.value=id}
        else ytHint.textContent=iUrl.value.trim()?L('⚠ الصق رابط يوتيوب صحيح أو ID من 11 حرف','⚠ Paste a valid YouTube link or 11-char ID'):'';
      }else{
        ytHint.textContent=L('الصق رابط الـ Embed المباشر من مشغل الفيديو','Paste the direct Embed URL from your video host');
      }
    }
    iUrl.addEventListener('input',syncYtDetect);
    sProv.addEventListener('change',syncYtDetect);
    syncYtDetect();

    // Article/Note body inputs
    var iBodyAr=makeArea(ls.body_ar,L('اكتب نص الشرح أو الملاحظة بالعربية...','Write the Arabic lesson/note text...'),5);
    var iBodyEn=makeArea(ls.body_en,'Write the English lesson/note text...',5,true);

    var cFree=makeCheck(L('معاينة مجانية (مفتوح حتى لو المساق مدفوع)','Free preview (open even in paid courses)'),!!ls.is_free_preview);
    var cPub=makeCheck(L('منشور وظاهر للطلاب','Published & visible'),ls.is_published!==false);

    g.appendChild(field(L('نوع المحتوى','Content type'),sType));
    g.appendChild(field(L('الوحدة التابع لها','Parent module'),sMod));
    g.appendChild(field(L('العنوان (عربي) *','Title (AR) *'),iAr));
    g.appendChild(field(L('العنوان (إنجليزي)','Title (EN)'),iEn));
    g.appendChild(field(L('سطر توضيحي (عربي)','Subtitle (AR)'),iDAr));
    g.appendChild(field(L('سطر توضيحي (إنجليزي)','Subtitle (EN)'),iDEn));

    var fProv=field(L('مشغل الفيديو','Video provider'),sProv);
    var urlWrap=el('div',null);urlWrap.appendChild(iUrl);urlWrap.appendChild(ytHint);
    var fUrl=field(L('رابط الفيديو أو الـ ID','Video URL or ID'),urlWrap);
    var fRef=field(L('معرّف التتبع (Video Ref)','Progress Ref ID'),iRef);
    var fDur=field(L('المدة بالدقائق (اختياري)','Duration in min (optional)'),iDur);
    var fBAr=field(L('المحتوى النصي (عربي)','Text body (AR)'),iBodyAr,true);
    var fBEn=field(L('المحتوى النصي (إنجليزي)','Text body (EN)'),iBodyEn,true);

    [fProv,fUrl,fRef,fDur,fBAr,fBEn].forEach(function(n){g.appendChild(n)});
    g.appendChild(field(L('الترتيب','Order'),iOrd));
    var chkW=el('div','lacts');chkW.appendChild(cFree.wrap);chkW.appendChild(cPub.wrap);
    g.appendChild(field(L('خيارات العرض','Options'),chkW));
    box.appendChild(g);

    function toggleTypeFields(){
      var isVid=(sType.value==='video');
      fProv.hidden=fUrl.hidden=fRef.hidden=fDur.hidden=!isVid;
      fBAr.hidden=fBEn.hidden=isVid;
    }
    sType.addEventListener('change',toggleTypeFields);
    toggleTypeFields();

    var acts=el('div','lacts');acts.style.marginTop='10px';
    var sv=el('button','btn p',isNew?L('حفظ وإضافة الدرس','Add lesson'):L('حفظ التعديلات','Save lesson'));sv.type='button';sv.style.cssText='padding:9px 20px;font-size:14px';
    sv.addEventListener('click',function(){
      var ta=iAr.value.trim(),te=iEn.value.trim();
      if(!ta&&!te){setMsg(L('يرجى كتابة عنوان الدرس.','Please enter a lesson title.'),true);return}
      var ct=sType.value||'video';
      var prov=sProv.value||'youtube';
      var rawUrl=iUrl.value.trim();
      var vRef=iRef.value.trim();
      var finalUrl=rawUrl||null;
      if(ct==='video'&&prov==='youtube'){
        var ytId=extractYt(rawUrl||vRef);
        if(!ytId){setMsg(L('يرجى إدخال رابط يوتيوب صحيح أو معرف الفيديو (11 حرف).','Please enter a valid YouTube URL or 11-char ID.'),true);return}
        vRef=ytId;
        finalUrl='https://youtu.be/'+ytId;
      }else if(ct==='video'){
        if(!finalUrl){setMsg(L('يرجى إدخال رابط الفيديو / Embed.','Please enter the video / embed URL.'),true);return}
      }

      var payload={
        course_id:curCourse.id,
        module_id:sMod.value||null,
        title:ta||te,
        title_ar:ta||te,
        title_en:te||ta,
        description_ar:iDAr.value.trim()||null,
        description_en:iDEn.value.trim()||null,
        content_type:ct,
        provider:ct==='video'?prov:'youtube',
        video_ref:ct==='video'?(vRef||null):null,
        video_url:ct==='video'?finalUrl:null,
        body_ar:ct==='video'?null:(iBodyAr.value.trim()||null),
        body_en:ct==='video'?null:(iBodyEn.value.trim()||null),
        duration_minutes:iDur.value?Math.max(0,Number(iDur.value)||0):null,
        order_index:Number(iOrd.value)||1,
        is_free_preview:!!cFree.input.checked,
        is_published:!!cPub.input.checked
      };

      sv.disabled=true;
      var req=isNew?sb.from('lessons').insert(payload):sb.from('lessons').update(payload).eq('id',ls.id);
      req.then(function(res){
        sv.disabled=false;
        if(res.error){setMsg(res.error.message,true);return}
        setMsg(isNew?L('تمت إضافة الدرس بنجاح.','Lesson added.'):L('تم تحديث الدرس بنجاح.','Lesson updated.'),false);
        S.editingLesson=null;
        reloadContentAndSync(curCourse);
      });
    });
    var cn=el('button','ebtn',L('إلغاء','Cancel'));cn.type='button';
    cn.addEventListener('click',function(){S.editingLesson=null;renderCurrent()});
    acts.appendChild(sv);acts.appendChild(cn);
    box.appendChild(acts);
    return box;
  }

  function buildBatchImportBox(curCourse){
    var box=el('div','qenr edbox');
    box.appendChild(el('h4',null,L('استيراد قائمة فيديوهات يوتيوب دفعة واحدة','Batch import YouTube videos')));
    box.appendChild(el('p','qa',L(
      'الصق رابط يوتيوب (أو الـ ID) في كل سطر. يمكنك اختيارياً كتابة العنوان بعد علامة | مثل: https://youtu.be/xxxx | الدرس 1 | Lesson 1',
      'Paste one YouTube link (or ID) per line. Optionally add titles after | e.g. https://youtu.be/xxxx | الدرس 1 | Lesson 1'
    )));

    var g=el('div','fgrid');
    var modOpts=S.contentModules.length
      ? S.contentModules.map(function(m,i){return [m.id,(i+1)+'. '+(m.title_ar||m.title_en)]})
      : [['__auto__',L('سيتم إنشاء وحدة "دروس المساق" تلقائياً','Will auto-create "Course lessons" module')]];
    var sMod=makeSelect(modOpts,modOpts[0][0]);
    var iPrefAr=makeInput('الدرس ','الدرس ');
    var iPrefEn=makeInput('Lesson ','Lesson ','text',true);
    var iStart=makeInput(String(S.contentLessons.length+1),'1','number',true);
    var tLines=makeArea('','https://youtu.be/...\nhttps://youtu.be/... | عنوان الدرس',6,true);
    var cFree=makeCheck(L('تفعيل المعاينة المجانية للكل','Free preview for all'),!curCourse.is_paid);

    g.appendChild(field(L('الوحدة المستهدفة','Target module'),sMod));
    g.appendChild(field(L('رقم البداية للترتيب','Starting order #'),iStart));
    g.appendChild(field(L('بادئة الاسم العربي (إذا لم تكتب عنواناً)','Default Arabic prefix'),iPrefAr));
    g.appendChild(field(L('بادئة الاسم الإنجليزي','Default English prefix'),iPrefEn));
    g.appendChild(field(L('روابط يوتيوب (سطر لكل فيديو)','YouTube links (one per line)'),tLines,true));
    g.appendChild(field(L('خيارات','Options'),cFree.wrap,true));
    box.appendChild(g);

    var cntLine=el('p','amsg','');
    function parseLines(){
      var raw=tLines.value.split(/\r?\n/).map(function(x){return x.trim()}).filter(Boolean);
      var startN=Math.max(1,Number(iStart.value)||1);
      var out=[];
      raw.forEach(function(line){
        var parts=line.split('|').map(function(x){return x.trim()});
        var id=extractYt(parts[0]);
        if(!id)return;
        var num=startN+out.length;
        var ta=parts[1]||(iPrefAr.value+num);
        var te=parts[2]||(parts[1]||(iPrefEn.value+num));
        out.push({id:id,ta:ta,te:te,ord:num});
      });
      return out;
    }
    tLines.addEventListener('input',function(){
      var p=parseLines();
      cntLine.textContent=p.length?L('تم التعرف على '+p.length+' فيديو جاهز للاستيراد.','Detected '+p.length+' valid videos ready to import.'):'';
    });
    box.appendChild(cntLine);

    var acts=el('div','lacts');
    var goBtn=el('button','btn p',L('استيراد الفيديوهات الآن','Import videos now'));goBtn.type='button';
    goBtn.addEventListener('click',function(){
      var items=parseLines();
      if(!items.length){setMsg(L('لم يتم العثور على روابط يوتيوب صحيحة.','No valid YouTube links found.'),true);return}
      goBtn.disabled=true;goBtn.textContent=L('جاري الاستيراد...','Importing...');

      var pMod=(sMod.value==='__auto__')
        ? sb.from('course_modules').insert({course_id:curCourse.id,title_ar:'دروس المساق',title_en:'Course lessons',order_index:1,is_published:true}).select('id').single().then(function(r){
            if(r.error)throw new Error(r.error.message);return r.data.id;
          })
        : Promise.resolve(sMod.value);

      pMod.then(function(modId){
        var rows=items.map(function(it){
          return {
            course_id:curCourse.id,
            module_id:modId,
            title:it.ta,
            title_ar:it.ta,
            title_en:it.te,
            description_ar:null,
            description_en:null,
            content_type:'video',
            provider:'youtube',
            video_ref:it.id,
            video_url:'https://youtu.be/'+it.id,
            body_ar:null,
            body_en:null,
            duration_minutes:null,
            order_index:it.ord,
            is_free_preview:!!cFree.input.checked,
            is_published:true
          };
        });
        return sb.from('lessons').insert(rows).then(function(r){
          if(r.error)throw new Error(r.error.message);
        });
      }).then(function(){
        setMsg(L('تم استيراد '+items.length+' فيديو بنجاح!','Imported '+items.length+' videos successfully!'),false);
        S.batchOpen=false;
        reloadContentAndSync(curCourse);
      }).catch(function(e){
        goBtn.disabled=false;goBtn.textContent=L('استيراد الفيديوهات الآن','Import videos now');
        setMsg(String(e&&e.message||e),true);
      });
    });
    var cn=el('button','ebtn',L('إلغاء','Cancel'));cn.type='button';
    cn.addEventListener('click',function(){S.batchOpen=false;renderCurrent()});
    acts.appendChild(goBtn);acts.appendChild(cn);
    box.appendChild(acts);
    return box;
  }

  function swapOrder(table,arr,i,j,curCourse){
    if(i<0||j<0||i>=arr.length||j>=arr.length)return;
    var a=arr[i],b=arr[j];
    var oa=(a.order_index!=null)?Number(a.order_index):(i+1);
    var ob=(b.order_index!=null)?Number(b.order_index):(j+1);
    if(oa===ob){oa=i+1;ob=j+1}
    Promise.all([
      sb.from(table).update({order_index:ob}).eq('id',a.id),
      sb.from(table).update({order_index:oa}).eq('id',b.id)
    ]).then(function(res){
      if(res[0].error||res[1].error){setMsg((res[0].error||res[1].error).message,true);return}
      reloadContentAndSync(curCourse);
    });
  }

  function reloadContentAndSync(curCourse){
    return loadCourseContent(curCourse.id).then(function(){
      return syncAfterCourseChange(curCourse.slug);
    }).then(function(){renderCurrent()});
  }

  /* =====================================================================
     TAB 3: SITE TEXTS EDITOR (Admin only)
     ===================================================================== */
  function renderSiteTab(parent){
    var box=el('div','qenr');
    var top=el('div','actop');
    var tl=el('div',null);
    tl.appendChild(el('h4',null,L('تعديل نصوص الصفحة الرئيسية والمنصة','Edit Homepage & Platform Texts')));
    tl.appendChild(el('p','qa',L('أي نص تعدّله هنا بيتحدّث فوراً على الصفحة الرئيسية بالعربية والإنجليزية بدون تعديل الكود.','Any text updated here reflects live on the homepage in Arabic and English without editing code.')));
    top.appendChild(tl);
    box.appendChild(top);

    if(!S.siteRows.length){
      box.appendChild(el('div','empty',L('لا توجد نصوص في جدول site_content. نفّذ الترحيل من تبويب "محرك المحتوى والترحيل" أولاً.','No rows in site_content yet. Run migration from CMS & Migration tab first.')));
      parent.appendChild(box);
      return;
    }

    var inputs=[];
    var list=el('div','mstack');
    S.siteRows.forEach(function(r){
      var row=el('div','subbox');
      var h=el('div','actop');
      h.appendChild(el('b',null,r.label_ar||r.key));
      h.appendChild(el('span','aslg',r.key));
      row.appendChild(h);

      var g=el('div','fgrid');g.style.marginTop='10px';
      var isLong=(String(r.ar||'').length>60||String(r.en||'').length>60);
      var iAr=isLong?makeArea(r.ar,'',2):makeInput(r.ar,'');
      var iEn=isLong?makeArea(r.en,'',2,true):makeInput(r.en,'','text',true);
      g.appendChild(field(L('النص بالعربية','Arabic text'),iAr));
      g.appendChild(field(L('النص بالإنجليزية','English text'),iEn));
      row.appendChild(g);

      var sv=el('button','ebtn ok',L('حفظ هذا النص','Save this text'));sv.type='button';sv.style.marginTop='10px';
      sv.addEventListener('click',function(){
        sv.disabled=true;
        sb.from('site_content').update({ar:iAr.value.trim(),en:iEn.value.trim(),updated_at:new Date().toISOString()}).eq('key',r.key).then(function(res){
          sv.disabled=false;
          if(res.error){setMsg(res.error.message,true);return}
          r.ar=iAr.value.trim();r.en=iEn.value.trim();
          setMsg(L('تم تحديث النص بنجاح!','Text updated!'),false);
          if(window.OmegaCMS&&OmegaCMS.loadSiteContent)OmegaCMS.loadSiteContent();
        });
      });
      row.appendChild(sv);
      inputs.push({row:r,iAr:iAr,iEn:iEn});
      list.appendChild(row);
    });

    var saveAll=el('button','btn p',L('حفظ جميع النصوص دفعة واحدة','Save all texts at once'));saveAll.type='button';saveAll.style.cssText='padding:10px 22px;font-size:14px';
    saveAll.addEventListener('click',function(){
      saveAll.disabled=true;
      var payload=inputs.map(function(x){
        return {
          key:x.row.key,
          section:x.row.section||'general',
          label_ar:x.row.label_ar||x.row.key,
          ar:x.iAr.value.trim(),
          en:x.iEn.value.trim(),
          updated_at:new Date().toISOString()
        };
      });
      sb.from('site_content').upsert(payload,{onConflict:'key'}).then(function(res){
        saveAll.disabled=false;
        if(res.error){setMsg(res.error.message,true);return}
        inputs.forEach(function(x){x.row.ar=x.iAr.value.trim();x.row.en=x.iEn.value.trim()});
        setMsg(L('تم حفظ جميع نصوص المنصة بنجاح!','All platform texts saved!'),false);
        if(window.OmegaCMS&&OmegaCMS.loadSiteContent)OmegaCMS.loadSiteContent();
      });
    });
    top.appendChild(saveAll);
    box.appendChild(list);
    parent.appendChild(box);
  }

  /* =====================================================================
     TAB 4: ENROLLMENTS & USER ROLES (Admin only)
     ===================================================================== */
  function renderEnrollmentsTab(parent){
    var courses=allCourses();
    var profById={},courseById={};
    S.profiles.forEach(function(p){profById[p.id]=p});
    courses.forEach(function(c){courseById[c.id]=c});

    // Quick Direct Activation
    var qbox=el('div','qenr');
    qbox.appendChild(el('h4',null,L('تفعيل اشتراك طالب مباشرة','Activate student enrollment directly')));
    var qg=el('div','qgrid');

    var qSearch=makeInput(S.enrollSearch,L('اكتب جزءاً من البريد أو الاسم...','Type email or name...'),'search');
    qg.appendChild(field(L('ابحث بالبريد أو الاسم','Filter by email or name'),qSearch));

    var pSel=el('select','asel');
    function fillStudents(q){
      pSel.textContent='';
      var needle=String(q||'').trim().toLowerCase();
      var list=S.profiles.filter(function(p){
        if(!needle)return true;
        return String(p.email||'').toLowerCase().indexOf(needle)>=0||String(p.full_name||'').toLowerCase().indexOf(needle)>=0;
      });
      if(!list.length){var no=el('option',null,L('لا يوجد مستخدمون مطابقون','No matching users'));no.value='';pSel.appendChild(no);return}
      list.forEach(function(p){
        var op=el('option',null,(p.full_name||'—')+' · '+(p.email||''));op.value=p.id;pSel.appendChild(op);
      });
    }
    fillStudents(S.enrollSearch);
    qSearch.addEventListener('input',function(){S.enrollSearch=qSearch.value;fillStudents(S.enrollSearch)});
    qg.appendChild(field(L('اختر الطالب','Select student'),pSel));

    var cSel=makeSelect(courses.map(function(c){
      return [c.id,(c.title||c.slug)+(c.is_paid?' ('+L('مدفوع','Paid')+')':' ('+L('مجاني','Free')+')')];
    }),courses[0]?courses[0].id:'');
    qg.appendChild(field(L('اختر المساق','Select course'),cSel));

    var qBtn=el('button','btn p',L('تفعيل فوري','Activate'));qBtn.type='button';qBtn.style.cssText='padding:11px 20px;font-size:14px';
    qBtn.addEventListener('click',function(){
      if(!pSel.value||!cSel.value){setMsg(L('اختر الطالب والمساق أولاً.','Select both student and course.'),true);return}
      qBtn.disabled=true;
      sb.from('enrollments').upsert({user_id:pSel.value,course_id:cSel.value,status:'active'},{onConflict:'user_id,course_id'}).then(function(res){
        qBtn.disabled=false;
        if(res.error){setMsg(res.error.message,true);return}
        setMsg(L('تم تفعيل اشتراك الطالب بنجاح.','Student enrollment activated.'),false);
        loadData(true);
      });
    });
    qg.appendChild(qBtn);
    qbox.appendChild(qg);
    parent.appendChild(qbox);

    // Filter chips
    var cntAct=0,cntPnd=0,cntRev=0;
    S.enrollments.forEach(function(e){if(e.status==='active')cntAct++;else if(e.status==='pending')cntPnd++;else if(e.status==='revoked')cntRev++});
    var fc=el('div','fchips');
    [
      ['all',L('الكل','All')+' ('+S.enrollments.length+')'],
      ['pending',L('بانتظار التفعيل','Pending')+' ('+cntPnd+')'],
      ['active',L('مفعّل','Active')+' ('+cntAct+')'],
      ['revoked',L('ملغي','Revoked')+' ('+cntRev+')']
    ].forEach(function(f){
      var b=el('button','mk'+(S.enrollFilter===f[0]?' on':''),f[1]);b.type='button';
      b.addEventListener('click',function(){S.enrollFilter=f[0];renderCurrent()});
      fc.appendChild(b);
    });
    parent.appendChild(fc);

    var filtered=S.enrollments.filter(function(e){return S.enrollFilter==='all'||e.status===S.enrollFilter});
    if(!filtered.length){
      parent.appendChild(el('div','empty',L('لا توجد اشتراكات ضمن هذا التصنيف.','No enrollments in this filter.')));
    }else{
      var list=el('div','elist');
      filtered.forEach(function(e){
        var p=profById[e.user_id]||{full_name:L('مستخدم','User'),email:e.user_id};
        var c=courseById[e.course_id]||{title:e.course_id};
        var row=el('div','erow');
        var info=el('div','einfo');
        info.appendChild(el('b',null,p.full_name||p.email));
        info.appendChild(el('small',null,p.email||''));
        info.appendChild(el('span','ecrs',c.title||c.slug||''));
        row.appendChild(info);

        var acts=el('div','eacts');
        var stCls=e.status==='active'?'act':e.status==='pending'?'pnd':'rev';
        var stLbl=e.status==='active'?L('مفعّل','Active'):e.status==='pending'?L('قيد الانتظار','Pending'):L('ملغي','Revoked');
        acts.appendChild(el('span','st '+stCls,stLbl));

        function updStatus(st,btn){
          btn.disabled=true;
          sb.from('enrollments').update({status:st}).eq('id',e.id).then(function(res){
            btn.disabled=false;
            if(res.error){setMsg(res.error.message,true);return}
            setMsg(L('تم تحديث حالة الاشتراك.','Enrollment updated.'),false);
            loadData(true);
          });
        }
        if(e.status!=='active'){var b1=el('button','ebtn ok',L('تفعيل','Activate'));b1.type='button';b1.addEventListener('click',function(){updStatus('active',b1)});acts.appendChild(b1)}
        if(e.status!=='pending'){var b2=el('button','ebtn',L('تعليق','Set pending'));b2.type='button';b2.addEventListener('click',function(){updStatus('pending',b2)});acts.appendChild(b2)}
        if(e.status!=='revoked'){var b3=el('button','ebtn no',L('إلغاء','Revoke'));b3.type='button';b3.addEventListener('click',function(){updStatus('revoked',b3)});acts.appendChild(b3)}
        var b4=el('button','ebtn',L('حذف','Delete'));b4.type='button';
        b4.addEventListener('click',function(){
          if(!needConfirm('del_enr_'+e.id,b4,L('حذف','Delete')))return;
          b4.disabled=true;
          sb.from('enrollments').delete().eq('id',e.id).then(function(res){
            if(res.error){b4.disabled=false;setMsg(res.error.message,true);return}
            setMsg(L('تم حذف سجل الاشتراك.','Enrollment removed.'),false);
            loadData(true);
          });
        });
        acts.appendChild(b4);
        row.appendChild(acts);
        list.appendChild(row);
      });
      parent.appendChild(list);
    }

    // Users & Instructor Roles Section
    var uSec=el('div','qenr');uSec.style.marginTop='24px';
    var uTop=el('div','actop');
    var utl=el('div',null);
    utl.appendChild(el('h4',null,L('إدارة صلاحيات المستخدمين والمعلمين','Users & Instructor Roles')+' ('+S.profiles.length+')'));
    utl.appendChild(el('p','qa',L('ترقية حساب معلم (مثل عبد الرحمن أو علي) إلى instructor ليتحكم بمساقاته فقط.','Promote a teacher account to instructor so they can edit only their own courses.')));
    uTop.appendChild(utl);
    var uTog=el('button','ebtn',S.usersOpen?L('إخفاء القائمة','Hide list'):L('عرض المستخدمين','Show users'));uTog.type='button';
    uTog.addEventListener('click',function(){S.usersOpen=!S.usersOpen;renderCurrent()});
    uTop.appendChild(uTog);
    uSec.appendChild(uTop);

    if(S.usersOpen){
      var me=curUser();
      var uList=el('div','elist');
      S.profiles.forEach(function(p){
        var row=el('div','erow');
        var inf=el('div','einfo');
        inf.appendChild(el('b',null,p.full_name||p.email));
        inf.appendChild(el('small',null,p.email||''));
        row.appendChild(inf);

        var acts=el('div','eacts');
        var rSel=makeSelect([
          ['student',L('طالب (student)','Student')],
          ['instructor',L('معلم (instructor)','Instructor')],
          ['admin',L('أدمن (admin)','Admin')]
        ],p.role||'student');
        rSel.style.width='auto';
        var isSelf=me&&me.id===p.id;
        if(isSelf)rSel.disabled=true;
        acts.appendChild(rSel);

        var svR=el('button','ebtn ok',L('حفظ الصلاحية','Save role'));svR.type='button';
        if(isSelf)svR.disabled=true;
        svR.addEventListener('click',function(){
          svR.disabled=true;
          sb.from('profiles').update({role:rSel.value}).eq('id',p.id).then(function(res){
            svR.disabled=false;
            if(res.error){setMsg(res.error.message,true);return}
            var doneMsg=L('تم تحديث صلاحية المستخدم بنجاح.','User role updated.');
            if(rSel.value==='instructor'){
              // Ensure an instructor profile exists linked to this user_id
              var hasInst=S.instructors.some(function(i){return i.user_id===p.id});
              if(!hasInst){
                return sb.from('instructors').insert({
                  user_id:p.id,
                  name:p.full_name||p.email.split('@')[0],
                  specialty:'Mathematics',
                  bio:''
                }).then(function(){
                  setMsg(doneMsg+' '+L('وتم إنشاء ملف معلم مرتبط بحسابه.','Linked instructor profile created.'),false);
                  loadData(true);
                });
              }
            }
            setMsg(doneMsg,false);
            loadData(true);
          });
        });
        acts.appendChild(svR);
        row.appendChild(acts);
        uList.appendChild(row);
      });
      uSec.appendChild(uList);
    }
    parent.appendChild(uSec);
  }

  /* =====================================================================
     MAIN STUDIO RENDERER
     ===================================================================== */
  function render(sec){
    if(!sec)return;
    if(!isStaff()){sec.hidden=true;sec.textContent='';return}
    sec.hidden=false;sec.textContent='';

    var admin=isAdmin();
    if(!admin&&S.tab!=='courses'&&S.tab!=='content'&&S.tab!=='assessments')S.tab='courses';

    var hdr=el('div','admh');
    var hl=el('div',null);
    hl.appendChild(el('h3',null,admin?L('استوديو إدارة Omega','Omega Admin Studio'):L('استوديو المعلم','Instructor Studio')));
    hl.appendChild(el('p',null,admin
      ? L('إنشاء وتعديل المساقات، إدارة الوحدات والفيديوهات، تعديل نصوص الموقع، وتفعيل اشتراكات الطلاب.','Create & edit courses, manage modules & lessons, edit site texts, and manage student enrollments.')
      : L('إدارة مساقاتك وإضافة الوحدات والفيديوهات والدروس النصية مباشرة.','Manage your assigned courses, modules, videos and lessons.')
    ));
    hdr.appendChild(hl);
    var rbtn=el('button','btn',S.loading?L('جاري التحديث...','Refreshing...'):L('تحديث البيانات','Refresh'));
    rbtn.type='button';rbtn.disabled=S.loading;
    rbtn.addEventListener('click',function(){loadData(true)});
    hdr.appendChild(rbtn);
    sec.appendChild(hdr);

    // KPIs (Admin only)
    var mc=manageableCourses();
    if(admin){
      var cntAct=0,cntPnd=0;
      S.enrollments.forEach(function(e){if(e.status==='active')cntAct++;else if(e.status==='pending')cntPnd++});
      var stRow=el('div','stats a4');
      [
        [S.profiles.length,L('المستخدمون المسجلون','Registered users')],
        [mc.length,L('مساقات قاعدة البيانات','DB courses')],
        [cntAct,L('اشتراكات مفعّلة','Active enrollments')],
        [cntPnd,L('بانتظار التفعيل','Pending requests')]
      ].forEach(function(it){
        var s=el('div','stat');s.appendChild(el('b',null,String(it[0])));s.appendChild(el('span',null,it[1]));stRow.appendChild(s);
      });
      sec.appendChild(stRow);
    }

    // Tabs
    var tabDefs=[
      ['courses',(admin?L('استوديو المساقات','Courses Studio'):L('مساقاتي','My Courses'))+' ('+mc.length+')'],
      ['content',L('محرر الدروس والوحدات','Modules & Lessons')],
      ['assessments',L('الاختبارات وبنك الأسئلة','Quizzes & Exams')]
    ];
    if(admin){
      tabDefs.push(['site',L('نصوص الموقع','Site Texts')]);
      tabDefs.push(['enrollments',L('الاشتراكات والمستخدمون','Enrollments & Users')+' ('+S.enrollments.length+')']);
      tabDefs.push(['engine',L('محرك الترحيل','CMS & Migration')]);
    }
    var tabs=el('div','atabs');
    tabDefs.forEach(function(t){
      var b=el('button','mk'+(S.tab===t[0]?' on':''),t[1]);b.type='button';
      b.addEventListener('click',function(){
        S.tab=t[0];
        if(S.tab==='content'&&S.contentCourseId){
          loadCourseContent(S.contentCourseId).then(function(){renderCurrent()});
        }else renderCurrent();
      });
      tabs.appendChild(b);
    });
    sec.appendChild(tabs);

    var msg=el('p','amsg'+(S.msgErr?' err':''),S.msg);msg.id='admMsg';sec.appendChild(msg);

    var body=el('div',null);
    sec.appendChild(body);
    if(S.tab==='courses')renderCoursesTab(body);
    else if(S.tab==='content')renderContentTab(body);
    else if(S.tab==='assessments'){
      if(window.OmegaAssessments&&OmegaAssessments.render){
        OmegaAssessments.render(body,{
          courses:mc,
          courseId:S.contentCourseId,
          onCourseChange:function(cid){S.contentCourseId=cid},
          profiles:S.profiles,
          setMsg:setMsg,
          syncCourse:syncAfterCourseChange
        });
      }else{
        body.appendChild(el('div','empty',L('ملف omega-assessments.js غير محمّل.','omega-assessments.js is not loaded.')));
      }
    }
    else if(S.tab==='site'&&admin)renderSiteTab(body);
    else if(S.tab==='enrollments'&&admin)renderEnrollmentsTab(body);
    else if(S.tab==='engine'&&admin){
      if(window.OmegaCMS&&OmegaCMS.renderEngineTab)OmegaCMS.renderEngineTab(body);
      else body.appendChild(el('div','empty',L('ملف omega-cms.js غير محمّل.','omega-cms.js is not loaded.')));
    }
  }

  function reset(){
    S.loaded=false;S.loading=false;S.profiles=[];S.instructors=[];S.enrollments=[];S.siteRows=[];
    S.editingCourse=null;S.editingModule=null;S.editingLesson=null;S.batchOpen=false;S.msg='';
    if(window.OmegaAssessments&&OmegaAssessments.reset)OmegaAssessments.reset();
  }

  window.OmegaAdmin={
    isLoaded:function(){return S.loaded},
    isLoading:function(){return S.loading},
    load:loadData,
    render:render,
    reset:reset
  };
})();
