(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeFourImport=api})(globalThis,function(){
'use strict';
const norm=x=>String(x??'').trim().normalize('NFKC').replace(/\s+/g,'');
const classes=['蘋果班','櫻桃班','蜜蜂班','白兔班','袋鼠班','綿羊班','蝴蝶班','企鵝班'];
const fail=m=>{throw Error(m)};
function parseRoster(matrix,days,kind){
 const hour=x=>{if(typeof x==='number'&&x>0&&x<1)x=Math.round(x*24);let t=norm(x),m=t.match(/^(16|17|18)(?::00(?::00)?|點|時)?$/);if(m)return +m[1];if(t==='不參加')return null;fail('不明接回時段')};
 const date=t=>{let [m,d]=t.split('/').map(Number),out=days.filter(x=>+x.slice(5,7)===m&&+x.slice(8)===d);if(out.length!==1)fail('日期不在服務日');return out[0]};
 function calendar(end,note){let out=Object.fromEntries(days.map(d=>[d,end])),t=norm(note);if(!t)return out;if(/^(?:只|只有)參加\d+\/\d+(?:=(?:16|17|18):00)?$/.test(t)){let m=t.match(/(\d+\/\d+)(?:=(.*))?$/);out=Object.fromEntries(days.map(d=>[d,null]));out[date(m[1])]=m[2]?hour(m[2]):end;return out}for(const part of t.split(/[、,，；;]/)){let m=part.match(/^((?:\d+\/\d+\.)*\d+\/\d+)(?:不參加|=((?:16|17|18):00))$/);if(!m)fail('未辨識日期備註');for(const d of m[1].split('.'))out[date(d)]=m[2]?hour(m[2]):null}return out}
 let heads=new Map(),rows=[];for(let i=0;i<matrix.length;i++){let r=matrix[i];for(let j=0;j+2<r.length;j++)if(norm(r[j])==='編號'&&classes.includes(norm(r[j+1]))&&/^\d+寒假$/.test(norm(r[j+2])))heads.set(j,norm(r[j+1]));for(const [j,cl] of heads){let num=norm(r[j]),raw=norm(r[j+1]),state=r[j+2];if(!/^\d+(?:\.0)?$/.test(num)||!raw||!norm(state))continue;let end,dayMap;if(/\d+\/\d+/.test(norm(state))){end=null;dayMap=calendar(null,state);if(norm(r[j+3]))fail('時段及備註同時含日期，請核對');end=Math.max(0,...Object.values(dayMap).filter(Boolean))||null;}else{try{end=hour(state)}catch(e){fail('第'+(i+1)+'列時段錯誤')}dayMap=calendar(end,r[j+3]);}if(kind!=='registration'&&end===null)fail('非報名名冊含未參加幼兒');let label=raw.replace(/\((?:大|中|小|幼|緩讀)(?:班)?\)$/,'');rows.push({name:label,rawName:raw,num:Number(num),group:cl,end,days:dayMap,row:i+1,col:j+1})}}
 if(!rows.length)fail('未找到寒假名冊');return rows
}
function parseTeacher(matrix,days){let mode='',cols=[],rows=[],groupEnd={};
 function hour(v){let m=norm(v).match(/^(16|17|18)(?::00(?::00)?|點|時)?$/);if(!m)fail('無法辨識下班');return +m[1]}
 for(let i=0;i<matrix.length;i++){const r=matrix[i],t=r.map(norm).join('');if(/服務教師輪班表/.test(t)){mode=/課後/.test(t)?'after':/加托|白天|日間/.test(t)?'day':'';cols=[];groupEnd={};continue}if(r.some(v=>/日期.*班級/.test(norm(v)))){if(!mode)fail('不明班表段落');cols=[];for(let c=0;c<r.length;c++){let group=classes.find(g=>norm(r[c]).startsWith(g));if(group)cols.push({group,c})}continue}if(!cols.length)continue;if(r.some(v=>norm(v)==='上班時段')){for(const g of cols){groupEnd[g.group]=mode==='day'?16:hour(r[g.c]);}continue}let serial=r.slice(0,cols[0].c).map(norm).find(v=>/^\d{5}(?:\.0)?$/.test(v));if(!serial)continue;let d=new Date(Date.UTC(1899,11,30)+Number(serial)*86400000).toISOString().slice(0,10);if(!days.includes(d))fail('班表日期未落於服務日：'+d);for(const g of cols)for(let c=g.c;c<g.c+2;c++){let cell=norm(r[c]);if(!cell)continue;let suffix=cell.match(/(17|18)(?:點|時|:00)$/);let name=suffix?cell.slice(0,suffix.index):cell;let end=mode==='day'?16:suffix?+suffix[1]:groupEnd[g.group];if(!/^[\p{Script=Han}]{2,5}$/u.test(name)||![16,17,18].includes(end))fail('不明教師欄 第'+(i+1)+'列 第'+(c+1)+'欄');rows.push({date:d,mode,group:g.group,name,end})}}
 if(!rows.length)fail('未辨識教師班表');const seen=new Set();for(let r of rows){let k=r.date+'|'+r.mode+'|'+r.name;if(seen.has(k))fail('教師同時段重複');seen.add(k)}return rows
}
function source(book,days,kind,X){if(book.Workbook?.WBProps?.date1904)fail('不支援1904日期系統');const useful=book.SheetNames.filter(n=>!['填寫說明','說明'].includes(n)).map(n=>({n,rows:X.utils.sheet_to_json(book.Sheets[n],{header:1,raw:true,defval:'',blankrows:true})})).filter(x=>x.rows.some(r=>r.some(c=>norm(c))));if(useful.length!==1)fail('檔案應有一份非空的原始名冊／班表工作表，請核對其餘工作表');return kind==='teacher'?parseTeacher(useful[0].rows,days):parseRoster(useful[0].rows,days,kind)}
function merge(reg,day,after,teacher,dates,roster,cl,staff,aliases=[]){
 const errors=[],warnings=[],out=[],staffRows=[],rBy=new Map(),dBy=new Map(),aBy=new Map(),seenChild=new Set();
 const same=(a,b)=>dates.every(d=>a[d]===b[d]);
 const originalGroup=c=>cl.find(x=>x.id===c.morning_class_id)?.name;
 for(const r of reg){let hits=roster.filter(c=>c.active!==false&&norm(c.name)===r.name&&originalGroup(c)===r.group);
  if(hits.length>1)hits=hits.filter(c=>Number(c.seat_no)===r.num);
  if(hits.length!==1){errors.push('參加名冊無法唯一核對原班幼兒：'+r.name+'｜'+r.group+'｜第'+r.row+'列');continue}
  const child=hits[0];if(child.seat_no!=null&&Number(child.seat_no)!==r.num)warnings.push('匯入編號與原座號不同（保留正式座號）：'+r.name+'｜'+r.group);if(seenChild.has(child.id)||rBy.has(r.name)){errors.push('參加名冊重複或同名：'+r.name);continue}seenChild.add(child.id);rBy.set(r.name,{...r,child});
 }
 function matchRows(rows,map,label){for(const r of rows){let m=rBy.get(r.name);if(!m){const p=r.name.match(/^([蘋櫻蜜白袋綿蝴企])([-－]?)(.*)$/);if(p){const proposed=rBy.get(p[3]);if(proposed&&proposed.group[0]===p[1]&&(p[2]||(Number(proposed.num)===r.num&&Number(proposed.child.seat_no)===r.num)))m=proposed}if(m)warnings.push(label+'原班級簡稱已核對：'+r.rawName+' → '+m.name)}
  if(!m){errors.push(label+'無法與參加名冊唯一配對：'+r.rawName+'｜第'+r.row+'列');continue}
  if(map.has(m.child.id)){errors.push(label+'重複：'+m.name);continue}map.set(m.child.id,r)
 }}
 matchRows(day,dBy,'加托名冊');matchRows(after,aBy,'課後名冊');
 for(const r of rBy.values()){let d=dBy.get(r.child.id),a=aBy.get(r.child.id),expectedAfter=Object.fromEntries(dates.map(x=>[x,(r.days[x]||0)>16?r.days[x]:null]));
  if(Object.values(r.days).some(Boolean)!==!!d||d&&!same(r.days,d.days))errors.push('參加／加托日期或接送時段不一致：'+r.name);
  if(Object.values(expectedAfter).some(Boolean)!==!!a||a&&!same(expectedAfter,a.days))errors.push('參加／課後日期或接送時段不一致：'+r.name);
  out.push({child_id:r.child.id,original_class_id:r.child.morning_class_id,name:r.name,days:dates.map(date=>({date,end:r.days[date],day_group:r.days[date]&&d?d.group:null,after_group:r.days[date]>16&&a?a.group:null}))})
 }
 const teacherIds=new Set(),slotSeen=new Set();for(const t of teacher){let sn=staff.filter(s=>s.active!==false&&norm(s.display_name).replace(/老師$/,'')===t.name);
  if(!sn.length){const ids=new Set(aliases.filter(a=>a.active!==false&&norm(a.alias_name).replace(/老師$/,'')===t.name).map(a=>a.staff_id));sn=staff.filter(s=>s.active!==false&&ids.has(s.id))}
  if(sn.length!==1){errors.push('教師無法唯一核對：'+t.name+'｜'+t.date);continue}
  if(sn[0].role==='admin_viewer')warnings.push('教師為行政檢視身分，正式排班前請確認支援或權限：'+t.name);const sid=sn[0].id,k=t.date+'|'+t.mode+'|'+sid;if(slotSeen.has(k)){errors.push('教師同時段重複：'+t.name+'｜'+t.date);continue}slotSeen.add(k);teacherIds.add(sid);staffRows.push({...t,staff_id:sid,eligible:sn[0].role!=='admin_viewer'});
 }
 for(const c of out)for(const d of c.days){if(d.end==null)continue;if(!staffRows.some(t=>t.date===d.date&&t.mode==='day'&&t.group===d.day_group))errors.push('白天班級缺少教師：'+d.date+'｜'+d.day_group);if(d.end>16&&!staffRows.some(t=>t.date===d.date&&t.mode==='after'&&t.group===d.after_group&&(t.end>=d.end)))errors.push('課後班級缺少對應時段教師：'+d.date+'｜'+d.after_group+'｜'+d.end+':00')}
 const missing=roster.filter(c=>c.active!==false&&!seenChild.has(c.id));const stats=dates.map(date=>{const rows=out.map(c=>c.days.find(d=>d.date===date));return {date,total:rows.filter(d=>d.end!=null).length,h16:rows.filter(d=>d.end===16).length,h17:rows.filter(d=>d.end===17).length,h18:rows.filter(d=>d.end===18).length,dayTeachers:staffRows.filter(t=>t.date===date&&t.mode==='day').length,afterTeachers:staffRows.filter(t=>t.date===date&&t.mode==='after').length}});
 return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],stats,children:out,shifts:staffRows,missing,counts:{registration:reg.length,day:day.length,after:after.length,teachers:teacherIds.size,shifts:staffRows.length}}
}
return {parseRoster,parseTeacher,source,merge}
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeSeasonTheme=api})(globalThis,function(){
'use strict';
const allowed={guardian:['guardian'],teacher:['teacher','admin','admin_viewer'],admin:['admin','admin_viewer']};const modeSet=['ordinary','closed','vacation_service','vacation_closed'];
const holiday=x=>x==='vacation_service'||x==='vacation_closed';
function verify(mode,date,portal){if(!mode||mode.date!==date||!modeSet.includes(mode.mode)||!allowed[portal]?.includes(mode.role))throw Error('無法確認營運模式或使用權限');if(holiday(mode.mode)&&!['winter','summer'].includes(mode.season))throw Error('無法確認寒暑假種類');if(!holiday(mode.mode)&&mode.season!=null)throw Error('平日模式不應有寒暑假主題');return mode}
function style(doc){if(doc.getElementById('leyeSeasonThemeStyle'))return;const s=doc.createElement('style');s.id='leyeSeasonThemeStyle';s.textContent=`.leye-season-banner{position:relative;overflow:hidden;isolation:isolate;min-height:96px;padding:16px 18px;border-radius:16px;margin:8px 0 12px;text-align:left;color:#173a56;border:1px solid #a8d3ee;background:linear-gradient(147deg,#effaff,#cfebfa 58%,#eaf7ff);box-sizing:border-box}.leye-season-banner strong,.leye-season-banner p{position:relative;z-index:2;display:block;margin:3px 0}.leye-season-banner strong{font:700 18px/1.6 system-ui,sans-serif;color:inherit}.leye-season-banner p{font:14px/1.5 system-ui,sans-serif;color:inherit}.leye-season-banner[data-season="summer"]{border-color:#ffd379;color:#744407;background:linear-gradient(125deg,#fff7cd,#ffe2a1 68%,#fff0bf)}.leye-season-particles{position:absolute;inset:0;overflow:hidden;z-index:1;pointer-events:none}.leye-season-snowflake{position:absolute;color:#fff;text-shadow:0 0 2px #75a8ca;font-size:var(--size);left:var(--left);top:-25px;opacity:.95;animation:leyeSeasonSnow var(--dur) var(--delay) linear infinite;will-change:transform}.leye-season-sun{position:absolute;right:-14px;top:-18px;width:112px;height:112px;border-radius:50%;background:radial-gradient(circle,#ffd36b 55%,#fff0a5 57%,#ffb944 63%,transparent 65%);opacity:.8;animation:leyeSeasonSun 6s ease-in-out infinite}.leye-season-preview{border:1px dashed #8ca6b6;border-radius:12px;padding:12px;background:#fff;max-width:100%;box-sizing:border-box;margin:12px 0}.leye-season-preview>p{margin:6px 0}.leye-season-preview button{margin:4px;max-width:100%;white-space:normal}.leye-season-preview .leye-preview-tag{font-size:13px;color:#824a09;background:#fff2d4;padding:4px 8px;border-radius:8px}.leye-season-banner[hidden]{display:none!important}@keyframes leyeSeasonSnow{0%{transform:translate(0,-5px) rotate(0deg)}100%{transform:translate(24px,175px) rotate(180deg)}}@keyframes leyeSeasonSun{50%{transform:scale(1.09)}}@media(prefers-reduced-motion:reduce){.leye-season-snowflake,.leye-season-sun{animation:none!important;transform:none!important}.leye-season-snowflake{top:var(--static-top)}}`;doc.head.append(s)}
function node(doc,t,text,cls){let e=doc.createElement(t);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function render(host,{season,portal,roleName='',closed=false,preview=false,selectedDate=false}){if(!['winter','summer'].includes(season)||!['guardian','teacher','admin'].includes(portal))throw Error('未知季節或身分');const doc=host.ownerDocument;style(doc);host.replaceChildren();host.className='leye-season-banner';host.dataset.season=season;const label=season==='winter'?'寒假':'暑假';const person=portal==='guardian'?'家長':portal==='teacher'?(roleName?(roleName.endsWith('老師')?roleName:roleName+'老師'):'老師'):'行政老師';host.append(node(doc,'strong','親愛的'+person+'您好，'+label+'開始囉。'),node(doc,'p',preview?'畫面預覽｜不影響正式營運':closed?(selectedDate?'所選日期':'今天')+'為非托育服務日':(selectedDate?'所選日期':'今日')+'為'+label+'托育服務日'));const layer=node(doc,'div',undefined,'leye-season-particles');layer.setAttribute('aria-hidden','true');if(season==='winter'){for(let i=0;i<18;i++){const f=node(doc,'span','❄','leye-season-snowflake');f.style.setProperty('--left',((i*37)%100)+'%');f.style.setProperty('--dur',(5+i%5)+'s');f.style.setProperty('--delay',(-i*.73)+'s');f.style.setProperty('--size',(11+i%4*4)+'px');f.style.setProperty('--static-top',((i*19)%100)+'%');layer.append(f)}}else layer.append(node(doc,'div',undefined,'leye-season-sun'));host.append(layer);host.hidden=false;return host}
function apply(host,mode,portal,roleName='',selectedDate=false){try{verify(mode,mode?.date,portal);if(!holiday(mode.mode)){clear(host);return false}render(host,{season:mode.season,portal,roleName,closed:mode.mode==='vacation_closed',selectedDate});return true}catch(e){clear(host);throw e}}
function clear(host){host.hidden=true;host.replaceChildren();delete host.dataset.season}
/* Full-page seasonal UI mockup. This is a visual-only demo; no real portal is loaded. */
function fullSeasonPortalDocument(season,role){
  const winter=season==='winter', teacher=role==='teacher', seasonLabel=winter?'寒假':'暑假';
  const snow=Array.from({length:35},(_,i)=>'<i style="--x:'+((i*37+3)%100)+'%;--delay:-'+(i*0.81)+'s;--speed:'+(8+i%9)+'s;--size:'+(i%4===0?18:5+i%6)+'px;--static:'+((i*19)%100)+'%">'+(i%4===0?'❄':'•')+'</i>').join('');
  const scenery=winter?'<div class="scene" aria-hidden="true"><span class="mountain m1"></span><span class="mountain m2"></span><span class="tree t1">🌲</span><span class="tree t2">🌲</span><span class="snowman">⛄</span><span class="hill"></span><span class="star">✦</span></div>':'<div class="scene summer-scene" aria-hidden="true"><span class="sun"></span><span class="cloud"></span><span class="palm">🌴</span><span class="hill"></span><span class="star">✦</span></div>';
  const greeting=teacher
    ?'<div class="hero"><div class="hero-copy"><div class="season-pill">'+(winter?'❄':'☀')+' '+seasonLabel+'托育日</div><h2>親愛的示意老師您好，'+seasonLabel+'開始囉！</h2><p>孩子們今天需要留意的事，都幫您整理在這裡了。</p></div>'+scenery+'</div>'
    :'<div class="hero"><div class="hero-copy"><div class="season-pill">'+(winter?'❄':'☀')+' '+seasonLabel+'托育模式</div><h2>親愛的家長您好，'+seasonLabel+'開始囉！</h2><p>一起陪孩子度過'+(winter?'溫暖':'充滿活力')+'的假期。</p></div>'+scenery+'</div>';
  const parent='<div class="portal-head parent-head"><div class="parent-brand"><div class="brand-symbol">🌱</div><div><h1>樂業附幼</h1><p>臺中市東區樂業國民小學附設幼兒園</p></div></div><div class="lang">🌐 繁體中文 ▾</div><div class="head-tools"><span class="mini-btn">📋 我的申請</span><span class="mini-btn">◷ 逾時接送紀錄</span></div></div><div class="identity"><span class="avatar">家</span><div><b>LINE 身分已驗證（示意）</b><small>已綁定 2 位幼兒（示意資料）</small><small class="approved">✓ 家長身分已驗證</small></div></div>'+greeting+'<section class="notification"><span class="ico">📢</span><div><b>本園公告</b><small>'+seasonLabel+'托育服務提醒</small></div><span class="chevron">›</span></section><section class="card"><div class="row"><h3>◷ 今日接回時間</h3><span class="mini-btn">↻ 更新時間</span></div><small class="date">示意服務日 · '+seasonLabel+'托育</small><div class="child"><div><b>小雪</b><small>原班級：蘋果班</small></div><div class="time"><strong>16:00</strong><small>今日原訂接回</small></div></div><div class="child"><div><b>小星</b><small>原班級：蘋果班</small></div><div class="time"><strong>17:00</strong><small>今日原訂接回</small></div></div><p class="help">依照上方時間正常接回，無須登記；時間或接送人有異動再通知本園。</p></section><section class="card mild"><b>您的身分：小雪、小星的媽媽</b><div><span class="mini-btn">修改稱謂</span></div></section><section class="request"><h3>🚙 我要接孩子</h3><p class="help">只有接送時間或接送人有異動，才需要在這裡通知老師。</p><b>🐣 請勾選您的寶貝：</b><div class="check-child"><span class="empty-check"></span><div><b>小雪</b><small>原班級：蘋果班</small></div></div><div class="check-child"><span class="empty-check"></span><div><b>小星</b><small>原班級：蘋果班</small></div></div></section><nav class="nav" aria-label="功能示意"><span class="selected">🚙<b>接孩子</b></span><span>✕<b>請假</b></span><span>⏰<b>遲接</b></span><span>🧸<b>臨托</b></span></nav>';
  const staff='<div class="portal-head teacher-head"><h1>樂業附幼教職員平台</h1><p>每一份細心照顧，都是孩子安心成長的力量。</p></div><main class="staff-main"><div class="identity"><span class="avatar">師</span><div><b>示意老師</b><small>示意 LINE 帳號</small></div></div>'+greeting+'<div class="staff-tools"><span class="role">行政人員</span><div><span class="mini-btn">📅 教師輪值</span> <span class="mini-btn update">↻ 更新資料</span></div></div><blockquote>「每一次願意嘗試，都是在為自己打開新的可能。」<small>—— 樂業附幼・暖心小語</small></blockquote><div class="primary fake-btn">⚙ 進入行政管理平台</div><section class="card single"><div class="row"><b>☘ 今日補休代班：</b><span>無代班 <span class="plus">＋</span></span></div></section><h3 class="section-title">🌿 今天的班級幼兒</h3><section class="card single"><div class="row"><b>🍎 '+seasonLabel+'班・今日課後班</b><span class="numbers">課後 11｜臨托 0｜延托 0 <span class="plus">＋</span></span></div></section><section class="card single"><div class="row"><b>👥 全園班級幼兒</b><span class="numbers">'+seasonLabel+'班 2 班 <span class="plus">＋</span></span></div></section><section class="card"><div class="row"><h3>☃ 今日孩子們的大小事</h3><span class="count">3</span></div><small class="date">示意服務日</small><div class="fake-btn outline">🔎 查詢其他日期的紀錄</div></section><section class="card"><h3>📝 今日待確認事項</h3><div class="child"><div><b>示意幼兒</b><small>接送異動（示意）</small></div><span class="pending">待確認</span></div></section></main>';
  const css=`
    *{box-sizing:border-box}html{min-height:100%;color-scheme:light}body{margin:0;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;line-height:1.55;color:var(--ink);background:linear-gradient(160deg,var(--page),var(--page2));min-height:100vh;padding:18px 14px 30px;position:relative}
    body.winter{--page:#e4f4fb;--page2:#c9e5f5;--ink:#24475c;--muted:#627c8d;--accent:#2d7199;--accent-dark:#235a7b;--line:#c8e0ed;--mint:#edf7fb;--white:#fcfeff;--hero1:#d6edf8;--hero2:#9bcce4;--chip:#e4f2f9;--footer:#e0f0f9}
    body.summer{--page:#fff4cd;--page2:#fbe3ac;--ink:#614625;--muted:#897555;--accent:#ac7621;--accent-dark:#8d5c14;--line:#efd7a4;--mint:#fff8e5;--white:#fffdf7;--hero1:#fff3b1;--hero2:#f9cf78;--chip:#fdf1c9;--footer:#fff1cb}
    h1,h2,h3,p{margin:0}b,strong{font-weight:750}small{display:block;color:var(--muted);font-size:12px}
    .snow-layer{position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden}.snow-layer i{font-style:normal;position:absolute;top:-28px;left:var(--x);color:rgba(255,255,255,.92);text-shadow:0 0 2px rgba(75,140,180,.27);font-size:var(--size);animation:fall var(--speed) var(--delay) linear infinite;opacity:.78}@keyframes fall{to{transform:translate(30px,calc(100vh + 60px)) rotate(220deg)}}@media(prefers-reduced-motion:reduce){.snow-layer i{animation:none;top:var(--static)}}
    .portal{width:100%;max-width:610px;margin:auto;position:relative;z-index:2}.portal.parent{max-width:500px;border:1px solid var(--line);border-radius:26px;background:rgba(255,255,255,.94);padding:16px 14px 0;overflow:hidden;box-shadow:0 14px 50px #7196ab22}
    .staff-main{border-radius:20px;background:rgba(255,255,255,.97);border:1px solid var(--line);padding:16px;box-shadow:0 12px 34px #7196ab22}
    .portal-head{margin:0 0 15px}.portal-head h1{font-size:22px;letter-spacing:.02em}.portal-head p{color:var(--muted);font-size:12px}.teacher-head{text-align:center;padding:3px 0 5px}.teacher-head p{margin-top:6px}
    .parent-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.parent-brand{display:flex;align-items:center;gap:9px;flex:1;min-width:170px}.parent-brand h1{font-size:20px}.parent-brand p{max-width:200px;line-height:1.4;font-size:11px}.brand-symbol{flex-shrink:0;width:42px;height:42px;display:grid;place-items:center;background:#fff;border:1px solid var(--line);border-radius:13px;font-size:22px}.lang,.role{font-size:11px;white-space:nowrap;background:var(--chip);padding:4px 8px;border-radius:30px;color:var(--accent-dark)}.head-tools{display:flex;gap:5px;margin-left:auto}
    .identity{display:flex;gap:10px;align-items:center;padding:13px;border:1px solid var(--line);background:var(--mint);border-radius:15px;margin:0 0 13px}.identity b{font-size:14px}.avatar{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:linear-gradient(145deg,var(--hero1),var(--hero2));border:2px solid white;color:var(--accent-dark);font-weight:800;flex-shrink:0}.approved{color:#27785b;font-size:11px}
    .hero{position:relative;isolation:isolate;overflow:hidden;min-height:139px;padding:17px 15px;border-radius:18px;background:linear-gradient(135deg,var(--hero1),var(--hero2));border:1px solid var(--line);margin-bottom:13px;box-shadow:0 3px 0 #ffffff77 inset}.hero-copy{position:relative;z-index:2;max-width:69%}.hero h2{font-size:22px;line-height:1.35;margin:7px 0 4px;color:var(--ink)}.hero p{font-size:12px;color:var(--ink);max-width:310px}.season-pill{display:inline-block;color:var(--accent-dark);background:#ffffffc9;border:1px solid #ffffffb0;font-size:12px;padding:4px 8px;border-radius:99px;font-weight:700}
    .scene{position:absolute;inset:0 0 0 auto;width:45%;pointer-events:none;overflow:hidden;z-index:1}.mountain{position:absolute;width:115px;height:115px;bottom:-44px;background:linear-gradient(135deg,#f1fbff 0 33%,#97c6df 34% 100%);border-radius:17px;transform:rotate(45deg)}.m1{right:0}.m2{right:77px;bottom:-69px;width:90px;height:90px;opacity:.75}.hill{position:absolute;bottom:-19px;right:-35px;left:0;height:44px;background:#f8fdff;border-radius:65% 0 0 0}.tree,.snowman,.star,.palm{position:absolute;z-index:2;line-height:1}.tree{font-size:31px;bottom:13px;right:7px}.t2{right:49px;font-size:23px;bottom:8px}.snowman{right:33px;bottom:20px;font-size:58px;filter:drop-shadow(0 3px 2px #6f9eb34d)}.star{right:27px;top:14px;font-size:17px;color:white}.sun{position:absolute;right:12px;top:10px;width:58px;height:58px;background:#ffca58;border:8px solid #ffe8a7;border-radius:50%;box-shadow:0 0 0 7px #ffe39b80}.summer-scene .hill{background:#ecad50}.palm{right:35px;bottom:8px;font-size:55px}.cloud{position:absolute;right:62px;top:29px;width:53px;height:18px;border-radius:24px;background:#fff9e3}
    .card,.notification,.check-child{border:1px solid var(--line);background:var(--white);border-radius:15px;padding:13px;margin:11px 0}.notification{display:flex;align-items:center;gap:11px;background:var(--mint);margin-top:0}.notification .ico{font-size:22px}.chevron{margin-left:auto;font-size:20px}.row{display:flex;align-items:center;gap:7px;justify-content:space-between;flex-wrap:wrap}.row h3,h3{font-size:16px}.mini-btn{display:inline-block;padding:5px 9px;border-radius:22px;background:var(--chip);color:var(--accent-dark);font-size:11px;font-weight:700;white-space:nowrap}.update{color:white;background:var(--accent)}.date{margin:3px 0 7px}.child{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--mint);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:8px 0}.time{text-align:right}.time strong{font-size:25px;letter-spacing:-.035em;color:var(--accent-dark);line-height:1}.time small{font-size:10px}.help{font-size:12px;color:var(--muted);margin:6px 0;line-height:1.6}.mild{background:var(--mint);font-size:13px}.mild .mini-btn{margin-top:5px}.request{padding:8px 3px 0}.request h3{font-size:18px}.request>b{font-size:13px}.check-child{display:flex;align-items:center;gap:11px;margin:7px 0}.empty-check{border:1.5px solid #879cac;border-radius:3px;width:15px;height:15px}.nav{position:sticky;bottom:0;z-index:4;margin:15px -14px 0;display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:8px;background:#fff;border-top:1px solid var(--line);box-shadow:0 -5px 15px #7196ab12}.nav span{display:flex;align-items:center;justify-content:center;flex-direction:column;background:var(--mint);border-radius:12px;padding:7px 3px;gap:2px;font-size:15px;min-height:56px}.nav b{font-size:11px}.nav .selected{background:var(--footer);border:1px solid var(--line);color:var(--accent-dark)}
    .staff-tools{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0}.staff-tools .role{font-weight:700}blockquote{margin:10px 0 13px;background:var(--mint);border:1px solid var(--line);padding:13px;border-radius:14px;font-size:13px}blockquote small{text-align:right;margin-top:8px}.fake-btn{font-size:14px;font-weight:750;text-align:center;border-radius:12px;padding:12px;min-height:43px}.primary{background:var(--accent-dark);color:#fff;box-shadow:0 4px 10px #28648c22}.outline{background:var(--mint);border:1px solid var(--line);margin-top:6px}.single{padding:13px}.single b{font-size:14px}.single .row>span{font-size:12px;color:var(--accent-dark);white-space:normal}.plus{display:inline-flex;border-radius:50%;background:var(--chip);width:24px;height:24px;align-items:center;justify-content:center;font-size:19px;font-weight:bold;vertical-align:middle}.numbers{font-size:11px!important}.section-title{margin:16px 0 6px}.count{background:var(--accent-dark);color:white;font-size:12px;font-weight:800;border-radius:99px;padding:4px 12px}.pending{font-size:11px;background:#fff1d1;border-radius:99px;padding:4px 8px;color:#805319;white-space:nowrap}
    @media(max-width:440px){body{padding:10px 7px 18px}.staff-main{padding:12px}.portal.parent{padding:12px 10px 0}.nav{margin-left:-10px;margin-right:-10px}.hero{padding:12px;min-height:146px}.hero h2{font-size:20px}.hero-copy{max-width:68%}.hero p{font-size:11px}.scene{width:43%}.snowman{font-size:48px;right:22px}.tree{right:0;font-size:24px}.t2{right:40px;font-size:19px}.m1{right:-25px}.single .row{align-items:center}.portal-head h1{font-size:20px}.parent-brand h1{font-size:18px}.parent-brand p{max-width:165px}}
    @media(max-width:320px){.hero{padding-bottom:82px;min-height:170px}.hero-copy{max-width:100%}.scene{inset:auto 0 0 0;width:100%;height:76px}.scene .sun{width:62px;height:62px}.palm{font-size:45px;right:12px;bottom:4px}.snowman{font-size:42px;right:20px;bottom:6px}.hero h2{font-size:19px}.nav{gap:2px}.nav b{font-size:10px}}
  `;
  return '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\'; base-uri \'none\'"><title>'+seasonLabel+'完整平台預覽</title><style>'+css+'</style></head><body class="'+(winter?'winter':'summer')+'">'+(winter?'<div class="snow-layer" aria-hidden="true">'+snow+'</div>':'')+'<div class="portal '+(teacher?'teacher':'parent')+'">'+(teacher?staff:parent)+'</div></body></html>';
}
function preview(adminHost,{initial='winter'}={}){
  const doc=adminHost.ownerDocument;style(doc);
  const section=node(doc,'section',undefined,'leye-season-preview');
  const scoped=doc.createElement('style');scoped.textContent='.leye-season-preview .full-preview-controls{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:10px 0}.leye-season-preview .full-preview-controls .group{display:flex;gap:2px;flex-wrap:wrap;align-items:center}.leye-season-preview .full-preview-controls button{margin:2px;padding:9px 12px;border-radius:10px;border:1px solid #b6c9d7;background:#fff;color:#315268;font-weight:700;cursor:pointer}.leye-season-preview .full-preview-controls button[aria-pressed="true"]{background:#2f729c;color:white;border-color:#2f729c}.leye-season-preview .full-preview-frame{display:block;max-width:100%;width:100%;height:920px;margin:5px auto 0;border:1px solid #bfd8e6;border-radius:15px;background:#e4f4fb}.leye-season-preview .full-preview-note{color:#62798b;font-size:13px;margin-top:8px}.leye-season-preview .full-preview-frame.mobile{width:390px;height:780px}';section.append(scoped);
  const tag=node(doc,'p','完整畫面預覽｜沒有名冊也能觀看','leye-preview-tag');
  const caption=node(doc,'p','家長與教師首頁的假期主題示意。下方採用虛構資料，不會連線或修改正式平台。可向下滑動查看完整首頁。');
  const controls=node(doc,'div',undefined,'full-preview-controls');
  const frame=node(doc,'iframe',undefined,'full-preview-frame');frame.title='季節平台完整畫面預覽';frame.setAttribute('sandbox','');frame.setAttribute('referrerpolicy','no-referrer');
  let season=['winter','summer'].includes(initial)?initial:'winter',role='guardian',device='desktop';
  const choices=[];
  function group(options){const g=node(doc,'div',undefined,'group');for(const [label,key,value] of options){const b=node(doc,'button',label);b.type='button';b.dataset.choice=key;b.dataset.value=value;b.onclick=()=>{if(key==='season')season=value;else if(key==='portal')role=value;else device=value;draw()};g.append(b);choices.push(b)}controls.append(g)}
  group([['寒假飄雪','season','winter'],['暑假陽光','season','summer']]);
  group([['家長畫面','portal','guardian'],['教師畫面','portal','teacher']]);
  group([['完整畫面','device','desktop'],['手機畫面','device','mobile']]);
  function draw(){for(const b of choices){const val=b.dataset.choice==='season'?season:b.dataset.choice==='portal'?role:device;b.setAttribute('aria-pressed',String(b.dataset.value===val))}frame.classList.toggle('mobile',device==='mobile');frame.title=(season==='winter'?'寒假':'暑假')+(role==='teacher'?'教師':'家長')+'平台預覽';frame.srcdoc=fullSeasonPortalDocument(season,role)}
  section.append(tag,caption,controls,frame,node(doc,'p','僅視覺預覽；接送、請假、臨托等按鈕是示意，不會送出申請。','full-preview-note'));adminHost.append(section);draw();return section
}

return {verify,render,apply,clear,preview};
});

// V26 administrative draft candidate; no operational activation.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeVacation=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
"use strict";
const fees={day:240,to17:50,to18:100,extend:35};
const ends=[16,17,18],validStatus=['unconfirmed','none','enrolled'];
const fail=m=>{throw Error(m)};
function validDate(d){if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return false;let t=new Date(d+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===d;}
function dates(start,end){if(!validDate(start)||!validDate(end)||end<start)fail('請設定正確的起訖日期');let out=[];for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000){if(out.length>=120)fail('單一寒暑假期間最多120天');out.push(new Date(t).toISOString().slice(0,10))}return out}
function defaultDays(start,end,closed=[]){return dates(start,end).filter(d=>![0,6].includes(new Date(d+'T00:00:00Z').getUTCDay())&&!closed.includes(d))}
function newPlan(){return {schema:1,kind:'winter',title:'',start:'',end:'',days:[],rates:{...fees},registrations:{},requests:{}}}
function overlap(a,b){return a.start<=b.end&&b.start<=a.end}
function key(id,d){return id+'|'+d}
function withdrawn(plan,id,d){return !!(plan.withdrawals?.[id]?.effective&&d>=plan.withdrawals[id].effective)}
function quote(plan,id,d,desired,startHour=8){
 if(withdrawn(plan,id,d))fail('幼兒自此日起退出寒暑假，請先核對退出紀錄');
 if(!plan.days.includes(d))fail('當日不是寒暑假托育服務日');
 if(!ends.includes(desired))fail('請選擇16、17或18點');
 let reg=plan.registrations[id]||{status:'unconfirmed'};
 if(reg.status==='unconfirmed')fail('尚未確認報名狀態，請先完成名冊');
 if(reg.status==='none'){
  if(startHour!==8)fail('未事先報名者不能只加16點後課後班，須從08:00開始整日加托');
  let extra=desired===17?plan.rates.to17:desired===18?plan.rates.to18:0;
  return {start:8,end:desired,base:plan.rates.day,extra,total:plan.rates.day+extra,type:'full_day_addon'};
 }
 if(reg.status!=='enrolled'||!ends.includes(reg.end))fail('報名資料錯誤');
 if(desired<=reg.end)fail('原報名時段已預收費，無須加托或重複收費');
 if(startHour!==reg.end)fail('加托開始時間須接續原已報名的結束時間');
 const extra=reg.end===16?(desired===17?plan.rates.to17:plan.rates.to18):plan.rates.extend;
 return {start:reg.end,end:desired,base:0,extra,total:extra,type:reg.end===17?'extended':'aftercare_addon'};
}
function check(plan,closed=[]){
 if(!['winter','summer'].includes(plan.kind)||!plan.title.trim())fail('請填寫寒暑假名稱');
 const all=dates(plan.start,plan.end);
 if(!plan.days.length||new Set(plan.days).size!==plan.days.length||plan.days.some(d=>!all.includes(d)||closed.includes(d)))fail('服務日重複、超出期間或涵蓋休園日');
 for(let k of Object.keys(fees)){if(!Number.isSafeInteger(plan.rates[k])||plan.rates[k]<0||plan.rates[k]>10000)fail('收費須為0–10000整數');if(k==='day'&&plan.rates[k]!==240)fail('整日臨時加托費應為240元')}
 for(const [id,w] of Object.entries(plan.withdrawals||{})){if(!plan.days.includes(w.effective)||!w.reason?.trim()||!plan.registrations[id]||!Array.isArray(w.cancelled)||!Array.isArray(w.routes))fail('退出紀錄不完整或生效日不在服務日');if(Object.values(plan.requests).some(a=>a.id===id&&a.date>=w.effective&&a.status!=='cancelled')||Object.keys(plan.routing||{}).some(k=>k.startsWith(id+'|')&&k.split('|')[1]>=w.effective))fail('退出日起仍有加托或分班，請核對')}
 for(let x of Object.values(plan.registrations)){if(!validStatus.includes(x.status)||(x.status==='enrolled'&&!ends.includes(x.end)))fail('報名紀錄不完整')}
 for(let [k,x] of Object.entries(plan.requests)){if(!['pending','approved','cancelled'].includes(x.status)||key(x.id,x.date)!==k||!x.reason?.trim())fail('加托紀錄不完整');if(x.status!=='cancelled'){let q=quote(plan,x.id,x.date,x.desired,x.startHour);if(JSON.stringify(q)!==JSON.stringify(x.quote))fail('有加托金額或資格與目前設定不符；請先取消再重新建立')}}
 return true
}
function setRegistration(plan,id,status,end=16){
 if(plan.withdrawals?.[id])fail('幼兒已有退出紀錄，不可覆蓋原報名');
 if(!validStatus.includes(status)||(status==='enrolled'&&!ends.includes(end)))fail('報名資料錯誤');
 if(Object.values(plan.requests).some(x=>x.id===id&&x.status!=='cancelled'))fail('此幼兒已有有效加托紀錄，請先處理再變更報名');
 plan.registrations[id]={status,end:status==='enrolled'?end:null}
}
function request(plan,id,d,desired,startHour,reason){
 if(!reason?.trim())fail('請填寫加托原因');
 let k=key(id,d);if(plan.requests[k]&&plan.requests[k].status!=='cancelled')fail('同幼兒同日已有加托，請先處理，不可重複收費');
 let q=quote(plan,id,d,desired,startHour);
 plan.requests[k]={id,date:d,desired,startHour,reason:reason.trim(),status:'pending',quote:q};return q
}
function decide(plan,k,status){let x=plan.requests[k];if(!x||x.status==='cancelled'||!['approved','cancelled'].includes(status))fail('目前紀錄不能執行此操作');if(status==='approved'){let q=quote(plan,x.id,x.date,x.desired,x.startHour);if(JSON.stringify(q)!==JSON.stringify(x.quote))fail('金額或資格已變更，請取消後重新建立')}x.status=status;}
function daily(plan,roster,d){
 if(!plan.days.includes(d))return [];
 return roster.map(c=>{let r=plan.registrations[c.id]||{status:'unconfirmed'},a=plan.requests[key(c.id,d)];let approved=a?.status==='approved',pending=a?.status==='pending';let attending=r.status==='enrolled'||approved;
 if(withdrawn(plan,c.id,d))return {...c,status:'withdrawn',attending:false,end:null,tag:'自 '+plan.withdrawals[c.id].effective+' 起退出',pending:false,additionalDue:0,quote:null};
 return {...c,status:r.status,attending,end:approved?a.desired:r.status==='enrolled'?r.end:null,tag:approved?'臨時加托已核准':r.status==='enrolled'?'事先報名（預收）':pending?'加托待審，不列入到園':r.status==='none'?'未報名／不需到園':'尚未確認',pending,additionalDue:approved?a.quote.total:0,quote:approved?a.quote:null};
 })
}
return {fees,dates,defaultDays,newPlan,overlap,key,withdrawn,quote,check,setRegistration,request,decide,daily}
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeVacationSchedule=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const fail=m=>{throw Error(m)},clone=x=>JSON.parse(JSON.stringify(x));
const periods={day:[8,16],after17:[16,17],after18:[16,18]};
const accepts=(period,hour)=>period==='day'?hour===16:hour===17?(period==='after17'||period==='after18'):hour===18?period==='after18':false;
function ensure(p){if(!p.schedule)p.schedule={groups:[],assignments:{}};return p.schedule}
function slotKey(d,g,t,i){return [d,g,t,i].join('|')}
function slotParts(k){let [date,group,type,index]=k.split('|');return {date,group,type,index:Number(index)}}
function group(p,id){return ensure(p).groups.find(x=>x.id===id)}
function validateGroup(g){if(!g.id||!g.name?.trim()||g.name.length>60||!periods[g.period]||!Number.isInteger(g.formal)||g.formal<1||g.formal>8||!Number.isInteger(g.support)||g.support<0||g.support>8)fail('班級、時段或人力欄數設定不正確')}
function validateSlot(p,k){let x=slotParts(k),g=group(p,x.group);if(!p.days.includes(x.date)||!g||!['formal','support'].includes(x.type)||!Number.isInteger(x.index)||x.index<1||x.index>g[x.type]||k!==slotKey(x.date,x.group,x.type,x.index))fail('排班欄位不在有效班級或服務日');return {...x,g}}
function overlaps(a,b){return a[0]<b[1]&&b[0]<a[1]}
function validate(p,staff,stale={}){let s=ensure(p);let ids=new Set(),names=new Set(),seen=[];
 if(!Array.isArray(s.groups)||!s.assignments||typeof s.assignments!=='object')fail('班表資料格式不正確');
 for(const g of s.groups){validateGroup(g);let k=(g.period==='day'?'day':'after')+'|'+g.name.trim();if(ids.has(g.id)||names.has(k))fail('同類班級名稱或代碼重複');ids.add(g.id);names.add(k)}
 for(const [k,id] of Object.entries(s.assignments)){let x=validateSlot(p,k);if(!id||(!staff.some(t=>t.id===id&&t.active!==false&&t.role!=='admin_viewer')&&stale[k]!==id))fail('班表上仍有停用或不存在的教職員，請更換');
 if(seen.some(y=>y.id===id&&y.date===x.date&&overlaps(periods[y.g.period],periods[x.g.period])))fail('同一位老師在同日相同／重疊時段重複排班');seen.push({...x,id});}for(const [k,e] of Object.entries(p.named_support||{})){const x=validateSlot(p,k);if(x.type!=='support'||s.assignments[k]||e.key!==k||e.group_id!==x.group||e.date!==x.date||!e.name?.trim())fail('外聘支援欄位不合法或與教師排班衝突');}return true}
function mutate(p,staff,fn){let work=clone(p);ensure(work);fn(work);validate(work,staff,ensure(p).assignments);p.schedule=work.schedule;return p.schedule}
function upsertGroup(p,staff,g){return mutate(p,staff,w=>{let s=ensure(w),old=s.groups.findIndex(x=>x.id===g.id);validateGroup(g);if(old<0)s.groups.push(g);else s.groups[old]=g})}
function removeGroup(p,staff,id){return mutate(p,staff,w=>{let s=ensure(w);if(Object.keys(s.assignments).some(k=>slotParts(k).group===id))fail('請先清除該班排班再移除班級');s.groups=s.groups.filter(g=>g.id!==id)})}
function assign(p,staff,k,id){return mutate(p,staff,w=>{validateSlot(w,k);if(id)w.schedule.assignments[k]=id;else delete w.schedule.assignments[k]})}
function swap(p,staff,a,b){if(a===b)return;return mutate(p,staff,w=>{let x=validateSlot(w,a),y=validateSlot(w,b);if((x.g.period==='day')!==(y.g.period==='day')||x.type!==y.type)fail('僅能交換同一班表、同類別正式或支援欄位');let v=w.schedule.assignments[a],u=w.schedule.assignments[b];if(!v)fail('來源欄位未排老師');if(u)w.schedule.assignments[a]=u;else delete w.schedule.assignments[a];w.schedule.assignments[b]=v})}
function copyDay(p,staff,from,to,period){if(from===to||!p.days.includes(from)||!p.days.includes(to))fail('請選兩個不同服務日');return mutate(p,staff,w=>{let s=ensure(w);let groups=s.groups.filter(g=>period==='day'?g.period==='day':g.period!=='day');if(groups.some(g=>Object.keys(s.assignments).some(k=>{let x=slotParts(k);return x.date===to&&x.group===g.id})))fail('目的日已有排班，請先確認並清空，不會覆蓋');for(let [k,id] of Object.entries(s.assignments)){let x=slotParts(k);if(x.date===from&&groups.some(g=>g.id===x.group))s.assignments[slotKey(to,x.group,x.type,x.index)]=id}})}
function coverage(p,date,mode){let s=ensure(p),rows=[];for(let g of s.groups.filter(g=>mode==='day'?g.period==='day':g.period!=='day'))for(let type of ['formal','support'])for(let i=1;i<=g[type];i++){let k=slotKey(date,g.id,type,i);rows.push({k,g,type,i,staffId:s.assignments[k]||null})}return rows}
function importRows(p,staff,rows){return mutate(p,staff,w=>{let seen=new Set();for(let r of rows){let g=group(w,String(r.group_id));if(!g)fail('匯入找不到班級代碼 '+r.group_id);let k=slotKey(String(r.date),g.id,String(r.type),Number(r.slot));validateSlot(w,k);if(seen.has(k))fail('匯入有重複排班欄位');seen.add(k);let id=String(r.staff_id||'').trim();if(id){if(w.schedule.assignments[k]&&w.schedule.assignments[k]!==id)fail('匯入欄位已有不同老師，不會覆蓋');w.schedule.assignments[k]=id;}}})}
function exportRows(p,mode){let out=[];for(let d of p.days)for(let x of coverage(p,d,mode))out.push({date:d,group_id:x.g.id,group_name:x.g.name,period:x.g.period,type:x.type,slot:x.i,staff_id:x.staffId||''});return out}
return {ensure,slotKey,slotParts,validate,upsertGroup,removeGroup,assign,swap,copyDay,coverage,importRows,exportRows,periods,accepts}
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeVacationRouting=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function ensure(p){if(!p.routing)p.routing={};return p.routing}
const k=(id,d)=>id+'|'+d;
function put(p,C,S,roster,id,d,kind,gid){if(!['day','after'].includes(kind))throw Error('未知分組類型');let key=k(id,d),r=ensure(p)[key]||{},x=C.daily(p,roster,d).find(x=>x.id===id);if(gid){let g=S.ensure(p).groups.find(g=>g.id===gid);if(!x?.attending||!g||kind==='day'&&g.period!=='day'||kind==='after'&&(x.end<=16||!S.accepts(g.period,x.end)))throw Error('幼兒資格／時段不符合該班級');r[kind]=gid}else delete r[kind];if(Object.keys(r).length)ensure(p)[key]=r;else delete ensure(p)[key]}
function preview(p,C,S,roster,staff,d){let groups=S.ensure(p).groups,all=C.daily(p,roster,d),rows=[],issues=[];for(let x of all){let r=ensure(p)[k(x.id,d)]||{},a=groups.find(g=>g.id===r.day&&g.period==='day'),b=groups.find(g=>g.id===r.after&&S.accepts(g.period,x.end)&&g.period!=='day');
if(!x.attending){if(r.day||r.after)issues.push(x.name+'：不應到園，請清除分組');continue}
if(!a)issues.push(x.name+'：日間尚未正確編班');if(x.end>16&&!b)issues.push(x.name+'：課後尚未正確編班');if(x.end===16&&r.after)issues.push(x.name+'：16點接回，不應有課後分組');
function recipients(g,mode){if(!g)return [];let slots=S.coverage(p,d,mode).filter(s=>s.g.id===g.id),ids=[...new Set(slots.map(s=>s.staffId).filter(Boolean))].filter(id=>staff.some(t=>t.id===id&&t.active!==false&&t.role!=='admin_viewer'));if(!slots.some(s=>s.type==='formal'&&ids.includes(s.staffId)))issues.push(g.name+'：當日無有效正式老師');return ids}
rows.push({...x,dayGroup:a?.name||'',afterGroup:b?.name||'',dayStaff:recipients(a,'day'),afterStaff:recipients(b,'after'),dayId:a?.id||'',afterId:b?.id||''});
}return {rows,issues:[...new Set(issues)],total:rows.reduce((s,x)=>s+x.additionalDue,0)}}
function copyAll(p,C,S,roster,d){let source=C.daily(p,roster,d);for(let x of source){let r=ensure(p)[k(x.id,d)];if(!x.attending||!r)continue;for(let date of p.days){if(date===d)continue;let a=C.daily(p,roster,date).find(y=>y.id===x.id);if(!a?.attending)continue;let target=ensure(p)[k(x.id,date)]||{};if(r.day&&!target.day)put(p,C,S,roster,x.id,date,'day',r.day);if(r.after&&!target.after&&a.end>16&&S.accepts(S.ensure(p).groups.find(g=>g.id===r.after)?.period,a.end))put(p,C,S,roster,x.id,date,'after',r.after)}}}
function hasGroup(p,id){return Object.values(ensure(p)).some(x=>x.day===id||x.after===id)}
function hasDate(p,d){return Object.keys(ensure(p)).some(k=>k.endsWith('|'+d))}
return {ensure,k,put,preview,copyAll,hasGroup,hasDate}
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeVacationImport=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const fail=m=>{throw Error(m)},clone=p=>JSON.parse(JSON.stringify(p)),s=v=>String(v??'').trim();
const alias={
 child_id:['child_id','幼兒id','幼兒識別碼'],school_code:['school_code','幼兒代碼','學號','幼兒編號'],name:['name','幼兒姓名','姓名'],morning_class:['morning_class','原班級','班級','原班'],
 registration:['registration','報名狀態','接回時間','報名至','寒假報名','托育時間','報名接回時間','寒假接回時間','接送時間','報名時段','寒假報名時段'],date:['date','服務日','服務日期','日期'],
 day_group:['day_group','日間班級','托育班','日間班級代碼'],after_group:['after_group','課後班級','課後班','課後班級代碼'],
 group_id:['group_id','班級代碼'],group_name:['group_name','班級名稱'],period:['period','時段'],type:['type','人員類型','類型'],slot:['slot','欄位','序號'],staff_id:['staff_id','老師代碼','教師代碼'],staff_name:['staff_name','老師姓名','教師姓名','老師']};
function parseCSV(src){
 const rows=[];let row=[],field='',quoted=false,closed=false;
 src=String(src).replace(/^\ufeff/,'');
 const push=()=>{row.push(field);field='';closed=false},line=()=>{push();if(row.some(x=>s(x)))rows.push(row);row=[]};
 for(let i=0;i<src.length;i++){const c=src[i];if(quoted){if(c==='"'){if(src[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c}
 else if(c===',')push();else if(c==='\r'||c==='\n'){if(c==='\r'&&src[i+1]==='\n')i++;line()}
 else if(c==='"'){if(field||closed)fail('CSV 引號格式錯誤');quoted=true}else{if(closed)fail('CSV 引號後有額外文字');field+=c}}
 if(quoted)fail('CSV 引號不完整');if(field||row.length||closed)line();
 return tabular(rows);
}
function tabular(matrix){
 if(!Array.isArray(matrix)||matrix.length<2)fail('找不到資料及欄名');
 const head=matrix[0].map(x=>s(x).replace(/^\ufeff/,''));if(head.some(x=>!x)||new Set(head).size!==head.length)fail('欄名空白或重複');
 if(matrix.length>20001)fail('匯入資料超過 20,000 筆');
 return matrix.slice(1).map((r,i)=>{if(r.length>head.length&&r.slice(head.length).some(x=>s(x)))fail('第 '+(i+2)+' 列欄數超過標題');return Object.fromEntries(head.map((h,j)=>[h,r[j]??'']))}).filter(r=>Object.values(r).some(x=>s(x)));
}
function val(row,key){const keys=alias[key].filter(k=>Object.hasOwn(row,k));if(keys.length>1)fail('欄位 '+key+' 有重複的同義欄名');return keys.length?row[keys[0]]:''}
function has(row,key){return alias[key].some(k=>Object.hasOwn(row,k))}
function wrap(rows,fn){if(!rows.length||rows.length>20000)fail('檔案沒有資料或超過 20,000 筆');return rows.map((r,i)=>{try{return fn(r,i)}catch(e){fail('第 '+(i+2)+' 列：'+e.message)}})}
function date(v){
 let raw=s(v).normalize('NFKC'),y,m,d;
 if(v instanceof Date&&!isNaN(v)){y=v.getUTCFullYear();m=v.getUTCMonth()+1;d=v.getUTCDate()}
 else if(typeof v==='number'&&Number.isInteger(v)&&v>=40000&&v<=70000){const n=new Date(Date.UTC(1899,11,30)+v*86400000);y=n.getUTCFullYear();m=n.getUTCMonth()+1;d=n.getUTCDate()}
 else {const z=raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);if(!z)fail('日期請填西元 YYYY-MM-DD');[,y,m,d]=z.map(Number);y=Number(z[1]);m=Number(z[2]);d=Number(z[3]);}
 if(y<2020||y>2099)fail('日期年份不合理');const out=String(y)+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');if(new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)!==out)fail('日期無效');return out
}
function className(c,classes){return classes.find(x=>x.id===c.morning_class_id)?.name||c.morning_class_id||''}
function findChild(row,roster,classes){
 const id=s(val(row,'child_id')),code=s(val(row,'school_code')),n=s(val(row,'name')),cl=s(val(row,'morning_class'));
 let match=id?roster.filter(c=>c.id===id):code?roster.filter(c=>s(c.school_code)===code):n&&cl?roster.filter(c=>c.name===n&&[c.morning_class_id,className(c,classes)].includes(cl)):[];
 if(match.length!==1)fail(match.length?'幼兒不唯一，請使用代碼':'幼兒不在有效園務名冊或缺少唯一代碼，請先完成園務名冊新增');
 const c=match[0];if(code&&s(c.school_code)!==code||n&&c.name!==n||cl&&![c.morning_class_id,className(c,classes)].includes(cl))fail('幼兒代碼與姓名／班級資料不一致');return c;
}
function reg(v){
 if(v instanceof Date&&!isNaN(v)&&[16,17,18].includes(v.getUTCHours())&&v.getUTCMinutes()===0&&v.getUTCSeconds()===0)return {status:'enrolled',end:v.getUTCHours()};
 if(typeof v==='number'&&v>0&&v<1){const hours=Math.round(v*24);if(Math.abs(v*24-hours)<0.00001&&[16,17,18].includes(hours))return {status:'enrolled',end:hours}}
 const t=s(v).normalize('NFKC').replaceAll('：',':').replace(/\s/g,'');
 if(!t)return null;
 if(['unconfirmed','尚未確認','未確認'].includes(t))return {status:'unconfirmed',end:null};
 if(['none','不參加','未報名','不報名'].includes(t))return {status:'none',end:null};
 let a=t.match(/^(?:報名至|至)?(16|17|18)(?::00(?::00)?|點|時)?$/);if(!a)a=t.match(/^0?([456]):00(?::00)?PM$/i);if(a){let n=Number(a[1]);if(n<7)n+=12;return {status:'enrolled',end:n}}
 fail('報名狀態須為 16:00／17:00／18:00、不參加或尚未確認');
}
const equal=(a,b)=>a.status===b.status&&(a.end??null)===(b.end??null);
function registrations(plan,C,S,R,roster,classes,rows){
 const work=clone(plan),seen=new Set(),changes=[];
 wrap(rows,row=>{if(!has(row,'registration'))fail('缺少報名狀態欄位');const next=reg(val(row,'registration'));if(!next)return;const c=findChild(row,roster,classes);if(seen.has(c.id))fail('同一幼兒重複出現');seen.add(c.id);const old=work.registrations[c.id]||{status:'unconfirmed',end:null};
 if(equal(old,next))return;
 C.setRegistration(work,c.id,next.status,next.end);
 for(const d of work.days){const r=(work.routing||{})[R.k(c.id,d)];if(r&&!C.daily(work,roster,d).find(x=>x.id===c.id)?.attending)fail('幼兒已有編班，請先清除後再變更報名');if(r?.after){let g=S.ensure(work).groups.find(x=>x.id===r.after);if(next.status!=='enrolled'||next.end<=16||!S.accepts(g?.period,next.end))fail('幼兒原課後編班與新報名時段不符，請先核對')}} 
 changes.push({child:c.name,child_id:c.id,before:old,after:next});
 });
 return {plan:work,changes,matched:seen.size};
}
function serviceDates(plan,C,S,R,closed,rows){
 const work=clone(plan),seen=new Set(),dates=wrap(rows,row=>{if(!has(row,'date'))fail('缺少日期欄位');let d=date(val(row,'date'));if(seen.has(d))fail('服務日重複');seen.add(d);if(closed.includes(d))fail('此日已設定休園');return d}).sort();
 if(!work.start&&!work.end){work.start=dates[0];work.end=dates[dates.length-1]}
 else if(!work.start||!work.end)fail('請設定完整起訖日期，或兩欄留白由檔案建立');
 const limits=C.dates(work.start,work.end);if(dates.some(d=>!limits.includes(d)))fail('匯入日期超出起訖期間');
 for(const d of work.days){if(seen.has(d))continue;if(R.hasDate(work,d)||Object.keys(S.ensure(work).assignments).some(k=>S.slotParts(k).date===d)||Object.values(work.requests).some(a=>a.date===d&&a.status!=='cancelled'))fail('日期 '+d+' 已有編班、老師排班或加托紀錄，不可移除')}
 const added=dates.filter(d=>!work.days.includes(d)),removed=work.days.filter(d=>!seen.has(d));work.days=dates;
 return {plan:work,added,removed,dates};
}
function groupFor(p,S,v,kind,hour){const t=s(v),groups=S.ensure(p).groups.filter(x=>kind==='day'?x.period==='day':x.period!=='day'&&S.accepts(x.period,hour)),m=groups.filter(g=>g.id===t||g.name===t);if(m.length!==1)fail('找不到對應班級或時段：'+t);return m[0]}
function childGroups(plan,C,S,R,roster,classes,rows){
 const work=clone(plan),seen=new Set(),changes=[];
 wrap(rows,row=>{const d=date(val(row,'date')),c=findChild(row,roster,classes),k=R.k(c.id,d);if(seen.has(k))fail('同幼兒同日分班重複');seen.add(k);if(!work.days.includes(d))fail('不在服務日');const daily=C.daily(work,roster,d).find(x=>x.id===c.id),curr=(work.routing||{})[k]||{};const change={date:d,child:c.name,child_id:c.id};
 for(const [kind,key] of [['day','day_group'],['after','after_group']]){const v=s(val(row,key));if(!v)continue;const g=groupFor(work,S,v,kind,daily?.end);if(curr[kind]&&curr[kind]!==g.id)fail('已有不同分班，請先核對，不會覆蓋');R.put(work,C,S,roster,c.id,d,kind,g.id);change[kind]=g.name}
 if(change.day||change.after)changes.push(change);
 });return {plan:work,changes,matched:seen.size};
}
function scheduleRows(plan,S,staff,mode,rows){
 return wrap(rows,row=>{
 const d=date(val(row,'date')),gid=s(val(row,'group_id')),gn=s(val(row,'group_name')),period=s(val(row,'period'));
 const matches=S.ensure(plan).groups.filter(g=>(mode==='day'?g.period==='day':g.period!=='day')&&(gid?g.id===gid:gn&&g.name===gn)&&(!period||period===g.period||({'day':'08:00–16:00','after17':'16:00–17:00','after18':'16:00–18:00'})[g.period]===period));
 if(matches.length!==1)fail('找不到目前班表內唯一班級，請先建立班級');const g=matches[0];
 if(gn&&gn!==g.name)fail('班級代碼與名稱不一致');
 let t=s(val(row,'type'));if(t==='正式老師'||t==='正式')t='formal';if(t==='支援老師'||t==='支援')t='support';const slot=Number(val(row,'slot'));
 const hid=s(val(row,'staff_id')),hn=s(val(row,'staff_name'));let id='';
 if(hid||hn){const people=staff.filter(x=>x.active!==false&&x.role!=='admin_viewer'&&(hid?x.id===hid:x.display_name===hn));if(people.length!==1)fail('老師代碼或姓名不唯一／未在有效教職員名冊');if(hn&&people[0].display_name!==hn)fail('老師代碼與姓名不一致');id=people[0].id;}
 return {date:d,group_id:g.id,group_name:g.name,period:g.period,type:t,slot,staff_id:id};
 });
}
return {parseCSV,tabular,date,findChild,reg,registrations,serviceDates,childGroups,scheduleRows};
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeSchoolRosterImport=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const fail=m=>{throw Error(m)},text=v=>String(v??'').trim(),norm=v=>text(v).normalize('NFKC').replace(/\s+/g,'');
const names=['姓名','幼兒姓名'];const labels={class:['原班級','原班'],stage:['階段','接回階段'],num:['編號','座號','序號'],after:['課後','課後班','課後班級']};
function has(a,v){return a.includes(norm(v))}
function formatBlocks(row){const blocks=[];for(let i=3;i<row.length;i++){if(!has(names,row[i]))continue;
 if(has(labels.stage,row[i-3])&&has(labels.num,row[i-2])&&has(labels.class,row[i-1]))blocks.push({kind:'after',stage:i-3,num:i-2,cls:i-1,name:i});
 else if(has(labels.num,row[i-3])&&has(labels.class,row[i-2])&&has(labels.after,row[i-1]))blocks.push({kind:'day',num:i-3,cls:i-2,after:i-1,name:i});
 }return blocks;}
function detected(matrix){return matrix.some(r=>formatBlocks(r).length)}
function schoolYear(start){const a=text(start).match(/^(\d{4})-(\d{2})-\d{2}$/);if(!a)fail('請先設定寒暑假起始日期，才能判斷學年度班級');return +a[1]-(+a[2]>=8?1911:1912)}
function classLabel(raw,classes,year){
 const t=norm(raw);if(!t)fail('缺少原班級');
 const labels=classes.map(x=>x.name).filter(Boolean);
 const exact=labels.filter(x=>norm(x)===t);if(exact.length===1)return exact[0];
 let found=[];
 for(const label of labels.sort((a,b)=>b.length-a.length)){const q=norm(label);if(!q)continue;let idx=t.indexOf(q);
 while(idx>=0){const prev=t.slice(0,idx),y=prev.match(/(\d{3})$/);found.push({label,year:y?Number(y[1]):null,idx});idx=t.indexOf(q,idx+q.length)}}
 if(!found.length)fail('無法辨識原班級：'+text(raw));
 const current=[...new Set(found.filter(x=>x.year===year).map(x=>x.label))];
 if(current.length===1)return current[0];if(current.length>1)fail('同一學年度出現不同班級，請核對');
 const plain=[...new Set(found.filter(x=>x.year===null).map(x=>x.label))];
 if(found.every(x=>x.year===null)&&plain.length===1)return plain[0];
 fail('原班級未找到 '+year+' 學年度標示，不能沿用舊班級');
}
function person(s){let t=norm(s),m=t.match(/\(([大中小幼])(?:班)?\)$/);if(m)t=t.slice(0,m.index);if(!t)fail('姓名空白');return {name:t,grade:m?.[1]||''}}
function hour(stage){const t=norm(stage);if(!t)return null;const all=[...t.matchAll(/(16|17|18)(?:點|時|:00)/g)].map(x=>Number(x[1]));const a=[...new Set(all)];if(a.length!==1)fail('無法判斷接回階段：'+text(stage));return a[0]}
function groupName(title,sheet){const t=norm(title);let m=t.match(/\((?:課後[-－])?([^()#]{1,60}班)(?:#\d+)?\)/);if(m)return m[1];let z=norm(sheet).replace(/^課後[-－]/,'').replace(/#\d+$/,'');return z.endsWith('班')&&z.length<=60?z:''}
const groupNorm=t=>norm(t).replace(/^課後[-－]/,'').replace(/(?:16|17|18)(?:點|時|:00)$/,'').replace(/班$/,'');
function parse(matrix,classes,start,sheet=''){
 const year=schoolYear(start);let blocks=[],entries=[],title='',seenHeaders=0;
 for(let i=0;i<matrix.length;i++){
  const row=matrix[i],hs=formatBlocks(row);
  if(hs.length){if(hs.some(x=>x.kind!==hs[0].kind))fail(sheet+' 第 '+(i+1)+' 列同時混合日間及課後表頭');blocks=hs.map(b=>({...b,hour:null,group:groupName(title,sheet)}));seenHeaders++;continue}
  if(!seenHeaders){title+=' '+row.map(text).join(' ');continue}
  for(const b of blocks){
    try{
      const raw=text(row[b.name]),cl=text(row[b.cls]),num=text(row[b.num]);
      if(b.kind==='after'&&text(row[b.stage]))b.hour=hour(row[b.stage]);
      if(!raw&&!cl&&!num)continue;
      if(!raw&&(!num||num==='0'))continue;
      if(!raw||!cl||!/^[0-9]+$/.test(norm(num)))fail('有不完整的姓名、原班級或座號');
      const who=person(raw),current=classLabel(cl,classes,year),v={...who,originalClass:current,group:b.group,kind:b.kind,sheet,row:i+1,sourceName:raw};
      if(b.kind==='after'){if(!b.hour||![17,18].includes(b.hour))fail('缺少 17／18 點回家階段標示');v.hour=b.hour}
      else{const label=text(row[b.after]);v.aftercare=label;v.hour=label?null:16}
      entries.push(v);
    }catch(e){fail((sheet||'工作表')+' 第 '+(i+1)+' 列（第 '+(b.name+1)+' 欄姓名）：'+e.message)}
  }
 }
 if(!seenHeaders)return null;if(!entries.length)fail((sheet||'工作表')+' 沒有可辨識的幼兒名冊');return entries;
}
function match(entries,roster,classes,plan){
 const byId=new Map(),notes=[],pending=[],groups=new Set();
 for(const e of entries){
   const x=roster.filter(c=>norm(c.name)===e.name&&norm(classes.find(cl=>cl.id===c.morning_class_id)?.name||c.morning_class_id)===norm(e.originalClass));
   if(x.length!==1)fail(e.sheet+' 第 '+e.row+' 列 '+e.sourceName+'｜'+e.originalClass+'：'+(x.length?'同名同班不唯一':'找不到有效園務名冊'));const c=x[0],current=byId.get(c.id)||{child:c};
   if(current[e.kind])fail('同一幼兒在'+(e.kind==='day'?'白天':'課後')+'名冊重複：'+e.sourceName);
   current[e.kind]=e;byId.set(c.id,current);if(e.group)groups.add((e.kind==='day'?'白天':'課後')+'｜'+e.group);
 }
 let rows=[];
 for(const [id,r] of byId){const day=r.day,after=r.after,child=r.child,old=plan.registrations[id];
   let status=null;
   if(after){
     if(day&&(!day.aftercare||after.group&&groupNorm(day.aftercare)!==groupNorm(after.group)))fail(child.name+' 的白天名冊課後欄與課後名冊不一致，請核對');
     status=String(after.hour);
   }else if(day&&!day.aftercare){
     if(old?.status==='enrolled'&&old.end>16)fail(child.name+' 的白天名冊課後欄為空白，但本期已登記 '+old.end+' 點接回，請核對');
     status='16';
   }else if(day&&day.aftercare){pending.push(child.name+'｜'+day.aftercare+'：待核對課後名冊 17／18 點');if(old?.status==='enrolled'&&old.end>16)status=null;else status='尚未確認';}
   if(!day)notes.push(child.name+'：未在本次白天名冊中，請核對日間分班');
   if(status!==null)rows.push({child_id:id,name:child.name,morning_class:r.day?.originalClass||r.after?.originalClass,registration:status});
 }
 return {rows,matched:byId.size,pending,notes,groups:[...groups],details:[...byId.values()].map(r=>({child_id:r.child.id,name:r.child.name,grade:r.day?.grade||r.after?.grade,day:r.day?.group||'',after:r.after?.group||r.day?.aftercare||'',end:r.after?.hour||r.day?.hour||null}))};
}
function applyGroups(plan,C,S,R,roster,details){
 const work=JSON.parse(JSON.stringify(plan)),applied=[],unmatched=[];
 for(const e of details){const reg=work.registrations[e.child_id];if(reg?.status!=='enrolled'){if(e.day||e.after)unmatched.push(e.name+'：先確認報名時段');continue}
 for(const [kind,label] of [['day',e.day],['after',e.after]]){if(!label)continue;if(kind==='after'&&reg.end<=16)continue;
 const possible=S.ensure(work).groups.filter(g=>groupNorm(g.name)===groupNorm(label)&&(kind==='day'?g.period==='day':g.period!=='day'&&S.accepts(g.period,reg.end)));
 if(possible.length!==1){unmatched.push(e.name+'｜'+label+'：'+(possible.length?'班級名稱不唯一':'請先新增相容時段的班級'));continue}
 for(const day of work.days){const a=C.daily(work,roster,day).find(x=>x.id===e.child_id);if(!a?.attending||kind==='after'&&!S.accepts(possible[0].period,a.end))continue;
 const curr=(work.routing||{})[R.k(e.child_id,day)]?.[kind];if(curr&&curr!==possible[0].id)fail(e.name+'｜'+day+' 已有不同分班，請先核對，不會覆蓋');if(!curr){R.put(work,C,S,roster,e.child_id,day,kind,possible[0].id);applied.push({name:e.name,date:day,kind,group:possible[0].name});}
 }
 }}
 return {plan:work,applied,unmatched:[...new Set(unmatched)]};
}
return {detected,formatBlocks,schoolYear,classLabel,person,parse,match,groupNorm,applyGroups};
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeVacationSimple=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const classes=['袋鼠班','綿羊班','蝴蝶班','白兔班','蜜蜂班','櫻桃班','蘋果班'];
const clone=p=>JSON.parse(JSON.stringify(p)), fail=m=>{throw Error(m)},str=x=>String(x??'').trim().normalize('NFKC');
const hour=x=>{if(typeof x==='number'&&x>0&&x<1&&Math.abs(x*24-Math.round(x*24))<1e-6)x=Math.round(x*24);const a=str(x).match(/^(16|17|18)(?::00(?::00)?|點|時)?$/);if(!a)fail('下班時間應為16:00、17:00或18:00');return Number(a[1])};
function group(plan,S,staff,name,end,id){if(!classes.includes(name)||![16,17,18].includes(end))fail('請選班級及時段');let period=end===16?'day':'after'+end;
 if(S.ensure(plan).groups.some(g=>g.name===name&&(g.period==='day')===(period==='day')))fail('同名白天班或同名課後班已開設；18點課後班可共收17、18點幼兒');
 S.upsertGroup(plan,staff,{id,name,period,formal:2,support:1});}
function matrixRows(plan,I,S,matrix,sheet,merges=[]){
 const gs=S.ensure(plan).groups;let header=-1,cols=[];
 const label=(v)=>str(v).replace(/\s/g,'').replace('陽光書屋','綿羊班');
 for(let i=0;i<Math.min(12,matrix.length);i++){let row=matrix[i],found=[];if(!row.some(v=>/^(日期|服務日|服務日期)$/.test(str(v))))continue;for(let c=1;c<row.length;c++){let t=label(row[c]),name=classes.find(n=>t.includes(n));if(!name)continue;
 const period=/白天|日間|08:00.*16:00/.test(t)?'day':/課後|16:00.*(?:17|18):00/.test(t)?(/18/.test(t)?'after18':/17/.test(t)?'after17':'after'):/白天|日間/.test(sheet)?'day':/課後/.test(sheet)?'after':null;
 let match=gs.filter(g=>g.name===name&&(!period||(period==='after'?g.period!=='day':g.period===period)));if(match.length!==1)fail(sheet+' 班級 '+name+' 無法判定白天或課後時段');
 let merge=merges.find(m=>m.s.r===i&&m.s.c===c);found.push({g:match[0],c,last:merge?merge.e.c:c})}
 if(found.length&&row.some(v=>/^(日期|服務日|服務日期)$/.test(str(v)))){header=i;cols=found;break}}
 if(header<0)return null;
 let out=[];for(let i=header+1;i<matrix.length;i++){let r=matrix[i],raw=r[0];if(!r.slice(1).some(v=>str(v)))continue;
 let date;try{date=I.date(raw)}catch(e){const m=str(raw).match(/^(\d{1,2})[/.\-](\d{1,2})(?:\s*\(.*\))?$/);if(m){const ds=plan.days.filter(d=>Number(d.slice(5,7))===Number(m[1])&&Number(d.slice(8))===Number(m[2]));if(ds.length===1)date=ds[0]}if(!date){if(r.some(v=>/正式|支援|備註/.test(str(v)))&&i===header+1)continue;fail(sheet+' 第 '+(i+1)+' 列日期無法確認')}}
 if(!plan.days.includes(date)){if(cols.some(x=>r.slice(x.c,x.last+1).some(v=>str(v)&&!/放假|停課|休園/.test(str(v)))))fail(sheet+' '+date+' 不在服務日');continue}
 for(const x of cols){let formal=0,support=0;for(let c=x.c;c<=x.last;c++){let n=str(r[c]);if(!n||/放假|停課|休園/.test(n))continue;const type=/支援|代班|巡輔|國小/.test(n)?'support':'formal';const slot=type==='formal'?++formal:++support;n=n.replace(/\s*[（(](?:支援|代班)[）)]$/,'').trim();out.push({date,group_name:x.g.name,period:x.g.period,type,slot,staff_name:n})}}
 }return out;
}
function shiftRows(plan,I,S,staff,rows,aliases=[]){
 const resolve=(name,id)=>{if(id||!name)return name;const t=str(name),matches=staff.filter(x=>x.active!==false&&x.role!=='admin_viewer'&&(str(x.display_name)===t||aliases.some(a=>a.active!==false&&a.staff_id===x.id&&str(a.alias_name)===t)));if(matches.length>1)fail('老師姓名／別名不唯一：'+t);return matches.length?matches[0].display_name:name};
 const out=[],external=[];const ext=(mode,g,date,t,slot,name,id)=>{if(id||!name||!['support','支援','支援老師'].includes(str(t)))return false;if(staff.some(s=>s.active!==false&&str(s.display_name)===str(name)))return false;let n=str(name);if(n.length>100)fail('支援姓名過長');const k=S.slotKey(date,g.id,'support',Number(slot));if(!plan.days.includes(date)||!Number.isInteger(Number(slot))||Number(slot)<1||Number(slot)>g.support)fail('外聘支援欄位不在有效班級');external.push({key:k,date,group_id:g.id,name:n});return true};for(const [i,r] of rows.entries())try{
 const wide=Object.hasOwn(r,'白天班級')||Object.hasOwn(r,'課後班級');
 if(wide){const date=I.date(r.date??r.日期??r.服務日),name=r.staff_name??r.教師姓名??r.老師姓名??r.老師,id=r.staff_id??r.教師代碼??r.老師代碼;
 const day=str(r.白天班級),after=str(r.課後班級),end=hour(r.下班時間??r.教師下班時間);
 if(!day&&!after)fail('須填白天／課後至少一班');if((end===16&&after)||(end>16&&!after))fail('下班時間與課後班級不一致');
 for(const [mode,gn] of [['day',day],['after',after]]){if(!gn)continue;const type=mode==='day'?(r.白天人員類型??r.白天類型):(r.課後人員類型??r.課後類型),slot=mode==='day'?r.白天欄位:r.課後欄位;
 const period=mode==='day'?'day':'after'+end;const g=S.ensure(plan).groups.find(g=>g.name===gn&&g.period===period);if(g&&ext(mode,g,date,type,slot,resolve(name,id),id))continue;out.push(...I.scheduleRows(plan,S,staff,mode,[{date,group_name:gn,period,type,slot,staff_name:resolve(name,id),staff_id:id}]))}
 }else{
 const gname=str(r.group_name??r.班級名稱),gid=str(r.group_id??r.班級代碼),raw=str(r.period??r.時段);
 const period=({'day':'day','after17':'after17','after18':'after18','08:00–16:00':'day','16:00–17:00':'after17','16:00–18:00':'after18','16:00':'day','17:00':'after17','18:00':'after18'})[raw];
 const matches=S.ensure(plan).groups.filter(g=>(gid?g.id===gid:g.name===gname)&&(!period||g.period===period));
 if(raw&&!period)fail('時段不明確：'+raw);if(matches.length!==1)fail('班級與時段不唯一，請填清楚');let g=matches[0];const date=I.date(r.date??r.日期??r.服務日??r.服務日期),typ=r.type??r.人員類型??r.類型,slot=r.slot??r.欄位??r.序號,id=r.staff_id??r.教師代碼??r.老師代碼,name=resolve(r.staff_name??r.教師姓名??r.老師姓名??r.老師,id);if(ext(g.period==='day'?'day':'after',g,date,typ,slot,name,id))continue;out.push(...I.scheduleRows(plan,S,staff,g.period==='day'?'day':'after',[{period:g.period,group_name:g.name,group_id:g.id,date:r.date??r.日期??r.服務日??r.服務日期,type:r.type??r.人員類型??r.類型,slot:r.slot??r.欄位??r.序號,staff_id:r.staff_id??r.教師代碼??r.老師代碼,staff_name:resolve(r.staff_name??r.教師姓名??r.老師姓名??r.老師,r.staff_id??r.教師代碼??r.老師代碼)}]));
 }
 }catch(e){fail('班表第 '+(i+2)+' 列：'+e.message)}
 let work=clone(plan);S.importRows(work,staff,out);work.named_support??={};const incoming=new Set();for(const e of external){if(incoming.has(e.key)||work.schedule.assignments[e.key])fail('外聘支援與排班欄位衝突');incoming.add(e.key);if(work.named_support[e.key]&&work.named_support[e.key].name!==e.name)fail('已有其他外聘支援，不會覆蓋');for(const f of Object.values(work.named_support)){if(f.key===e.key||f.date!==e.date||f.name!==e.name)continue;const a=S.periods[S.ensure(work).groups.find(g=>g.id===f.group_id)?.period],b=S.periods[S.ensure(work).groups.find(g=>g.id===e.group_id)?.period];if(!a||!b||a[0]<b[1]&&b[0]<a[1])fail('外聘支援同日重疊排班')}work.named_support[e.key]=e}for(const k of Object.keys(work.schedule.assignments))if(work.named_support[k])fail('正式排班與外聘支援欄位衝突');return {plan:work,rows:out,external};
}
function addCare(plan,C,S,R,roster,{child,date,end,day,after,reason,approved=false}){
 let p=clone(plan),r=p.registrations[child];
 if(!roster.some(c=>c.id===child))fail('請選目前有效的幼兒');if(C.withdrawn(p,child,date))fail('此幼兒已自該日退出；請先核對退出紀錄');
 if(r?.status==='enrolled')fail('此幼兒已有事先報名，請使用進階加托／延托功能');
 if(r?.status!=='none')C.setRegistration(p,child,'none');
 const gs=S.ensure(p).groups, dg=gs.find(g=>g.id===day&&g.period==='day'),ag=gs.find(g=>g.id===after&&g.period!=='day'&&S.accepts(g.period,end));
 if(!dg||(end>16&&!ag)||(end===16&&after))fail('請選擇符合時段的白天／課後班級');
 C.request(p,child,date,end,8,reason);const k=C.key(child,date);p.requests[k].plannedGroups={day:dg.id,...(ag?{after:ag.id}:{})};
 if(approved){C.decide(p,k,'approved');R.put(p,C,S,roster,child,date,'day',dg.id);if(ag)R.put(p,C,S,roster,child,date,'after',ag.id)}
 return p;
}
function withdraw(plan,C,R,roster,{child,date,reason}){
 const p=clone(plan);if(!roster.some(c=>c.id===child)||!p.days.includes(date)||!str(reason))fail('請選擇幼兒、服務日及退出原因');
 if(p.registrations[child]?.status!=='enrolled'&&!Object.values(p.requests).some(a=>a.id===child&&a.status!=='cancelled'))fail('此幼兒沒有事先報名或加托紀錄');
 if(p.withdrawals?.[child])fail('已有退出紀錄，請先核對');
 p.withdrawals??={};const affected=p.days.filter(d=>d>=date);let cancelled=[],routes=[];
 for(const d of affected){const k=C.key(child,d),a=p.requests[k];if(a&&a.status!=='cancelled'){cancelled.push({date:d,previousStatus:a.status});C.decide(p,k,'cancelled')}if(p.routing?.[k]){routes.push({date:d,...p.routing[k]});delete p.routing[k]}}
 p.withdrawals[child]={effective:date,reason:str(reason),cancelled,routes};return p;
}
return {classes,group,matrixRows,shiftRows,addCare,withdraw}
});

(()=>{
"use strict";
const C=globalThis.LeyeVacation, el=id=>document.getElementById(id), h=(t,v,cls)=>{const a=document.createElement(t);if(v!==undefined)a.textContent=v;if(cls)a.className=cls;return a};
const demo=false;
let plans=[],roster=[],classes=[],closed=[],plan=null,id=null,rev=0,busy=false,dirty=false;
const clone=x=>JSON.parse(JSON.stringify(x)),status=t=>el('vcStatus').textContent=t, say=e=>status(e?.message||String(e));
const options=(a,rows,selected)=>{a.replaceChildren(...rows.map(([v,t])=>new Option(t,v)));if(rows.some(x=>x[0]===selected))a.value=selected;};
const btn=(t,f)=>{let a=h('button',t,'btn btnGray');a.type='button';a.onclick=f;return a};
const className=c=>classes.find(x=>x.id===c.morning_class_id)?.name||c.morning_class_id||'未分班';
const names={unconfirmed:'尚未確認',none:'不參加',16:'報名至16:00',17:'報名至17:00',18:'報名至18:00'};
const val=id=>el(id).value, money=n=>'NT$'+n;
function change(){dirty=true;const out=el('vcReleaseResult');if(out){out.hidden=true;out.replaceChildren()}if(plan)renderPreparation()}
async function rpc(n,args={}){let {data,error}=await supabaseClient.rpc(n,args);if(error)throw error;return data}
async function admin(){if(demo)return;if(!currentStaff||currentStaff.role!=='admin'||currentStaff.active!==true)throw Error('行政權限不存在');let a=await rpc('admin_session_profile');if(a?.role!=='admin'||a.active!==true)throw Error('行政權限不存在')}
async function read(t,f,o){let out=[];for(let i=0;i<10000;i+=500){let {data,error}=await supabaseClient.from(t).select(f).order(o||'id').range(i,i+499);if(error)throw error;out.push(...(data||[]));if((data||[]).length<500)return out}throw Error('資料超過安全上限')}
function populatePlans(){options(el('vcPlans'),[['','請選擇'],...plans.map(x=>[x.id,x.plan.title+'｜'+x.plan.start+'～'+x.plan.end+'（草稿）'])],id)}
async function load(){
 if(busy||dirty&&!confirm('尚未儲存，確定重新載入？'))return;busy=true;el('vcLoad').disabled=true;el('vcEditor').hidden=true;el('vcWorkspace').hidden=true;
 try{await admin();
 if(demo){classes=[{id:'C1',name:'示範班A'},{id:'C2',name:'示範班B'}];roster=[{id:'demo1',name:'幼兒甲',morning_class_id:'C1'},{id:'demo2',name:'幼兒乙',morning_class_id:'C1'},{id:'demo3',name:'幼兒丙',morning_class_id:'C2'},{id:'demo4',name:'幼兒丁',morning_class_id:'C2'}];closed=[];staff=[{id:'t1',display_name:'示範老師甲',role:'class_teacher',active:true},{id:'t2',display_name:'示範老師乙',role:'aftercare_teacher',active:true},{id:'t3',display_name:'示範老師丙',role:'aftercare_teacher',active:true},{id:'t4',display_name:'示範老師丁',role:'class_teacher',active:true}];plans=JSON.parse(localStorage.getItem('leye-vacation-demo-v1')||'[]');}
 else {const [r,cl,c,p,st,aliases]=await Promise.all([read('children','id,school_code,name,morning_class_id,active'),read('classes','id,name,active'),read('school_closed_dates','closed_date,closed_type','closed_date'),rpc('leye_vacation_drafts'),read('staff','id,display_name,role,active'),read('staff_aliases','id,staff_id,alias_name,active')]);staff=st;vaAliases=aliases;roster=r.filter(x=>x.active);classes=cl;closed=c.map(x=>x.closed_date);plans=p||[];}
 populatePlans();options(el('vcClass'),[['','全部'],...classes.map(x=>[x.id,x.name])]);options(el('vcChild'),[['','選擇幼兒'],...roster.map(x=>[x.id,x.name+'｜'+className(x)])]);el('vcWorkspace').hidden=false;dirty=false;status(demo?'示範資料已載入；只儲存於本瀏覽器。':'已讀取名冊與計畫草稿；不會改變正式園務資料。');
 }catch(e){say(e)}finally{busy=false;el('vcLoad').disabled=false}
}
function open(p){if(p?.plan?.four_intake_id){status('此計畫已整合四表，請使用上方同一計畫工作區。');legacy.open=false;return;}const rr=el('vcReleaseResult');if(rr){rr.hidden=true;rr.replaceChildren()}if(dirty&&!confirm('尚未儲存，確定放棄異動？'))return;plan=p?clone(p.plan):C.newPlan();id=p?.id||crypto.randomUUID();rev=p?.revision||0;dirty=false;
 for(const [k,v] of Object.entries({Kind:plan.kind,Title:plan.title,Start:plan.start,End:plan.end,DayFee:plan.rates.day,To17:plan.rates.to17,To18:plan.rates.to18,Extend:plan.rates.extend}))el('vc'+k).value=String(v);
 el('vcEditor').hidden=false;viReset();vsReset();vsPending=null;el('vsImportApply').disabled=true;el('vsImportPreview').replaceChildren();renderDays();renderRoster();renderDaily();vaRender();status(p?'已開啟草稿版本 '+rev:'已建立新草稿，請設定期間。');
}
function sync(){
 let rates={day:Number(val('vcDayFee')),to17:Number(val('vcTo17')),to18:Number(val('vcTo18')),extend:Number(val('vcExtend'))};
 for(let k of ['vcTo17','vcTo18','vcExtend'])if(val(k)==='')throw Error('請填寫費率');
 Object.assign(plan,{kind:val('vcKind'),title:val('vcTitle').trim(),start:val('vcStart'),end:val('vcEnd'),rates});
}
function renderDays(){
 let host=el('vcDays');host.replaceChildren();let days=[];try{days=C.dates(plan.start,plan.end)}catch(e){}
 for(let d of days){let l=h('label'),x=h('input');x.type='checkbox';x.checked=plan.days.includes(d);x.disabled=closed.includes(d);x.onchange=()=>{if(!x.checked&&Object.values(plan.named_support||{}).some(w=>w.date===d)){x.checked=true;status('當日有外聘支援，請先核對');return}if(!x.checked&&Object.values(plan.withdrawals||{}).some(w=>w.effective===d)){x.checked=true;status('該日為退出生效日，請先核對');return}if(!x.checked&&R.hasDate(plan,d)){x.checked=true;status('當日已有幼兒編班，請先清除');return}if(!x.checked&&Object.keys(S.ensure(plan).assignments).some(k=>S.slotParts(k).date===d)){x.checked=true;status('當日已有排班，請先清除');return}if(!x.checked&&Object.values(plan.requests).some(a=>a.date===d&&a.status!=='cancelled')){x.checked=true;status('當日已有加托紀錄，請先取消');return}plan.days=x.checked?[...plan.days,d].sort():plan.days.filter(z=>z!==d);change();renderDays();renderDaily()};l.append(x,d.slice(5)+(x.disabled?' 休園':''));host.append(l);}
 el('vcDaysSummary').textContent='服務日：'+plan.days.length+' 天（可逐日調整）';
 options(el('vcDate'),plan.days.map(d=>[d,d]),val('vcDate'));vsUpdateDays();vaRender();
}
function generate(){try{sync();let days=C.defaultDays(plan.start,plan.end,closed);if(Object.values(plan.named_support||{}).some(w=>!days.includes(w.date)))throw Error('不可移除已有外聘支援的服務日');if(Object.values(plan.withdrawals||{}).some(w=>!days.includes(w.effective)))throw Error('不可移除退出生效日');if(plan.days.some(d=>!days.includes(d)&&R.hasDate(plan,d)))throw Error('期間調整將移除既有幼兒編班，請先清除');if(Object.keys(S.ensure(plan).assignments).some(k=>!days.includes(S.slotParts(k).date)))throw Error('期間調整將移除已有老師排班的服務日，請先清除排班');if(Object.values(plan.requests).some(a=>a.status!=='cancelled'&&!days.includes(a.date)))throw Error('期間調整將移除既有加托，請先取消加托');plan.days=days;change();renderDays();renderDaily();status('已產生服務日，請核對國定假日及園方休園安排。')}catch(e){say(e)}}
function filtered(){let q=val('vcSearch').trim(),c=val('vcClass');return roster.filter(x=>(!c||x.morning_class_id===c)&&(!q||x.name.includes(q)))}
function applyReg(p,c,v){C.setRegistration(p,c.id,['16','17','18'].includes(v)?'enrolled':v,Number(v))}
function renderRoster(){
 let list=el('vcRosters');list.replaceChildren();let counts={unconfirmed:0,none:0,enrolled:0};
 for(let c of roster)counts[plan.registrations[c.id]?.status||'unconfirmed']++;
 el('vcRegStats').textContent='全園 '+roster.length+' 人｜報名 '+counts.enrolled+'｜不參加 '+counts.none+'｜未確認 '+counts.unconfirmed;
 for(let c of filtered()){let r=plan.registrations[c.id]||{status:'unconfirmed'},x=h('div',undefined,'vcitem'),s=h('select');options(s,Object.entries(names),r.status==='enrolled'?String(r.end):r.status);s.onchange=()=>{try{applyReg(plan,c,s.value);change();renderRoster();renderDaily()}catch(e){say(e);renderRoster()}};x.append(h('strong',c.name),h('small',className(c)+(plan.withdrawals?.[c.id]?'｜自 '+plan.withdrawals[c.id].effective+' 起退出':'')),s);if(plan.withdrawals?.[c.id])s.disabled=true;list.append(x)}
}
function bulk(){let r=filtered();if(!r.length||!confirm('確定調整目前顯示的 '+r.length+' 位幼兒？'))return;try{let copy=clone(plan);for(let c of r)applyReg(copy,c,val('vcBulk'));plan=copy;change();renderRoster();renderDaily()}catch(e){say(e)}}
function quote(){try{sync();let q=C.quote(plan,val('vcChild'),val('vcDate'),Number(val('vcEndHour')),Number(val('vcHour')));el('vcQuote').textContent='整日加托 '+money(q.base)+' ＋ 課後／延托 '+money(q.extra)+' ＝ '+money(q.total);return q}catch(e){el('vcQuote').textContent=e.message;return null}}
function renderDaily(){
 let d=val('vcDate'),rows=C.daily(plan,roster,d),r=el('vcRequests'),list=el('vcDaily');r.replaceChildren();list.replaceChildren();
 for(let [k,a] of Object.entries(plan.requests).filter(([k,a])=>a.date===d)){let x=h('div',undefined,'vcitem'),c=roster.find(y=>y.id===a.id);x.append(h('strong',(c?.name||'不在目前名冊')+'｜'+a.quote.start+':00–'+a.desired+':00'),h('small',({pending:'待審',approved:'核准試算',cancelled:'已取消'})[a.status]+'｜'+money(a.quote.total)+'｜'+a.reason));if(a.status==='pending')x.append(btn('模擬核准',()=>{try{sync();C.check(plan,closed);C.decide(plan,k,'approved');change();renderDaily()}catch(e){say(e)}}));if(a.status!=='cancelled')x.append(btn('取消',()=>{if(confirm('取消加托草稿？')){C.decide(plan,k,'cancelled');if(a.plannedGroups&&plan.registrations[a.id]?.status==='none'){R.put(plan,C,S,roster,a.id,a.date,'day','');R.put(plan,C,S,roster,a.id,a.date,'after','')}change();renderDaily()}}));r.append(x)}
 let attend=rows.filter(x=>x.attending),due=attend.filter(x=>x.additionalDue>0),total=due.reduce((n,x)=>n+x.additionalDue,0);
 el('vcDailyStats').textContent=d?'應到 '+attend.length+' 人｜不需到園 '+rows.filter(x=>x.status==='none'&&!x.attending).length+'（含待審）｜未確認 '+rows.filter(x=>x.status==='unconfirmed').length+'｜臨時應收 '+money(total)+'（'+due.length+' 人，非正式收款）':'請先設定服務日';
 for(let x of rows){let z=h('div',undefined,'vcitem');z.append(h('strong',x.name+'｜'+(x.end?x.end+':00接回':'不排接送')),h('small',x.tag+(x.pending&&x.attending?'｜加托待審':'')+(x.additionalDue?'｜當日加托應收 '+money(x.additionalDue):'')));list.append(z)}
 quote();vrRender();vaRender();
}
function add(){try{sync();if(!val('vcChild'))throw Error('請選幼兒');C.check(plan,closed);C.request(plan,val('vcChild'),val('vcDate'),Number(val('vcEndHour')),Number(val('vcHour')),val('vcReason'));change();el('vcReason').value='';renderDaily();status('已建立加托草稿，尚未核准或產生正式收費。')}catch(e){say(e)}}
async function save(){
 if(busy)return;busy=true;el('vcSave').disabled=true;try{sync();C.check(plan,closed);S.validate(plan,staff);if(plans.some(x=>id!==x.id&&C.overlap(plan,x.plan)))throw Error('寒暑假期間不可重疊');
 await admin();let saved;
 if(demo){saved={id,revision:rev+1,plan:clone(plan)};plans=plans.filter(x=>x.id!==id);plans.push(saved);localStorage.setItem('leye-vacation-demo-v1',JSON.stringify(plans))}
 else saved=await rpc('leye_vacation_draft_save',{p_id:id,p_revision:rev,p_plan:plan});
 rev=saved.revision;plans=plans.filter(x=>x.id!==id);plans.push(saved);dirty=false;populatePlans();renderPreparation();status('已儲存草稿版本 '+rev+'；沒有正式收費或通知。');
 }catch(e){say(e)}finally{busy=false;el('vcSave').disabled=false}
}
// Runs inside the vacation panel's closure so schedule revisions are saved with the same plan.
const S=globalThis.LeyeVacationSchedule;
let staff=[],vaAliases=[],vsEdit=null,vsSource=null,vsPending=null;
const vsStatus=t=>el('vsStatus').textContent=t;
const periodNames={day:'08:00–16:00',after17:'16:00–17:00',after18:'16:00–18:00（可含17點接回）'};
const staffLabel=id=>staff.find(s=>s.id===id)?.display_name||'已停用／不存在';
function vsGroups(){return S.ensure(plan).groups.filter(g=>val('vsMode')==='day'?g.period==='day':g.period!=='day')}
function vsReset(){vsEdit=null;el('vsName').value='';el('vsFormal').value='2';el('vsSupport').value='1';el('vsGroupSave').textContent='新增班級';options(el('vsPeriod'),val('vsMode')==='day'?[['day',periodNames.day]]:[['after17',periodNames.after17],['after18',periodNames.after18]])}
function vsUpdateDays(){if(!plan)return;options(el('vsDate'),plan.days.map(d=>[d,d]),val('vsDate'));options(el('vsCopyTo'),plan.days.filter(d=>d!==val('vsDate')).map(d=>[d,d]),val('vsCopyTo'));vsSource=null;vsRender()}
function vsRender(){
 if(!plan)return;let groups=vsGroups(),date=val('vsDate'),mode=val('vsMode'),root=el('vsGroups'),day=el('vsDayRows');
 root.replaceChildren();day.replaceChildren();
 const out=S.ensure(plan);
 for(let g of groups){
 let item=h('div',undefined,'vcitem');item.append(h('strong',g.name+'｜'+periodNames[g.period]),h('small','正式 '+g.formal+' 欄｜支援 '+g.support+' 欄'),btn('編輯',()=>{vsEdit=g.id;el('vsName').value=g.name;el('vsPeriod').value=g.period;el('vsFormal').value=String(g.formal);el('vsSupport').value=String(g.support);el('vsGroupSave').textContent='儲存班級設定'}),btn('移除',()=>{try{if(confirm('確認移除此假期班級？')){if(Object.values(plan.named_support||{}).some(w=>w.group_id===g.id))throw Error('已有外聘支援，請先核對');if(R.hasGroup(plan,g.id))throw Error('尚有幼兒分組，請先移除');S.removeGroup(plan,staff,g.id);change();vsRender()}}catch(e){vsStatus(e.message)}}));root.append(item);
 let block=h('div',undefined,'vsGroup');block.append(h('strong',g.name+'　'+periodNames[g.period]));
 if(date)for(let x of S.coverage(plan,date,mode).filter(x=>x.g.id===g.id)){
 let item=h('div',undefined,'vcitem'+(vsSource===x.k?' vsMove':'')),s=h('select');
 const external=plan.named_support?.[x.k];let choices=[['',external?'外聘支援：'+external.name:'未排班'],...staff.filter(t=>t.active!==false&&t.role!=='admin_viewer').map(t=>[t.id,t.display_name])];if(x.staffId&&!choices.some(t=>t[0]===x.staffId))choices.push([x.staffId,staffLabel(x.staffId)]);
 options(s,choices,x.staffId||'');s.setAttribute('aria-label','選擇／更換代班老師 '+g.name+' '+x.i);s.onchange=()=>{try{if(external)throw Error('此欄為無帳號外聘支援，先移除該支援再排其他老師');S.assign(plan,staff,x.k,s.value);change();vsRender()}catch(e){vsRender();vsStatus(e.message)}};
 let move=btn(vsSource===x.k?'取消選取':vsSource?'交換／移至此欄':'選取換班',()=>vsMove(x.k,x.staffId));
 move.disabled=!vsSource&&!x.staffId;
 item.draggable=!!x.staffId;item.ondragstart=e=>{vsSource=x.k;e.dataTransfer.setData('text/plain',x.k)};item.ondragover=e=>e.preventDefault();item.ondrop=e=>{e.preventDefault();if(vsSource&&vsSource!==x.k)vsMove(x.k,x.staffId)};
 if(external)item.append(btn('移除外聘支援',()=>{if(confirm('確認移除此筆外聘支援草稿？')){delete plan.named_support[x.k];change();vsRender()}}));item.append(h('small',(x.type==='formal'?'正式老師':'支援老師')+' '+x.i+'｜'+periodNames[g.period]),s,move);block.append(item);
 }
 day.append(block)
 }
 let slots=date?S.coverage(plan,date,mode):[],filled=slots.filter(x=>x.staffId).length;
 vsStatus(date?'本日已排 '+filled+'／'+slots.length+' 欄；空缺 '+(slots.length-filled)+' 欄。'+(vsSource?' 已選 '+S.slotParts(vsSource).date+' 的老師，切換日期亦可交換同類欄位。':''):'先設定有效服務日，才能排班。');
 let tbl=h('table'),head=h('tr');head.append(h('th','日期'));let cols=groups.flatMap(g=>['formal','support'].flatMap(t=>Array.from({length:g[t]},(_,i)=>({g,t,i:i+1}))));for(let x of cols)head.append(h('th',x.g.name+' '+(x.t==='formal'?'正式':'支援')+x.i));tbl.append(head);
 for(let d of plan.days){let row=h('tr');row.append(h('td',d));for(let x of cols){let k=S.slotKey(d,x.g.id,x.t,x.i),id=out.assignments[k],ext=plan.named_support?.[k];row.append(h('td',id?staffLabel(id):ext?ext.name+'（外聘支援）':'—'))}tbl.append(row)}el('vsMonth').replaceChildren(tbl);vrRender();vaRender();
}
function vsMove(k,staffId){try{if(!vsSource){if(!staffId)throw Error('來源欄位未排老師');vsSource=k;vsRender();return}if(vsSource===k){vsSource=null;vsRender();return}let a=S.ensure(plan).groups.find(g=>g.id===S.slotParts(vsSource).group),b=S.ensure(plan).groups.find(g=>g.id===S.slotParts(k).group);if(a?.period!==b?.period&&!confirm('兩個課後班的結束時間不同，確定換班？'))return;if(plan.named_support?.[k]||plan.named_support?.[vsSource])throw Error('外聘支援欄請先核對，不可直接與帳號換班');S.swap(plan,staff,vsSource,k);vsSource=null;change();vsRender()}catch(e){vsSource=null;vsRender();vsStatus(e.message)}}
function vsSaveGroup(){try{let g={id:vsEdit||crypto.randomUUID(),name:val('vsName').trim(),period:val('vsPeriod'),formal:Number(val('vsFormal')),support:Number(val('vsSupport'))};if(!val('vsFormal')||!val('vsSupport'))throw Error('請填寫人力欄數');if(Object.values(plan.named_support||{}).some(w=>w.group_id===g.id))throw Error('已有外聘支援，請先核對後再編輯班級');S.upsertGroup(plan,staff,g);change();vsReset();vsRender()}catch(e){vsStatus(e.message)}}
function csvEncode(rows,cols){return '\ufeff'+[cols,...rows.map(r=>cols.map(c=>r[c]??''))].map(x=>x.map(v=>{let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(',')).join('\r\n')}
function csvParse(s){s=s.replace(/^\ufeff/,'');let rows=[],r=[],v='',quoted=false;for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){v+='"';i++}else quoted=false}else v+=c}else if(c==='"'&&!v)quoted=true;else if(c===','){r.push(v);v=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;r.push(v);if(r.some(Boolean))rows.push(r);r=[];v=''}else v+=c}if(quoted)throw Error('CSV 引號不完整');r.push(v);if(r.some(Boolean))rows.push(r);let header=rows.shift()||[];if(new Set(header).size!==header.length)throw Error('欄名重複');return rows.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]??''])))}
function download(text,name){let url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=h('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
el('vsMode').onchange=()=>{vsSource=null;vsPending=null;el('vsImportPreview').replaceChildren();el('vsImportApply').disabled=true;vsReset();vsUpdateDays()};
el('vsDate').onchange=()=>{options(el('vsCopyTo'),plan.days.filter(d=>d!==val('vsDate')).map(d=>[d,d]),val('vsCopyTo'));vsRender()};el('vsGroupSave').onclick=vsSaveGroup;el('vsGroupCancel').onclick=vsReset;
el('vsCopy').onclick=()=>{try{S.copyDay(plan,staff,val('vsDate'),val('vsCopyTo'),val('vsMode'));change();vsStatus('排班已複製至 '+val('vsCopyTo'));vsRender()}catch(e){vsStatus(e.message)}};
el('vsExport').onclick=()=>download(csvEncode(S.exportRows(plan,val('vsMode')).map(r=>({...r,staff_name:r.staff_id?staffLabel(r.staff_id):''})),['date','group_id','group_name','period','type','slot','staff_id','staff_name']),'寒暑假_'+val('vsMode')+'_班表.csv');
el('vsStaffExport').onclick=()=>download(csvEncode(staff.filter(s=>s.active!==false&&s.role!=='admin_viewer'),['id','display_name']),'老師代碼對照.csv');
el('vsImport').onchange=async()=>{vsPending=null;el('vsImportApply').disabled=true;let f=el('vsImport').files?.[0];if(!f)return;try{sync();let selected=id,basis=JSON.stringify(plan),mode=val('vsMode'),rows=await viRead(f);if(id!==selected||JSON.stringify(plan)!==basis||val('vsMode')!==mode)throw Error('草稿或班表已變更，請重新預覽');
 rows=I.scheduleRows(plan,S,staff,mode,rows);let clonePlan=clone(plan);S.importRows(clonePlan,staff,rows);vsPending={rows,id,basis,mode};
 el('vsImportPreview').replaceChildren(h('p','預覽 '+rows.length+' 欄，填入 '+rows.filter(r=>r.staff_id).length+' 筆；不覆蓋既有不同老師。'),...rows.filter(r=>r.staff_id).slice(0,15).map(r=>h('small',r.date+'｜'+(S.ensure(plan).groups.find(g=>g.id===r.group_id)?.name||r.group_id)+'｜'+staffLabel(r.staff_id),'vcitem')));el('vsImportApply').disabled=false;
 }catch(e){el('vsImportPreview').textContent=e.message}};
el('vsImportApply').onclick=()=>{if(!vsPending)return;try{sync();if(vsPending.id!==id||vsPending.basis!==JSON.stringify(plan)||vsPending.mode!==val('vsMode'))throw Error('草稿或班表已變更，請重新預覽');S.importRows(plan,staff,vsPending.rows);change();vsPending=null;el('vsImportApply').disabled=true;el('vsImportPreview').textContent='已匯入草稿';vsRender()}catch(e){vsPending=null;el('vsImportApply').disabled=true;el('vsImportPreview').textContent=e.message}};

const R=globalThis.LeyeVacationRouting;
function vrRender(){if(!plan)return;let d=val('vcDate'),host=el('vrRows');host.replaceChildren();if(!plan.days.includes(d)){el('vrStatus').textContent='先選擇服務日';return}
 let p=R.preview(plan,C,S,roster,staff,d),all=C.daily(plan,roster,d),groups=S.ensure(plan).groups;
 el('vrStatus').replaceChildren(h('strong','應到 '+p.rows.length+' 人｜當日加托應收 '+money(p.total)+'｜待處理 '+p.issues.length+' 項'),...p.issues.slice(0,30).map(x=>h('small',x,'vcitem')));
 for(let x of all){let r=R.ensure(plan)[R.k(x.id,d)]||{};if(!x.attending&&!r.day&&!r.after)continue;let box=h('div',undefined,'vcitem'),pr=p.rows.find(y=>y.id===x.id);box.append(h('strong',x.name+'｜'+(x.end?x.end+':00接回':'不需到園')));
 for(let kind of ['day','after']){let a=h('select'),choices=[['','未分班／清除'],...groups.filter(g=>x.attending&&(kind==='day'?g.period==='day':x.end>16&&g.period!=='day'&&S.accepts(g.period,x.end))).map(g=>[g.id,g.name])];if(r[kind]&&!choices.some(z=>z[0]===r[kind]))choices.push([r[kind],'原分組不相容，請清除']);options(a,choices,r[kind]||'');a.onchange=()=>{try{R.put(plan,C,S,roster,x.id,d,kind,a.value);change();vrRender()}catch(e){vrRender();say(e)}};box.append(h('small',kind==='day'?'08:00–16:00 托育班':'16:00後課後班'),a,h('small','當班老師：'+((kind==='day'?pr?.dayStaff:pr?.afterStaff)||[]).map(staffLabel).join('、')))}
 if(pr)box.append(h('small','臨時應收 '+money(pr.additionalDue)+'（預收不重算）'));host.append(box)
 }}
el('vrCopy').onclick=()=>{try{if(!confirm('複製本日符合資格的編班至其他服務日？已存在分組不覆蓋。'))return;let work=clone(plan);R.copyAll(work,C,S,roster,val('vcDate'));plan=work;change();vrRender()}catch(e){say(e)}};

// Registration, exact service dates and attendance groups: browser-local preview, explicit apply, existing draft save only.
const I=globalThis.LeyeVacationImport, School=globalThis.LeyeSchoolRosterImport;
let viPending={},viGeneration=0;
function viReset(){viGeneration++;viPending={};el('viRosterRoute').checked=true;el('vaCompleteRoster').checked=false;for(const k of ['Date','Roster','Group']){el('vi'+k+'File').value='';el('vi'+k+'Apply').disabled=true;el('vi'+k+'Preview').textContent='請先選擇檔案。'}}
async function viRead(f){if(f.size>2*1024*1024)throw Error('檔案超過 2MB');if(/\.csv$/i.test(f.name))return I.parseCSV(await f.text());if(!/\.(xlsx|xls)$/i.test(f.name))throw Error('僅支援 CSV 或 Excel');if(typeof XLSX==='undefined')throw Error('Excel 讀取元件未載入，請改存 CSV');let b=XLSX.read(await f.arrayBuffer(),{type:'array',cellDates:false});if(b.Workbook?.WBProps?.date1904)throw Error('此 Excel 使用 1904 日期系統，請另存含西元日期的 CSV 再匯入');return I.tabular(XLSX.utils.sheet_to_json(b.Sheets[b.SheetNames[0]],{header:1,raw:true,defval:'',blankrows:false}))}
async function viReadRoster(files){
 let standard=[],school=[],kind=null;
 if(files.length>25)throw Error('一次最多25個名冊檔案');
 for(const file of files){
  if(file.size>2*1024*1024)throw Error(file.name+' 超過2MB');
  if(/\.csv$/i.test(file.name)){if(kind==='school')throw Error('請分開匯入原始版面與一般 CSV 範本');kind='standard';standard.push(...I.parseCSV(await file.text()));continue;}
  if(!/\.(xlsx|xls)$/i.test(file.name)||typeof XLSX==='undefined')throw Error('Excel 讀取功能不可用或格式不符');
  const book=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});if(book.Workbook?.WBProps?.date1904)throw Error('此 Excel 使用1904日期系統，請另存含西元日期的CSV');
  let formatted=[],flat=[],unrecognized=[];
  for(const sheet of book.SheetNames){const matrix=XLSX.utils.sheet_to_json(book.Sheets[sheet],{header:1,raw:true,defval:'',blankrows:true});if(matrix.length>20001||matrix.some(r=>r.length>100))throw Error(sheet+' 檔案資料過大');
   if(!matrix.some(r=>r.some(x=>String(x??'').trim())))continue;if(/^(填寫說明|說明|使用說明|instruction[s]?)$/i.test(sheet.trim()))continue;
   if(School.detected(matrix)){formatted.push(...School.parse(matrix,classes,plan.start,file.name+'／'+sheet));continue;}
   const header=matrix[0]?.map(x=>String(x??'').trim())||[];
   if(header.some(h=>['child_id','school_code','幼兒識別碼','幼兒代碼','學號','幼兒姓名','姓名','name'].includes(h))&&header.some(h=>['registration','報名狀態','接回時間','報名至','寒假報名','托育時間','報名接回時間','寒假接回時間','接送時間','報名時段','寒假報名時段'].includes(h))){flat.push(...I.tabular(matrix.filter(r=>r.some(x=>String(x??'').trim()))));continue;}
   unrecognized.push(sheet);
  }
  if(unrecognized.length)throw Error(file.name+' 有無法辨識的工作表：'+unrecognized.join('、')+'；請另存需匯入的名冊工作表，避免漏讀');
  if(formatted.length&&flat.length)throw Error('同一檔案包含不同名冊格式，請分開匯入');
  if(formatted.length){if(kind==='standard')throw Error('原始排版和一般範本請分開匯入');kind='school';school.push(...formatted)}
  else if(flat.length){if(kind==='school')throw Error('原始排版和一般範本請分開匯入');kind='standard';standard.push(...flat)}
  else throw Error(file.name+' 找不到名冊資料');
 }
 if(kind==='school')return {school:School.match(school,roster,classes,plan)};
 if(!standard.length)throw Error('找不到名冊資料');return {rows:standard};
}
const viLabel=r=>r.status==='enrolled'?r.end+':00':r.status==='none'?'不參加':'尚未確認';
const viChildren=c=>({child_id:c.id,school_code:c.school_code||'',name:c.name,morning_class:className(c)});
const viColumns=['child_id','school_code','name','morning_class'];
el('viDateTemplate').onclick=()=>download(csvEncode((plan.days.length?plan.days:['']).map(date=>({date})),['date']),'寒暑假_服務日.csv');
el('viRosterExcelTemplate').onclick=()=>{try{if(typeof XLSX==='undefined')throw Error('Excel元件未載入，請使用CSV範本');const rows=[['幼兒識別碼','幼兒代碼','幼兒姓名','原班級','報名狀態'],...roster.map(c=>{const r=plan.registrations[c.id];return [c.id,c.school_code||'',c.name,className(c),r?.status==='enrolled'?r.end+':00':r?.status==='none'?'不參加':'']})];const ws=XLSX.utils.aoa_to_sheet(rows),book=XLSX.utils.book_new();ws['!cols']=[{wch:40,hidden:true},{wch:15},{wch:18},{wch:18},{wch:20}];XLSX.utils.book_append_sheet(book,ws,'寒暑假報名名冊');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['填寫說明'],['報名狀態填寫16:00、17:00、18:00、不參加或尚未確認。'],['保留幼兒識別碼與原班級；空白不變更，未列入幼兒不自動視為不參加。']]),'填寫說明');XLSX.writeFile(book,'寒暑假_報名名冊.xlsx')}catch(e){say(e)}};
el('viRosterTemplate').onclick=()=>download(csvEncode(roster.map(c=>{let r=plan.registrations[c.id];return {...viChildren(c),registration:r?.status==='enrolled'?r.end+':00':r?.status==='none'?'不參加':''}}),[...viColumns,'registration']),'寒暑假_報名名冊.csv');
el('viGroupTemplate').onclick=()=>download(csvEncode(plan.days.flatMap(d=>C.daily(plan,roster,d).filter(x=>x.attending).map(c=>{let r=R.ensure(plan)[R.k(c.id,d)]||{};return {date:d,...viChildren(c),day_group:S.ensure(plan).groups.find(g=>g.id===r.day)?.name||'',after_group:S.ensure(plan).groups.find(g=>g.id===r.after)?.name||''}})),['date',...viColumns,'day_group','after_group']),'寒暑假_每日幼兒編班.csv');
async function viPreview(kind){const out=el('vi'+kind+'Preview'),apply=el('vi'+kind+'Apply'),files=[...el('vi'+kind+'File').files],file=files[0];viPending[kind]=null;apply.disabled=true;if(!file)return;const generation=++viGeneration;try{if(!plan||busy)throw Error('請先開啟草稿');sync();const selected=id,basis=JSON.stringify(plan),route=kind==='Roster'&&el('viRosterRoute').checked,complete=kind==='Roster'&&el('vaCompleteRoster').checked;const imported=kind==='Roster'?await viReadRoster(files):null,rows=kind==='Roster'?(imported.school?.rows||imported.rows):await viRead(file);if(generation!==viGeneration||id!==selected||JSON.stringify(plan)!==basis||(kind==='Roster'&&(route!==el('viRosterRoute').checked||complete!==el('vaCompleteRoster').checked)))throw Error('草稿或匯入選項已變更，請重新預覽');let r;
 if(kind==='Date'){r=I.serviceDates(plan,C,S,R,closed,rows);out.replaceChildren(h('strong','服務日 '+r.dates.length+' 天｜新增 '+r.added.length+'｜移除 '+r.removed.length),h('p',r.dates.join('、')));if(r.removed.length)out.append(h('p','將移除：'+r.removed.join('、')))}
 else if(kind==='Roster'){r=rows.length?I.registrations(plan,C,S,R,roster,classes,rows):{plan:clone(plan),changes:[],matched:0};let sch=imported.school,g=null;if(complete&&!sch)throw Error('完整名冊選項只適用園方白天／課後合併名冊；一般範本不自動判定');if(complete&&sch){const included=new Set(sch.details.map(x=>x.child_id));let excluded=0;const retained=[];for(const c of roster){if(included.has(c.id))continue;if(r.plan.registrations[c.id]?.status==='enrolled'){retained.push(c.name+'（原報名至 '+r.plan.registrations[c.id].end+':00）');continue}if(r.plan.registrations[c.id]?.status==='none')continue;C.setRegistration(r.plan,c.id,'none');excluded++}r.excluded=excluded;r.retained=retained}if(sch&&route){g=School.applyGroups(r.plan,C,S,R,roster,sch.details);r.plan=g.plan;}
 out.replaceChildren(h('strong','核對 '+(sch?.matched??r.matched)+' 位｜變更 '+r.changes.length+' 位｜未列入及空白不變更'),...r.changes.map(c=>h('small',c.child+'：'+viLabel(c.before)+' → '+viLabel(c.after),'vcitem')));
 if(complete){out.append(h('p','完整名冊：另將 '+r.excluded+' 位未列入且未確認幼兒標為不參加'));if(r.retained?.length){out.append(h('p','原已報名，本次未列入：保留，待核對（'+r.retained.length+' 位）'),...r.retained.map(x=>h('small',x,'vcitem')),h('p','若確定退出，請使用「幼兒退出」並指定生效日；不會因名冊未列入而取消原報名、收費或接送權限。'))}}
 if(sch){out.append(h('p','從園方原始格式辨識班級：'+sch.groups.join('、')),h('p','待核對課後接回時間 '+sch.pending.length+' 位'),...sch.pending.map(x=>h('small',x,'vcitem')));if(g){out.append(h('p','將帶入 '+g.applied.length+' 筆日間／課後分班｜未匹配 '+g.unmatched.length+' 項'),...g.unmatched.map(x=>h('small',x,'vcitem')))}else out.append(h('p','目前僅匯入報名時段。勾選上方班級帶入選項可預覽自動匹配。'));for(const d of sch.details)out.append(h('small',[d.name,d.grade?'（'+d.grade+'班）':'',d.day?'日間 '+d.day:'',d.after?'課後 '+d.after:'',d.end?d.end+':00接回':'待核對'].filter(Boolean).join('｜'),'vcitem'))}
 }
 else{r=I.childGroups(plan,C,S,R,roster,classes,rows);out.replaceChildren(h('strong','核對 '+r.matched+' 筆｜填入 '+r.changes.length+' 筆｜不覆蓋不同編班'),...r.changes.slice(0,30).map(c=>h('small',[c.date,c.child,c.day,c.after].filter(Boolean).join('｜'),'vcitem')))}
 viPending[kind]={id,basis,plan:r.plan,route,complete};apply.disabled=false;
 }catch(e){if(generation===viGeneration)out.textContent=e.message}}
function viApply(kind){const p=viPending[kind],out=el('vi'+kind+'Preview'),apply=el('vi'+kind+'Apply');if(!p)return;try{sync();if(p.id!==id||p.basis!==JSON.stringify(plan)||busy||(kind==='Roster'&&(p.route!==el('viRosterRoute').checked||p.complete!==el('vaCompleteRoster').checked)))throw Error('預覽後草稿已變更，請重新匯入');plan=p.plan;el('vcStart').value=plan.start;el('vcEnd').value=plan.end;change();viReset();renderDays();renderRoster();renderDaily();out.textContent='已匯入本期草稿；請按儲存寒暑假計畫草稿。沒有新增園務身分、發布模式或通知。';status('匯入完成，尚未儲存草稿。')}catch(e){viPending[kind]=null;apply.disabled=true;out.textContent=e.message}}
for(const k of ['Date','Roster','Group']){el('vi'+k+'File').onchange=()=>viPreview(k);el('vi'+k+'Apply').onclick=()=>viApply(k)}
el('viRosterRoute').onchange=()=>viPreview('Roster');el('vaCompleteRoster').onchange=()=>viPreview('Roster');

async function releaseReview(){
 const out=el('vcReleaseResult');out.hidden=false;out.replaceChildren();
 if(demo){out.textContent='離線示範不能進行資料庫驗收。';return}
 if(!plan||!id||!rev||dirty){out.textContent='請先儲存最新草稿，再執行上線資料檢查。';return}
 if(busy)return;busy=true;el('vcReleaseReview').disabled=true;
 try{
  await admin();const r=await rpc('leye_vacation_release_review',{p_id:id,p_revision:rev});
  if(r?.review_only!==true||r?.revision!==rev||r?.id!==id||!Array.isArray(r.issues)||!Array.isArray(r.daily_roster))throw Error('驗收回傳格式錯誤，不能確認。');
  out.append(h('strong',r.ready_for_integration_test?'資料庫檢查通過（仍未上線）':'資料尚需修正，不可發布'),h('p','應到園人次 '+r.daily_roster.length+'｜臨時應收試算 NT$'+r.additional_due_preview));
  const messages={REGISTRATION_UNCONFIRMED:'報名狀態未確認',DAY_GROUP_REQUIRED:'缺少日間班級',AFTER_GROUP_REQUIRED:'缺少或不符課後班級',AFTER_GROUP_NOT_ALLOWED:'16點接回不應有課後班',DAY_STAFF_SLOT_REQUIRED:'日間正式老師缺班',AFTER_STAFF_SLOT_REQUIRED:'課後正式老師缺班',INACTIVE_SCHEDULE_STAFF:'排班包含無效老師',WITHDRAWAL_OPERATION_NOT_VERIFIED:'退出已在草稿生效，正式營運退出與收退費仍待驗收',NAMED_SUPPORT_OPERATION_NOT_VERIFIED:'外聘支援已記錄，正式排班呈現仍待驗收'};
  for(const issue of r.issues.slice(0,100)){const child=roster.find(c=>c.id===issue.child_id);out.append(h('p',[messages[issue.code]||issue.code,issue.date,child?.name,issue.slot].filter(Boolean).join('｜')))}
  if(r.issues.length>100)out.append(h('p','另有 '+(r.issues.length-100)+' 項待處理'));
  const legacy=await rpc('leye_vacation_legacy_overlap_review',{p_start:plan.start,p_end:plan.end});
  if(!legacy||!Number.isSafeInteger(legacy.total)||!Array.isArray(legacy.conflicts))throw Error('無法確認一般學期重疊紀錄');
  out.append(h('p',legacy.total?'一般學期尚有 '+legacy.total+' 筆同日期紀錄：先核對，不可發布。':'一般學期同日期紀錄檢查：零衝突。'));
  out.append(h('small','僅驗收草稿；不發送通知、不啟用寒暑假、不建立正式帳務。'));


 }catch(e){out.textContent='檢查未通過：'+(e?.message||String(e));}finally{busy=false;el('vcReleaseReview').disabled=false}
}

// Simplified administrative flow; all mutations remain revisioned drafts.
const A=globalThis.LeyeVacationSimple;
let vaPending=null,vaVersion=0;
function vaRender(){
 if(!plan)return;renderPreparation();const gs=S.ensure(plan).groups;
 options(el('vaGroupName'),[['','選擇班級'],...A.classes.map(c=>[c,c])],val('vaGroupName'));
 const host=el('vaGroups');host.replaceChildren(h('strong','已開設 '+gs.length+' 班（白天 '+gs.filter(g=>g.period==='day').length+'｜課後 '+gs.filter(g=>g.period!=='day').length+'）'));
 for(const g of gs){const x=h('div',undefined,'vcitem');x.append(h('strong',g.name+'｜'+periodNames[g.period]),btn('移除',()=>{try{if(!confirm('確認移除此班？已有排班或幼兒分班者不能直接移除。'))return;if(Object.values(plan.named_support||{}).some(w=>w.group_id===g.id))throw Error('已有外聘支援，請先核對');if(R.hasGroup(plan,g.id))throw Error('已有幼兒分班，請先核對');S.removeGroup(plan,staff,g.id);change();vsRender()}catch(e){say(e)}}));host.append(x)}
 options(el('vaOriginal'),[['','選擇平日班級'],...classes.filter(c=>c.active!==false).map(c=>[c.id,c.name])],val('vaOriginal'));
 const orig=val('vaOriginal');options(el('vaChild'),[['','選擇幼兒'],...roster.filter(c=>orig&&c.morning_class_id===orig).map(c=>[c.id,c.name])],val('vaChild'));
 for(const k of ['vaDate','vaExitDate'])options(el(k),plan.days.map(d=>[d,d]),val(k));
 options(el('vaDay'),[['','選擇白天班'],...gs.filter(g=>g.period==='day').map(g=>[g.id,g.name])],val('vaDay'));
 const end=Number(val('vaEnd'));el('vaAfterLabel').hidden=end===16;options(el('vaAfter'),[['','選擇課後班'],...gs.filter(g=>g.period!=='day'&&S.accepts(g.period,end)).map(g=>[g.id,g.name+'（至 '+(g.period==='after18'?'18':'17')+':00）'])],end===16?'':val('vaAfter'));
 options(el('vaExitChild'),[['','選擇幼兒'],...roster.filter(c=>!plan.withdrawals?.[c.id]&&(plan.registrations[c.id]?.status==='enrolled'||Object.values(plan.requests).some(a=>a.id===c.id&&a.status!=='cancelled'))).map(c=>[c.id,c.name+'｜'+className(c)])],val('vaExitChild'));
 el('vaCareQuote').textContent='整日臨時托育試算：'+money(plan.rates.day+(end===17?plan.rates.to17:end===18?plan.rates.to18:0))+'（草稿，未收費）';
 const shifts=el('vaShiftSummary');shifts.replaceChildren(h('strong','教師每日班表｜'+plan.days.length+' 個服務日'));
 for(const d of plan.days){const by=new Map();for(const x of [...S.coverage(plan,d,'day'),...S.coverage(plan,d,'after')])if(x.staffId){let a=by.get(x.staffId)||[];a.push(x);by.set(x.staffId,a)}const block=h('details');block.append(h('summary',d+'｜已排 '+by.size+' 位教師'));for(const [id,xs] of by){const ends=xs.map(x=>S.periods[x.g.period][1]),starts=xs.map(x=>S.periods[x.g.period][0]);block.append(h('div',staffLabel(id)+'｜'+Math.min(...starts)+':00–'+Math.max(...ends)+':00｜'+xs.map(x=>x.g.name+' '+periodNames[x.g.period]).join('、'),'vcitem'))}for(const e of Object.values(plan.named_support||{}).filter(e=>e.date===d)){const g=gs.find(g=>g.id===e.group_id);block.append(h('div',e.name+'｜外聘支援（無帳號）｜'+(g?.name||'待核對')+' '+(g?periodNames[g.period]:''),'vcitem'))}shifts.append(block)}
 const changes=el('vaChanges');changes.replaceChildren(h('strong','臨時異動｜加托 '+Object.values(plan.requests).filter(a=>a.status!=='cancelled').length+' 筆｜退出 '+Object.keys(plan.withdrawals||{}).length+' 位'));
 for(const a of Object.values(plan.requests).filter(a=>a.status!=='cancelled')){const child=roster.find(c=>c.id===a.id),g=a.plannedGroups||{},x=h('div',undefined,'vcitem');x.append(h('strong',(child?.name||'幼兒')+'｜'+a.date+'｜'+a.desired+':00'),h('small',(a.status==='approved'?'已列入草稿名冊':'待審')+'｜'+money(a.quote.total)+'｜'+[g.day,g.after].filter(Boolean).map(id=>gs.find(y=>y.id===id)?.name||'待核對').join(' → ')));changes.append(x)}
 for(const [cid,w] of Object.entries(plan.withdrawals||{})){changes.append(h('div',(roster.find(c=>c.id===cid)?.name||'幼兒')+'｜'+w.effective+' 起退出｜'+w.reason+'｜保留原報名與此前日期｜待正式驗收','vcitem'))}
}
for(const k of ['vaOriginal','vaChild','vaEnd','vaDate','vaDay','vaAfter'])el(k).onchange=vaRender;
el('vaGroupAdd').onclick=()=>{try{A.group(plan,S,staff,val('vaGroupName'),Number(val('vaGroupEnd')),crypto.randomUUID());change();vsRender();vaRender()}catch(e){say(e)}};
el('vaShowAdd').onclick=()=>{el('vaAddPanel').hidden=!el('vaAddPanel').hidden;el('vaExitPanel').hidden=true};
el('vaShowExit').onclick=()=>{el('vaExitPanel').hidden=!el('vaExitPanel').hidden;el('vaAddPanel').hidden=true};
el('vaCareAdd').onclick=()=>{try{sync();C.check(plan,closed);const end=Number(val('vaEnd'));if(!confirm('確認新增為行政臨時托育草稿？不會正式收費或發訊息。'))return;plan=A.addCare(plan,C,S,R,roster,{child:val('vaChild'),date:val('vaDate'),end,day:val('vaDay'),after:end===16?'':val('vaAfter'),reason:val('vaReason'),approved:true});change();el('vaReason').value='';renderRoster();renderDaily();status('已新增臨時托育至草稿名冊；尚未正式收費或通知。')}catch(e){say(e)}};
el('vaExitSave').onclick=()=>{try{sync();C.check(plan,closed);if(!confirm('退出自所選服務日開始，保留退出前的日期及原報名。確認建立退出草稿？'))return;plan=A.withdraw(plan,C,R,roster,{child:val('vaExitChild'),date:val('vaExitDate'),reason:val('vaExitReason')});change();el('vaExitReason').value='';renderRoster();renderDaily();status('已建立退出草稿；正式退出與收退費尚須驗收。')}catch(e){say(e)}};
async function vaReadSchedules(files){
 let rows=[];for(const file of files){if(file.size>2*1024*1024)throw Error('檔案超過2MB');if(/\.csv$/i.test(file.name)){rows.push(...I.parseCSV(await file.text()));continue}
 if(!/\.(xlsx|xls)$/i.test(file.name)||typeof XLSX==='undefined')throw Error('僅支援Excel或CSV');
 const b=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});if(b.Workbook?.WBProps?.date1904)throw Error('請使用1900日期系統或西元日期CSV');
 for(const name of b.SheetNames){if(['填寫說明','說明'].includes(name))continue;let sheet=b.Sheets[name],raw=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:'',blankrows:true});if(!raw.some(r=>r.some(x=>String(x??'').trim())))continue;try{const matrix=A.matrixRows(plan,I,S,raw,name,sheet['!merges']||[]);rows.push(...(matrix||I.tabular(raw.filter(r=>r.some(v=>String(v??'').trim())))))}catch(e){throw Error(name+'：'+e.message+'，請使用可辨識班級、時段、日期、老師與欄位的格式。')}}
 }return rows;
}
el('vaScheduleFile').onchange=async()=>{const files=[...el('vaScheduleFile').files],out=el('vaSchedulePreview'),apply=el('vaScheduleApply');vaPending=null;apply.disabled=true;const generation=++vaVersion;if(!files.length)return;try{sync();const selected=id,basis=JSON.stringify(plan),rows=await vaReadSchedules(files);if(generation!==vaVersion||id!==selected||basis!==JSON.stringify(plan))throw Error('草稿已變更，請重新匯入');const r=A.shiftRows(plan,I,S,staff,rows,vaAliases);if(!r.rows.length&&!r.external.length)throw Error('找不到排班資料');vaPending={id,basis,...r};out.replaceChildren(h('strong','預覽 '+r.rows.length+' 欄｜白天 '+r.rows.filter(x=>S.ensure(plan).groups.find(g=>g.id===x.group_id)?.period==='day').length+'｜課後 '+r.rows.filter(x=>S.ensure(plan).groups.find(g=>g.id===x.group_id)?.period!=='day').length),...r.rows.filter(r=>r.staff_id).slice(0,20).map(r=>{const g=S.ensure(plan).groups.find(g=>g.id===r.group_id);return h('small',r.date+'｜'+g.name+'｜'+periodNames[g.period]+'｜'+staffLabel(r.staff_id),'vcitem')}));if(r.external.length)out.append(h('p','外聘支援 '+r.external.length+' 筆（不建立帳號、不發 LINE，待核對）'),...r.external.map(e=>h('small',e.date+'｜'+S.ensure(plan).groups.find(g=>g.id===e.group_id)?.name+'｜'+e.name,'vcitem')));apply.disabled=false}catch(e){out.textContent=e.message}};
el('vaScheduleApply').onclick=()=>{try{sync();if(!vaPending||vaPending.id!==id||vaPending.basis!==JSON.stringify(plan))throw Error('草稿已變更，請重新匯入');plan=vaPending.plan;vaPending=null;change();el('vaScheduleApply').disabled=true;el('vaSchedulePreview').textContent='已匯入教師班表草稿。';vsRender();vaRender()}catch(e){el('vaSchedulePreview').textContent=e.message;el('vaScheduleApply').disabled=true}};
el('vaScheduleTemplate').onclick=()=>{try{if(typeof XLSX==='undefined')throw Error('Excel元件未載入');const b=XLSX.utils.book_new(),columns=['日期','教師姓名','白天班級','白天人員類型','白天欄位','課後班級','課後人員類型','課後欄位','下班時間'];XLSX.utils.book_append_sheet(b,XLSX.utils.aoa_to_sheet([columns]),'教師班表');XLSX.utils.book_append_sheet(b,XLSX.utils.aoa_to_sheet([['填寫說明'],['同一老師同一天一列。日期用西元YYYY-MM-DD。'],['白天／課後選實際開設班級；正式/支援類型與欄位編號須一致。'],['下班時間16:00、17:00或18:00，依課後班時段填寫。']]),'填寫說明');XLSX.writeFile(b,'寒暑假_教師班表.xlsx')}catch(e){say(e)}};
// V28 no-files preparation and visual preview. Never opens a backend gate.
const theme=globalThis.LeyeSeasonTheme;
const previewHost=h('div');previewHost.id='vcSeasonPreview';el('vcLoad').before(previewHost);theme.preview(previewHost);
const prep=h('div',undefined,'vcnotice');prep.id='vcPreparation';prep.setAttribute('role','status');el('vcEditor').prepend(prep);
const quick=btn('建立 1/25～1/29 寒假準備草稿',()=>{
 try{const start='2027-01-25',end='2027-01-29';const existing=plans.find(x=>x.plan.start<=end&&x.plan.end>=start);if(existing){status('已有重疊草稿，請由清單開啟，避免重複。');return}
 if(dirty&&!confirm('尚未儲存，確定放棄異動並建立寒假準備草稿？'))return;
 // open() has its own unsaved confirmation. Keep it as the sole gate after explicit consent.
 dirty=false;open(null);el('vcKind').value='winter';el('vcTitle').value='115學年度寒假托育（1/25～1/29）';el('vcStart').value=start;el('vcEnd').value=end;generate();status('已帶入寒假服務日期。名冊和教師班表可日後上傳；請按儲存草稿。');
 }catch(e){say(e)}
});quick.id='vcQuickWinter';el('vcNew').after(quick);
function renderPreparation(){if(!plan)return;const d=plan.days?.length||0,groups=plan.schedule?.groups||[],confirmed=roster.filter(x=>['none','enrolled'].includes(plan.registrations?.[x.id]?.status)).length,enrolled=roster.filter(x=>plan.registrations?.[x.id]?.status==='enrolled').length,scheduled=Object.keys(plan.schedule?.assignments||{}).length,unconfirmed=roster.length-confirmed;
 prep.replaceChildren(h('strong','準備進度（可以分次完成）'),h('p','服務日 '+d+' 天｜已開班 '+groups.length+' 班｜報名已核對 '+confirmed+'/'+roster.length+' 位｜已排教師欄位 '+scheduled+' 筆'),h('p',unconfirmed?'仍有 '+unconfirmed+' 位幼兒尚未核對報名；沒有檔案時可先保留，不會當作不參加。':roster.length?'已核對 '+enrolled+' 位報名；實際分班及教師覆蓋仍須資料庫驗收。':'尚未載入可核對的幼兒名冊。'),h('p',(dirty?'有未儲存變更。':rev?'已儲存草稿版本 '+rev+'。':'尚未儲存。')+' 正式家長與老師仍使用一般平台。'),h('small','正式啟用尚未開放；先完成名冊、班表、分班及上線資料檢查。預覽不發通知、不產生費用。'));
}

el('vcReleaseReview').onclick=releaseReview;
el('vcLoad').onclick=load;el('vcNew').onclick=()=>open(null);el('vcOpen').onclick=()=>{let p=plans.find(x=>x.id===val('vcPlans'));if(p)open(p);else status('請選擇計畫')};
el('vcGenerate').onclick=generate;el('vcBulkApply').onclick=bulk;el('vcRequest').onclick=add;el('vcSave').onclick=save;
for(let k of ['vcClass','vcSearch'])el(k).oninput=()=>{if(plan)renderRoster()};
for(let k of ['vcKind','vcTitle','vcStart','vcEnd','vcTo17','vcTo18','vcExtend'])el(k).oninput=()=>{if(plan){change();quote()}};
el('vcDate').onchange=renderDaily;
el('vcChild').onchange=()=>{let r=plan?.registrations[val('vcChild')];el('vcHour').value=String(r?.status==='enrolled'&&r.end<18?r.end:8);quote()};
for(let k of ['vcHour','vcEndHour'])el(k).onchange=quote;
// V35: one existing vacation plan with linked immutable, lossless daily intake.
// No standalone upload workspace; legacy whole-period editing is unavailable for linked plans.
const F=globalThis.LeyeFourImport;
const unified=h('section');unified.id='leyeUnifiedVacation';unified.className='vcitem';
const progress=h('div',undefined,'vcnotice');progress.id='fourProgress';progress.append(h('strong','正在讀取寒假計畫…'));unified.append(progress);
const statusBox=h('div',undefined,'vcnotice');statusBox.id='fourIntakeResult';statusBox.setAttribute('aria-live','polite');unified.append(statusBox);
function step(title){const e=h('section',undefined,'vaStep');e.append(h('h3',title));unified.append(e);return e}
const fullPreviewFold=h('details');fullPreviewFold.id='leyeFullSeasonPreview';fullPreviewFold.className='vcitem';fullPreviewFold.append(h('summary','🎨 寒暑假完整平台外觀預覽（家長／教師）'),previewHost);unified.append(fullPreviewFold);
const s1=step('1. 設定服務日'),s2=step('2. 開設班級'),s3=step('3. 匯入幼兒分班名冊'),s4=step('4. 匯入教師班表'),s5=step('5. 臨時異動及正式營運');
const dateRow=h('div',undefined,'vcgrid'),starts=h('input'),ends=h('input'),planSelect=h('select');starts.type=ends.type='date';starts.readOnly=ends.readOnly=true;
function groupInput(label,node){const l=h('label',label);l.append(node);return l}
dateRow.append(groupInput('已儲存的寒暑假計畫',planSelect),groupInput('開始日期',starts),groupInput('結束日期',ends));s1.append(dateRow,h('small','日期及原開班設定從同一筆既有計畫讀取。新匯入資料必須與該計畫日期相符。'));
const groupBox=h('div',undefined,'vcnotice');s2.append(groupBox);
const childSummary=h('div',undefined,'vcnotice'),teacherSummary=h('div',undefined,'vcnotice');s3.append(childSummary);s4.append(teacherSummary);
const childUpload=h('details'),teacherUpload=h('details');childUpload.id='fourChildUpload';teacherUpload.id='fourTeacherUpload';
childUpload.append(h('summary','匯入／更新幼兒原始名冊（三份）'));teacherUpload.append(h('summary','匯入／更新教師班表（一份）'));
s3.append(childUpload);s4.append(teacherUpload);
const inputs=['參加名冊','加托名冊（含全班）','寒假課後名冊','寒托教師排班'].map((label,i)=>{let f=h('input');f.type='file';f.accept='.xlsx,.xls';f.id='fourExcel'+i;(i===3?teacherUpload:childUpload).append(groupInput(label,f));return f});
let gen=0,candidate=null,context=null,currentPlan=null,allPlans=[],allRoster=[],allStaff=[],allClasses=[],allAliases=[],autoLoaded=false,autoBusy=false,closedRows=[];
const preview=btn('核對四份檔案',runFour),saveSource=btn('保存至這份寒假計畫',storeFour);preview.id='fourIntakePreview';saveSource.id='fourIntakeSave';saveSource.disabled=true;preview.disabled=true;
const actions=h('div',undefined,'vcrow');actions.append(preview,saveSource);s4.append(actions,h('small','只在四份資料全部選齊且通過交叉核對時保存。已保存時無需重傳。'));
s5.append(h('div','正式啟用尚未開放。日別預收時段、臨時加托、退出、動態轉班、收費與 LINE 須完成相同日期模型的營運驗收；現有平日功能不變。','vcnotice'));
const reloadBtn=btn('重新讀取計畫',reloadFour);statusBox.after(reloadBtn);
el('vcLoad').before(unified);
const legacy=h('details');legacy.id='fourLegacyAdvanced';legacy.className='vcitem';legacy.append(h('summary','進階：其他寒暑假計畫'),h('p','新版四表計畫已整合，不需使用舊版手動編輯器。此區僅保留其他尚未連接原檔的計畫。'));
unified.after(legacy);for(const k of ['vcLoad','vcStatus','vcWorkspace']){const a=el(k);if(a)legacy.append(a)}
function note(t){statusBox.replaceChildren(h('p',t))}
function clearFour(){gen++;candidate=null;context=null;currentPlan=null;allPlans=[];allRoster=[];allStaff=[];allClasses=[];allAliases=[];closedRows=[];saveSource.disabled=true;preview.disabled=true;planSelect.replaceChildren();childSummary.replaceChildren();teacherSummary.replaceChildren();groupBox.replaceChildren();statusBox.replaceChildren();autoLoaded=false;progress.replaceChildren(h('strong','請登入行政帳號後查看寒假計畫'))}
for(const f of inputs)f.onchange=()=>{gen++;candidate=null;saveSource.disabled=true;note('資料已有變更，請選齊四份檔案後重新核對。')};
if(supabaseClient?.auth?.onAuthStateChange)supabaseClient.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')clearFour()});
async function fourContext(){await admin();
 const [ctx,r,c,s,al,closes,plans]=await Promise.all([rpc('leye_four_intake_context'),read('children','id,name,morning_class_id,seat_no,active'),read('classes','id,name,active'),read('staff','id,display_name,role,active'),read('staff_aliases','id,staff_id,alias_name,active'),read('school_closed_dates','closed_date,closed_type','closed_date'),rpc('leye_vacation_drafts')]);
 if(!ctx||!Array.isArray(ctx.children)||!Array.isArray(ctx.staff)||!Array.isArray(ctx.batches)||!Array.isArray(plans))throw Error('未取得行政計畫及匯入範圍，請重新登入');return {ctx,r,c,s,al,closes,plans}
}
function setFourContext(x){context=x.ctx;allRoster=x.r;allStaff=x.s;allClasses=x.c;allAliases=x.al;closedRows=x.closes;allPlans=x.plans;const preferred=allPlans.find(p=>p.id===currentPlan?.id)||allPlans.find(p=>p.plan?.four_intake_id)||allPlans.find(p=>p.plan?.start==='2027-01-25')||allPlans[0];options(planSelect,[['','選擇已儲存計畫'],...allPlans.map(b=>[b.id,b.plan.title+'｜第 '+b.revision+' 版'])],preferred?.id||'');currentPlan=preferred||null;if(!currentPlan){preview.disabled=true;note('尚未建立寒假計畫。可在進階區新增計畫後再上傳。');return}preview.disabled=false;renderPlanHeader()}
function renderPlanHeader(){const p=currentPlan?.plan;if(!p)return;starts.value=p.start;ends.value=p.end;progress.replaceChildren(h('strong',p.title+'｜同一份計畫・第 '+currentPlan.revision+' 版'),h('p',p.four_intake_id?'✅ 四表已整合　⏳ 正式營運待驗收':'尚待匯入及核對資料'));const gs=p.schedule?.groups||[];groupBox.replaceChildren(h('strong','已開設 '+gs.length+' 班｜白天 '+gs.filter(g=>g.period==='day').length+'｜課後 '+gs.filter(g=>g.period!=='day').length));for(const mode of ['day','after']){const list=gs.filter(g=>mode==='day'?g.period==='day':g.period!=='day');groupBox.append(h('p',(mode==='day'?'白天：':'課後：')+list.map(g=>g.name+(mode==='after'?' '+(g.period==='after18'?'18:00':'17:00'):'')).join('、')))}}
function fourScopeSummary(){const counts={test:0,excluded:0};for(const x of context.children)counts[x.kind]=(counts[x.kind]||0)+1;const scope=new Set(context.children.map(x=>x.id));const allowed=allRoster.filter(c=>c.active&&!scope.has(c.id));const box=h('details');box.append(h('summary','營運名冊範圍｜'+allowed.length+' 位｜測試 '+counts.test+' 位｜不使用 '+counts.excluded+' 位'),h('p','本計畫排除非營運帳號，保留原始學籍。'));const show=h('button','顯示測試帳號','btn btnGray');show.type='button';const detail=h('div');show.onclick=()=>{detail.replaceChildren();for(const x of context.children.filter(s=>s.kind==='test'))detail.append(h('p',allRoster.find(c=>c.id===x.id)?.name||'測試帳號'));show.disabled=true;};box.append(show,detail);return box}
function renderFour(r,restored=false){renderPlanHeader();statusBox.replaceChildren(h('strong',r.errors.length?'⚠️ 有待核對項目，不可保存':restored?'✅ 四份 Excel 已整合至同一筆計畫':'✅ 四份 Excel 已核對；請保存至這份計畫'),h('small','不發送通知、不收費、不切換正式營運。'));if(restored){childUpload.open=false;teacherUpload.open=false}
 childSummary.replaceChildren(h('strong','全園 '+r.counts.registration+' 位｜報名 '+r.counts.day+' 位｜不參加 '+(r.counts.registration-r.counts.day)+' 位｜課後 '+r.counts.after+' 位'),fourScopeSummary());
 teacherSummary.replaceChildren(h('strong','教師 '+r.counts.teachers+' 位｜'+r.counts.shifts+' 筆班表'));
 for(const s of r.stats){teacherSummary.append(h('p',s.date+'｜白天 '+s.dayTeachers+' 位｜課後 '+s.afterTeachers+' 位'))}
 const dailySummary=h('details');dailySummary.append(h('summary','查看每日到園與接送人數'));for(const s of r.stats)dailySummary.append(h('p',s.date+'｜應到 '+s.total+'｜16:00 '+s.h16+'｜17:00 '+s.h17+'｜18:00 '+s.h18));childSummary.append(dailySummary);
 if(r.errors.length){let d=h('details');d.open=true;d.append(h('summary','待修正 '+r.errors.length+' 項'));for(const x of r.errors)d.append(h('p',x));statusBox.append(d)}
 if(r.warnings.length){let d=h('details');d.append(h('summary','提醒 '+r.warnings.length+' 項（展開核對）'));for(const x of r.warnings)d.append(h('p',x));statusBox.append(d)}
 const details=h('details');details.append(h('summary','每日分班與接送時間明細'));for(const d of r.stats){let sub=h('details');sub.append(h('summary',d.date+'｜'+d.total+'人'));for(const c of r.children){const x=c.days.find(a=>a.date===d.date);if(x?.end!=null)sub.append(h('p',c.name+'｜'+x.day_group+(x.after_group?' → '+x.after_group:'')+'｜'+x.end+':00'))}details.append(sub)}childSummary.append(details);
 const shiftDetails=h('details');shiftDetails.append(h('summary','查看教師個別班表及下班時間'));for(const d of r.stats){let sub=h('details');sub.append(h('summary',d.date));for(const t of r.shifts.filter(x=>x.date===d.date))sub.append(h('p',t.name+'｜'+(t.mode==='day'?'白天':'課後')+' '+t.group+'｜'+t.end+':00'+(t.eligible===false?'（行政檢視，須確認）':'')));shiftDetails.append(sub)}teacherSummary.append(shiftDetails);
}
function rehydrate(p){const children=p.children.map(c=>({...c,name:allRoster.find(a=>a.id===c.child_id)?.name||'幼兒資料已異動'})),shifts=p.shifts.map(t=>({...t,name:allStaff.find(a=>a.id===t.staff_id)?.display_name||'教師資料已異動',eligible:allStaff.find(a=>a.id===t.staff_id)?.role!=='admin_viewer'}));const stats=p.dates.map(date=>{let ds=children.map(c=>c.days.find(d=>d.date===date));return {date,total:ds.filter(d=>d.end!=null).length,h16:ds.filter(d=>d.end===16).length,h17:ds.filter(d=>d.end===17).length,h18:ds.filter(d=>d.end===18).length,dayTeachers:shifts.filter(t=>t.date===date&&t.mode==='day').length,afterTeachers:shifts.filter(t=>t.date===date&&t.mode==='after').length}});return {children,shifts,stats,counts:{registration:children.length,day:children.filter(c=>c.days.some(d=>d.end!=null)).length,after:children.filter(c=>c.days.some(d=>d.end>16)).length,teachers:new Set(shifts.map(t=>t.staff_id)).size,shifts:shifts.length},errors:[],warnings:[...new Set(shifts.filter(t=>!t.eligible).map(t=>'教師為行政檢視身分，正式排班前請確認：'+t.name))]}}
async function showCurrentSource(){if(!currentPlan)return;const id=currentPlan.plan.four_intake_id;if(!id){childSummary.textContent='此計畫尚未整合名冊。';teacherSummary.textContent='此計畫尚未整合教師班表。';childUpload.open=teacherUpload.open=true;note('請上傳資料後核對。');return}let version=gen;const p=await rpc('leye_four_intake_open',{p_id:id});if(version!==gen||currentPlan?.plan.four_intake_id!==id)return;if(p?.schema!==1||!Array.isArray(p.children)||!Array.isArray(p.shifts)||JSON.stringify(p.dates)!==JSON.stringify(currentPlan.plan.days))throw Error('整合的逐日資料與計畫日期不一致');renderFour(rehydrate(p),true)}
async function reloadFour(){if(autoBusy)return;autoBusy=true;gen++;candidate=null;saveSource.disabled=true;try{setFourContext(await fourContext());autoLoaded=true;await showCurrentSource()}catch(e){note('讀取未完成：'+e.message)}finally{autoBusy=false}}
planSelect.onchange=async()=>{gen++;candidate=null;saveSource.disabled=true;currentPlan=allPlans.find(p=>p.id===planSelect.value)||null;if(!currentPlan){note('請選擇計畫');return}renderPlanHeader();try{await showCurrentSource()}catch(e){note(e.message)}};
async function runFour(){const version=++gen;candidate=null;saveSource.disabled=true;preview.disabled=true;note('讀取四份原檔並核對正式名冊…');
 try{if(!currentPlan)throw Error('請先選擇已儲存計畫');if(inputs.some(x=>!x.files[0]))throw Error('請於第3、4步選齊四份 Excel 檔案');if(typeof XLSX==='undefined')throw Error('Excel元件未載入，請重新開啟頁面');const x=await fourContext();if(version!==gen)return;setFourContext(x);if(!currentPlan)throw Error('計畫已異動');const days=currentPlan.plan.days;
 const parsed=await Promise.all(inputs.map(async(f,i)=>{const file=f.files[0];if(!/\.(xlsx|xls)$/i.test(file.name)||file.size>2*1024*1024)throw Error('僅支援2MB以內Excel');const book=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});return F.source(book,days,['registration','day','after','teacher'][i],XLSX)}));if(version!==gen)return;
 const excluded=new Set(context.children.map(c=>c.id)),staffExcluded=new Set(context.staff.map(s=>s.id)),validRoster=allRoster.filter(c=>c.active&&!excluded.has(c.id)),validStaff=allStaff.filter(s=>s.active&&!staffExcluded.has(s.id));
 const r=F.merge(...parsed,days,validRoster,allClasses,validStaff,allAliases);if(r.missing.length)r.errors.push('有 '+r.missing.length+' 位正式服務幼兒未出現在參加名冊，請補齊，不會自動停用。');renderFour(r);
 if(!r.errors.length){const payload={schema:1,dates:days,children:r.children.map(({child_id,original_class_id,days})=>({child_id,original_class_id,days})),shifts:r.shifts.map(({staff_id,date,mode,group,end})=>({staff_id,date,mode,group,end}))};candidate={id:crypto.randomUUID(),plan_id:currentPlan.id,revision:currentPlan.revision,payload};saveSource.disabled=false}
 }catch(e){if(version===gen)note('核對未完成：'+(e.message||String(e)))}finally{preview.disabled=false}
}
async function storeFour(){if(!candidate)return;const x=candidate;saveSource.disabled=true;try{await admin();if(x!==candidate||currentPlan?.id!==x.plan_id||currentPlan?.revision!==x.revision)throw Error('資料已變更，請重新預覽');const r=await rpc('leye_four_intake_save_linked',{p_plan_id:x.plan_id,p_expected_revision:x.revision,p_intake_id:x.id,p_payload:x.payload});if(r?.id!==x.plan_id||r.source_id!==x.id||r.formal_operation!==false||r.plan?.four_intake_id!==x.id)throw Error('無法確認整合保存結果');currentPlan={id:r.id,revision:r.revision,plan:r.plan};allPlans=allPlans.map(z=>z.id===r.id?currentPlan:z);candidate=null;options(planSelect,[['','選擇已儲存計畫'],...allPlans.map(b=>[b.id,b.plan.title+'｜第 '+b.revision+' 版'])],currentPlan.id);renderFour(rehydrate(x.payload),true);for(const f of inputs)f.value='';}catch(e){note('保存未確認：'+(e.message||String(e))+'。請先重新讀取計畫，不需重複送出。');candidate=null;saveSource.disabled=true}}
// Auto-load existing integrated plan on authorized panel opening; never write.
const vacationPanel=el('leyeVacationPanel');
function fourAutoLoad(){if(autoBusy||autoLoaded||vacationPanel.hidden||!vacationPanel.open||!currentStaff||currentStaff.role!=='admin'||currentStaff.active!==true||candidate||inputs.some(f=>f.files.length))return;void reloadFour()}
const scopeObserver=new MutationObserver(fourAutoLoad);scopeObserver.observe(vacationPanel,{attributes:true,attributeFilter:['hidden','open']});vacationPanel.addEventListener('toggle',fourAutoLoad);fourAutoLoad();

if(demo){el('leyeVacationPanel').open=true;load()}
})();

