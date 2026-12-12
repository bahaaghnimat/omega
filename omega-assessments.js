(function(){
  var sb=(typeof omegaDB!=='undefined'&&omegaDB)?omegaDB:null;

  var S={
    courseId:null,
    loadedFor:null,
    loading:false,
    subTab:'assessments', // 'assessments' | 'bank' | 'attempts'
    modules:[],
    assessments:[],
    questions:[],
    attempts:[],
    attemptsLoaded:false,
    attemptsFilter:'all',
    // Assessment editor
    editingAss:null,      // null | '__new_quiz__' | '__new_exam__' | '__new_practice__' | assId
    // Question bank filters & editor
    qScope:'all',         // 'all' | 'practice' | 'quiz' | 'exam'
    qModFilter:'all',
    qTypeFilter:'all',
    qSearch:'',
    editingQ:null,        // null | '__new__' | qId
    jsonOpen:false,
    confirmKey:null,
    confirmTimer:null,
    host:null,
    ctx:null
  };

  var QTYPES={
    mcq:['اختيار من متعدد (MCQ)','Multiple choice (MCQ)'],
    out:['اشرح / اكتب الناتج','Output / explain'],
    err:['اكتشف الخطأ وصححه','Find & fix error'],
    code:['اكتب الكود','Write code'],
    essay:['سؤال مقالي / برهان / حل مسألة','Essay / proof / problem']
  };

  function en(){return document.documentElement.lang==='en'}
  function L(a,e){return en()?e:a}
  function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}
  function isAdmin(){return !!(window.OMEGA&&OMEGA.isAdmin&&OMEGA.isAdmin())}

  function setMsg(txt,isErr){
    if(S.ctx&&S.ctx.setMsg)S.ctx.setMsg(txt,isErr);
  }

  function slugify(s){
    return String(s||'').trim().toLowerCase()
      .replace(/[^a-z0-9\s_-]/g,'')
      .replace(/[\s_]+/g,'-')
      .replace(/-+/g,'-')
      .replace(/^-|-$/g,'');
  }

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
    opts.forEach(function(o){var op=el('option',null,o[1]);op.value=String(o[0]);s.appendChild(op)});
    if(val!=null)s.value=String(val);
    return s;
  }
  function makeCheck(labelTxt,checked){
    var lb=el('label','achk');
    var cb=document.createElement('input');cb.type='checkbox';cb.checked=!!checked;
    lb.appendChild(cb);lb.appendChild(el('span',null,labelTxt));
    return {wrap:lb,input:cb};
  }

  function needConfirm(key,btn,origLabel){
    if(S.confirmKey===key){
      S.confirmKey=null;clearTimeout(S.confirmTimer);return true;
    }
    S.confirmKey=key;
    btn.textContent=L('تأكيد الحذف؟','Confirm delete?');
    clearTimeout(S.confirmTimer);
    S.confirmTimer=setTimeout(function(){
      if(S.confirmKey===key){S.confirmKey=null;if(btn&&btn.isConnected)btn.textContent=origLabel}
    },3500);
    return false;
  }

  function findCourse(id){
    var list=(S.ctx&&S.ctx.courses)||[];
    for(var i=0;i<list.length;i++){if(String(list[i].id)===String(id))return list[i]}
    return list[0]||null;
  }

  function rerender(){
    if(S.host&&S.ctx)render(S.host,S.ctx);
  }

  function loadCourseAssessments(courseId,force){
    if(!sb||!courseId)return Promise.resolve();
    if(!force&&S.loadedFor===String(courseId)&&!S.loading)return Promise.resolve();
    S.loading=true;
    return Promise.all([
      sb.from('course_modules').select('id,title_ar,title_en,order_index').eq('course_id',courseId).order('order_index'),
      sb.from('assessments').select('*').eq('course_id',courseId).order('order_index').order('created_at'),
      sb.from('assessment_questions').select('*').eq('course_id',courseId).order('order_index').order('created_at')
    ]).then(function(res){
      S.modules=(res[0]&&!res[0].error&&res[0].data)?res[0].data:[];
      S.assessments=(res[1]&&!res[1].error&&res[1].data)?res[1].data:[];
      S.questions=(res[2]&&!res[2].error&&res[2].data)?res[2].data:[];
      if(res[1]&&res[1].error)setMsg(res[1].error.message,true);
      if(res[2]&&res[2].error)setMsg(res[2].error.message,true);
      S.loadedFor=String(courseId);
      S.loading=false;
    }).catch(function(e){
      S.loading=false;
      setMsg(String(e&&e.message||e),true);
    });
  }

  function loadAttempts(force){
    if(!sb||!isAdmin())return Promise.resolve();
    if(S.attemptsLoaded&&!force)return Promise.resolve();
    return sb.from('exam_attempts').select('*').order('created_at',{ascending:false}).limit(120).then(function(res){
      if(res.error){setMsg(res.error.message,true);return}
      S.attempts=res.data||[];
      S.attemptsLoaded=true;
    }).catch(function(e){setMsg(String(e&&e.message||e),true)});
  }

  function syncAndReload(curCourse){
    return loadCourseAssessments(curCourse.id,true).then(function(){
      if(S.ctx&&S.ctx.syncCourse)return S.ctx.syncCourse(curCourse.slug);
    }).then(function(){rerender()});
  }

  function enableCourseFeature(curCourse,featKey){
    if(!sb||!curCourse)return Promise.resolve();
    var ft=Object.assign({library:false,reference:false,quiz:false,exam:false},curCourse.features||{});
    if(ft[featKey])return Promise.resolve();
    ft[featKey]=true;
    return sb.from('courses').update({features:ft}).eq('id',curCourse.id).then(function(r){
      if(!r.error)curCourse.features=ft;
    });
  }

  /* ===== Helper: classify question scope ===== */
  function assByIdMap(){
    var m={};S.assessments.forEach(function(a){m[a.id]=a});return m;
  }
  function qScopeOf(q,assMap){
    if(!q.assessment_id)return 'practice';
    var a=assMap[q.assessment_id];
    if(!a)return 'practice';
    return a.kind||'practice';
  }

  /* =====================================================================
     SUB-TAB 1: ASSESSMENTS SETTINGS (Quizzes & Timed Exams)
     ===================================================================== */
  function renderAssessmentsSubTab(parent,curCourse){
    var actsBar=el('div','lacts');actsBar.style.marginBottom='16px';
    var bNewQuiz=el('button','btn p',S.editingAss==='__new_quiz__'?L('إغلاق','Close'):L('+ إنشاء كويز سريع','+ Create Quick Quiz'));
    bNewQuiz.type='button';bNewQuiz.style.cssText='padding:9px 18px;font-size:14px';
    bNewQuiz.addEventListener('click',function(){S.editingAss=(S.editingAss==='__new_quiz__')?null:'__new_quiz__';rerender()});
    actsBar.appendChild(bNewQuiz);

    var bNewExam=el('button','ebtn ok',S.editingAss==='__new_exam__'?L('إغلاق','Close'):L('+ إنشاء اختبار كامل مؤقت','+ Create Timed Exam'));
    bNewExam.type='button';
    bNewExam.addEventListener('click',function(){S.editingAss=(S.editingAss==='__new_exam__')?null:'__new_exam__';rerender()});
    actsBar.appendChild(bNewExam);
    parent.appendChild(actsBar);

    if(S.editingAss){
      var isNew=(S.editingAss==='__new_quiz__'||S.editingAss==='__new_exam__');
      var obj=null;
      if(S.editingAss==='__new_quiz__'){
        obj={
          slug:'quick-quiz',kind:'quiz',
          title_ar:'كويز سريع · '+(curCourse.title||curCourse.slug),
          title_en:'Quick Quiz · '+(curCourse.title||curCourse.slug),
          description_ar:'10 أسئلة اختيار من متعدد عشوائية مع نقاط وسلاسل.',
          description_en:'10 random multiple-choice questions with points and streaks.',
          badge:'QUICK QUIZ',duration_minutes:null,question_time_seconds:20,question_count:10,
          config:{},order_index:S.assessments.length+1,is_published:true
        };
      }else if(S.editingAss==='__new_exam__'){
        obj={
          slug:'midterm-exam',kind:'exam',
          title_ar:'اختبار '+(curCourse.title||curCourse.slug),
          title_en:(curCourse.title||curCourse.slug)+' Exam',
          description_ar:'محاكاة اختبار جامعي مؤقت مع تصحيح ذاتي ومقارنة بالإجابة النموذجية.',
          description_en:'Timed university exam simulation with model answers and self-grading.',
          badge:'MIDTERM EXAM',duration_minutes:50,question_time_seconds:null,question_count:10,
          config:{pts:{out:4,err:4,code:8,essay:10},cnt:{out:0,err:0,code:0,essay:10}},
          order_index:S.assessments.length+1,is_published:true
        };
      }else{
        obj=S.assessments.filter(function(a){return String(a.id)===String(S.editingAss)})[0]||null;
      }
      if(obj)parent.appendChild(buildAssessmentForm(curCourse,obj,isNew));
    }

    if(!S.assessments.length){
      parent.appendChild(el('div','empty',L(
        'لا توجد كويزات أو اختبارات مُعدّة لهذا المساق بعد. اضغط "+ إنشاء كويز سريع" أو "+ إنشاء اختبار كامل مؤقت" للبدء فوراً.',
        'No quizzes or exams configured for this course yet. Click "+ Create Quick Quiz" or "+ Create Timed Exam" to get started.'
      )));
      return;
    }

    var grid=el('div','cg');
    S.assessments.forEach(function(a){
      var card=el('div','acard');
      var top=el('div','actop');
      var tl=el('div',null);
      tl.appendChild(el('h4',null,en()?(a.title_en||a.title_ar):(a.title_ar||a.title_en)));
      tl.appendChild(el('span','aslg',a.slug||''));
      top.appendChild(tl);

      var bdgWrap=el('div','cbadgs');
      var kLbl=a.kind==='quiz'?L('كويز سريع','Quick Quiz'):a.kind==='exam'?L('اختبار كامل','Timed Exam'):L('تدريب','Practice');
      bdgWrap.appendChild(el('span','st '+(a.kind==='quiz'?'free':a.kind==='exam'?'pnd':'act'),kLbl));
      if(a.is_published===false)bdgWrap.appendChild(el('span','st rev',L('مخفي','Hidden')));
      top.appendChild(bdgWrap);
      card.appendChild(top);

      var qCount=S.questions.filter(function(q){return q.assessment_id===a.id}).length;
      var meta=el('small','cinst','');
      if(a.kind==='quiz'){
        meta.textContent=(a.question_count||10)+' '+L('أسئلة / جولة','Q/round')+' · '+(a.question_time_seconds||20)+' '+L('ث/سؤال','sec/Q')+' · '+L('البنك: ','Bank: ')+qCount;
      }else if(a.kind==='exam'){
        var cfg=a.config||{};
        var cnt=cfg.cnt||{},pts=cfg.pts||{};
        var totalQ=(Number(cnt.out)||0)+(Number(cnt.err)||0)+(Number(cnt.code)||0)+(Number(cnt.essay)||0);
        var totalM=(Number(cnt.out)||0)*(Number(pts.out)||4)+(Number(cnt.err)||0)*(Number(pts.err)||4)+(Number(cnt.code)||0)*(Number(pts.code)||8)+(Number(cnt.essay)||0)*(Number(pts.essay)||10);
        meta.textContent=(a.duration_minutes||50)+' '+L('دقيقة','min')+' · '+totalQ+' '+L('سؤال','Q')+' · '+totalM+' '+L('علامة','marks')+' · '+L('مخصص: ','Dedicated: ')+qCount;
      }else{
        meta.textContent=qCount+' '+L('سؤال','questions');
      }
      card.appendChild(meta);

      var dsc=en()?(a.description_en||a.description_ar||''):(a.description_ar||a.description_en||'');
      if(dsc)card.appendChild(el('p','cdesc',dsc));

      var acts=el('div','eacts');acts.style.marginTop='auto';
      var bEd=el('button','btn p',L('تعديل الإعدادات','Edit'));bEd.type='button';bEd.style.cssText='padding:8px 14px;font-size:13px';
      bEd.addEventListener('click',function(){S.editingAss=(S.editingAss===a.id)?null:a.id;rerender()});
      acts.appendChild(bEd);

      var bQs=el('button','ebtn ok',L('إدارة الأسئلة','Questions'));bQs.type='button';
      bQs.addEventListener('click',function(){
        S.qScope=(a.kind==='quiz'||a.kind==='exam')?a.kind:'practice';
        S.subTab='bank';
        rerender();
      });
      acts.appendChild(bQs);

      if(a.kind==='quiz'||a.kind==='exam'){
        var prevA=el('a','ebtn',L('معاينة ↗','Preview ↗'));
        prevA.href=(window.OmegaCMS&&OmegaCMS.toolHash)?OmegaCMS.toolHash(curCourse.slug,a.kind):('#'+a.kind);
        prevA.style.textDecoration='none';
        acts.appendChild(prevA);
      }

      var bDel=el('button','ebtn no',L('حذف','Delete'));bDel.type='button';
      bDel.addEventListener('click',function(){
        if(!needConfirm('del_ass_'+a.id,bDel,L('حذف','Delete')))return;
        bDel.disabled=true;
        sb.from('assessments').delete().eq('id',a.id).then(function(res){
          if(res.error){bDel.disabled=false;setMsg(res.error.message,true);return}
          setMsg(L('تم حذف الاختبار بنجاح.','Assessment deleted.'),false);
          S.editingAss=null;
          syncAndReload(curCourse);
        });
      });
      acts.appendChild(bDel);
      card.appendChild(acts);
      grid.appendChild(card);
    });
    parent.appendChild(grid);
  }

  function buildAssessmentForm(curCourse,a,isNew){
    var box=el('div','qenr edbox');
    var top=el('div','actop');
    top.appendChild(el('h4',null,isNew?L('إنشاء كويز / اختبار جديد','Create new quiz / exam'):(L('تعديل: ','Edit: ')+(a.title_ar||a.slug))));
    var cl=el('button','ebtn',L('إغلاق ✕','Close ✕'));cl.type='button';
    cl.addEventListener('click',function(){S.editingAss=null;rerender()});
    top.appendChild(cl);
    box.appendChild(top);

    var g=el('div','fgrid');
    var sKind=makeSelect([
      ['quiz',L('كويز سريع (اختيار من متعدد مؤقت بنقاط وسلاسل)','Quick Quiz (Timed MCQ + points)')],
      ['exam',L('اختبار كامل (مؤقت بأقسام وتصحيح ذاتي وتلقائي)','Full Timed Exam (Sections + self/auto grade)')],
      ['practice',L('مجموعة أسئلة تدريبية','Practice set')]
    ],a.kind||'quiz');
    var iSlug=makeInput(a.slug,'quick-quiz','text',true);
    if(!isNew)iSlug.readOnly=true;
    var iBadge=makeInput(a.badge||(a.kind==='quiz'?'QUICK QUIZ':'MIDTERM EXAM'),'MIDTERM EXAM','text',true);
    var iOrd=makeInput(a.order_index!=null?a.order_index:1,'1','number',true);
    var iTAr=makeInput(a.title_ar,L('عنوان الكويز / الاختبار بالعربية','Arabic title'));
    var iTEn=makeInput(a.title_en,'Title in English','text',true);
    var iDAr=makeArea(a.description_ar,L('وصف وتعليمات بالعربية...','Arabic description...'),2);
    var iDEn=makeArea(a.description_en,'English description...',2,true);

    // Quiz specific
    var iQCount=makeInput(a.question_count!=null?a.question_count:10,'10','number',true);
    var iQTime=makeInput(a.question_time_seconds!=null?a.question_time_seconds:20,'20','number',true);

    // Exam specific
    var iDur=makeInput(a.duration_minutes!=null?a.duration_minutes:50,'50','number',true);
    var cfg=a.config||{};
    var pts=Object.assign({out:4,err:4,code:8,essay:10},cfg.pts||{});
    var cnt=Object.assign({out:0,err:0,code:0,essay:10},cfg.cnt||{});

    var cPub=makeCheck(L('منشور ومفتوح للطلاب','Published & active'),a.is_published!==false);
    var cAutoFeat=makeCheck(L('تفعيل بطاقة الأداة تلقائياً داخل صفحة المساق','Auto-enable tool button on course page'),true);

    g.appendChild(field(L('النوع','Assessment kind'),sKind));
    g.appendChild(field(L('الرمز (Slug) *','Slug *'),iSlug));
    g.appendChild(field(L('الشارة (Badge)','Badge'),iBadge));
    g.appendChild(field(L('الترتيب','Order'),iOrd));
    g.appendChild(field(L('العنوان (عربي) *','Title (AR) *'),iTAr));
    g.appendChild(field(L('العنوان (إنجليزي)','Title (EN)'),iTEn));
    g.appendChild(field(L('الوصف (عربي)','Description (AR)'),iDAr));
    g.appendChild(field(L('الوصف (إنجليزي)','Description (EN)'),iDEn));

    var fQCount=field(L('عدد الأسئلة في كل محاولة','Questions per attempt'),iQCount);
    var fQTime=field(L('الوقت لكل سؤال (ثانية)','Seconds per question'),iQTime);
    var fDur=field(L('مدة الاختبار الكلية (دقيقة)','Exam duration (minutes)'),iDur);
    g.appendChild(fQCount);g.appendChild(fQTime);g.appendChild(fDur);

    var optRow=el('div','lacts');optRow.appendChild(cPub.wrap);if(isNew)optRow.appendChild(cAutoFeat.wrap);
    g.appendChild(field(L('خيارات النشر','Publishing'),optRow));
    box.appendChild(g);

    // Exam section weights matrix
    var exBox=el('div','subbox');
    exBox.appendChild(el('h5',null,L('توزيع أقسام وعلامات الاختبار (تُحسب تلقائياً)','Exam Section Breakdown & Marks')));
    var exNote=el('p','qa',L(
      'حدّد عدد الأسئلة وعلامة كل سؤال لكل نوع (ضع 0 للأنواع التي لا تريدها؛ مثلاً للمساقات النظرية كـ Real Analysis ضع 10 أسئلة مقالية × 10 علامات = 100).',
      'Set question counts and marks per type (use 0 for unused types; e.g., for theory courses like Real Analysis use 10 essay questions × 10 marks = 100).'
    ));
    exBox.appendChild(exNote);

    var exGrid=el('div','fgrid');
    var secInputs={};
    var sumLine=el('p','amsg','');
    function recalcExam(){
      var tq=0,tm=0;
      ['out','err','code','essay'].forEach(function(k){
        var c_=Math.max(0,Number(secInputs[k].cnt.value)||0);
        var p_=Math.max(0,Number(secInputs[k].pts.value)||0);
        tq+=c_;tm+=c_*p_;
      });
      sumLine.textContent=L('الإجمالي المحسوب: ','Calculated total: ')+tq+' '+L('سؤال','questions')+' · '+tm+' '+L('علامة','marks');
    }
    ['out','err','code','essay'].forEach(function(k){
      var rowW=el('div','actrl');
      var ic=makeInput(cnt[k]!=null?cnt[k]:0,'0','number',true);ic.min='0';
      var ip=makeInput(pts[k]!=null?pts[k]:4,'4','number',true);ip.min='0';ip.step='0.5';
      ic.addEventListener('input',recalcExam);ip.addEventListener('input',recalcExam);
      secInputs[k]={cnt:ic,pts:ip};
      rowW.appendChild(field(L('العدد · ','Count · ')+(en()?QTYPES[k][1]:QTYPES[k][0]),ic));
      rowW.appendChild(field(L('العلامة / سؤال','Marks / Q'),ip));
      exGrid.appendChild(rowW);
    });
    exBox.appendChild(exGrid);
    exBox.appendChild(sumLine);
    recalcExam();
    box.appendChild(exBox);

    function toggleKindUI(){
      var k=sKind.value;
      fQCount.hidden=(k!=='quiz');
      fQTime.hidden=(k!=='quiz');
      fDur.hidden=(k!=='exam');
      exBox.hidden=(k!=='exam');
    }
    sKind.addEventListener('change',toggleKindUI);
    toggleKindUI();

    var acts=el('div','lacts');
    var sv=el('button','btn p',isNew?L('إنشاء وحفظ','Create & Save'):L('حفظ التعديلات','Save changes'));sv.type='button';
    sv.addEventListener('click',function(){
      var slugV=slugify(iSlug.value);
      var ta=iTAr.value.trim();
      if(!slugV){setMsg(L('يرجى إدخال رمز Slug صحيح بالإنجليزية.','Please enter a valid English slug.'),true);return}
      if(!ta){setMsg(L('يرجى إدخال عنوان الاختبار بالعربية.','Please enter the Arabic title.'),true);return}
      var k=sKind.value;
      var newCfg={};
      var qTotal=Math.max(1,Number(iQCount.value)||10);
      if(k==='exam'){
        var nPts={},nCnt={},sumQ=0;
        ['out','err','code','essay'].forEach(function(tk){
          nCnt[tk]=Math.max(0,Number(secInputs[tk].cnt.value)||0);
          nPts[tk]=Math.max(0,Number(secInputs[tk].pts.value)||0);
          sumQ+=nCnt[tk];
        });
        newCfg={pts:nPts,cnt:nCnt};
        qTotal=sumQ||10;
      }
      var payload={
        course_id:curCourse.id,
        slug:slugV,
        kind:k,
        title_ar:ta,
        title_en:iTEn.value.trim()||ta,
        description_ar:iDAr.value.trim()||null,
        description_en:iDEn.value.trim()||null,
        badge:iBadge.value.trim()||(k==='quiz'?'QUICK QUIZ':'EXAM'),
        duration_minutes:k==='exam'?Math.max(1,Number(iDur.value)||50):null,
        question_time_seconds:k==='quiz'?Math.max(5,Number(iQTime.value)||20):null,
        question_count:qTotal,
        config:newCfg,
        order_index:Number(iOrd.value)||1,
        is_published:!!cPub.input.checked
      };
      sv.disabled=true;
      var req=isNew
        ? sb.from('assessments').insert(payload)
        : sb.from('assessments').update(payload).eq('id',a.id);
      req.then(function(res){
        if(res.error)throw new Error(res.error.message);
        if(isNew&&cAutoFeat.input.checked&&(k==='quiz'||k==='exam')){
          return enableCourseFeature(curCourse,k);
        }
      }).then(function(){
        sv.disabled=false;
        setMsg(isNew?L('تم إنشاء الاختبار بنجاح! أضف أسئلته الآن من تبويب "بنك الأسئلة".','Assessment created! Add questions in the Question Bank tab.'):L('تم حفظ إعدادات الاختبار بنجاح.','Assessment settings saved.'),false);
        S.editingAss=null;
        syncAndReload(curCourse);
      }).catch(function(e){
        sv.disabled=false;
        setMsg(L('خطأ بالحفظ: ','Save error: ')+(e&&e.message?e.message:String(e)),true);
      });
    });
    acts.appendChild(sv);
    box.appendChild(acts);
    return box;
  }

  /* =====================================================================
     SUB-TAB 2: QUESTION BANK (Practice + Quiz MCQs + Exam Questions)
     ===================================================================== */
  function renderBankSubTab(parent,curCourse){
    var assMap=assByIdMap();
    var modMap={};S.modules.forEach(function(m,i){modMap[m.id]={m:m,idx:i+1}});

    // Count per scope
    var scCnt={all:S.questions.length,practice:0,quiz:0,exam:0};
    S.questions.forEach(function(q){var sc=qScopeOf(q,assMap);if(scCnt[sc]!=null)scCnt[sc]++});

    // Toolbar
    var topBar=el('div','stbar');
    var chips=el('div','fchips');chips.style.margin='0';
    [
      ['all',L('الكل','All')+' ('+scCnt.all+')'],
      ['practice',L('تدريب تحت الوحدات','Module Practice')+' ('+scCnt.practice+')'],
      ['quiz',L('كويز سريع (MCQ)','Quick Quiz')+' ('+scCnt.quiz+')'],
      ['exam',L('اختبار كامل','Timed Exam')+' ('+scCnt.exam+')']
    ].forEach(function(f){
      var b=el('button','mk'+(S.qScope===f[0]?' on':''),f[1]);b.type='button';
      b.addEventListener('click',function(){S.qScope=f[0];rerender()});
      chips.appendChild(b);
    });
    topBar.appendChild(chips);

    var rActs=el('div','lacts');
    var bAdd=el('button','btn p',S.editingQ==='__new__'?L('إغلاق النموذج','Close form'):L('+ سؤال جديد','+ New question'));
    bAdd.type='button';bAdd.style.cssText='padding:9px 18px;font-size:14px';
    bAdd.addEventListener('click',function(){
      S.editingQ=(S.editingQ==='__new__')?null:'__new__';
      S.jsonOpen=false;rerender();
    });
    rActs.appendChild(bAdd);

    var bJson=el('button','ebtn ok',S.jsonOpen?L('إغلاق الاستيراد','Close import'):L('+ استيراد JSON دفعة واحدة','+ Batch JSON import'));
    bJson.type='button';
    bJson.addEventListener('click',function(){
      S.jsonOpen=!S.jsonOpen;S.editingQ=null;rerender();
    });
    rActs.appendChild(bJson);
    topBar.appendChild(rActs);
    parent.appendChild(topBar);

    // Secondary filter bar (Module + Type + Search)
    var fBar=el('div','qfbar');
    var modOpts=[['all',L('كل الوحدات','All modules')]];
    S.modules.forEach(function(m,i){modOpts.push([m.id,(i+1)+'. '+(m.title_ar||m.title_en)])});
    var sModF=makeSelect(modOpts,S.qModFilter);
    sModF.addEventListener('change',function(){S.qModFilter=sModF.value;rerender()});

    var sTypeF=makeSelect([
      ['all',L('كل الأنواع','All types')],
      ['mcq',L('اختيار من متعدد (MCQ)','MCQ')],
      ['out',L('ماذا يطبع / اشرح','Output / explain')],
      ['err',L('اكتشف الخطأ','Find error')],
      ['code',L('اكتب الكود','Write code')],
      ['essay',L('مقالي / برهان / مسألة','Essay / proof')]
    ],S.qTypeFilter);
    sTypeF.addEventListener('change',function(){S.qTypeFilter=sTypeF.value;rerender()});

    var iSrch=makeInput(S.qSearch,L('ابحث في نص السؤال أو الكود...','Search prompt or code...'),'search');
    iSrch.addEventListener('input',function(){S.qSearch=iSrch.value;drawQuestionList()});

    fBar.appendChild(sModF);fBar.appendChild(sTypeF);fBar.appendChild(iSrch);
    parent.appendChild(fBar);

    // Inline Add New Question Form
    if(S.editingQ==='__new__'){
      var defAss='';
      var defType='essay';
      if(S.qScope==='quiz'){
        var qa=S.assessments.filter(function(a){return a.kind==='quiz'})[0];
        if(qa)defAss=qa.id;
        defType='mcq';
      }else if(S.qScope==='exam'){
        var ea=S.assessments.filter(function(a){return a.kind==='exam'})[0];
        if(ea)defAss=ea.id;
        defType='essay';
      }
      parent.appendChild(buildQuestionForm(curCourse,{
        assessment_id:defAss||null,
        module_id:(S.qModFilter!=='all'?S.qModFilter:(S.modules[0]?S.modules[0].id:null)),
        q_type:defType,
        prompt_ar:'',prompt_en:'',code_snippet:'',
        options:['','','',''],correct_index:0,
        answer_code:'',explanation_ar:'',explanation_en:'',
        marks:defType==='mcq'?10:defType==='code'?8:4,
        order_index:S.questions.length+1,is_published:true
      },true));
    }

    // Inline Batch JSON Import Box
    if(S.jsonOpen){
      parent.appendChild(buildBatchJsonBox(curCourse));
    }

    var listHost=el('div','mstack');
    parent.appendChild(listHost);

    function drawQuestionList(){
      listHost.textContent='';
      var needle=S.qSearch.trim().toLowerCase();
      var filtered=S.questions.filter(function(q){
        var sc=qScopeOf(q,assMap);
        if(S.qScope!=='all'&&sc!==S.qScope)return false;
        if(S.qModFilter!=='all'&&String(q.module_id||'')!==String(S.qModFilter))return false;
        if(S.qTypeFilter!=='all'&&q.q_type!==S.qTypeFilter)return false;
        if(!needle)return true;
        return String(q.prompt_ar||'').toLowerCase().indexOf(needle)>=0||
               String(q.prompt_en||'').toLowerCase().indexOf(needle)>=0||
               String(q.code_snippet||'').toLowerCase().indexOf(needle)>=0||
               String(q.answer_code||'').toLowerCase().indexOf(needle)>=0;
      });

      if(!filtered.length){
        listHost.appendChild(el('div','empty',L('لا توجد أسئلة مطابقة للتصفية الحالية. اضغط "+ سؤال جديد" أو "+ استيراد JSON".','No questions match the current filter. Click "+ New question" or "+ Batch JSON import".')));
        return;
      }

      filtered.forEach(function(q,idx){
        var sc=qScopeOf(q,assMap);
        var card=el('div','mcard qitem');
        var top=el('div','mhead');
        var left=el('div','mtitle');
        left.appendChild(el('span','qn',String(idx+1)));

        var metaWrap=el('div',null);
        var badges=el('div','lhead2');
        var qtLbl=QTYPES[q.q_type]?(en()?QTYPES[q.q_type][1]:QTYPES[q.q_type][0]):q.q_type;
        badges.appendChild(el('span','bdg',qtLbl));
        if(sc==='quiz')badges.appendChild(el('span','st free',L('كويز سريع','Quick Quiz')));
        else if(sc==='exam')badges.appendChild(el('span','st pnd',L('اختبار كامل','Timed Exam')));
        else badges.appendChild(el('span','st act',L('تدريب وحدة','Practice')));
        if(q.module_id&&modMap[q.module_id]){
          var mm=modMap[q.module_id];
          badges.appendChild(el('span','bdg',L('وحدة ','Mod ')+mm.idx));
        }
        badges.appendChild(el('span','bdg',(Number(q.marks)||4)+' '+L('علامات','pts')));
        if(q.is_published===false)badges.appendChild(el('span','st rev',L('مخفي','Hidden')));
        metaWrap.appendChild(badges);
        left.appendChild(metaWrap);
        top.appendChild(left);

        var acts=el('div','eacts');
        var bUp=el('button','ebtn','↑');bUp.type='button';bUp.disabled=(idx===0);
        bUp.addEventListener('click',function(){swapQuestionOrder(filtered,idx,idx-1,curCourse)});
        var bDn=el('button','ebtn','↓');bDn.type='button';bDn.disabled=(idx===filtered.length-1);
        bDn.addEventListener('click',function(){swapQuestionOrder(filtered,idx,idx+1,curCourse)});
        acts.appendChild(bUp);acts.appendChild(bDn);

        var bEd=el('button','ebtn',L('تعديل','Edit'));bEd.type='button';
        bEd.addEventListener('click',function(){
          S.editingQ=(String(S.editingQ)===String(q.id))?null:q.id;
          rerender();
        });
        acts.appendChild(bEd);

        var bDup=el('button','ebtn',L('تكرار','Duplicate'));bDup.type='button';
        bDup.addEventListener('click',function(){duplicateQuestion(curCourse,q,bDup)});
        acts.appendChild(bDup);

        var bDel=el('button','ebtn no',L('حذف','Delete'));bDel.type='button';
        bDel.addEventListener('click',function(){
          if(!needConfirm('del_q_'+q.id,bDel,L('حذف','Delete')))return;
          bDel.disabled=true;
          sb.from('assessment_questions').delete().eq('id',q.id).then(function(res){
            if(res.error){bDel.disabled=false;setMsg(res.error.message,true);return}
            setMsg(L('تم حذف السؤال.','Question deleted.'),false);
            S.editingQ=null;
            syncAndReload(curCourse);
          });
        });
        acts.appendChild(bDel);
        top.appendChild(acts);
        card.appendChild(top);

        // Prompt preview
        var prTxt=en()?(q.prompt_en||q.prompt_ar):(q.prompt_ar||q.prompt_en);
        var prP=el('p','qp',prTxt);prP.style.margin='0';card.appendChild(prP);
        if(q.code_snippet){
          var pre=el('pre','cd',q.code_snippet);pre.style.margin='0';card.appendChild(pre);
        }
        if(q.q_type==='mcq'&&Array.isArray(q.options)){
          var ol=el('div','qoptsv');
          q.options.forEach(function(o,oi){
            var txt=Array.isArray(o)?(en()?(o[1]||o[0]):(o[0]||o[1])):String(o);
            var isCor=(oi===Number(q.correct_index));
            ol.appendChild(el('span','qoptchip'+(isCor?' ok':''),(isCor?'✓ ':'')+(oi+1)+'. '+txt));
          });
          card.appendChild(ol);
        }else if(q.answer_code){
          var ap=el('pre','cd ok',q.answer_code);ap.style.margin='0';card.appendChild(ap);
        }

        // Inline Edit Form
        if(String(S.editingQ)===String(q.id)){
          card.appendChild(buildQuestionForm(curCourse,q,false));
        }

        listHost.appendChild(card);
      });
    }
    drawQuestionList();
  }

  function buildQuestionForm(curCourse,q,isNew){
    var box=el('div','subbox edsub');
    box.appendChild(el('h5',null,isNew?L('إضافة سؤال جديد إلى بنك الأسئلة','Add new question to bank'):L('تعديل السؤال','Edit question')));

    var g=el('div','fgrid');

    // Target assessment selector
    var assOpts=[['',L('تدريب تحت وحدة (بدون اختبار محدد)','Practice under module (no specific assessment)')]];
    S.assessments.forEach(function(a){
      var kl=a.kind==='quiz'?L('كويز','Quiz'):a.kind==='exam'?L('اختبار','Exam'):L('تدريب','Practice');
      assOpts.push([a.id,'['+kl+'] '+(a.title_ar||a.slug)]);
    });
    var sAss=makeSelect(assOpts,q.assessment_id||'');

    var modOpts=[['',L('— غير مرتبط بوحدة —','— No module —')]];
    S.modules.forEach(function(m,i){modOpts.push([m.id,(i+1)+'. '+(m.title_ar||m.title_en)])});
    var sMod=makeSelect(modOpts,q.module_id||'');

    var sType=makeSelect([
      ['mcq',L('اختيار من متعدد (MCQ)','Multiple choice (MCQ)')],
      ['out',L('ماذا يطبع / اشرح الكود','Output / explain code')],
      ['err',L('اكتشف الخطأ وصححه','Find & fix error')],
      ['code',L('اكتب الكود','Write code')],
      ['essay',L('سؤال مقالي / برهان / حل مسألة','Essay / proof / problem')]
    ],q.q_type||'essay');

    var iMarks=makeInput(q.marks!=null?q.marks:4,'4','number',true);iMarks.min='0';iMarks.step='0.5';
    var iOrd=makeInput(q.order_index!=null?q.order_index:1,'1','number',true);
    var cPub=makeCheck(L('منشور وظاهر للطلاب','Published & visible'),q.is_published!==false);

    var iPAr=makeArea(q.prompt_ar,L('اكتب نص السؤال بالعربية...','Write the Arabic question prompt...'),3);
    var iPEn=makeArea(q.prompt_en,'Write the English question prompt (optional)...',3,true);
    var iCode=makeArea(q.code_snippet,'Optional code snippet or formula (LTR)...',3,true);

    // Non-MCQ model answer
    var iAns=makeArea(q.answer_code,L('الإجابة النموذجية / الكود الصحيح / الحل المختصر...','Model answer / correct code / solution...'),4,true);

    // Explanation
    var iEAr=makeArea(q.explanation_ar,L('الشرح أو الملاحظة التي تظهر للطالب بعد الإجابة (عربي)...','Explanation shown after answering (AR)...'),2);
    var iEEn=makeArea(q.explanation_en,'Explanation shown after answering (EN)...',2,true);

    // Auto-select MCQ when picking a quiz assessment
    sAss.addEventListener('change',function(){
      var found=S.assessments.filter(function(a){return String(a.id)===String(sAss.value)})[0];
      if(found&&found.kind==='quiz'){sType.value='mcq';toggleQType()}
    });

    g.appendChild(field(L('أين يظهر السؤال؟','Target assessment / practice'),sAss));
    g.appendChild(field(L('الوحدة / اللاب (للأسئلة التدريبية)','Module / Lab (for practice)'),sMod));
    g.appendChild(field(L('نوع السؤال','Question type'),sType));
    g.appendChild(field(L('العلامة (Marks)','Marks'),iMarks));
    g.appendChild(field(L('نص السؤال (عربي) *','Question prompt (AR) *'),iPAr));
    g.appendChild(field(L('نص السؤال (إنجليزي)','Question prompt (EN)'),iPEn));
    g.appendChild(field(L('كود أو معادلة مرفقة (اختياري)','Code / formula snippet (optional)'),iCode,true));

    // MCQ Options Builder (4 options + radio + code/bilingual mode toggle)
    var mcqBox=el('div','subbox full');mcqBox.style.gridColumn='1/-1';
    var existingOpts=Array.isArray(q.options)?q.options:['','','',''];
    var initialMono=existingOpts.length>0&&typeof existingOpts[0]==='string';
    var mcqHead=el('div','actop');
    mcqHead.appendChild(el('h5',null,L('خيارات الاختيار من متعدد (حدّد الإجابة الصحيحة)','Multiple Choice Options (pick the correct answer)')));
    var cMono=makeCheck(L('خيارات كود / رياضيات (سطر واحد LTR)','Code / math options (single LTR string)'),initialMono);
    mcqHead.appendChild(cMono.wrap);
    mcqBox.appendChild(mcqHead);

    var optRows=[];
    var radioName='qcor_'+Math.random().toString(36).slice(2,8);
    var optsWrap=el('div','mstack');
    for(var oi=0;oi<4;oi++){
      var rawO=existingOpts[oi];
      var arVal=Array.isArray(rawO)?(rawO[0]||''):(rawO!=null?String(rawO):'');
      var enVal=Array.isArray(rawO)?(rawO[1]||''):'';

      var rDiv=el('div','moptrow');
      var rb=document.createElement('input');rb.type='radio';rb.name=radioName;rb.value=String(oi);
      rb.checked=(Number(q.correct_index||0)===oi);
      var rLab=el('label','moptnum');rLab.appendChild(rb);rLab.appendChild(el('span',null,L('خيار ','Opt ')+(oi+1)));
      rDiv.appendChild(rLab);

      var iOAr=makeInput(arVal,initialMono?('Option '+(oi+1)+' (code/math)'):L('الخيار '+(oi+1)+' (عربي)','Option '+(oi+1)+' (AR)'),'text',initialMono);
      var iOEn=makeInput(enVal,'Option '+(oi+1)+' (EN)','text',true);
      rDiv.appendChild(iOAr);rDiv.appendChild(iOEn);
      optsWrap.appendChild(rDiv);
      optRows.push({rb:rb,ar:iOAr,en:iOEn});
    }
    mcqBox.appendChild(optsWrap);

    function syncMonoUI(){
      var m=!!cMono.input.checked;
      optRows.forEach(function(r,idx){
        r.en.hidden=m;
        r.ar.dir=m?'ltr':'auto';
        r.ar.placeholder=m?('Option '+(idx+1)+' (code / math / number)'):L('الخيار '+(idx+1)+' (عربي)','Option '+(idx+1)+' (AR)');
      });
    }
    cMono.input.addEventListener('change',syncMonoUI);
    syncMonoUI();

    var fAns=field(L('الإجابة النموذجية / الحل','Model answer / solution'),iAns,true);
    g.appendChild(mcqBox);
    g.appendChild(fAns);
    g.appendChild(field(L('الشرح بعد الإجابة (عربي)','Explanation (AR)'),iEAr));
    g.appendChild(field(L('الشرح بعد الإجابة (إنجليزي)','Explanation (EN)'),iEEn));
    g.appendChild(field(L('الترتيب','Order'),iOrd));
    g.appendChild(field(L('الحالة','Visibility'),cPub.wrap));
    box.appendChild(g);

    function toggleQType(){
      var isMcq=(sType.value==='mcq');
      mcqBox.hidden=!isMcq;
      fAns.hidden=isMcq;
      iAns.dir=(sType.value==='essay')?'auto':'ltr';
    }
    sType.addEventListener('change',toggleQType);
    toggleQType();

    var acts=el('div','lacts');acts.style.marginTop='10px';
    var sv=el('button','btn p',isNew?L('حفظ وإضافة السؤال','Save & add question'):L('حفظ التعديلات','Save changes'));sv.type='button';sv.style.cssText='padding:9px 20px;font-size:14px';
    sv.addEventListener('click',function(){
      var pa=iPAr.value.trim(),pe=iPEn.value.trim();
      if(!pa&&!pe){setMsg(L('يرجى كتابة نص السؤال.','Please enter the question prompt.'),true);return}
      var qt=sType.value;
      var optionsVal=null,corIdx=null,ansCode=null;

      if(qt==='mcq'){
        var built=[],newCor=-1;
        var isM=!!cMono.input.checked;
        optRows.forEach(function(r){
          var a_=r.ar.value.trim(),e_=r.en.value.trim();
          if(!a_&&!e_)return;
          if(r.rb.checked)newCor=built.length;
          if(isM)built.push(a_||e_);
          else built.push([a_||e_,e_||a_]);
        });
        if(built.length<2){setMsg(L('أدخل خيارين على الأقل لسؤال الاختيار من متعدد.','Enter at least 2 options for MCQ.'),true);return}
        if(newCor<0)newCor=0;
        optionsVal=built;corIdx=newCor;
      }else{
        ansCode=iAns.value.trim()||null;
      }

      var payload={
        course_id:curCourse.id,
        assessment_id:sAss.value||null,
        module_id:sMod.value||null,
        q_type:qt,
        prompt_ar:pa||pe,
        prompt_en:pe||pa,
        code_snippet:iCode.value.trim()||null,
        options:optionsVal,
        correct_index:corIdx,
        answer_code:ansCode,
        explanation_ar:iEAr.value.trim()||null,
        explanation_en:iEEn.value.trim()||null,
        marks:Math.max(0,Number(iMarks.value)||4),
        order_index:Number(iOrd.value)||1,
        is_published:!!cPub.input.checked
      };

      sv.disabled=true;
      var req=isNew?sb.from('assessment_questions').insert(payload):sb.from('assessment_questions').update(payload).eq('id',q.id);
      req.then(function(res){
        sv.disabled=false;
        if(res.error){setMsg(res.error.message,true);return}
        setMsg(isNew?L('تمت إضافة السؤال إلى بنك الأسئلة بنجاح!','Question added to bank!'):L('تم تحديث السؤال بنجاح.','Question updated.'),false);
        S.editingQ=null;
        syncAndReload(curCourse);
      });
    });
    var cn=el('button','ebtn',L('إلغاء','Cancel'));cn.type='button';
    cn.addEventListener('click',function(){S.editingQ=null;rerender()});
    acts.appendChild(sv);acts.appendChild(cn);
    box.appendChild(acts);
    return box;
  }

  function buildBatchJsonBox(curCourse){
    var box=el('div','qenr edbox');
    box.appendChild(el('h4',null,L('استيراد دفعة أسئلة (JSON) مرة واحدة','Batch JSON Question Import')));
    box.appendChild(el('p','qa',L(
      'الصق مصفوفة JSON لإضافة عشرات الأسئلة دفعة واحدة للكويز أو الامتحان أو التدريب. اضغط على أحد القوالب الجاهزة لتعبئة مثال مباشر.',
      'Paste a JSON array to import dozens of questions at once for a quiz, exam, or practice. Click a template button for an instant example.'
    )));

    var g=el('div','fgrid');
    var assOpts=[['',L('تدريب تحت وحدة (Practice)','Practice under module')]];
    S.assessments.forEach(function(a){assOpts.push([a.id,'['+a.kind+'] '+(a.title_ar||a.slug)])});
    var sAss=makeSelect(assOpts,'');

    var modOpts=[['',L('— بدون وحدة —','— No module —')]];
    S.modules.forEach(function(m,i){modOpts.push([m.id,(i+1)+'. '+(m.title_ar||m.title_en)])});
    var sMod=makeSelect(modOpts,S.modules[0]?S.modules[0].id:'');

    g.appendChild(field(L('الاختبار المستهدف','Target assessment'),sAss));
    g.appendChild(field(L('الوحدة المستهدفة (اختياري)','Target module (optional)'),sMod));
    box.appendChild(g);

    var tArea=makeArea('','[\n  {\n    "q_type": "mcq",\n    "prompt_ar": "ما مشتقة sin(x)؟",\n    "prompt_en": "Derivative of sin(x)?",\n    "options": ["cos(x)", "-cos(x)", "-sin(x)", "tan(x)"],\n    "correct_index": 0,\n    "explanation_ar": "مشتقة sin(x) هي cos(x).",\n    "marks": 10\n  }\n]',10,true);
    tArea.style.fontFamily='ui-monospace,Menlo,Consolas,monospace';
    tArea.style.fontSize='13px';

    var tplBar=el('div','lacts');
    var bTplMcq=el('button','ebtn',L('تعبئة قالب كويز (MCQ)','Fill MCQ template'));bTplMcq.type='button';
    bTplMcq.addEventListener('click',function(){
      var qa=S.assessments.filter(function(a){return a.kind==='quiz'})[0];
      if(qa)sAss.value=qa.id;
      tArea.value=JSON.stringify([
        {q_type:'mcq',prompt_ar:'ما قيمة limit(sin(x)/x, x = 0)؟',prompt_en:'What is the limit of sin(x)/x as x -> 0?',code_snippet:'',options:['0','1','infinity','undefined'],correct_index:1,explanation_ar:'نهاية مشهورة تساوي 1.',explanation_en:'Standard trig limit equal to 1.',marks:10},
        {q_type:'mcq',prompt_ar:'أي عبارة صحيحة حول الاقتران المتصل على فترة مغلقة؟',prompt_en:'Which statement is true for a continuous function on a closed interval?',options:[['محدود ويأخذ قيمته العظمى والصغرى','Bounded and attains max & min'],['قابل للاشتقاق دائماً','Always differentiable'],['متزايد دائماً','Always increasing'],['غير محدود','Unbounded']],correct_index:0,explanation_ar:'حسب نظرية القيمة القصوى (Extreme Value Theorem).',explanation_en:'By the Extreme Value Theorem.',marks:10}
      ],null,2);
      validateJson();
    });
    var bTplOpen=el('button','ebtn',L('تعبئة قالب مقالي / امتحان','Fill Essay/Exam template'));bTplOpen.type='button';
    bTplOpen.addEventListener('click',function(){
      tArea.value=JSON.stringify([
        {q_type:'essay',prompt_ar:'أثبت أن كل متتالية متقاربة في R محدودة.',prompt_en:'Prove that every convergent sequence in R is bounded.',answer_code:'Take epsilon = 1 => exists N with |x_n - L| < 1 for n >= N => M = max(|x_1|,...,|x_N|, |L|+1).',explanation_ar:'نستخدم تعريف التقارب مع ε = 1 لتقييد ذيل المتتالية ثم نأخذ الـ max.',explanation_en:'Use epsilon = 1 to bound the tail, then take the max with the finitely many initial terms.',marks:10}
      ],null,2);
      validateJson();
    });
    tplBar.appendChild(bTplMcq);tplBar.appendChild(bTplOpen);
    box.appendChild(tplBar);
    box.appendChild(tArea);

    var statusP=el('p','amsg','');
    var parsedItems=[];
    function validateJson(){
      parsedItems=[];
      var raw=tArea.value.trim();
      if(!raw){statusP.textContent='';statusP.className='amsg';return}
      try{
        var arr=JSON.parse(raw);
        if(!Array.isArray(arr))throw new Error('JSON must be an array [ ... ]');
        var validTypes={mcq:1,out:1,err:1,code:1,essay:1};
        arr.forEach(function(item,idx){
          if(!item||typeof item!=='object')throw new Error('Item #'+(idx+1)+' is not an object');
          var qt=validTypes[item.q_type]?item.q_type:(Array.isArray(item.options)?'mcq':'essay');
          var pa=String(item.prompt_ar||item.prompt_en||'').trim();
          if(!pa)throw new Error('Item #'+(idx+1)+' missing prompt_ar');
          if(qt==='mcq'&&(!Array.isArray(item.options)||item.options.length<2))throw new Error('Item #'+(idx+1)+' MCQ needs at least 2 options');
          parsedItems.push({
            q_type:qt,
            prompt_ar:pa,
            prompt_en:String(item.prompt_en||pa).trim(),
            code_snippet:item.code_snippet?String(item.code_snippet):null,
            options:qt==='mcq'?item.options:null,
            correct_index:qt==='mcq'?(Number(item.correct_index)||0):null,
            answer_code:qt!=='mcq'&&(item.answer_code||item.answer)?String(item.answer_code||item.answer):null,
            explanation_ar:item.explanation_ar?String(item.explanation_ar):null,
            explanation_en:item.explanation_en?String(item.explanation_en):null,
            marks:Math.max(0,Number(item.marks)||(qt==='mcq'?10:qt==='code'?8:4))
          });
        });
        statusP.className='amsg';
        statusP.textContent=L('✓ جاهز للاستيراد: '+parsedItems.length+' سؤال صحيح.','✓ Ready to import: '+parsedItems.length+' valid questions.');
      }catch(err){
        statusP.className='amsg err';
        statusP.textContent=L('✗ خطأ في صيغة JSON: ','✗ JSON error: ')+err.message;
      }
    }
    tArea.addEventListener('input',validateJson);
    box.appendChild(statusP);

    var acts=el('div','lacts');
    var goBtn=el('button','btn p',L('استيراد الأسئلة الآن','Import questions now'));goBtn.type='button';
    goBtn.addEventListener('click',function(){
      validateJson();
      if(!parsedItems.length){setMsg(L('أدخل JSON صحيح أولاً.','Enter valid JSON first.'),true);return}
      goBtn.disabled=true;goBtn.textContent=L('جاري الاستيراد...','Importing...');
      var startOrd=S.questions.length+1;
      var rows=parsedItems.map(function(it,i){
        return {
          course_id:curCourse.id,
          assessment_id:sAss.value||null,
          module_id:sMod.value||null,
          q_type:it.q_type,
          prompt_ar:it.prompt_ar,
          prompt_en:it.prompt_en,
          code_snippet:it.code_snippet,
          options:it.options,
          correct_index:it.correct_index,
          answer_code:it.answer_code,
          explanation_ar:it.explanation_ar,
          explanation_en:it.explanation_en,
          marks:it.marks,
          order_index:startOrd+i,
          is_published:true
        };
      });
      sb.from('assessment_questions').insert(rows).then(function(res){
        goBtn.disabled=false;goBtn.textContent=L('استيراد الأسئلة الآن','Import questions now');
        if(res.error){setMsg(res.error.message,true);return}
        setMsg(L('تم استيراد '+rows.length+' سؤال بنجاح!','Imported '+rows.length+' questions successfully!'),false);
        S.jsonOpen=false;
        syncAndReload(curCourse);
      });
    });
    var cn=el('button','ebtn',L('إلغاء','Cancel'));cn.type='button';
    cn.addEventListener('click',function(){S.jsonOpen=false;rerender()});
    acts.appendChild(goBtn);acts.appendChild(cn);
    box.appendChild(acts);
    return box;
  }

  function duplicateQuestion(curCourse,q,btn){
    btn.disabled=true;
    var copy={
      course_id:curCourse.id,
      assessment_id:q.assessment_id||null,
      module_id:q.module_id||null,
      q_type:q.q_type,
      prompt_ar:(q.prompt_ar||'')+' (نسخة)',
      prompt_en:(q.prompt_en||q.prompt_ar||'')+' (Copy)',
      code_snippet:q.code_snippet||null,
      options:q.options||null,
      correct_index:q.correct_index!=null?q.correct_index:null,
      answer_code:q.answer_code||null,
      explanation_ar:q.explanation_ar||null,
      explanation_en:q.explanation_en||null,
      marks:q.marks!=null?q.marks:4,
      order_index:S.questions.length+1,
      is_published:false
    };
    sb.from('assessment_questions').insert(copy).then(function(res){
      btn.disabled=false;
      if(res.error){setMsg(res.error.message,true);return}
      setMsg(L('تم تكرار السؤال (كمخفي لتعديله قبل النشر).','Question duplicated (hidden until edited).'),false);
      syncAndReload(curCourse);
    });
  }

  function swapQuestionOrder(arr,i,j,curCourse){
    if(i<0||j<0||i>=arr.length||j>=arr.length)return;
    var a=arr[i],b=arr[j];
    var oa=(a.order_index!=null)?Number(a.order_index):(i+1);
    var ob=(b.order_index!=null)?Number(b.order_index):(j+1);
    if(oa===ob){oa=i+1;ob=j+1}
    Promise.all([
      sb.from('assessment_questions').update({order_index:ob}).eq('id',a.id),
      sb.from('assessment_questions').update({order_index:oa}).eq('id',b.id)
    ]).then(function(res){
      if(res[0].error||res[1].error){setMsg((res[0].error||res[1].error).message,true);return}
      syncAndReload(curCourse);
    });
  }

  /* =====================================================================
     SUB-TAB 3: STUDENT EXAM & QUIZ ATTEMPTS (Admin only)
     ===================================================================== */
  function renderAttemptsSubTab(parent){
    if(!S.attemptsLoaded){
      parent.appendChild(el('div','empty',L('جاري تحميل سجل المحاولات...','Loading student attempts...')));
      loadAttempts(false).then(function(){rerender()});
      return;
    }
    var profById={};
    ((S.ctx&&S.ctx.profiles)||[]).forEach(function(p){profById[p.id]=p});

    var bar=el('div','stbar');
    var fChips=el('div','fchips');fChips.style.margin='0';
    var courses=(S.ctx&&S.ctx.courses)||[];
    [['all',L('كل المساقات','All courses')+' ('+S.attempts.length+')']].concat(
      courses.map(function(c){
        var sl=(window.OmegaCMS&&OmegaCMS.normSlug)?OmegaCMS.normSlug(c.slug):c.slug;
        var n=S.attempts.filter(function(a){return ((window.OmegaCMS&&OmegaCMS.normSlug)?OmegaCMS.normSlug(a.course_slug):a.course_slug)===sl}).length;
        return [sl,(c.title||c.slug)+' ('+n+')'];
      })
    ).forEach(function(f){
      var b=el('button','mk'+(S.attemptsFilter===f[0]?' on':''),f[1]);b.type='button';
      b.addEventListener('click',function(){S.attemptsFilter=f[0];rerender()});
      fChips.appendChild(b);
    });
    bar.appendChild(fChips);
    var refB=el('button','ebtn',L('تحديث السجل','Refresh'));refB.type='button';
    refB.addEventListener('click',function(){S.attemptsLoaded=false;loadAttempts(true).then(function(){rerender()})});
    bar.appendChild(refB);
    parent.appendChild(bar);

    var filtered=S.attempts.filter(function(a){
      if(S.attemptsFilter==='all')return true;
      var sl=(window.OmegaCMS&&OmegaCMS.normSlug)?OmegaCMS.normSlug(a.course_slug):a.course_slug;
      return sl===S.attemptsFilter;
    });
    if(!filtered.length){
      parent.appendChild(el('div','empty',L('لا توجد محاولات اختبارات مسجّلة بعد.','No exam/quiz attempts recorded yet.')));
      return;
    }

    var list=el('div','elist');
    filtered.forEach(function(a){
      var p=profById[a.user_id]||{full_name:L('طالب','Student'),email:a.user_id};
      var row=el('div','erow');
      var info=el('div','einfo');
      info.appendChild(el('b',null,p.full_name||p.email));
      info.appendChild(el('small',null,p.email||''));
      var dt=a.created_at?new Date(a.created_at).toLocaleString(en()?'en-GB':'ar-JO',{dateStyle:'medium',timeStyle:'short'}):'';
      info.appendChild(el('span','ecrs',(a.course_slug||'math291')+(dt?' · '+dt:'')));
      row.appendChild(info);

      var acts=el('div','eacts');
      var isQuiz=(a.exam_type==='quiz');
      acts.appendChild(el('span','st '+(isQuiz?'free':'pnd'),isQuiz?L('كويز سريع','Quick Quiz'):L('اختبار كامل','Timed Exam')));
      acts.appendChild(el('span','st act',L('العلامة: ','Score: ')+a.score+(isQuiz?'':' / 100')));
      if(a.duration_seconds!=null){
        var mn=Math.floor(a.duration_seconds/60),sc=a.duration_seconds%60;
        acts.appendChild(el('span','bdg',mn+':'+(sc<10?'0':'')+sc));
      }
      row.appendChild(acts);
      list.appendChild(row);
    });
    parent.appendChild(list);
  }

  /* =====================================================================
     MAIN RENDER ENTRYPOINT
     ===================================================================== */
  function render(container,ctx){
    S.host=container;S.ctx=ctx;
    container.textContent='';
    var courses=(ctx&&ctx.courses)||[];
    if(!courses.length){
      container.appendChild(el('div','empty',L('لا توجد مساقات متاحة للتحرير بعد.','No courses available yet.')));
      return;
    }
    if(ctx.courseId&&String(ctx.courseId)!==String(S.courseId)){
      S.courseId=ctx.courseId;
    }
    if(!S.courseId||!findCourse(S.courseId)){
      S.courseId=courses[0].id;
    }
    var curCourse=findCourse(S.courseId);

    // Course selector & status bar
    var topBox=el('div','qenr');
    var cBar=el('div','cbar');
    var cSel=makeSelect(courses.map(function(c){
      return [c.id,(c.title||c.slug)+' ('+c.slug+')'];
    }),curCourse.id);
    cSel.addEventListener('change',function(){
      S.courseId=cSel.value;
      S.editingAss=null;S.editingQ=null;S.jsonOpen=false;
      S.qModFilter='all';
      if(ctx.onCourseChange)ctx.onCourseChange(S.courseId);
      loadCourseAssessments(S.courseId,true).then(function(){rerender()});
    });
    cBar.appendChild(field(L('اختر المساق لإدارة اختباراته وبنك أسئلته','Select course to manage quizzes, exams & question bank'),cSel));

    var ft=curCourse.features||{};
    var qLinks=el('div','lacts');
    if(ft.quiz){
      var lq=el('a','ebtn ok',L('معاينة الكويز ↗','Preview Quiz ↗'));
      lq.href=(window.OmegaCMS&&OmegaCMS.toolHash)?OmegaCMS.toolHash(curCourse.slug,'quiz'):'#quiz';
      lq.style.textDecoration='none';
      qLinks.appendChild(lq);
    }else{
      var eq=el('button','ebtn',L('تفعيل الكويز بالمساق','Enable Quiz on course'));eq.type='button';
      eq.addEventListener('click',function(){
        eq.disabled=true;
        enableCourseFeature(curCourse,'quiz').then(function(){setMsg(L('تم تفعيل الكويز على صفحة المساق.','Quiz enabled on course page.'),false);syncAndReload(curCourse)});
      });
      qLinks.appendChild(eq);
    }
    if(ft.exam){
      var le=el('a','ebtn ok',L('معاينة الاختبار ↗','Preview Exam ↗'));
      le.href=(window.OmegaCMS&&OmegaCMS.toolHash)?OmegaCMS.toolHash(curCourse.slug,'exam'):'#exam';
      le.style.textDecoration='none';
      qLinks.appendChild(le);
    }else{
      var ee=el('button','ebtn',L('تفعيل الاختبار بالمساق','Enable Exam on course'));ee.type='button';
      ee.addEventListener('click',function(){
        ee.disabled=true;
        enableCourseFeature(curCourse,'exam').then(function(){setMsg(L('تم تفعيل الاختبار على صفحة المساق.','Exam enabled on course page.'),false);syncAndReload(curCourse)});
      });
      qLinks.appendChild(ee);
    }
    cBar.appendChild(qLinks);
    topBox.appendChild(cBar);

    if(S.loadedFor!==String(curCourse.id)&&!S.loading){
      topBox.appendChild(el('p','amsg',L('جاري تحميل اختبارات وبنك أسئلة المساق...','Loading assessments & question bank...')));
      container.appendChild(topBox);
      loadCourseAssessments(curCourse.id,false).then(function(){rerender()});
      return;
    }

    var assMap=assByIdMap();
    var cPrac=0,cQuiz=0,cExam=0;
    S.questions.forEach(function(q){
      var sc=qScopeOf(q,assMap);
      if(sc==='quiz')cQuiz++;else if(sc==='exam')cExam++;else cPrac++;
    });

    var sm=el('div','lacts');
    sm.appendChild(el('span','st free',S.assessments.length+' '+L('كويزات/اختبارات','assessments')));
    sm.appendChild(el('span','st act',cPrac+' '+L('تدريب وحدة','practice Qs')));
    sm.appendChild(el('span','st pnd',cQuiz+' '+L('بنك كويز MCQ','quiz MCQs')));
    sm.appendChild(el('span','st rev',cExam+' '+L('أسئلة اختبار مخصصة','dedicated exam Qs')));
    topBox.appendChild(sm);
    container.appendChild(topBox);

    // Sub-tabs
    var subTabs=el('div','atabs');
    var subDefs=[
      ['assessments',L('إعدادات الكويزات والاختبارات','Quizzes & Exams')+' ('+S.assessments.length+')'],
      ['bank',L('بنك الأسئلة','Question Bank')+' ('+S.questions.length+')']
    ];
    if(isAdmin())subDefs.push(['attempts',L('سجل محاولات الطلاب','Student Attempts')]);
    subDefs.forEach(function(t){
      var b=el('button','mk'+(S.subTab===t[0]?' on':''),t[1]);b.type='button';
      b.addEventListener('click',function(){S.subTab=t[0];rerender()});
      subTabs.appendChild(b);
    });
    container.appendChild(subTabs);

    var subHost=el('div',null);
    container.appendChild(subHost);
    if(S.subTab==='assessments')renderAssessmentsSubTab(subHost,curCourse);
    else if(S.subTab==='bank')renderBankSubTab(subHost,curCourse);
    else if(S.subTab==='attempts'&&isAdmin())renderAttemptsSubTab(subHost);
  }

  function reset(){
    S.courseId=null;S.loadedFor=null;S.loading=false;
    S.modules=[];S.assessments=[];S.questions=[];S.attempts=[];S.attemptsLoaded=false;
    S.editingAss=null;S.editingQ=null;S.jsonOpen=false;
  }

  window.OmegaAssessments={
    render:render,
    reset:reset
  };
})();
