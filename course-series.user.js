// ==UserScript==
// @name         课程播放器 · 原速自动播放与画中画
// @namespace    local.course.video
// @version      3.5.0
// @description  学习通等网页视频的播放、画中画与手动调速。部分课程页面另有目录和连播小窗。
// @match        https://fc.yjaqpx.com/index/course.player/*
// @match        https://fc.yjaqpx.com/index/course.my_course/index.html*
// @match        https://*.chaoxing.com/*
// @match        https://*.icourse163.org/*
// @match        https://*.xuetangx.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==
(() => {
  'use strict';

  const home = '/index/course.my_course/index.html';
  const marker = '#course-floating-player';
  const storageKey = 'courseFloat.v3.lesson';
  function isCourse(href){
    try{
      const u = new URL(href);
      return u.origin === location.origin && u.pathname.startsWith('/index/course.player/') &&
        !u.username && !u.password;
    }catch{return false;}
  }
  function node(parent, tag, text=''){
    const el=parent.ownerDocument.createElement(tag);
    el.textContent=text;
    if(tag==='button') el.type='button';
    parent.append(el);
    return el;
  }
  // 两个入口共用滑杆。仅在点击应用时写入当前视频，不跨课程重放设置。
  function makeSpeed(bar,container,getVideo,beforeOpen=()=>{},afterClose=()=>{}){
    const d=bar.ownerDocument;
    node(container,'style',`
      button.speed-trigger{min-width:44px;width:auto;height:26px;padding:0 6px;border-radius:16px;font:600 12px/1 Arial,sans-serif;background:#ffffff17;color:#effaff}
      button.speed-trigger:hover,button.speed-trigger[aria-expanded=true]{background:#ffffff2b}
      button.speed-trigger.fast{color:#9af5d4}
      .rates{position:absolute;top:calc(100% + 5px);right:0;width:min(316px,calc(100vw - 24px));box-sizing:border-box;background:#101c27fa;color:#e9f4f7;box-shadow:0 5px 22px #0005;border:1px solid #ffffff2b;border-radius:13px;padding:11px 12px;z-index:5;font:12px/1.4 "Microsoft YaHei",sans-serif;max-height:calc(100vh - 80px);overflow:auto}
      .rates[data-pop]{position:fixed;top:47px;right:5px;width:min(316px,calc(100vw - 10px));max-height:calc(100vh - 51px)}
      .rates[hidden]{display:none!important}
      .rates .rate-row{display:flex;gap:5px;align-items:center}
      .rates .reading{font:700 19px/1 Arial,sans-serif;color:#98efd1;flex:auto;font-variant-numeric:tabular-nums}
      .rates .rate-row button{display:block;border:0;color:#dcecf4;background:#293c4c;border-radius:7px;font:12px/1 "Microsoft YaHei",sans-serif;width:auto;height:26px;padding:0 9px}
      .rates button.apply{color:#0a362e;background:#a2efd2;font-weight:bold}
      .rates .rate-row button:hover{filter:brightness(1.18)}
      .rates .rail{position:relative;touch-action:none;user-select:none;cursor:pointer;margin:4px 8px 1px;height:39px;outline-offset:3px}
      .rates .rail:focus-visible{outline:0;box-shadow:inset 0 -1px #78dec0}
      .rates .rail:before{content:'';position:absolute;inset:12px 0 auto;height:4px;background:linear-gradient(to right,#78dec0 var(--pos),#405568 var(--pos));border-radius:4px}
      .rates .mark{position:absolute;top:11px;width:6px;height:6px;transform:translateX(-50%);border-radius:50%;background:#b2c7d2}
      .rates .mark.minor{width:4px;height:4px;top:12px}
      .rates .mark.last{box-shadow:0 0 0 2px #68f5bd}
      .rates .mark span{position:absolute;left:50%;top:11px;transform:translateX(-50%);color:#adc0cd;font:11px/1.3 Arial}
      .rates .mark.selected span{font-weight:bold;color:#a4ffe2}
      .rates .knob{position:absolute;top:14px;left:var(--pos);width:12px;height:12px;transform:translate(-50%,-50%);border-radius:50%;background:#fff;box-shadow:0 1px 5px #06162588;transition:box-shadow .09s;pointer-events:none}
      .rates .rail.snapped .knob{box-shadow:0 0 0 4px #86f3d352,0 1px 4px #0115;background:#acffe4}
      .rates .hint{display:block;color:#bed0db;font:11px/1.4 "Microsoft YaHei",sans-serif}
      .rates .hint.warn{color:#ffcf96}
      @media(max-height:170px){.rates[data-pop]{top:38px;max-height:calc(100vh - 41px);padding:6px 9px}.rates .rail{margin-top:0;height:36px}.rates .rate-row button{height:23px}}
    `);
    const trigger=node(bar,'button','1×');
    trigger.className='speed-trigger';
    trigger.setAttribute('aria-label','播放倍速');
    trigger.setAttribute('aria-expanded','false');
    const pop=node(container,'section');pop.className='rates';pop.hidden=true;
    if(container===d.body)pop.setAttribute('data-pop','');
    const row=node(pop,'div');row.className='rate-row';
    const reading=node(row,'strong');reading.className='reading';
    const reset=node(row,'button','原速'),apply=node(row,'button','应用');apply.className='apply';
    const rail=node(pop,'div');rail.className='rail';rail.tabIndex=0;
    for(const [key,value] of Object.entries({role:'slider','aria-label':'选择倍速','aria-valuemin':'.75','aria-valuemax':'32'}))rail.setAttribute(key,value);
    const hint=node(pop,'span');hint.className='hint';hint.setAttribute('aria-live','polite');
    // 低速段保留更多拖动距离，各刻度之间线性插值。
    // 用独立空视频检查当前浏览器的原生倍率范围，不动正在播放的课程。
    const probe=d.createElement('video');
    function supports(n){
      try{probe.playbackRate=n;return Math.abs(probe.playbackRate-n)<.00001;}catch{return false;}
    }
    const limited=supports(16)&&!supports(16.05)&&!supports(32);
    const stops=[[0,.75],[8,1],[16,1.25],[24,1.5],[32,1.75],[40,2],[50,3],[60,4],[72,8],[85,16],[100,32]];
    const marks=stops.map(([x,n])=>{
      const tick=node(rail,'i');tick.className='mark';tick.style.left=x+'%';
      tick.dataset.rate=String(n);tick.title=n+'×';
      if([.75,1.25,1.75].includes(n))tick.classList.add('minor');
      else node(tick,'span',String(n));
      return tick;
    });
    node(rail,'i').className='knob';
    let medium='',video=null,value=1,last=Number(GM_getValue('lastManualSpeed',1)),grab=null,lock=-1,origin=1;
    const fmt=n=>Number(n.toFixed(2))+'×';
    function map(t,axis){
      const j=1-axis;
      for(let i=1;i<stops.length;i++){
        const a=stops[i-1],b=stops[i];
        if(t<=b[axis])return a[j]+(b[j]-a[j])*(t-a[axis])/(b[axis]-a[axis]);
      }
      return stops.at(-1)[j];
    }
    function preview(n){
      value=Math.min(32,Math.max(.75,Number(n.toFixed(2))));
      reading.textContent=fmt(value);
      rail.style.setProperty('--pos',map(value,1)+'%');
      rail.setAttribute('aria-valuenow',String(value));rail.setAttribute('aria-valuetext',fmt(value));
      rail.classList.toggle('snapped',stops.some(s=>s[1]===value));
      marks.forEach((m,i)=>{
        m.classList.toggle('selected',value===stops[i][1]);
        m.classList.toggle('last',last!==1&&last!==value&&last===stops[i][1]);
      });
      hint.classList.toggle('warn',value!==1);
      hint.textContent=limited&&value>16?'浏览器上限 16×，请调低倍率':value===1?'拖动调速，方向键微调 0.05×':value>4?'仅限允许调速的课程，高速可能无声':'仅限允许调速的课程，可能影响学时';
    }
    function endDrag(){const id=grab;grab=null;lock=-1;if(id!==null&&rail.hasPointerCapture(id))rail.releasePointerCapture(id);}
    function close(){
      endDrag();const open=!pop.hidden;
      pop.hidden=true;trigger.setAttribute('aria-expanded','false');
      if(open)afterClose();
    }
    function sync(){
      const v=getVideo();
      if(v!==video || (v?.currentSrc && v.currentSrc!==medium)){
        medium=v?.currentSrc||'';
        if(video)video.removeEventListener('ratechange',sync);
        video=v;close();
        if(v)v.addEventListener('ratechange',sync);
      }
      trigger.disabled=!v;
      const n=v?.playbackRate||1;
      if(trigger.textContent!==fmt(n))trigger.textContent=fmt(n);
      trigger.classList.toggle('fast',n!==1);trigger.title='播放倍速 · '+fmt(n);
    }
    function position(e){
      const rect=rail.getBoundingClientRect();
      const x=Math.min(100,Math.max(0,(e.clientX-rect.left)*100/rect.width));
      const dist=i=>Math.abs(stops[i][0]-x)*rect.width/100;
      // 吸附与脱离使用不同阈值，避免在边界反复跳动。
      if(lock<0||dist(lock)>Math.min(9,rect.width*.037)){
        lock=stops.findIndex((_,i)=>dist(i)<=Math.min(5,rect.width*.023));
      }
      preview(lock>=0?stops[lock][1]:Math.round(map(x,0)*20)/20);
    }
    rail.onpointerdown=e=>{
      if(grab!==null||e.button!==0)return;
      e.preventDefault();rail.focus({preventScroll:true});
      origin=value;grab=e.pointerId;rail.setPointerCapture(grab);position(e);
    };
    rail.onpointermove=e=>{if(e.pointerId===grab)position(e);};
    rail.onpointerup=e=>{if(e.pointerId===grab){position(e);endDrag();}};
    rail.onlostpointercapture=rail.onpointercancel=e=>{if(e.pointerId===grab){endDrag();preview(origin);}};
    rail.onkeydown=e=>{
      const delta=e.shiftKey ? .5 : .05;
      const keys={ArrowLeft:value-delta,ArrowRight:value+delta,ArrowDown:value-delta,ArrowUp:value+delta,Home:.75,End:32,PageUp:value+1,PageDown:value-1};
      if(e.key==='Enter'){e.preventDefault();apply.click();return;}
      if(Object.hasOwn(keys,e.key)){e.preventDefault();e.stopPropagation();preview(keys[e.key]);}
    };
    function use(n){
      if(!video||video!==getVideo()||!video.isConnected){sync();close();return;}
      if(limited && n>16){
        hint.textContent='不支持 '+fmt(n)+'，实际为 '+fmt(video.playbackRate);
        return;
      }
      try{video.playbackRate=n;}catch{}
      sync();
      if(Math.abs(video.playbackRate-n)>.00001){
        hint.classList.add('warn');hint.textContent='不支持 '+fmt(n)+'，实际为 '+fmt(video.playbackRate);
        return;
      }
      if(n!==1){last=n;GM_setValue('lastManualSpeed',n);}
      close();
    }
    apply.onclick=()=>use(value);reset.onclick=()=>use(1);
    trigger.onclick=()=>{
      if(!pop.hidden){close();return;}
      sync();if(!video)return;
      beforeOpen();preview(video.playbackRate);pop.hidden=false;trigger.setAttribute('aria-expanded','true');
    };
    d.addEventListener('pointerdown',e=>{
      if(!pop.hidden&&!e.composedPath().includes(trigger)&&!e.composedPath().includes(pop))close();
    },true);
    d.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){close();trigger.focus();}},true);
    sync();
    return {sync,close,opened:()=>!pop.hidden,dragging:()=>grab!==null};
  }
  // 目录只读取网页已有的课时和观看进度，选择后在原窗口切换。
  function makeCatalog(container,read,choose){
    const d=container.ownerDocument;
    node(container,'style',`
      .course-grid{position:fixed;inset:0;z-index:12;display:grid;place-items:center;background:#040f1e66;backdrop-filter:blur(3px);padding:10px;color:#e3edf6;font:13px/1.4 "Microsoft YaHei",sans-serif}
      .course-grid[hidden]{display:none!important}
      .course-grid *,.course-grid{box-sizing:border-box}
      .course-grid .sheet{width:min(688px,100%);max-height:min(80vh,580px);display:flex;flex-direction:column;background:#101c28;border-radius:16px;padding:14px;border:1px solid #ffffff26;gap:10px;min-width:0;box-shadow:0 14px 65px #00102055}
      .course-grid header{display:flex;align-items:center;gap:8px}
      .course-grid strong{font-size:15px;flex:1;text-align:left}
      .course-grid button,.course-grid button:first-child{font:inherit;border:0;border-radius:8px;color:inherit;background:#253748;cursor:pointer;padding:5px 9px;width:auto;height:auto;display:block;min-width:0}
      .course-grid button:hover{background:#334e60}
      .course-grid button[aria-pressed=true]{background:#c1f5e0;color:#123c34}
      .course-grid .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;align-items:stretch}
      .course-grid button.tile{padding:11px;text-align:left;display:flex;flex-direction:column;align-items:stretch;gap:8px;background:#1c2d3e;border:1px solid #ffffff0d}
      .course-grid .tile[aria-current=true]{border-color:#72dec2;background:#163b3d}
      .course-grid .tile:not(:disabled):hover{background:#274354;border-color:#64c4b4}
      .course-grid button.tile:disabled{cursor:default;opacity:1}
      .course-grid .tile small{display:flex;justify-content:space-between;color:#a4bacb;font:12px/1.2 Arial,"Microsoft YaHei",sans-serif}
      .course-grid .tile b{font-weight:500;color:#84e2c4}
      .course-grid .tile span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;flex:1}
      .course-grid i{display:block;height:3px;border-radius:4px;background:#ffffff21}
      .course-grid i i{background:#67d5b4}
      .course-grid .empty{grid-column:1/-1;text-align:center;padding:14px 0;color:#bdcedd}
      @media(max-width:575px),(max-height:300px){
        .course-grid{padding:3px;font-size:11px}.course-grid .sheet{border-radius:9px;padding:6px;gap:6px;max-height:calc(100vh - 6px)}
        .course-grid header{gap:4px}.course-grid strong{font-size:12px}
        .course-grid .tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
        .course-grid button.tile{padding:6px;gap:5px}.course-grid .tile small{font-size:10px}
        .course-grid button{padding:4px 6px}
      }
      @media(max-height:160px){
        .course-grid .sheet{padding:4px;gap:4px}
        .course-grid button.tile{padding:3px 6px;gap:2px}
        .course-grid .tile span{display:block;white-space:nowrap;text-overflow:ellipsis;flex:none}
        .course-grid .tiles{scroll-snap-type:y proximity}
        .course-grid .tile{scroll-snap-align:start}
      }
    `);
    const layer=node(container,'div');layer.className='course-grid';layer.hidden=true;
    const sheet=node(layer,'div');sheet.className='sheet';sheet.setAttribute('role','dialog');
    sheet.setAttribute('aria-label','本课目录');
    const heading=node(sheet,'header');
    const title=node(heading,'strong','本课目录');
    const filter=node(heading,'button','仅未完成'),dismiss=node(heading,'button','关闭');
    const tiles=node(sheet,'div');tiles.className='tiles';
    let subset=false,previous=null;
    const close=()=>{
      if(layer.hidden)return;
      layer.hidden=true;tiles.replaceChildren();
      if(previous?.isConnected)previous.focus({preventScroll:true});
      previous=null;
    };
    function draw(){
      tiles.replaceChildren();
      const data=read() || [];
      const visible=subset ? data.filter(item=>item.percent!==100):data;
      title.textContent='本课目录 · '+visible.length;
      filter.setAttribute('aria-pressed',String(subset));
      if(!visible.length){
        node(tiles,'span',data.length?'没有未完成的课时':'请在完整课程页查看目录').className='empty';
        return;
      }
      for(const item of visible){
        const b=node(tiles,'button');b.className='tile';b.title=item.title;
        b.disabled=item.current || !item.ready;
        if(item.current)b.setAttribute('aria-current','true');
        const detail=node(b,'small',item.current?'当前':!item.ready?'不可选':String(item.index+1).padStart(2,'0'));
        node(detail,'b',item.percent==null?'—':item.percent+'%');
        node(b,'span',item.title);
        node(node(b,'i'),'i').style.width=(item.percent || 0)+'%';
        b.onclick=()=>{close();choose(item);};
      }
      tiles.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    }
    function open(button){
      previous=button;subset=false;layer.hidden=false;draw();
      dismiss.focus({preventScroll:true});
    }
    filter.onclick=()=>{subset=!subset;draw();};
    dismiss.onclick=close;
    layer.onclick=e=>{if(e.target===layer)close();};
    d.addEventListener('keydown',e=>{if(e.key==='Escape'&&!layer.hidden){e.preventDefault();close();}},true);
    return {open,close,opened:()=>!layer.hidden};
  }
  function enterController(video,msg){
    if(!window.documentPictureInPicture?.requestWindow){
      msg.textContent='浏览器不支持连播小窗，请使用单节画中画。';
      return;
    }
    try{
      sessionStorage.setItem(storageKey,location.href);
      if(video && !video.paused) video.pause();
      location.assign(home+marker);
    }catch{msg.textContent='未能打开连播页，请检查网站存储设置。';}
  }

  // 课程页正常离开后才加载小窗，避免同一课在主页面和小窗重复播放。
  function controller(){
    if(document.getElementById('course-floating-launch')) return;
    let current;
    try {current=sessionStorage.getItem(storageKey);} catch{return;}
    if(!isCourse(current)) return;
    const shell=node(document.body,'div');
    shell.id='course-floating-launch';
    shell.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#0d213b99;z-index:9999';
    const root=shell.attachShadow({mode:'open'});
    node(root,'style',`
      section{background:white;padding:28px;border-radius:16px;width:min(420px,80vw);box-shadow:0 14px 60px #09172d33;color:#173247;font:15px/1.7 "Microsoft YaHei",sans-serif}
      strong{font-size:21px}p{margin:12px 0 20px}
      button{cursor:pointer;border:0;border-radius:8px;font:inherit;margin:4px 10px 4px 0;padding:8px 14px;color:#18314a;background:#e8f1f5}
      button:first-of-type{background:#08796f;color:white}
    `);
    const panel=node(root,'section');
    node(panel,'strong','课程连播小窗 · 3.5');
    const status=node(panel,'p','请点击下方按钮打开小窗。播放后可最小化浏览器，请保留这个标签页。');
    const launch=node(panel,'button','打开连播小窗');
    const back=node(panel,'button','返回课程页');
    const dismiss=node(panel,'button','留在我的课程');
    const options=node(panel,'div');
    const shape=node(options,'label','初始尺寸 ');
    const sizes=node(shape,'select');
    sizes.style.cssText='background:#f3f8f9;color:#16433c;border:1px solid #c8dad8;border-radius:7px;font:inherit;padding:3px 8px';
    for(const [n,title] of [[240,'迷你 · 240 × 135'],[320,'紧凑 · 320 × 180'],[480,'清晰 · 480 × 270']]){
      node(sizes,'option',title).value=String(n);
    }
    sizes.value=String(GM_getValue('courseWindowWidth',320));
    sizes.onchange=()=>GM_setValue('courseWindowWidth',Number(sizes.value));
    options.style.marginTop='14px';
    let floating=null, active=null;
    function release(){
      try{sessionStorage.removeItem(storageKey);}catch{}
      try{active?.pause();}catch{}
      floating?.close();
      shell.remove();
      if(location.hash===marker) history.replaceState(history.state,'',location.pathname+location.search);
    }
    back.onclick=()=>{release(); location.assign(current);};
    dismiss.onclick=release;
    launch.onclick=async()=>{
      if(floating && !floating.closed){floating.focus();return;}
      launch.disabled=true;
      try {
        const width=Number(sizes.value)||320;
        const w=await window.documentPictureInPicture.requestWindow({width,height:width*9/16});
        sizes.disabled=true;
        floating=w;
        status.textContent='把鼠标移进小窗可显示控件。倒数第二个图标可收起为收听条。可以最小化浏览器，保留此标签页。';
        launch.textContent='查看小窗';
        const d=w.document;
        d.title='课程连播';
        node(d.head,'style',`
          *{box-sizing:border-box}
          html,body{height:100%}body{margin:0;background:#080b0f;color:white;font:12px/1.45 "Microsoft YaHei",sans-serif;overflow:hidden;color-scheme:dark}
          main{position:absolute;inset:0;overflow:hidden}
          iframe{display:block;position:absolute;top:0;left:0;width:1366px;height:900px;transform-origin:0 0;border:0;visibility:hidden}
          footer,aside,output{position:fixed;z-index:2;background:#10171fe8;border:1px solid #ffffff26;box-shadow:0 3px 14px #0003;backdrop-filter:blur(9px)}
          footer{top:6px;right:6px;display:flex;align-items:center;gap:2px;padding:3px;border-radius:22px;opacity:0;transform:translateY(-3px);pointer-events:none;transition:opacity .16s,transform .16s}
          footer.show,footer.paused,footer:has(:focus-visible){opacity:1;transform:none;pointer-events:auto}
          button{color:#f6f8fb;background:transparent;border:0;display:grid;place-items:center;padding:0;width:30px;height:30px;border-radius:50%;cursor:pointer}
          button:hover,button[aria-expanded=true]{background:#ffffff24}
          button:first-child{background:#cef6e6;color:#0b3029}
          button:disabled{opacity:.55}
          svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;fill:none;pointer-events:none}
          [data-kind=play] svg{fill:currentColor}[data-kind=pause] svg{stroke-width:3.3}
          button:focus-visible,input:focus-visible{outline:2px solid #6cf8d2;outline-offset:1px}
          aside{right:6px;top:48px;width:min(164px,calc(100vw - 12px));max-height:calc(100vh - 52px);overflow:auto;border-radius:12px;padding:4px 10px;z-index:3;background:#111b25f7}
          label{display:flex;align-items:center;justify-content:space-between;min-height:30px;cursor:pointer;gap:6px}
          input{appearance:none;margin:0;display:block;background:#586472;border-radius:20px;width:28px;height:16px;cursor:pointer;padding:2px}
          input:before{content:'';display:block;width:12px;height:12px;border-radius:50%;background:white;transition:transform .12s}
          input:checked{background:#3cb998}input:checked:before{transform:translateX(12px)}
          output{bottom:6px;left:50%;transform:translateX(-50%);border-radius:8px;width:max-content;max-width:calc(100% - 12px);max-height:45vh;padding:4px 8px;overflow:auto;pointer-events:none}
          [hidden],output:empty{display:none}
          @media(max-width:300px),(max-height:170px){button{width:26px;height:26px}svg{width:15px;height:15px}footer{top:4px;right:4px;padding:2px}aside{top:39px;right:4px;max-height:calc(100vh - 42px)}label{min-height:27px}}
          @media(prefers-reduced-motion:reduce){*{transition:none!important}}
        `);
        const stage=node(d.body,'main'), bar=node(d.body,'footer');
        const icons={
          play:'M8 5L19 12L8 19Z',pause:'M8 5V19M16 5V19',
          sound:'M3 9H7L12 5V19L7 15H3ZM16 8A6 6 0 0 1 16 16M19 5A10 10 0 0 1 19 19',
          silent:'M3 9H7L12 5V19L7 15H3ZM16 10L21 15M21 10L16 15',
          page:'M4 4H20Q21 4 21 5V19Q21 20 20 20H4Q3 20 3 19V5Q3 4 4 4ZM3 9H21M14 9V20',
          crop:'M9 4H4V9M15 4H20V9M4 15V20H9M15 20H20V15',
          fold:'M4 6H20M4 18H20M9 10L12 13L15 10',unfold:'M4 10V5H9M15 5H20V10M20 14V19H15M4 14V19H9',
          options:'M3 7H6M12 7H21M3 17H12M18 17H21M12 7A3 3 0 1 1 6 7A3 3 0 1 1 12 7M18 17A3 3 0 1 1 12 17A3 3 0 1 1 18 17'
        };
        function paint(b,name,label){
          if(b.dataset.kind===name)return;
          b.dataset.kind=name;
          b.title=label;b.setAttribute('aria-label',label);
          const ns='http://www.w3.org/2000/svg';
          const svg=d.createElementNS(ns,'svg'),p=d.createElementNS(ns,'path');
          svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
          p.setAttribute('d',icons[name]);svg.append(p);b.replaceChildren(svg);
        }
        function icon(name,title){
          const b=node(bar,'button');paint(b,name,title);return b;
        }
        const play=icon('play','播放'), sound=icon('sound','静音');
        const speed=makeSpeed(bar,d.body,()=>active?.video(),()=>{menu(false);reveal();},reveal);
        const expand=icon('page','查看完整课程页'), fold=icon('fold','收起为收听条'), settings=icon('options','连播设置');
        const prefs=node(d.body,'aside');
        prefs.hidden=true;prefs.id='prefs';
        settings.setAttribute('aria-controls','prefs');
        settings.setAttribute('aria-expanded','false');
        function pref(text,key){
          const label=node(prefs,'label',text),cb=node(label,'input');
          cb.type='checkbox';cb.checked=GM_getValue(key,true);return cb;
        }
        const auto=pref('自动播放','autoStart'), next=pref('完成后下一课','advanceAfterConfirm');
        const catalog=makeCatalog(d.body,()=>active?.lessons(),item=>active?.choose(item));
        const browse=node(prefs,'button','本课目录');
        browse.style.cssText='width:100%;height:24px;border-radius:6px;background:#263c4e;margin:2px 0;font-size:12px';
        browse.onclick=()=>{menu(false);catalog.open(settings);};
        const out=node(d.body,'output','加载中…');
        out.setAttribute('aria-live','polite');
        let hideTimer, mutedHere=false;
        function hide(){
          if(!speed.opened() && prefs.hidden && !bar.matches(':hover') && !bar.querySelector(':focus-visible')) bar.classList.remove('show');
        }
        function reveal(){
          bar.classList.add('show');
          w.clearTimeout(hideTimer);
          hideTimer=w.setTimeout(hide,1500);
        }
        function menu(open){
          if(open)speed.close();
          prefs.hidden=!open;
          settings.setAttribute('aria-expanded',String(open));
          if(open)reveal();
          else if(!d.body.matches(':hover'))bar.classList.remove('show');
          else reveal();
        }
        function away(){
          if(speed.dragging())return;
          speed.close();
          if(bar.contains(d.activeElement) && !d.activeElement.matches(':focus-visible'))d.activeElement.blur();
          prefs.hidden=true;
          settings.setAttribute('aria-expanded','false');
          bar.classList.remove('show');
        }
        function keys(e){
          if(e.key==='Escape'&&!prefs.hidden){menu(false);settings.focus();}
          if(e.key==='Tab')reveal();
        }
        function watch(doc){
          doc.addEventListener('pointermove',reveal,{passive:true,capture:true});
          doc.addEventListener('pointerdown',e=>{
            if(doc!==d)speed.close();
            if(!prefs.hidden && !prefs.contains(e.target) && !settings.contains(e.target))menu(false);
            reveal();
          },true);
          doc.addEventListener('keydown',keys,true);
        }
        watch(d);
        d.documentElement.addEventListener('pointerleave',away);
        bar.addEventListener('pointerleave',reveal);
        bar.addEventListener('focusin',reveal);
        bar.addEventListener('focusout',reveal);
        settings.onclick=()=>menu(prefs.hidden);
        sound.onclick=()=>{
          const v=active?.video();if(!v)return;
          v.muted=!(v.muted || v.volume===0);
          if(!v.muted && v.volume===0)v.volume=.45;
          mutedHere=v.muted;
          refresh();
        };
        // 收听模式不关闭或重载播放器，暂停和静音仍由原视频控制。
        node(d.head,'style',`
          body.listen:before{content:'';position:fixed;inset:0;z-index:1;background:#101c27}
          body.listen footer{opacity:1;transform:translate(-50%,-50%);left:50%;top:50%;right:auto;pointer-events:auto;gap:4px;background:transparent;box-shadow:none;border:0;backdrop-filter:none;width:max-content;max-width:100vw}
          body.listen footer>button:not([data-kind="play"],[data-kind="pause"],[data-kind="sound"],[data-kind="silent"],[data-kind="unfold"]){display:none}
          body.listen footer button[data-kind="unfold"]{width:auto;padding:0 8px;gap:4px;display:flex;background:#273e4d;font:12px "Microsoft YaHei",sans-serif;border-radius:16px}
          body.listen output{display:none}
          body.listen main{pointer-events:none}
          body.listen footer .listen-state{font:12px "Microsoft YaHei",sans-serif;color:#8ce4c5;padding:0 4px;white-space:nowrap}
          body:not(.listen) .listen-state{display:none}
          @media(max-width:178px){body.listen footer .listen-state{display:none}}
        `);
        const indicator=node(bar,'span','收听中');indicator.className='listen-state';
        bar.insertBefore(indicator,fold);
        let previousSize=null;
        function resizeWindow(width,height){
          try{w.resizeTo(width,height);}catch{}
        }
        function listen(on){
          if(on===!!previousSize)return;
          menu(false);speed.close();catalog.close();
          d.body.classList.toggle('listen',on);
          stage.inert=on;
          if(on){
            previousSize=[w.outerWidth,w.outerHeight];
            paint(fold,'unfold','展开视频');node(fold,'span','展开');
            resizeWindow(196+Math.max(0,w.outerWidth-w.innerWidth),46+Math.max(0,w.outerHeight-w.innerHeight));
          }else{
            paint(fold,'fold','收起为收听条');
            const size=previousSize;previousSize=null;
            resizeWindow(...size);reveal();
          }
          refresh();
        }
        function showState(v,prompt){
          if(!previousSize)return;
          if(prompt){listen(false);return;}
          const state=!v?'加载中':v.ended?'已结束':v.paused?'已暂停':v.muted||!v.volume?'已静音':'收听中';
          if(indicator.textContent!==state)indicator.textContent=state;
        }
        fold.onclick=()=>{listen(!previousSize);showState(active?.video(),false);};
        d.addEventListener('keydown',e=>{if(e.key==='Escape'&&previousSize)listen(false);});
        const frame=d.createElement('iframe');
        frame.title='当前课程';frame.allow='autoplay; fullscreen; picture-in-picture';
        let full=false, frameDoc=null, busy=false, watchdog, lastVideo=null;
        const problem='无法加载小窗，请返回课程页。';
        function render(){
          if(!active || w.closed || !frameDoc || frameDoc!==frame.contentDocument) return;
          const v=active.video();
          if(v && v!==lastVideo){
            lastVideo=v;
            if(mutedHere)v.muted=true;
            v.addEventListener('volumechange',()=>{if(lastVideo===v){mutedHere=v.muted;refresh();}});
          }
          const blocked=active.blocked();
          const pendingNotice=blocked && previousSize && active.passiveNotice();
          const prompt=blocked && !pendingNotice;
          speed.sync();
          showState(v,prompt);
          if(prompt){speed.close();catalog.close();}
          const W=stage.clientWidth,H=stage.clientHeight;
          const box=v?.getBoundingClientRect();
          const crop=!full && !prompt && box && box.width>1 && box.height>1;
          const r=crop ? box : {width:1366,height:900,left:0,top:0};
          const scale=Math.min(W/r.width,H/r.height);
          if(!scale) return;
          const x=(W-r.width*scale)/2,y=(H-r.height*scale)/2;
          // 仅裁掉播放器外围的网页，视频保持等比完整显示。
          stage.style.clipPath=crop?'inset('+y+'px '+x+'px)':'none';
          frame.style.transform='translate('+(x-r.left*scale)+'px,'+(y-r.top*scale)+'px) scale('+scale+')';
          frame.style.visibility=crop||full||prompt?'visible':'hidden';
          play.disabled=!v || blocked;
          sound.disabled=!v;
          const running=!!v && !v.paused, muted=v && (v.muted || !v.volume);
          paint(play,running?'pause':'play',running?'暂停':'播放');
          paint(sound,muted?'silent':'sound',muted?'取消静音':'静音');
          bar.classList.toggle('paused',!!(v && v.paused && !v.ended && !prompt && !full));
          if(prompt && !prefs.hidden)away();
          if(prompt)bar.classList.remove('show');
          bar.hidden=!!prompt;
          const text=prompt?'':active.message() || (!v?'等待视频加载':v.ended?'本节已结束':'');
          if(out.textContent!==text)out.textContent=text;
        }
        function refresh(){
          if(busy || w.closed) return;
          busy=true;
          w.requestAnimationFrame(()=>{busy=false;render();});
        }
        function loading(){
          catalog.close();active=null;frameDoc=null;lastVideo=null;speed.sync();play.disabled=true;sound.disabled=true;
          frame.style.visibility='hidden';stage.style.clipPath='none';away();
          bar.classList.remove('paused');
          showState(null,false);out.textContent='课程加载中…';
          w.clearTimeout(watchdog);
          watchdog=w.setTimeout(()=>{if(!active){listen(false);out.textContent=problem;}},14000);
        }
        play.onclick=()=>{active?.toggle();refresh();};
        auto.onchange=()=>{GM_setValue('autoStart',auto.checked);active?.setAuto(auto.checked);refresh();};
        next.onchange=()=>{GM_setValue('advanceAfterConfirm',next.checked);active?.setAdvance(next.checked);};
        expand.onclick=()=>{
          full=!full;paint(expand,full?'crop':'page',full?'返回视频':'查看完整课程页');
          refresh();reveal();
        };
        w.addEventListener('resize',refresh);
        new w.ResizeObserver(refresh).observe(stage);
        frame.addEventListener('load',()=>{
          try {
            const doc=frame.contentDocument;
            if(doc===frameDoc && active) return;
            w.clearTimeout(watchdog);
            if(!doc || !isCourse(doc.URL) || !doc.body){
              listen(false);active=null;frameDoc=null;frame.style.transform='scale('+Math.min(stage.clientWidth/1366,stage.clientHeight/900)+')';
              out.textContent=problem;play.disabled=true;return;
            }
            current=doc.URL;
            try{sessionStorage.setItem(storageKey,current);}catch{}
            frameDoc=doc;
            watch(doc);
            const ctx=doc.defaultView;
            ctx.addEventListener('pagehide',()=>{if(doc===frameDoc) loading();},{once:true});
            ctx.addEventListener('scroll',refresh,true);
            active=bindPlayer(ctx,true,refresh);
            if(auto.checked!==active.auto()) active.setAuto(auto.checked);
            if(next.checked!==active.advance()) active.setAdvance(next.checked);
            render();
          }catch(err){listen(false);out.textContent=problem;console.warn('加载课程小窗失败',err);}
        });
        const poll=w.setInterval(refresh,600);
        w.addEventListener('pagehide',()=>{
          w.clearInterval(poll);
          if(floating!==w) return;
          try{active?.pause();}catch{}
          floating=null;active=null;sizes.disabled=false;
          launch.textContent='重新打开小窗';
          status.textContent='小窗已关闭。可以从网站保存的课程进度继续。';
        },{once:true});
        loading();frame.src=current;stage.append(frame);
      } catch(err){
        floating?.close();floating=null;sizes.disabled=false;
        status.textContent='无法启动连播小窗。请用桌面版 Chrome 打开，或返回课程页使用单节画中画。';
        console.warn('连播小窗未打开',err);
      } finally {launch.disabled=false;}
    };
  }
// 每个匹配的文档独立控制自己的 <video>，不读取跨域父页面。
    function bindStandardPlayer(){
    if(!document.body || document.getElementById('course-video-tools'))return;
    const host=document.createElement('div');
    host.id='course-video-tools';
    host.style.cssText='all:initial!important;position:fixed!important;top:10px!important;right:10px!important;z-index:2147483000!important;width:max-content!important;max-width:calc(100vw - 20px)!important';
    const root=host.attachShadow({mode:'open'});
    node(root,'style',`
      .tools{position:relative;color:white;background:#12263af5;padding:6px;border-radius:12px;box-shadow:0 3px 16px #061d3530;font:13px/1.5 "Microsoft YaHei",sans-serif}
      .actions{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
      button,select{cursor:pointer;border:0;border-radius:7px;background:#294358;color:white;font:inherit;padding:5px 9px}
      button:hover,select:hover{background:#3c5a70}
      .primary{background:#08786e}.primary:hover{background:#09645c}
      .actions span{font:12px Arial;color:#b6d4de;padding:0 3px}
      .actions select{max-width:110px;min-width:0}
      button:focus-visible,select:focus-visible{outline:2px solid #85ffde}
      output:not(:empty){display:block;max-width:270px;color:#ffe2ac;padding:5px 4px 0}
      [hidden],.compact .actions>:not(.fold),.compact output{display:none!important}
      .compact{padding:3px;border-radius:20px}.compact .fold{border-radius:18px;background:#08786e}
      .rates{max-height:calc(100vh - 66px)}
      @media(max-width:350px){.actions span{display:none}button,select{padding:4px 6px}.actions select{max-width:68px}}
    `);
    const panel=node(root,'section');panel.className='tools';
    const row=node(panel,'div');row.className='actions';
    const select=node(row,'select');select.setAttribute('aria-label','选择视频');select.hidden=true;
    const play=node(row,'button','播放');play.className='primary';
    const pip=node(row,'button','画中画');
    let current=null,chosen=null,videos=[],raf=0;
    const speed=makeSpeed(row,panel,()=>current);
    node(row,'span','3.5');
    const fold=node(row,'button','收起');fold.className='fold';
    const msg=node(panel,'output');msg.setAttribute('aria-live','polite');
    function sync(){
      if(!current)return;
      play.textContent=current.paused?'播放':'暂停';
      pip.textContent=document.pictureInPictureElement===current?'退出小窗':'画中画';
      select.value=String(videos.indexOf(current));
      speed.sync();
    }
    function attach(v){
      if(current!==v){
        current=v;msg.textContent='';speed.sync();
      }
      if(!v){host.remove();return;}
      if(!host.isConnected)document.body.append(host);
      sync();
    }
    function choose(v){
      chosen=v;attach(v);
    }
    function schedule(){
      if(!raf)raf=requestAnimationFrame(scan);
    }
    function onMedia(e){
      const v=e.target;
      if(v.tagName!=='VIDEO')return;
      if(e.type==='play'||e.type==='enterpictureinpicture')chosen=v;
      if(e.type==='loadedmetadata'||e.type==='play')msg.textContent='';
      schedule();
    }
    const events=['play','pause','ended','loadedmetadata','emptied','enterpictureinpicture','leavepictureinpicture'];
    const observed=new Set();
    const changes=new MutationObserver(records=>{
      for(const r of records){
        for(const item of [...r.addedNodes,...r.removedNodes]){
          if(item.nodeType===1 && item!==host && (item.tagName==='VIDEO'||item.querySelector('video'))){schedule();return;}
        }
      }
    });
    const sizes=new ResizeObserver(schedule);
    function scan(){
      raf=0;
      const all=[...document.querySelectorAll('video')];
      for(const v of observed){
        if(!all.includes(v)){
          for(const type of events)v.removeEventListener(type,onMedia);
          sizes.unobserve(v);observed.delete(v);
        }
      }
      const candidates=[];
      for(const v of all){
        if(!observed.has(v)){
          observed.add(v);sizes.observe(v);
          for(const type of events)v.addEventListener(type,onMedia);
        }
        const r=v.getBoundingClientRect();
        const style=getComputedStyle(v);
        const shown=r.width>=120 && r.height>=68 && style.visibility==='visible' && +style.opacity>0;
        const area=Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left))*
          Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top));
        const floating=document.pictureInPictureElement===v;
        if(floating||(shown&&(area>0||!v.paused)))candidates.push({v,area,floating});
      }
      const list=candidates.map(o=>o.v);
      if(list.length!==videos.length||list.some((v,i)=>videos[i]!==v)){
        videos=list;select.replaceChildren();select.hidden=videos.length<2;
        videos.forEach((v,i)=>{
          const name=v.getAttribute('aria-label')||v.title||('视频 '+(i+1));
          node(select,'option',name).value=String(i);
        });
      }
      if(!videos.includes(chosen))chosen=null;
      candidates.sort((a,b)=>Number(b.floating)-Number(a.floating)||
        Number(b.v===chosen)-Number(a.v===chosen)||Number(a.v.paused)-Number(b.v.paused)||b.area-a.area);
      attach(candidates[0]?.v||null);
    }
    play.onclick=async()=>{
      const v=current;if(!v)return;
      msg.textContent='';
      if(!v.paused){v.pause();return;}
      try{await v.play();}catch{if(v===current)msg.textContent='请先点击网站播放器的播放键。';}
    };
    pip.onclick=async()=>{
      const v=current;if(!v)return;
      msg.textContent='';
      try{
        if(document.pictureInPictureElement===v){await document.exitPictureInPicture();return;}
        if(!v.readyState){msg.textContent='请先播放视频，再点画中画。';return;}
        if(!document.pictureInPictureEnabled||v.disablePictureInPicture||!v.requestPictureInPicture){
          msg.textContent='当前页面或浏览器未开放画中画。';return;
        }
        await v.requestPictureInPicture();
      }catch{if(v===current)msg.textContent='暂时无法打开画中画，请查看播放器提示。';}
    };
    fold.onclick=()=>{
      speed.close();
      const small=panel.classList.toggle('compact');
      fold.textContent=small?'视频工具':'收起';
      fold.setAttribute('aria-expanded',String(!small));
    };
    select.onchange=()=>{const v=videos[Number(select.value)];if(v)choose(v);};
    document.addEventListener('pointerdown',e=>{
      if(videos.includes(e.target))choose(e.target);
    },true);
    for(const name of ['click','dblclick','keydown','keyup'])host.addEventListener(name,e=>e.stopPropagation());
    changes.observe(document.documentElement,{subtree:true,childList:true});
    window.addEventListener('resize',schedule,{passive:true});
    window.addEventListener('scroll',()=>{if(observed.size)schedule();},{capture:true,passive:true});
    window.addEventListener('pageshow',schedule);
    document.addEventListener('visibilitychange',schedule);
    scan();
  }
  // 油猴在匹配的嵌入页独立执行。原站的连播小窗内部由 controller 负责。
  if(location.hostname!=='fc.yjaqpx.com'){
    bindStandardPlayer();
    return;
  }
  if(window.self!==window.top)return;
  if(location.pathname===home){
    if(location.hash===marker) controller();
    return;
  }
  if(isCourse(location.href)) bindPlayer(window,false,()=>{});
  function bindPlayer(window,mini,repaint){
    const {document,location,Element,MutationObserver}=window;
    const setTimeout=window.setTimeout.bind(window), clearTimeout=window.clearTimeout.bind(window);
    if (document.getElementById('course-normal-controls')) return;
    const host = document.createElement('div');
    host.id = 'course-normal-controls';
    host.style.cssText = 'position:fixed!important;right:10px!important;top:10px!important;display:block!important;z-index:9999!important;width:max-content!important';
    const root = host.attachShadow({mode:'open'});
    function add(tag, parent, text='') {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    }
    add('style',root,`
      .main-tools{background:#142438f5;position:relative;max-width:calc(100vw - 20px);color:white;padding:6px 9px;border-radius:10px;
        font:13px/1.6 "Microsoft YaHei",sans-serif;box-shadow:0 2px 10px #0003}
      div.tools-row,label{display:flex;align-items:center;gap:7px;flex-wrap:wrap}label,input,button{cursor:pointer}
      input{margin:0;accent-color:#129b88}button{padding:5px 9px;border-radius:6px;
        background:#08776d;color:white;font:inherit;border:0}button:disabled{opacity:.55}
      output:not(:empty){display:block;max-width:265px;padding:4px 1px;color:#ffe2ac}
    `);
    const panel=add('section',root), row=add('div',panel);
    panel.className='main-tools';row.className='tools-row';
    const label=add('label',row), auto=add('input',label);
    auto.type='checkbox';
    auto.checked=GM_getValue('autoStart',true);
    label.append('自动播放');
    const play=add('button',row,'播放'), pip=add('button',row,'画中画'), msg=add('output',panel);
    play.type=pip.type='button';
    play.disabled=pip.disabled=true;
    msg.textContent='等待课程视频加载';
    if(!mini) document.body.append(host);
    const series=add('button',row,'连播小窗');
    add('span',row,'3.5');
    series.type='button';
    series.title='3.5 · 用同一个画中画窗口连续播放';
    series.onclick=()=>{
      if(!video || needsAttention()){msg.textContent='请先处理页面提示并等待视频加载。';return;}
      enterController(video,msg);
    };
    if(mini) new MutationObserver(repaint).observe(msg,{childList:true});
    let video=null, source='', tried=false, timer;
    const speed=mini?null:makeSpeed(row,panel,()=>video);
    const catalogPanel=mini?null:makeCatalog(root,lessons,choose);
    if(!mini){
      const browse=add('button',row,'目录');
      browse.type='button';
      browse.onclick=()=>{if(!needsAttention()){speed.close();catalogPanel.open(browse);}};
    }
    let starting=mini, settleTimer, interaction=false;
    function userAction(e){
      if(e && !e.isTrusted) return;
      interaction=true;starting=false;clearTimeout(settleTimer);
      clearTimeout(timer);tried=true;
    }
    function settle(){
      if(!mini || !starting || interaction || !video || video.readyState<1 || video.ended) return;
      clearTimeout(settleTimer);
      const v=video;
      settleTimer=setTimeout(()=>{
        if(interaction || video!==v || !starting) return;
        starting=false;
        if(!v.paused || v.ended || !auto.checked) return;
        if(needsAttention()){msg.textContent='请先处理提示，再点击播放。';tried=true;return;}
        tried=false;
        start(false);
      },850);
    }
    if(mini){
      document.addEventListener('pointerdown',userAction,true);
      document.addEventListener('keydown',userAction,true);
    }
    const dialogs='.layui-layer-dialog,.layui-layer-shade,.layui-layer-page,[role="alertdialog"],[role="dialog"],[aria-modal="true"],dialog[open],.modal.show,.modal.in,.swal2-popup';
    const nextLabel=add('label',row), advance=add('input',nextLabel);
    advance.type='checkbox';
    advance.checked=GM_getValue('advanceAfterConfirm',true);
    nextLabel.append('完成后下一课');
    nextLabel.title='3.5 版 · 课程页可见或当前视频仍在画中画时，自动识别有无结束通知，按课程目录顺序切换。本人确认请手动操作。';
    let inspection=0, handled=false, pending=0, wasEnded=false, navigated=false;
    let resumeNext=null, sawDialog=false;
    // 只检查当前视频的原生画中画，不更改页面可见性或网站事件。
    function canWatch(v=video) {
      return !!v && v.isConnected && (!document.hidden || document.pictureInPictureElement===v);
    }
    function resumeIfVisible(){
      if(!canWatch()) return;
      if(resumeNext){
        const task=resumeNext;
        resumeNext=null;
        if(advance.checked && !navigated) pending=setTimeout(task,300);
      }
      scheduleInspection();
      if(!tried && !wasEnded) update();
    }
    const resetNext=()=>{resumeNext=null;sawDialog=false;handled=false; clearTimeout(inspection); inspection=0;clearTimeout(pending);pending=0;wasEnded=false;navigated=false;};
    advance.onchange=()=>{
      GM_setValue('advanceAfterConfirm',advance.checked);
      if(!advance.checked){clearTimeout(pending);resumeNext=null;}
    };
    const controls='button,a,[role="button"],input[type="button"],input[type="submit"],.layui-layer-btn0';
    const caption=el=>(el.innerText||el.value||el.getAttribute('aria-label')||'').replace(/\s+/g,'');
    const warning=/异常|警告|人脸|验证|考试|测试|答题|无效|失败|未完成|重新观看|未学完|错误|禁止|签到/;
    function lessonEnd(){
      if(wasEnded || navigated) return;
      wasEnded=true;
      sawDialog=needsAttention();
      scheduleInspection();
      console.info('[课程工具 3.5] 视频已结束', {小窗:mini || document.pictureInPictureElement===video, 页面:document.visibilityState});
      if(!advance.checked) {msg.textContent='本节已结束。';return;}
      if(!sawDialog && !handled && video.ended) waitForNext(true);
      else msg.textContent='本节已结束。若需要本人确认，请在课程页操作。';
    }
    function simpleNotice(report=false){
      const visible=el=>el.getClientRects().length && getComputedStyle(el).visibility==='visible' && +getComputedStyle(el).opacity>0;
      const list=Array.from(document.querySelectorAll(dialogs)).filter(el=>!el.matches('.layui-layer-shade') && visible(el));
      if(report && (list.length || needsAttention())){
        sawDialog=true;
        msg.textContent='页面有提示，若需要本人确认请手动处理。';
      }
      if(list.length!==1) return;
      const dialog=list[0];
      const actions=Array.from(dialog.querySelectorAll(controls)).filter(el=>visible(el)&&caption(el));
      if(actions.length!==1 || dialog.querySelector('input,select,textarea,iframe,form,[contenteditable=true]')) return;
      const button=actions[0], label=caption(button);
      if(button.matches(':disabled,[aria-disabled=true],.disabled') || !/^(确定|好的|知道了|我知道了|关闭|下一课|下一节)$/.test(label)) return;
      const text=caption(dialog);
      if(!text.endsWith(label)) return;
      const notice=text.slice(0,-label.length);
      if(!/^(提示|温馨提示|系统提示)?[：:]?(本课时已学完|本节已学完|本课时已完成|本节播放完毕|本节已播放完毕|本节课已学完)[。！!]*$/.test(notice)) return;
      return {button,label};
    }
    function inspectEndNotice(){
      if(!wasEnded || handled || !advance.checked || !canWatch() || navigated) return;
      const notice=simpleNotice(true);
      if(!notice)return;
      const {button,label}=notice;
      console.info('[课程工具 3.5] 已识别普通结束通知');
      handled=true;
      if(label.startsWith('下一')) navigated=true;
      else waitForNext();
      button.click();
    }
    function scheduleInspection(){
      if(!mini && (catalogPanel.opened()||speed.opened()) && needsAttention()){
        catalogPanel.close();speed.close();
      }
      if(!wasEnded || handled || inspection) return;
      inspection=setTimeout(()=>{inspection=0;inspectEndNotice();},400);
    }
    document.addEventListener('visibilitychange',resumeIfVisible);
    new MutationObserver(scheduleInspection).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden']});
    function onClick(e){
      if(!e.isTrusted || !(e.target instanceof Element)) return;
      const btn=e.target.closest(controls);
      if(!btn) return;
      const title=caption(btn);
      if(/^(?:进入|播放|学习)?下一(?:课时|课|节课|节)$/.test(title)){
        clearTimeout(pending);
        navigated=true;
        return;
      }
      if(!canWatch() || !advance.checked || navigated) return;
      const dialog=btn.closest(dialogs);
      const body=dialog?.innerText||'';
      if(!dialog || warning.test(body)) return;
      const finished=/已学完|学习完成|已完成|播放完成|播放完毕|确认学习/.test(body);
      if(!finished || !(wasEnded || video.ended || (Number.isFinite(video.duration) && video.duration>0 && video.duration-video.currentTime<1))) return;
      if(!/^(确认学习|确认|确定|我知道了|好的|完成学习)$/.test(title)) return;
      handled=true;
      waitForNext();
    }
    // 只用本页已提供的课时链接和目录顺序。章节标题可能使用本页地址。
    function lessons() {
      function lessonId(url) {
        return url.pathname.match(/^\/index\/course\.player\/index\/lessonId\/(\d+)(?:\/|\.|$)/i)?.[1];
      }
      const here=new URL(location.href);
      const id=lessonId(here);
      if(!id) return [];
      const pathKey=url=>url.pathname.replace(/\/lessonId\/\d+/i,'/lessonId/_');
      const items=[];
      for(const a of document.querySelectorAll('a[href]')){
        const raw=a.getAttribute('href').trim();
        if(!raw || raw.startsWith('#') || a.closest(dialogs)) continue;
        let url;
        try {url=new URL(a.href);} catch {continue;}
        const key=lessonId(url);
        if(!key || url.origin!==here.origin || pathKey(url)!==pathKey(here)) continue;
        if(/^(?:第?\d+章|章节目录|推荐课程)/.test(caption(a))) continue;
        const videoMark=a.querySelector('.fa-youtube-play,.fa-play-circle,.fa-video-camera,[class*="icon-video"]') || a.textContent.includes('\uf16a');
        let row=a, progress=false;
        for(let i=0;row && i<4;i++,row=row.parentElement){
          if(row!==a && row.querySelectorAll('a[href*="lessonId/"]').length>1) break;
          if(/观看进度\s*[：:]/.test(row.textContent) || row.querySelector('[class*="lesson_pr_"]')){
            progress=true;
            break;
          }
        }
        if(progress || videoMark){
          const title=(a.innerText||a.textContent||a.title||'').replace(/[\uE000-\uF8FF]/g,'').split('观看进度')[0].trim() || '未命名课时';
          const match=progress && row.textContent.match(/观看进度\s*[：:]\s*(\d+(?:\.\d+)?)\s*%/);
          const ready=available(a) && !a.closest('.locked,.disabled,[inert],[aria-disabled=true]') &&
            !/未解锁|已锁定|禁止学习|考试|测验|签到/.test(caption(a));
          items.push({key,a,index:items.length,title,ready,current:key===id,percent:match?Math.min(100,Number(match[1])):null});
        }
      }
      return items;
    }
    function choose(item){
      const entry=lessons().find(x=>x.a===item.a && x.key===item.key);
      if(!entry?.ready || entry.current || needsAttention())return;
      resetNext();navigated=true;
      if(video&&!video.paused)video.pause();
      if(!needsAttention()){entry.a.target='_self';entry.a.click();}
    }
    function nextInCatalog(){
      const items=lessons();
      const indexes=items.filter(x=>x.current).map(x=>x.index);
      if(indexes.length!==1) return {};
      const next=items[indexes[0]+1];
      if(!next) return {last:true};
      if(next.current || !next.ready) return {};
      return {link:next.a};
    }
    function available(el){
      const style=getComputedStyle(el);
      return !el.matches(':disabled,[aria-disabled=true],.disabled') && el.getClientRects().length &&
          style.visibility==='visible' && style.pointerEvents!=='none' && +style.opacity>0;
    }
    function needsAttention(){
      return blocked() || Array.from(document.querySelectorAll(controls)).some(el=>
        /^(确认学习|继续验证|立即签到|人脸验证|开始答题|确认本人学习)$/.test(caption(el)) && available(el));
    }
    function waitForNext(noPopup=false){
      resumeNext=null;
      const original=video, url=location.href, src=original.currentSrc;
      clearTimeout(pending);
      msg.textContent=noPopup?'本节结束，等待 5 秒检查网站提示。':'等待网站切换课程。';
      let checks=0;
      function check(){
        if(navigated || !advance.checked || video!==original || !original.isConnected ||
            location.href!==url || original.currentSrc!==src || !original.paused) return;
        if(noPopup && (sawDialog || handled || !original.ended)) return;
        if(!canWatch(original)){
          resumeNext=check;
          msg.textContent='小窗已关闭，返回课程页后再检查下一课。';
          return;
        }
        if(needsAttention()){
          sawDialog=true;
          msg.textContent='页面仍有提示，请手动处理。';
          return;
        }
        const candidates=Array.from(document.querySelectorAll(controls)).filter(el=>{
          if(el.closest(dialogs) || !available(el)) return false;
          if(!/^(?:进入|播放|学习)?下一(?:课时|课|节课|节)$/.test(caption(el))) return false;
          if(el.matches('a[href]') && !el.getAttribute('href').startsWith('javascript:') &&
             new URL(el.href,location.href).origin!==location.origin) return false;
          return true;
        });
        if(candidates.length>1){
          msg.textContent='找到多个下一课入口，请手动选择。';
          return;
        }
        const catalog=candidates.length ? {} : nextInCatalog();
        const target=candidates[0] || catalog.link;
        if(target) {
          navigated=true;
          handled=true;
          resumeNext=null;
          msg.textContent='已选择下一课。若未跳转，请查看课程提示。';
          console.info('[课程工具 3.5] 正在切换',catalog.link?'目录下一节':'下一课按钮');
          if(mini && target.tagName==='A' && isCourse(target.href)) target.target='_self';
          target.click();
        }else if(++checks<4) pending=setTimeout(check,700);
        else msg.textContent=catalog.last?'已到当前目录末尾。':'没有找到可用的下一课，请查看目录。';
      }
      pending=setTimeout(check,noPopup?5000:3000);
    }
    document.addEventListener('click',onClick,true);
    window.addEventListener('pagehide',resetNext);
    function blocked(){
      return Array.from(document.querySelectorAll(dialogs)).some(el=>
        el.getClientRects().length && getComputedStyle(el).visibility!=='hidden');
    }
    function sync(){
      speed?.sync();
      play.textContent=video && !video.paused ? '暂停' : '播放';
      const floating=!!video && document.pictureInPictureElement===video;
      pip.textContent=floating ? '退出小窗' : '画中画';
      if(nextLabel.lastChild.nodeType===3) nextLabel.lastChild.data=floating ? '小窗下一课' : '完成后下一课';
    }
    async function start(manual){
      const v=video;
      if(!v || (!manual && (tried || !auto.checked))) return;
      if(!manual && mini && starting){settle();return;}
      if(!canWatch(v)){
        msg.textContent='请返回课程页查看新视频。';
        return;
      }
      tried=true;
      if(needsAttention()){
        msg.textContent='请先返回课程页并处理提示，再手动播放。';
        return;
      }
      if(!v.paused || v.ended) return;
      // 使用当前播放器的真实速度，尊重站点自身设定。
      msg.textContent='';
      try {await v.play();}
      catch(err){
        if(v!==video || !v.paused) return;
        msg.textContent=err.name==='NotAllowedError'?'浏览器需要你点击一次“播放”。':'自动播放未成功，请使用视频原有播放键。';
      }
      sync();
    }
    function update(e){
      if(!video || (e && e.target!==video)) return;
      if(video.currentSrc && video.currentSrc!==source) {
        if(source && mini){interaction=false;starting=true;clearTimeout(settleTimer);}
        resetNext(); source=video.currentSrc;
        tried=!video.paused || video.ended;
        msg.textContent='';
      }
      if(e?.type==='seeking' && !video.ended && wasEnded){resetNext();msg.textContent='';}
      if(e && ['play','pause','ended'].includes(e.type)){
        tried=true;
        clearTimeout(timer);
        if(e.type==='play'){resetNext();msg.textContent='';}
        if(e.type==='ended') lessonEnd();
      }
      sync();
      if(mini){
        repaint();
        if(starting && !interaction){settle();return;}
      }
      if(e?.type==='enterpictureinpicture'){
        resumeIfVisible();
        return;
      }
      if(!tried && video.readyState>=1 && auto.checked && video.paused && !video.ended){
        clearTimeout(timer);
        timer=setTimeout(()=>start(false),450);
      }
    }
    const events=['play','pause','ended','seeking','loadedmetadata','enterpictureinpicture','leavepictureinpicture'];
    function mount(){
      const next=document.querySelector('#video video,.ck-main video,video#video') || document.querySelector('video');
      if(next===video) return;
      clearTimeout(timer);
      if(video) for(const name of events) video.removeEventListener(name,update);
      clearTimeout(settleTimer);
      if(mini){starting=true;interaction=false;}
      resetNext(); video=next;
      source=video?.currentSrc || '';
      tried=!!video && (!video.paused || video.ended);
      play.disabled=pip.disabled=!video;speed?.sync();
      msg.textContent=video?'':'等待课程视频加载';
      if(!video) return;
      for(const name of events) video.addEventListener(name,update);
      update();
    }
    auto.onchange=()=>{
      GM_setValue('autoStart',auto.checked);
      if(!auto.checked) clearTimeout(timer);
      else if(video && !tried) start(false);
    };
    play.onclick=()=>{
      if(mini) userAction();
      if(!video) return;
      if(video.ended){msg.textContent='本节已结束，请查看课程页面。';return;}
      if(video.paused) start(true);
      else video.pause();
    };
    pip.onclick=async()=>{
      try{
        if(document.pictureInPictureElement===video) await document.exitPictureInPicture();
        else if(video && video.readyState && video.requestPictureInPicture) await video.requestPictureInPicture();
        else msg.textContent='请先播放视频，并确认浏览器支持画中画。';
      } catch {msg.textContent='画中画暂时不可用，请查看浏览器提示。';}
      sync();
    };
    for(const event of ['click','dblclick','keydown','keyup']) host.addEventListener(event,e=>e.stopPropagation());
    new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});
    mount();
    return {
      passiveNotice:()=>wasEnded && !handled && advance.checked && canWatch() && !navigated && !!simpleNotice(),
      lessons,choose,video:()=>video, blocked:needsAttention, message:()=>msg.textContent, toggle:()=>play.onclick(),
      pause:()=>{if(video&&!video.paused)video.pause();},
      auto:()=>auto.checked,advance:()=>advance.checked,
      setAuto:value=>{auto.checked=value;auto.onchange();},
      setAdvance:value=>{advance.checked=value;advance.onchange();}
    };
  }
})();
