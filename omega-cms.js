(function(){
  var sb=(typeof omegaDB!=='undefined'&&omegaDB)?omegaDB:null;
  var CMS={
    siteContent:{},
    bundles:{},
    inflight:{},
    stats:null,
    migrating:false,
    logs:[]
  };

  function en(){return document.documentElement.lang==='en'}
  function L(a,e){return en()?e:a}
  function P(x){return Array.isArray(x)?x[en()?1:0]:(x||'')}
  function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}

  function normSlug(s){
    var raw=String(s||'').trim().toLowerCase();
    var k=raw.replace(/[^a-z0-9]/g,'');
    if(k==='math291'||k==='maple'||k==='math291maple')return 'math291';
    if(k==='precalc'||k==='precalculus')return 'precalc';
    if(k==='realanalysis'||k==='realanalysis1'||k==='real1')return 'realanalysis';
    return raw;
  }

  function courseHash(slug){
    var n=normSlug(slug);
    if(n==='math291')return '#math291';
    if(n==='precalc')return '#precalc';
    if(n==='realanalysis')return '#realanalysis';
    return '#course/'+encodeURIComponent(String(slug||'').trim().toLowerCase());
  }

  function toolHash(slug,tool){
    var n=normSlug(slug);
    if(n==='math291'){
      if(tool==='commands')return '#math291-commands';
      if(tool==='library')return '#math291-library';
      if(tool==='quiz')return '#quiz';
      if(tool==='exam')return '#exam';
    }
    return '#course/'+encodeURIComponent(String(slug||'').trim().toLowerCase())+'/'+tool;
  }

  function parseHash(h){
    h=String(h||'');
    if(h==='#math291-commands'||h==='#commands')return {view:'cmds',slug:'math291'};
    if(h==='#math291-library')return {view:'lib',slug:'math291'};
    if(h==='#quiz')return {view:'quiz',slug:'math291'};
    if(h==='#exam')return {view:'exam',slug:'math291'};
    var m=h.match(/^#course\/([^\/]+)(?:\/(commands|library|quiz|exam))?$/);
    if(!m)return null;
    var slug=decodeURIComponent(m[1]);
    var sub=m[2]||'';
    if(sub==='commands')return {view:'cmds',slug:slug};
    if(sub==='library')return {view:'lib',slug:slug};
    if(sub==='quiz')return {view:'quiz',slug:slug};
    if(sub==='exam')return {view:'exam',slug:slug};
    return {view:'dyncourse',slug:slug};
  }

  function extractYoutubeId(url){
    var s=String(url||'').trim();
    if(!s)return '';
    if(/^[a-zA-Z0-9_-]{11}$/.test(s))return s;
    var m=s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    return m?m[1]:s;
  }

  function formatPrice(p){
    var n=Number(p);
    if(!n||isNaN(n))return L('مدفوع','Paid');
    return n+' '+L('د.أ','JOD');
  }

  /* ===== Site Content (editable homepage texts) ===== */
  function loadSiteContent(){
    if(!sb)return Promise.resolve();
    return sb.from('site_content').select('key,section,label_ar,ar,en').then(function(res){
      if(res.error)return;
      CMS.siteContent={};
      (res.data||[]).forEach(function(r){CMS.siteContent[r.key]=r});
      applySiteContent();
    }).catch(function(){});
  }

  function applySiteContent(){
    document.querySelectorAll('[data-cms]').forEach(function(node){
      var k=node.getAttribute('data-cms');
      var row=CMS.siteContent[k];
      if(!row)return;
      if(row.ar!=null)node.setAttribute('data-ar',row.ar);
      if(row.en!=null)node.setAttribute('data-en',row.en);
      node.textContent=en()?(row.en||row.ar):(row.ar||row.en);
    });
  }

  function getSiteContent(){
    return Object.keys(CMS.siteContent).map(function(k){return CMS.siteContent[k]});
  }

  /* Sync editable metadata & modular tools onto #course (Math 291) and #course2 (PreCalc / RA1) */
  function syncCourseChrome(slug){
    if(!window.OMEGA)return;
    var dc=window.OMEGA.getDbCourse(slug);
    if(!dc)return;
    var n=normSlug(slug);
    var feats=dc.features||{};
    var rc=dc.reference_config||{};

    if(n==='math291'){
      var root=document.getElementById('course');
      if(!root)return;
      var h2=root.querySelector('.dh h2');
      var descP=root.querySelector('.dh p');
      var plA=root.querySelector('.dh a.btn');
      if(h2&&dc.title)h2.textContent=dc.title;
      var desc=en()?(dc.description_en||dc.description_ar||dc.description||''):(dc.description_ar||dc.description_en||dc.description||'');
      if(descP&&desc){descP.setAttribute('data-ar',dc.description_ar||desc);descP.setAttribute('data-en',dc.description_en||desc);descP.textContent=desc}
      if(plA){
        if(dc.playlist_url){plA.href=dc.playlist_url;plA.style.display='inline-block'}
        else{plA.style.display='none'}
      }
      var tRef=root.querySelector('.tools a.tool:not(.t2)');
      var tLib=root.querySelector('.tools a.tool.t2');
      var toolsBox=root.querySelector('.tools');
      var qEx=root.querySelector('a.qb.ex');
      var qQz=root.querySelector('a.qb:not(.ex)');
      if(tRef){
        tRef.hidden=(feats.reference===false);
        var tb=tRef.querySelector('b'),ts=tRef.querySelector('.ts'),sm=tRef.querySelector('small');
        if(sm&&rc.badge)sm.textContent=rc.badge;
        if(tb&&(rc.card_ar||rc.card_en||rc.title_ar||rc.title_en))tb.textContent=en()?(rc.card_en||rc.title_en||rc.card_ar||rc.title_ar):(rc.card_ar||rc.title_ar||rc.card_en||rc.title_en);
        if(ts&&(rc.sub_ar||rc.sub_en))ts.textContent=en()?(rc.sub_en||rc.sub_ar):(rc.sub_ar||rc.sub_en);
      }
      if(tLib)tLib.hidden=(feats.library===false);
      if(toolsBox)toolsBox.hidden=(feats.reference===false&&feats.library===false);
      if(qEx)qEx.hidden=(feats.exam===false);
      if(qQz)qQz.hidden=(feats.quiz===false);
    }else if(n==='precalc'||n==='realanalysis'){
      var c2=document.getElementById('course2');
      if(!c2)return;
      var titleEl=document.getElementById('c2title');
      var subEl=document.getElementById('c2sub');
      var whoEl=document.getElementById('c2who');
      var imgEl=document.getElementById('c2img');
      if(titleEl&&dc.title)titleEl.textContent=dc.title;
      var d2=en()?(dc.description_en||dc.description_ar||''):(dc.description_ar||dc.description_en||'');
      if(subEl&&d2)subEl.textContent=d2;
      if(whoEl&&dc.instructor_label)whoEl.textContent=dc.instructor_label;
      if(imgEl&&dc.instructor_avatar)imgEl.src=dc.instructor_avatar;

      // Dynamic modular tool cards for #course2 (shown when enabled in Courses Studio)
      var slot=document.getElementById('c2Tools');
      if(!slot){
        slot=el('div',null);slot.id='c2Tools';
        var pcbar=c2.querySelector('.pcbar');
        if(pcbar)c2.insertBefore(slot,pcbar);
      }
      slot.textContent='';
      var locked=!window.OMEGA.hasAccess(slug);
      if(locked)return;
      if(dc.playlist_url){
        var pl2=el('a','btn',L('القائمة كاملة على يوتيوب','Full playlist on YouTube'));
        pl2.href=dc.playlist_url;pl2.target='_blank';pl2.rel='noopener noreferrer';pl2.style.cssText='margin:0 0 14px;display:inline-block';
        slot.appendChild(pl2);
      }
      if(feats.reference||feats.library){
        var tools2=el('div','tools');
        if(feats.reference){
          var a1=el('a','tool');a1.href=toolHash(dc.slug,'commands');
          var ti1=el('span','ti');ti1.setAttribute('aria-hidden','true');
          ti1.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
          a1.appendChild(ti1);
          var dv1=el('div',null);
          dv1.appendChild(el('small',null,rc.badge||'SMART FINDER'));
          dv1.appendChild(el('b',null,en()?(rc.card_en||rc.title_en||'Smart finder'):(rc.card_ar||rc.title_ar||'الباحث الذكي')));
          dv1.appendChild(el('span','ts',en()?(rc.sub_en||'Search formulas, theorems and common mistakes.'):(rc.sub_ar||'ابحث في النظريات والقوانين والأخطاء الشائعة.')));
          a1.appendChild(dv1);tools2.appendChild(a1);
        }
        if(feats.library){
          var a2=el('a','tool t2');a2.href=toolHash(dc.slug,'library');
          var ti2=el('span','ti');ti2.setAttribute('aria-hidden','true');
          ti2.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h5v15H4zM10 5h5v15h-5zM16 6l4 1-3 13-4-1"/></svg>';
          a2.appendChild(ti2);
          var dv2=el('div',null);
          dv2.appendChild(el('small',null,'LIBRARY'));
          dv2.appendChild(el('b',null,L('مكتبة المساق','Course library')));
          dv2.appendChild(el('span','ts',L('ملفات PDF، ملخصات ومراجعات المساق.','PDF notes, summaries and reviews.')));
          a2.appendChild(dv2);tools2.appendChild(a2);
        }
        slot.appendChild(tools2);
      }
      if(feats.exam){
        var ex2=el('a','qb ex');ex2.href=toolHash(dc.slug,'exam');
        var ed2=el('div',null);ed2.appendChild(el('small',null,'EXAM'));
        ed2.appendChild(el('b',null,L('ابدأ اختبار المساق التفاعلي','Start the interactive course exam')));
        ex2.appendChild(ed2);ex2.appendChild(el('span','go',L('ابدأ','Start')));
        slot.appendChild(ex2);
      }
      if(feats.quiz){
        var qz2=el('a','qb');qz2.href=toolHash(dc.slug,'quiz');
        var qd2=el('div',null);qd2.appendChild(el('small',null,'QUICK QUIZ'));
        qd2.appendChild(el('b',null,L('كويز سريع: أسئلة عشوائية، نقاط وسلاسل','Quick quiz: random questions, points and streaks')));
        qz2.appendChild(qd2);qz2.appendChild(el('span','go',L('ابدأ','Start')));
        slot.appendChild(qz2);
      }
    }
  }

  /* ===== Course Bundle Loading & Caching ===== */
  function invalidate(slug){
    if(!slug){CMS.bundles={};return}
    delete CMS.bundles[normSlug(slug)];
  }

  function getBundle(slug){
    return CMS.bundles[normSlug(slug)]||null;
  }

  function loadCourseBundle(slug,force){
    var key=normSlug(slug);
    if(!sb||!window.OMEGA)return Promise.resolve(null);
    var dc=window.OMEGA.getDbCourse(slug);
    if(!dc)return Promise.resolve(null);
    if(!force&&CMS.bundles[key])return Promise.resolve(CMS.bundles[key]);
    if(!force&&CMS.inflight[key])return CMS.inflight[key];

    var p=Promise.all([
      sb.from('course_modules').select('*').eq('course_id',dc.id).order('order_index'),
      sb.from('lessons').select('*').eq('course_id',dc.id).order('order_index'),
      sb.from('assessments').select('*').eq('course_id',dc.id).order('order_index'),
      sb.from('assessment_questions').select('*').eq('course_id',dc.id).order('order_index'),
      sb.from('course_resources').select('*').eq('course_id',dc.id).order('order_index'),
      sb.from('course_reference_items').select('*').eq('course_id',dc.id).order('category_num').order('order_index')
    ]).then(function(res){
      var b={
        course:dc,
        modules:(res[0]&&!res[0].error&&res[0].data)?res[0].data:[],
        lessons:(res[1]&&!res[1].error&&res[1].data)?res[1].data:[],
        assessments:(res[2]&&!res[2].error&&res[2].data)?res[2].data:[],
        questions:(res[3]&&!res[3].error&&res[3].data)?res[3].data:[],
        resources:(res[4]&&!res[4].error&&res[4].data)?res[4].data:[],
        referenceItems:(res[5]&&!res[5].error&&res[5].data)?res[5].data:[],
        loadedAt:Date.now()
      };
      CMS.bundles[key]=b;
      delete CMS.inflight[key];
      try{window.dispatchEvent(new CustomEvent('omega:bundle',{detail:{slug:key}}))}catch(e){}
      return b;
    }).catch(function(e){
      console.warn('OmegaCMS bundle load:',e);
      delete CMS.inflight[key];
      return null;
    });
    CMS.inflight[key]=p;
    return p;
  }

  /* ===== Structured Data Getters (null => safe fallback to built-in data) ===== */
  function getCourseModulesData(slug){
    var b=getBundle(slug);
    if(!b)return null;
    var mods=b.modules.filter(function(m){return m.is_published!==false});
    var lss=b.lessons.filter(function(l){return l.is_published!==false});
    var qs=b.questions.filter(function(q){return q.is_published!==false});
    if(!mods.length&&!lss.length)return null;

    var pracAssIds={};
    b.assessments.forEach(function(a){if(a.kind==='practice')pracAssIds[a.id]=true});

    var out=[];
    var usedLessonIds={};
    mods.forEach(function(m){
      var ml=lss.filter(function(l){return l.module_id===m.id});
      ml.forEach(function(l){usedLessonIds[l.id]=true});
      var mq=qs.filter(function(q){
        return q.module_id===m.id&&(!q.assessment_id||pracAssIds[q.assessment_id]);
      });
      out.push({
        id:m.id,
        ar:m.title_ar||m.title_en||'',
        en:m.title_en||m.title_ar||'',
        descAr:m.description_ar||'',
        descEn:m.description_en||'',
        lessons:ml,
        questions:mq
      });
    });

    var ungrouped=lss.filter(function(l){return !usedLessonIds[l.id]});
    if(ungrouped.length){
      var uq=qs.filter(function(q){return !q.module_id&&(!q.assessment_id||pracAssIds[q.assessment_id])});
      out.push({
        id:'__ungrouped__',
        ar:mods.length?L('دروس إضافية','More lessons'):L('دروس المساق','Course lessons'),
        en:mods.length?'More lessons':'Course lessons',
        descAr:'',descEn:'',
        lessons:ungrouped,
        questions:uq
      });
    }
    return out;
  }

  function getLessonProgressKey(lesson){
    if(lesson.video_ref)return String(lesson.video_ref);
    if(lesson.provider==='youtube'&&lesson.video_url)return extractYoutubeId(lesson.video_url);
    return String(lesson.id);
  }

  function getQuizConfig(slug){
    var b=getBundle(slug);
    if(!b)return null;
    var quizAss=b.assessments.filter(function(a){return a.kind==='quiz'&&a.is_published!==false})[0]||null;
    var allMcqs=b.questions.filter(function(q){return q.is_published!==false&&q.q_type==='mcq'&&Array.isArray(q.options)&&q.options.length>=2});
    var mcqs=quizAss?allMcqs.filter(function(q){return q.assessment_id===quizAss.id}):allMcqs;
    if(!mcqs.length)mcqs=allMcqs;
    if(!mcqs.length)return null;
    var bank=mcqs.map(function(q){
      return {
        q:[q.prompt_ar||q.prompt_en||'',q.prompt_en||q.prompt_ar||''],
        c:q.code_snippet||'',
        o:Array.isArray(q.options)?q.options:[],
        a:Number(q.correct_index)||0,
        w:[q.explanation_ar||q.explanation_en||'',q.explanation_en||q.explanation_ar||'']
      };
    });
    return {
      assessment:quizAss,
      total:Math.min(bank.length,(quizAss&&quizAss.question_count)||10),
      time:(quizAss&&quizAss.question_time_seconds)||20,
      bank:bank
    };
  }

  function getExamConfig(slug){
    var b=getBundle(slug);
    if(!b)return null;
    var examAss=b.assessments.filter(function(a){return a.kind==='exam'&&a.is_published!==false})[0]||null;
    var hasDedicated=!!(examAss&&b.questions.some(function(x){return x.is_published!==false&&x.q_type!=='mcq'&&x.assessment_id===examAss.id}));
    var qs=b.questions.filter(function(q){
      if(q.is_published===false||q.q_type==='mcq')return false;
      if(hasDedicated)return q.assessment_id===examAss.id;
      return !q.assessment_id&&(q.q_type==='out'||q.q_type==='err'||q.q_type==='code'||q.q_type==='essay');
    });
    if(!qs.length)return null;
    var pools={out:[],err:[],code:[],essay:[]};
    var cfg=(examAss&&examAss.config)||{};
    var pts=Object.assign({out:4,err:4,code:8,essay:10},cfg.pts||{});
    var cnt=Object.assign({out:8,err:7,code:5,essay:5},cfg.cnt||{});
    qs.forEach(function(q){
      var k=(q.q_type==='out'||q.q_type==='err'||q.q_type==='code'||q.q_type==='essay')?q.q_type:'essay';
      pools[k].push({
        k:k,
        p:[q.prompt_ar||q.prompt_en||'',q.prompt_en||q.prompt_ar||''],
        c:q.code_snippet||'',
        a:q.answer_code||'',
        n:[q.explanation_ar||q.explanation_en||'',q.explanation_en||q.explanation_ar||''],
        marks:(q.marks!=null&&Number(q.marks)>0)?Number(q.marks):(Number(pts[k])||4)
      });
    });
    return {
      assessment:examAss,
      duration:((examAss&&examAss.duration_minutes)||50)*60,
      pts:pts,
      cnt:cnt,
      pools:pools
    };
  }

  function getResources(slug){
    var b=getBundle(slug);
    if(!b||!b.resources.length)return null;
    var list=b.resources.filter(function(r){return r.is_published!==false});
    if(!list.length)return null;
    return list.map(function(r){
      return {
        f:r.file_url,
        img:r.cover_url||'assets/library/math291-lab1.webp',
        tag:[r.tag_ar||r.tag_en||r.file_type||'PDF',r.tag_en||r.tag_ar||r.file_type||'PDF'],
        pg:r.pages||0,
        sz:r.file_size||'',
        ft:r.file_type||'PDF',
        t:[r.title_ar||r.title_en||'',r.title_en||r.title_ar||''],
        d:[r.description_ar||r.description_en||'',r.description_en||r.description_ar||'']
      };
    });
  }

  function getReferenceData(slug){
    var b=getBundle(slug);
    if(!b||!b.referenceItems.length)return null;
    var list=b.referenceItems.filter(function(r){return r.is_published!==false});
    if(!list.length)return null;
    var cats={};
    var items=list.map(function(r){
      var cn=Number(r.category_num)||1;
      if(!cats[cn]){
        cats[cn]=[r.category_ar||('قسم '+cn),r.category_en||('Section '+cn)];
      }
      return {
        n:r.name,
        l:cn,
        p:r.dependency||'',
        k:r.keywords||'',
        d:[r.description_ar||r.description_en||'',r.description_en||r.description_ar||''],
        f:Array.isArray(r.forms)?r.forms:[],
        e:Array.isArray(r.example)?r.example:null,
        m:Array.isArray(r.mistakes)?r.mistakes:[]
      };
    });
    return {
      config:(b.course&&b.course.reference_config)||{},
      categories:cats,
      items:items
    };
  }

  /* ===== Universal Lesson Row Renderer (YouTube / Bunny / VdoCipher / Embed / Article) ===== */
  function renderLessonBlock(lesson,courseSlug,idx,isWatched,onToggle){
    var wrap=el('div','lwrap');
    var key=getLessonProgressKey(lesson);
    var title=en()?(lesson.title_en||lesson.title_ar||lesson.title||('Lesson '+(idx+1))):(lesson.title_ar||lesson.title||lesson.title_en||('الدرس '+(idx+1)));

    if(lesson.content_type==='article'||lesson.content_type==='note'){
      var row=el('div','vrow');
      var det=el('details','lart');
      var sum=el('summary','ls');
      sum.appendChild(el('span','ln',lesson.content_type==='note'?'✎':'📄'));
      sum.appendChild(el('span','lt',title));
      sum.appendChild(el('span','pl','⌄'));
      det.appendChild(sum);
      var body=el('div','lartb');
      var txt=en()?(lesson.body_en||lesson.body_ar||lesson.description_en||''):(lesson.body_ar||lesson.body_en||lesson.description_ar||'');
      body.appendChild(el('p',null,txt));
      det.appendChild(body);
      row.appendChild(det);

      var wb=el('button','wb'+(isWatched?' on':''),isWatched?L('✓ شفته','✓ Done'):L('علّم كمكتمل','Mark done'));
      wb.type='button';wb.setAttribute('aria-pressed',isWatched?'true':'false');
      wb.addEventListener('click',function(){onToggle(key,courseSlug)});
      row.appendChild(wb);
      wrap.appendChild(row);
      return wrap;
    }

    var prov=lesson.provider||'youtube';
    var vRow=el('div','vrow');
    if(prov==='bunny'||prov==='vdocipher'||prov==='embed'){
      var embedUrl=lesson.video_url||'';
      var btn=el('button','ls lbtn');btn.type='button';
      btn.appendChild(el('span','ln',String(idx+1).padStart(2,'0')));
      btn.appendChild(el('span','lt',title+(lesson.duration_minutes?' · '+lesson.duration_minutes+' '+L('د','min'):'')));
      btn.appendChild(el('span','pl','▶'));
      vRow.appendChild(btn);

      var wb2=el('button','wb'+(isWatched?' on':''),isWatched?L('✓ شفته','✓ Watched'):L('علّم كمشاهد','Mark watched'));
      wb2.type='button';wb2.setAttribute('aria-pressed',isWatched?'true':'false');
      wb2.addEventListener('click',function(){onToggle(key,courseSlug)});
      vRow.appendChild(wb2);
      wrap.appendChild(vRow);

      var box=el('div','vframe');box.hidden=true;
      btn.addEventListener('click',function(){
        box.hidden=!box.hidden;
        if(!box.hidden&&!box.firstChild&&embedUrl){
          var ifr=document.createElement('iframe');
          ifr.src=embedUrl;
          ifr.setAttribute('allow','accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen');
          ifr.setAttribute('allowfullscreen','');
          ifr.loading='lazy';
          box.appendChild(ifr);
        }
      });
      wrap.appendChild(box);
      return wrap;
    }

    // Default: YouTube / external video link
    var ytUrl=lesson.video_url||(lesson.video_ref?('https://youtu.be/'+lesson.video_ref):'#');
    var a=el('a','ls');a.href=ytUrl;a.target='_blank';a.rel='noopener noreferrer';
    a.appendChild(el('span','ln',idx!=null?String(idx+1).padStart(2,'0'):'▶'));
    var ltSpan=el('span','lt',title+(lesson.duration_minutes?' · '+lesson.duration_minutes+' '+L('د','min'):''));
    var lDesc=en()?(lesson.description_en||lesson.description_ar||''):(lesson.description_ar||lesson.description_en||'');
    if(lDesc){var sm=el('small','lsub',lDesc);ltSpan.appendChild(sm)}
    a.appendChild(ltSpan);
    a.appendChild(el('span','pl',prov==='youtube'?'▶':'↗'));
    vRow.appendChild(a);

    var wb3=el('button','wb'+(isWatched?' on':''),isWatched?L('✓ شفته','✓ Watched'):L('علّم كمشاهد','Mark watched'));
    wb3.type='button';wb3.setAttribute('aria-pressed',isWatched?'true':'false');
    wb3.addEventListener('click',function(){onToggle(key,courseSlug)});
    vRow.appendChild(wb3);
    wrap.appendChild(vRow);
    return wrap;
  }

  /* ===== Render Practice Question Card (matches Math 291 exact style) ===== */
  var QKIND={
    out:['ماذا يطبع؟','Output / describe'],
    err:['اكتشف الخطأ','Find the error'],
    code:['اكتب الكود','Write the code'],
    essay:['سؤال مقالي','Question'],
    mcq:['اختيار من متعدد','Multiple choice']
  };

  function renderPracticeQuestion(q,idx){
    var d=el('div','qq'),top=el('div','qt');
    top.appendChild(el('span','qn',String(idx+1)));
    var kl=QKIND[q.q_type]||QKIND.essay;
    top.appendChild(el('span','qk',en()?kl[1]:kl[0]));
    d.appendChild(top);
    d.appendChild(el('p','qp',en()?(q.prompt_en||q.prompt_ar):(q.prompt_ar||q.prompt_en)));
    if(q.code_snippet)d.appendChild(el('pre','cd',q.code_snippet));

    if(q.q_type==='mcq'&&Array.isArray(q.options)&&q.options.length>=2){
      var ops=el('div','opts');ops.style.marginTop='10px';
      var fb=el('div','fb');fb.hidden=true;
      var cor=Number(q.correct_index)||0;
      var btns=[];
      q.options.forEach(function(o,oi){
        var b=el('button','opt');b.type='button';
        b.appendChild(el('span','kb',String(oi+1)));
        var tx=el('span','ot'+(typeof o==='string'?' mono':''),P(o));b.appendChild(tx);
        b.addEventListener('click',function(){
          btns.forEach(function(x,xi){
            x.disabled=true;
            if(xi===cor)x.classList.add('good');
            else if(xi===oi)x.classList.add('bad');
            else x.classList.add('dim');
          });
          var ok=(oi===cor);
          fb.hidden=false;fb.className='fb '+(ok?'yes':'no');fb.textContent='';
          fb.appendChild(el('b',null,ok?L('إجابة صحيحة!','Correct!'):L('إجابة غير دقيقة','Not quite')));
          var exp0=en()?(q.explanation_en||q.explanation_ar):(q.explanation_ar||q.explanation_en);
          if(exp0)fb.appendChild(el('p',null,exp0));
        });
        btns.push(b);ops.appendChild(b);
      });
      d.appendChild(ops);d.appendChild(fb);
      return d;
    }

    var de=el('details','an');
    de.appendChild(el('summary',null,L('إظهار الجواب','Show answer')));
    var ab=el('div','ab');
    if(q.answer_code)ab.appendChild(el('pre','cd ok',q.answer_code));
    var exp=en()?(q.explanation_en||q.explanation_ar):(q.explanation_ar||q.explanation_en);
    if(exp)ab.appendChild(el('p','qa',exp));
    de.appendChild(ab);d.appendChild(de);
    return d;
  }

  /* ===== Universal Dynamic Course View (#course/<slug>) ===== */
  function renderDynamicCourse(container,slug){
    if(!container||!window.OMEGA)return;
    container.textContent='';
    var bk=el('a','btn',L('رجوع','Back'));bk.href='#';container.appendChild(bk);

    var dc=window.OMEGA.getDbCourse(slug);
    if(!dc){
      var nf=el('div','empty',L('المساق غير موجود أو لم يُنشر بعد.','Course not found or not published yet.'));
      nf.style.marginTop='24px';container.appendChild(nf);return;
    }

    var u=window.OMEGA.user();
    var title=dc.title||dc.slug;
    var desc=en()?(dc.description_en||dc.description||dc.description_ar||''):(dc.description_ar||dc.description||dc.description_en||'');

    var dh=el('div','dh');dh.style.marginTop='26px';
    var dl=el('div',null);
    if(dc.badge_ar||dc.badge_en)dl.appendChild(el('span','qbadge',en()?(dc.badge_en||dc.badge_ar):(dc.badge_ar||dc.badge_en)));
    dl.appendChild(el('h2',null,title));
    if(desc)dl.appendChild(el('p',null,desc));
    if(dc.instructor_label){
      var w2=el('div','who2');
      if(dc.instructor_avatar){var im=el('img','ia s');im.src=dc.instructor_avatar;im.alt=dc.instructor_label;w2.appendChild(im)}
      var sp=el('span',null);sp.appendChild(el('b',null,dc.instructor_label));
      sp.appendChild(el('small',null,L('معلم المساق · Omega','Course instructor · Omega')));
      w2.appendChild(sp);dl.appendChild(w2);
    }
    if(dc.playlist_url){
      var pl=el('a','btn',L('القائمة كاملة على يوتيوب','Full playlist on YouTube'));
      pl.href=dc.playlist_url;pl.target='_blank';pl.rel='noopener noreferrer';pl.style.cssText='margin-top:14px;display:inline-block';
      dl.appendChild(pl);
    }
    dh.appendChild(dl);container.appendChild(dh);

    if(!window.OMEGA.hasAccess(slug)){
      container.appendChild(window.OMEGA.buildLockBox(slug,title));
      return;
    }

    if(window.OMEGA.isAdmin()&&window.OMEGA.isCoursePaid(slug)){
      var an=el('div','hint');an.style.marginBottom='16px';
      an.appendChild(el('span',null,L('معاينة الأدمن: هذا المساق مضبوط حالياً كـ "مدفوع" للطلاب غير المشتركين.','Admin preview: this course is currently set to Paid for non-enrolled students.')));
      var ab=el('a','btn',L('إدارة المساقات','Manage courses'));ab.href='#dashboard';an.appendChild(ab);
      container.appendChild(an);
    }

    var feats=dc.features||{};
    if(feats.reference||feats.library){
      var tools=el('div','tools');
      if(feats.reference){
        var rc=dc.reference_config||{};
        var t1=el('a','tool');t1.href=toolHash(dc.slug,'commands');
        var ti1=el('span','ti');ti1.setAttribute('aria-hidden','true');
        ti1.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
        t1.appendChild(ti1);
        var d1=el('div',null);
        d1.appendChild(el('small',null,rc.badge||'SMART FINDER'));
        d1.appendChild(el('b',null,en()?(rc.card_en||rc.title_en||'Smart finder'):(rc.card_ar||rc.title_ar||'الباحث الذكي')));
        d1.appendChild(el('span','ts',en()?(rc.sub_en||'Search formulas, rules, commands and common mistakes.'):(rc.sub_ar||'ابحث في القوانين والأوامر والأخطاء الشائعة.')));
        t1.appendChild(d1);tools.appendChild(t1);
      }
      if(feats.library){
        var t2=el('a','tool t2');t2.href=toolHash(dc.slug,'library');
        var ti2=el('span','ti');ti2.setAttribute('aria-hidden','true');
        ti2.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h5v15H4zM10 5h5v15h-5zM16 6l4 1-3 13-4-1"/></svg>';
        t2.appendChild(ti2);
        var d2=el('div',null);
        d2.appendChild(el('small',null,'LIBRARY'));
        d2.appendChild(el('b',null,L('مكتبة المساق','Course library')));
        d2.appendChild(el('span','ts',L('ملفات PDF، ملخصات ومراجعات المساق.','PDF notes, summaries and reviews.')));
        t2.appendChild(d2);tools.appendChild(t2);
      }
      container.appendChild(tools);
    }

    if(feats.exam){
      var exb=el('a','qb ex');exb.href=toolHash(dc.slug,'exam');
      var ed=el('div',null);ed.appendChild(el('small',null,'EXAM'));
      ed.appendChild(el('b',null,L('ابدأ اختبار المساق التفاعلي','Start the interactive course exam')));
      exb.appendChild(ed);exb.appendChild(el('span','go',L('ابدأ','Start')));
      container.appendChild(exb);
    }
    if(feats.quiz){
      var qzb=el('a','qb');qzb.href=toolHash(dc.slug,'quiz');
      var qd=el('div',null);qd.appendChild(el('small',null,'QUICK QUIZ'));
      qd.appendChild(el('b',null,L('كويز سريع: أسئلة عشوائية، نقاط وسلاسل','Quick quiz: random questions, points and streaks')));
      qzb.appendChild(qd);qzb.appendChild(el('span','go',L('ابدأ','Start')));
      container.appendChild(qzb);
    }

    var b=getBundle(slug);
    if(!b){
      container.appendChild(el('div','empty',L('جاري تحميل محتوى المساق...','Loading course content...')));
      loadCourseBundle(slug).then(function(){
        if(!container.hidden)renderDynamicCourse(container,slug);
      });
      return;
    }

    var mods=getCourseModulesData(slug);
    var totalLessons=0,watchedLessons=0;
    if(mods){
      mods.forEach(function(m){
        m.lessons.forEach(function(l){
          totalLessons++;
          if(u&&u.w[getLessonProgressKey(l)])watchedLessons++;
        });
      });
    }
    if(totalLessons>0){
      var pcbar=el('div','pcbar'),pb=el('div','pb'),pi=el('i');
      pi.style.width=Math.round(watchedLessons/totalLessons*100)+'%';
      pb.appendChild(pi);pcbar.appendChild(pb);
      pcbar.appendChild(el('span',null,watchedLessons+' / '+totalLessons+' '+L('دروس','lessons')));
      container.appendChild(pcbar);
    }

    if(!u){
      var hint=el('div','hint');hint.style.marginBottom='18px';
      hint.appendChild(el('span',null,L('سجّل دخول لتتابع تقدمك بالمساق وتحفظ نتائج الاختبار.','Sign in to track your progress and save your exam results.')));
      var hb=el('button','btn p',L('دخول','Sign in'));hb.type='button';hb.addEventListener('click',function(){window.OMEGA.open('in')});
      hint.appendChild(hb);container.appendChild(hint);
    }

    var lsl=el('div','cg lsl');
    if(!mods||!mods.length){
      lsl.appendChild(el('div','empty',L('لم تُضف دروس لهذا المساق بعد. ستظهر هنا فور إضافتها من لوحة التحكم.','No lessons added to this course yet. They will appear here once added from the dashboard.')));
    }else{
      var globalIdx=0;
      mods.forEach(function(m){
        var g=el('section','lab');
        g.appendChild(el('h3','lh',en()?m.en:m.ar));
        var md=en()?(m.descEn||m.descAr):(m.descAr||m.descEn);
        if(md)g.appendChild(el('p','qa',md));
        m.lessons.forEach(function(ls){
          var k=getLessonProgressKey(ls);
          var on=!!(u&&u.w[k]);
          g.appendChild(renderLessonBlock(ls,normSlug(slug),globalIdx++,on,function(vid,cs){
            window.OMEGA.toggleWatch(vid,cs);
          }));
        });
        if(m.questions&&m.questions.length){
          g.appendChild(el('h4','qh',L('أسئلة تدريبية','Practice questions')+' · '+m.questions.length));
          m.questions.forEach(function(q,qi){g.appendChild(renderPracticeQuestion(q,qi))});
        }
        lsl.appendChild(g);
      });
    }
    container.appendChild(lsl);
  }

  /* ===== Dynamic Homepage #courses Grid ===== */
  function renderHomeCourses(dbCourses){
    var grid=document.querySelector('#courses .cgrid');
    if(!grid||!dbCourses||!dbCourses.length)return;
    var visible=dbCourses.filter(function(c){return (c.status||'published')!=='draft'});
    if(!visible.length)return;

    var sorted=visible.slice().sort(function(a,b){
      var sa=(a.status||'published')==='published'?0:1;
      var sb_=(b.status||'published')==='published'?0:1;
      if(sa!==sb_)return sa-sb_;
      var da=Number(a.display_order)||100,db=Number(b.display_order)||100;
      if(da!==db)return da-db;
      return String(a.title||'').localeCompare(String(b.title||''));
    });

    grid.textContent='';
    sorted.forEach(function(c){
      var st=c.status||'published';
      if(st==='coming_soon'){
        var d=el('div','cc3 soon rv in');
        d.appendChild(el('span','bd',L('قريباً','COMING SOON')));
        d.appendChild(el('h3',null,c.title||c.slug));
        d.appendChild(el('p',null,c.instructor_label||L('قريباً على Omega','Coming soon on Omega')));
        grid.appendChild(d);
        return;
      }
      var a=el('a','cc3 rv in');
      a.href=courseHash(c.slug);
      a.style.setProperty('--g1',c.gradient_from||'var(--v)');
      a.style.setProperty('--g2',c.gradient_to||'var(--m)');
      if(c.is_paid){
        var pb=el('span','pbadge',Number(c.price)>0?(L('مدفوع · ','Paid · ')+formatPrice(c.price)):L('مدفوع','Paid'));
        a.appendChild(pb);
      }
      a.appendChild(el('span','bd',en()?(c.badge_en||c.badge_ar||'VIDEO COURSE'):(c.badge_ar||c.badge_en||'مساق فيديو')));
      a.appendChild(el('h3',null,c.title||c.slug));
      a.appendChild(el('p',null,en()?(c.description_en||c.description||c.description_ar||''):(c.description_ar||c.description||c.description_en||'')));
      if(c.instructor_label){
        var who=el('span','who');
        if(c.instructor_avatar){var im=document.createElement('img');im.src=c.instructor_avatar;im.alt='';who.appendChild(im)}
        who.appendChild(el('b',null,c.instructor_label));
        a.appendChild(who);
      }
      a.appendChild(el('span','go',L('افتح المساق','Open course')));
      grid.appendChild(a);
    });
  }

  /* ===== Phase 1: Migration Stats & Idempotent One-Click Migration ===== */
  function countTable(table){
    return sb.from(table).select('*',{count:'exact',head:true}).then(function(r){
      if(r.error)return {ok:false,count:0,err:r.error.message};
      return {ok:true,count:r.count||0};
    }).catch(function(e){return {ok:false,count:0,err:String(e)}});
  }

  function getMigrationStats(){
    if(!sb)return Promise.resolve(null);
    var tables=['course_modules','lessons','assessments','assessment_questions','course_resources','course_reference_items','site_content'];
    return Promise.all(tables.map(countTable)).then(function(res){
      var out={schemaReady:true,counts:{},errors:[]};
      tables.forEach(function(t,i){
        out.counts[t]=res[i].count;
        if(!res[i].ok){out.schemaReady=false;out.errors.push(t+': '+res[i].err)}
      });
      CMS.stats=out;
      return out;
    });
  }

  function runMigration(onLog){
    if(!sb||!window.OMEGA||!window.OMEGA.isAdmin())return Promise.resolve({ok:false});
    if(CMS.migrating)return Promise.resolve({ok:false});
    CMS.migrating=true;
    CMS.logs=[];
    function log(msg,isErr){
      CMS.logs.push({msg:msg,err:!!isErr});
      if(onLog)onLog(CMS.logs);
    }

    var DEF=window.OMEGA_DEFAULTS||{};
    var mathCourse=window.OMEGA.getDbCourse('math291');
    var preCourse=window.OMEGA.getDbCourse('precalc');
    var raCourse=window.OMEGA.getDbCourse('realanalysis');

    // 1) Site content defaults
    var siteRows=[
      {key:'hero.subtitle',section:'hero',label_ar:'شعار المنصة في الواجهة',ar:'منصة المساقات الجامعية',en:'The university courses platform'},
      {key:'hero.tagline',section:'hero',label_ar:'الوصف الرئيسي أسفل الشعار',ar:'معلمون متخصصون بيشرحوا المساقات الجامعية بوضوح، خطوة بخطوة.',en:'Specialist teachers explain university courses clearly, step by step.'},
      {key:'work.title',section:'work',label_ar:'عنوان قسم كيف بتشتغل Omega',ar:'كيف بتشتغل Omega',en:'How Omega works'},
      {key:'work.sub',section:'work',label_ar:'وصف قسم كيف بتشتغل Omega',ar:'المعلمون بيقدموا شروحات مرتبة للمساقات الجامعية، والطالب بيشاهد ويعيد ويتدرب بالسرعة اللي تناسبه.',en:'Teachers present structured explanations of university courses. Students watch, replay and practice at their own pace.'},
      {key:'courses.title',section:'courses',label_ar:'عنوان قسم المساقات',ar:'المساقات',en:'Courses'},
      {key:'courses.sub',section:'courses',label_ar:'وصف قسم المساقات',ar:'اختار مساق وابدأ التعلم.',en:'Pick a course and start learning.'},
      {key:'cta.title',section:'cta',label_ar:'نص البنر السفلي',ar:'تعلّمها بالطريقة الواضحة.',en:'Learn it the clear way.'}
    ];

    log(L('1/5 ترحيل نصوص الموقع الأساسية (site_content)...','1/5 Migrating site texts (site_content)...'));
    return sb.from('site_content').upsert(siteRows,{onConflict:'key',ignoreDuplicates:true}).then(function(r){
      if(r.error)throw new Error('site_content: '+r.error.message);
      log(L('✓ تم تجهيز نصوص الموقع ('+siteRows.length+' مفاتيح).','✓ Site content ready ('+siteRows.length+' keys).'));
    }).then(function(){
      // 2) Math 291: modules, lessons, practice questions
      if(!mathCourse){log(L('⚠ لم يتم العثور على مساق math291 في جدول courses.','⚠ math291 not found in courses table.'),true);return}
      log(L('2/5 ترحيل وحدات وفيديوهات وأسئلة Math 291...','2/5 Migrating Math 291 modules, lessons & practice...'));
      return sb.from('course_modules').select('id,order_index,title_ar').eq('course_id',mathCourse.id).order('order_index').then(function(mRes){
        if(mRes.error)throw new Error('course_modules: '+mRes.error.message);
        var existingMods=mRes.data||[];
        var labs=DEF.LABS||[];
        var pMods=Promise.resolve(existingMods);
        if(!existingMods.length&&labs.length){
          var modPayload=labs.map(function(lb,i){
            return {course_id:mathCourse.id,title_ar:lb.ar,title_en:lb.en,order_index:i+1,is_published:true};
          });
          pMods=sb.from('course_modules').insert(modPayload).select('id,order_index,title_ar').order('order_index').then(function(ins){
            if(ins.error)throw new Error('insert modules: '+ins.error.message);
            return ins.data||[];
          });
        }
        return pMods.then(function(mods){
          // Lessons for Math 291
          return sb.from('lessons').select('id,video_ref,video_url').eq('course_id',mathCourse.id).then(function(lRes){
            if(lRes.error)throw new Error('lessons: '+lRes.error.message);
            var existingRefs={};
            (lRes.data||[]).forEach(function(x){
              if(x.video_ref)existingRefs[x.video_ref]=true;
              if(x.video_url)existingRefs[extractYoutubeId(x.video_url)]=true;
            });
            var toInsert=[];
            var ord=1;
            labs.forEach(function(lb,li){
              var modId=mods[li]?mods[li].id:null;
              lb.v.forEach(function(vid,vi){
                if(!existingRefs[vid]){
                  var arT='شاهد الفيديو'+(lb.v.length>1?' · الجزء '+(vi+1):'');
                  var enT='Watch the video'+(lb.v.length>1?' · Part '+(vi+1):'');
                  toInsert.push({
                    course_id:mathCourse.id,
                    module_id:modId,
                    title:arT,
                    title_ar:arT,
                    title_en:enT,
                    content_type:'video',
                    provider:'youtube',
                    video_ref:vid,
                    video_url:'https://youtu.be/'+vid,
                    order_index:ord,
                    is_free_preview:true,
                    is_published:true
                  });
                }
                ord++;
              });
            });
            var pL=toInsert.length?sb.from('lessons').insert(toInsert).then(function(ir){if(ir.error)throw new Error('insert math291 lessons: '+ir.error.message)}):Promise.resolve();
            return pL.then(function(){
              // Practice questions for Math 291
              return sb.from('assessment_questions').select('id',{count:'exact',head:true}).eq('course_id',mathCourse.id).is('assessment_id',null).then(function(qCnt){
                if(qCnt.error)throw new Error('practice count: '+qCnt.error.message);
                if((qCnt.count||0)>0)return;
                var qRows=[];
                var qOrd=1;
                labs.forEach(function(lb,li){
                  var modId=mods[li]?mods[li].id:null;
                  (lb.q||[]).forEach(function(q){
                    var k=q[0];
                    qRows.push({
                      course_id:mathCourse.id,
                      assessment_id:null,
                      module_id:modId,
                      q_type:k,
                      prompt_ar:q[1][0]||'',
                      prompt_en:q[1][1]||'',
                      code_snippet:q[2]||null,
                      answer_code:q[3]||null,
                      explanation_ar:(q[4]&&q[4][0])||null,
                      explanation_en:(q[4]&&q[4][1])||null,
                      marks:k==='code'?8:4,
                      order_index:qOrd++,
                      is_published:true
                    });
                  });
                });
                if(!qRows.length)return;
                return sb.from('assessment_questions').insert(qRows).then(function(iq){
                  if(iq.error)throw new Error('insert practice questions: '+iq.error.message);
                });
              });
            });
          });
        });
      }).then(function(){
        log(L('✓ تم ترحيل لابات وفيديوهات وأسئلة Math 291 التدريبية.','✓ Math 291 labs, videos & practice migrated.'));
      });
    }).then(function(){
      // 3) Math 291 Quick Quiz + Midterm Exam + Library + Command Finder
      if(!mathCourse)return;
      log(L('3/5 ترحيل كويز واختبار الميد ومكتبة وباحث أوامر Math 291...','3/5 Migrating Math 291 quiz, exam, library & command finder...'));
      var assPayload=[
        {
          course_id:mathCourse.id,slug:'quick-quiz',kind:'quiz',
          title_ar:'اختبار الميد التفاعلي',title_en:'Interactive Midterm Quiz',
          description_ar:'10 أسئلة عشوائية من مراجعة Maple. 20 ثانية لكل سؤال.',
          description_en:'10 random questions from the Maple review. 20 seconds each.',
          badge:'MIDTERM QUIZ',duration_minutes:null,question_time_seconds:20,question_count:10,
          config:{},order_index:1,is_published:true
        },
        {
          course_id:mathCourse.id,slug:'midterm-exam',kind:'exam',
          title_ar:'اختبار الميد: 50 دقيقة',title_en:'Midterm Exam: 50 minutes',
          description_ar:'محاكاة لاختبار الميد بنفس أسلوب أسئلة السنوات والسلايد ومراجعة الميد.',
          description_en:'A midterm simulation in the style of the past-year, slide and review questions.',
          badge:'MIDTERM EXAM',duration_minutes:50,question_time_seconds:null,question_count:20,
          config:{pts:{out:4,err:4,code:8},cnt:{out:8,err:7,code:5}},order_index:2,is_published:true
        }
      ];
      return sb.from('assessments').upsert(assPayload,{onConflict:'course_id,slug'}).select('id,slug').then(function(aRes){
        if(aRes.error)throw new Error('assessments: '+aRes.error.message);
        var quizRow=(aRes.data||[]).filter(function(x){return x.slug==='quick-quiz'})[0];
        var pQuiz=Promise.resolve();
        if(quizRow&&(DEF.QUIZ_BANK||[]).length){
          pQuiz=sb.from('assessment_questions').select('id',{count:'exact',head:true}).eq('assessment_id',quizRow.id).then(function(qc){
            if((qc.count||0)>0)return;
            var rows=DEF.QUIZ_BANK.map(function(item,i){
              return {
                course_id:mathCourse.id,
                assessment_id:quizRow.id,
                q_type:'mcq',
                prompt_ar:item.q[0]||'',
                prompt_en:item.q[1]||'',
                code_snippet:item.c||null,
                options:item.o,
                correct_index:item.a,
                explanation_ar:(item.w&&item.w[0])||null,
                explanation_en:(item.w&&item.w[1])||null,
                marks:10,
                order_index:i+1,
                is_published:true
              };
            });
            return sb.from('assessment_questions').insert(rows).then(function(ir){
              if(ir.error)throw new Error('insert quiz bank: '+ir.error.message);
            });
          });
        }
        // Library
        var pLib=sb.from('course_resources').select('file_url').eq('course_id',mathCourse.id).then(function(lr){
          if(lr.error)throw new Error('resources: '+lr.error.message);
          var has={};(lr.data||[]).forEach(function(x){has[x.file_url]=true});
          var rows=[];
          (DEF.LIBRARY||[]).forEach(function(it,i){
            if(has[it.f])return;
            rows.push({
              course_id:mathCourse.id,
              title_ar:it.t[0],title_en:it.t[1],
              description_ar:it.d[0],description_en:it.d[1],
              tag_ar:it.tag[0],tag_en:it.tag[1],
              file_url:it.f,cover_url:it.img,file_type:'PDF',
              pages:it.pg||null,file_size:it.sz||null,
              is_free_preview:false,order_index:i+1,is_published:true
            });
          });
          if(!rows.length)return;
          return sb.from('course_resources').insert(rows).then(function(ir){
            if(ir.error)throw new Error('insert resources: '+ir.error.message);
          });
        });
        // Command Finder
        var pRef=sb.from('course_reference_items').select('name').eq('course_id',mathCourse.id).then(function(rr){
          if(rr.error)throw new Error('ref items: '+rr.error.message);
          var has={};(rr.data||[]).forEach(function(x){has[x.name]=true});
          var labNames={1:['لاب 1','Lab 1'],2:['لاب 2','Lab 2'],3:['لاب 3','Lab 3'],4:['لاب 4','Lab 4']};
          var rows=[];
          (DEF.CMDS||[]).forEach(function(c,i){
            if(has[c.n])return;
            var ln=labNames[c.l]||['لاب '+c.l,'Lab '+c.l];
            rows.push({
              course_id:mathCourse.id,
              name:c.n,
              category_num:c.l||1,
              category_ar:ln[0],category_en:ln[1],
              dependency:c.p||null,
              keywords:c.k||'',
              description_ar:c.d[0],description_en:c.d[1],
              forms:c.f||[],
              example:c.e||null,
              mistakes:c.m||[],
              order_index:i+1,is_published:true
            });
          });
          if(!rows.length)return;
          return sb.from('course_reference_items').insert(rows).then(function(ir){
            if(ir.error)throw new Error('insert ref items: '+ir.error.message);
          });
        });
        return Promise.all([pQuiz,pLib,pRef]);
      }).then(function(){
        log(L('✓ تم ترحيل الكويز، الميد، المكتبة (7 ملفات)، وباحث أوامر Maple (37 أمراً).','✓ Quiz, Midterm, Library (7 PDFs) & Maple Command Finder (37 items) migrated.'));
      });
    }).then(function(){
      // 4) Pre Calculus (21 videos)
      function migrateVideoCourse(courseObj,vids,label){
        if(!courseObj||!vids||!vids.length)return Promise.resolve();
        return sb.from('course_modules').select('id').eq('course_id',courseObj.id).order('order_index').then(function(mr){
          if(mr.error)throw new Error(label+' modules: '+mr.error.message);
          var pM=(mr.data&&mr.data.length)?Promise.resolve(mr.data[0].id):sb.from('course_modules').insert({
            course_id:courseObj.id,title_ar:'دروس المساق',title_en:'Course lessons',order_index:1,is_published:true
          }).select('id').single().then(function(ins){
            if(ins.error)throw new Error(label+' insert module: '+ins.error.message);
            return ins.data.id;
          });
          return pM.then(function(modId){
            return sb.from('lessons').select('video_ref,video_url').eq('course_id',courseObj.id).then(function(lr){
              if(lr.error)throw new Error(label+' lessons: '+lr.error.message);
              var has={};
              (lr.data||[]).forEach(function(x){
                if(x.video_ref)has[x.video_ref]=true;
                if(x.video_url)has[extractYoutubeId(x.video_url)]=true;
              });
              var rows=[];
              vids.forEach(function(vid,i){
                if(has[vid])return;
                rows.push({
                  course_id:courseObj.id,
                  module_id:modId,
                  title:'الدرس '+(i+1),
                  title_ar:'الدرس '+(i+1),
                  title_en:'Lesson '+(i+1),
                  content_type:'video',
                  provider:'youtube',
                  video_ref:vid,
                  video_url:'https://youtu.be/'+vid,
                  order_index:i+1,
                  is_free_preview:true,
                  is_published:true
                });
              });
              if(!rows.length)return;
              return sb.from('lessons').insert(rows).then(function(ir){
                if(ir.error)throw new Error(label+' insert lessons: '+ir.error.message);
              });
            });
          });
        });
      }
      log(L('4/5 ترحيل فيديوهات Pre Calculus (21 فيديو)...','4/5 Migrating Pre Calculus videos (21 videos)...'));
      return migrateVideoCourse(preCourse,DEF.PRE||[],'Pre Calculus').then(function(){
        log(L('✓ تم ترحيل Pre Calculus بنجاح.','✓ Pre Calculus migrated.'));
        log(L('5/5 ترحيل فيديوهات Real Analysis 1 (37 فيديو)...','5/5 Migrating Real Analysis 1 videos (37 videos)...'));
        return migrateVideoCourse(raCourse,DEF.RA||[],'Real Analysis 1');
      }).then(function(){
        log(L('✓ تم ترحيل Real Analysis 1 بنجاح. اكتملت المرحلة 1!','✓ Real Analysis 1 migrated. Phase 1 complete!'));
      });
    }).then(function(){
      invalidate();
      return Promise.all([loadSiteContent(),getMigrationStats()]);
    }).then(function(){
      CMS.migrating=false;
      try{window.dispatchEvent(new Event('omega:state'))}catch(e){}
      return {ok:true};
    }).catch(function(err){
      CMS.migrating=false;
      log(L('✗ خطأ أثناء الترحيل: ','✗ Migration error: ')+(err&&err.message?err.message:String(err)),true);
      return getMigrationStats().then(function(){return {ok:false,err:err}});
    });
  }

  /* ===== Admin Tab: Phase 1 CMS Engine & Migration UI ===== */
  function renderEngineTab(container){
    if(!container)return;
    container.textContent='';
    var st=CMS.stats;

    var box=el('div','qenr');
    box.appendChild(el('h4',null,L('محرك المحتوى الديناميكي (المرحلة 1)','Dynamic CMS Engine (Phase 1)')));
    box.appendChild(el('p','qa',L(
      'يقوم هذا المحرك بنقل محتوى المنصة الحالي (لابات وفيديوهات وأسئلة وكويز وميد ومكتبة وباحث أوامر Math 291 + فيديوهات Pre Calculus و Real Analysis 1 + نصوص الصفحة الرئيسية) إلى جداول Supabase الجديدة بأمان وبدون تكرار.',
      'This engine safely migrates existing platform content (Math 291 labs, videos, practice, quiz, exam, library & command finder + Pre Calculus & Real Analysis 1 videos + homepage texts) into the new Supabase tables without duplicates.'
    )));

    if(!st){
      box.appendChild(el('p','amsg',L('جاري فحص جداول قاعدة البيانات...','Checking database tables...')));
      container.appendChild(box);
      getMigrationStats().then(function(){renderEngineTab(container)});
      return;
    }

    if(!st.schemaReady){
      var warn=el('div','hint');
      warn.appendChild(el('span',null,L(
        'جداول المرحلة 1 غير جاهزة بعد في Supabase. نفّذ ملف omega-phase1.sql في SQL Editor أولاً ثم اضغط "فحص الحالة".',
        'Phase 1 tables are not ready in Supabase yet. Run omega-phase1.sql in SQL Editor first, then click "Check status".'
      )));
      var rchk=el('button','btn p',L('فحص الحالة','Check status'));rchk.type='button';
      rchk.addEventListener('click',function(){CMS.stats=null;renderEngineTab(container)});
      warn.appendChild(rchk);
      box.appendChild(warn);
      if(st.errors.length){
        var er=el('pre','cd',st.errors.join('\n'));
        box.appendChild(er);
      }
      container.appendChild(box);
      return;
    }

    var cg=el('div','cmsgrid');
    [
      [st.counts.course_modules,L('الوحدات / اللابات','Modules / Labs')],
      [st.counts.lessons,L('الدروس والفيديوهات','Lessons & Videos')],
      [st.counts.assessments,L('الاختبارات والكويزات','Quizzes & Exams')],
      [st.counts.assessment_questions,L('بنك الأسئلة','Question Bank')],
      [st.counts.course_resources,L('ملفات المكتبة (PDF)','Library PDFs')],
      [st.counts.course_reference_items,L('بنود الباحث الذكي','Smart Finder Items')],
      [st.counts.site_content,L('نصوص الموقع','Site Texts')]
    ].forEach(function(it){
      var s=el('div','stat');s.appendChild(el('b',null,String(it[0])));s.appendChild(el('span',null,it[1]));cg.appendChild(s);
    });
    box.appendChild(cg);

    var acts=el('div','lacts');
    var migBtn=el('button','btn p',CMS.migrating?L('جاري الترحيل...','Migrating...'):L('ترحيل محتوى المنصة الحالي إلى Supabase','Migrate current content to Supabase'));
    migBtn.type='button';migBtn.disabled=CMS.migrating;
    migBtn.addEventListener('click',function(){
      migBtn.disabled=true;migBtn.textContent=L('جاري الترحيل...','Migrating...');
      runMigration(function(){drawLogs()}).then(function(){renderEngineTab(container)});
    });
    acts.appendChild(migBtn);

    var refBtn=el('button','btn',L('تحديث الإحصائيات','Refresh counts'));refBtn.type='button';
    refBtn.addEventListener('click',function(){CMS.stats=null;renderEngineTab(container)});
    acts.appendChild(refBtn);
    box.appendChild(acts);

    var logBox=el('div','mlog');
    function drawLogs(){
      logBox.textContent='';
      if(!CMS.logs.length){logBox.hidden=true;return}
      logBox.hidden=false;
      CMS.logs.forEach(function(item){
        var p=el('div','mlogi'+(item.err?' err':''),item.msg);
        logBox.appendChild(p);
      });
    }
    drawLogs();
    box.appendChild(logBox);
    container.appendChild(box);
  }

  window.OmegaCMS={
    normSlug:normSlug,
    courseHash:courseHash,
    toolHash:toolHash,
    parseHash:parseHash,
    extractYoutubeId:extractYoutubeId,
    loadSiteContent:loadSiteContent,
    applySiteContent:applySiteContent,
    getSiteContent:getSiteContent,
    syncCourseChrome:syncCourseChrome,
    loadCourseBundle:loadCourseBundle,
    invalidate:invalidate,
    getBundle:getBundle,
    getCourseModulesData:getCourseModulesData,
    getLessonProgressKey:getLessonProgressKey,
    getQuizConfig:getQuizConfig,
    getExamConfig:getExamConfig,
    getResources:getResources,
    getReferenceData:getReferenceData,
    renderLessonBlock:renderLessonBlock,
    renderPracticeQuestion:renderPracticeQuestion,
    renderDynamicCourse:renderDynamicCourse,
    renderHomeCourses:renderHomeCourses,
    getMigrationStats:getMigrationStats,
    runMigration:runMigration,
    renderEngineTab:renderEngineTab
  };
})();
