// 樂業附幼：行政草稿專用封裝（園方格式與混合課後班）。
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
function quote(plan,id,d,desired,startHour=8){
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
 for(let x of Object.values(plan.registrations)){if(!validStatus.includes(x.status)||(x.status==='enrolled'&&!ends.includes(x.end)))fail('報名紀錄不完整')}
 for(let [k,x] of Object.entries(plan.requests)){if(!['pending','approved','cancelled'].includes(x.status)||key(x.id,x.date)!==k||!x.reason?.trim())fail('加托紀錄不完整');if(x.status!=='cancelled'){let q=quote(plan,x.id,x.date,x.desired,x.startHour);if(JSON.stringify(q)!==JSON.stringify(x.quote))fail('有加托金額或資格與目前設定不符；請先取消再重新建立')}}
 return true
}
function setRegistration(plan,id,status,end=16){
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
 return {...c,status:r.status,attending,end:approved?a.desired:r.status==='enrolled'?r.end:null,tag:approved?'臨時加托已核准':r.status==='enrolled'?'事先報名（預收）':pending?'加托待審，不列入到園':r.status==='none'?'未報名／不需到園':'尚未確認',pending,additionalDue:approved?a.quote.total:0,quote:approved?a.quote:null};
 })
}
return {fees,dates,defaultDays,newPlan,overlap,key,quote,check,setRegistration,request,decide,daily}
});

;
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
 if(seen.some(y=>y.id===id&&y.date===x.date&&overlaps(periods[y.g.period],periods[x.g.period])))fail('同一位老師在同日相同／重疊時段重複排班');seen.push({...x,id});}return true}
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

;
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

;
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

;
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

;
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
function change(){dirty=true;const out=el('vcReleaseResult');if(out){out.hidden=true;out.replaceChildren()}}
async function rpc(n,args={}){let {data,error}=await supabaseClient.rpc(n,args);if(error)throw error;return data}
async function admin(){if(demo)return;if(!currentStaff||currentStaff.role!=='admin'||currentStaff.active!==true)throw Error('行政權限不存在');let a=await rpc('admin_session_profile');if(a?.role!=='admin'||a.active!==true)throw Error('行政權限不存在')}
async function read(t,f,o){let out=[];for(let i=0;i<10000;i+=500){let {data,error}=await supabaseClient.from(t).select(f).order(o||'id').range(i,i+499);if(error)throw error;out.push(...(data||[]));if((data||[]).length<500)return out}throw Error('資料超過安全上限')}
function populatePlans(){options(el('vcPlans'),[['','請選擇'],...plans.map(x=>[x.id,x.plan.title+'｜'+x.plan.start+'～'+x.plan.end+'（草稿）'])],id)}
async function load(){
 if(busy||dirty&&!confirm('尚未儲存，確定重新載入？'))return;busy=true;el('vcLoad').disabled=true;el('vcEditor').hidden=true;el('vcWorkspace').hidden=true;
 try{await admin();
 if(demo){classes=[{id:'C1',name:'示範班A'},{id:'C2',name:'示範班B'}];roster=[{id:'demo1',name:'幼兒甲',morning_class_id:'C1'},{id:'demo2',name:'幼兒乙',morning_class_id:'C1'},{id:'demo3',name:'幼兒丙',morning_class_id:'C2'},{id:'demo4',name:'幼兒丁',morning_class_id:'C2'}];closed=[];staff=[{id:'t1',display_name:'示範老師甲',role:'class_teacher',active:true},{id:'t2',display_name:'示範老師乙',role:'aftercare_teacher',active:true},{id:'t3',display_name:'示範老師丙',role:'aftercare_teacher',active:true},{id:'t4',display_name:'示範老師丁',role:'class_teacher',active:true}];plans=JSON.parse(localStorage.getItem('leye-vacation-demo-v1')||'[]');}
 else {const [r,cl,c,p,st]=await Promise.all([read('children','id,school_code,name,morning_class_id,active'),read('classes','id,name,active'),read('school_closed_dates','closed_date,closed_type','closed_date'),rpc('leye_vacation_drafts'),read('staff','id,display_name,role,active')]);staff=st;roster=r.filter(x=>x.active);classes=cl;closed=c.map(x=>x.closed_date);plans=p||[];}
 populatePlans();options(el('vcClass'),[['','全部'],...classes.map(x=>[x.id,x.name])]);options(el('vcChild'),[['','選擇幼兒'],...roster.map(x=>[x.id,x.name+'｜'+className(x)])]);el('vcWorkspace').hidden=false;dirty=false;status(demo?'示範資料已載入；只儲存於本瀏覽器。':'已讀取名冊與計畫草稿；不會改變正式園務資料。');
 }catch(e){say(e)}finally{busy=false;el('vcLoad').disabled=false}
}
function open(p){const rr=el('vcReleaseResult');if(rr){rr.hidden=true;rr.replaceChildren()}if(dirty&&!confirm('尚未儲存，確定放棄異動？'))return;plan=p?clone(p.plan):C.newPlan();id=p?.id||crypto.randomUUID();rev=p?.revision||0;dirty=false;
 for(const [k,v] of Object.entries({Kind:plan.kind,Title:plan.title,Start:plan.start,End:plan.end,DayFee:plan.rates.day,To17:plan.rates.to17,To18:plan.rates.to18,Extend:plan.rates.extend}))el('vc'+k).value=String(v);
 el('vcEditor').hidden=false;viReset();vsReset();vsPending=null;el('vsImportApply').disabled=true;el('vsImportPreview').replaceChildren();renderDays();renderRoster();renderDaily();status(p?'已開啟草稿版本 '+rev:'已建立新草稿，請設定期間。');
}
function sync(){
 let rates={day:Number(val('vcDayFee')),to17:Number(val('vcTo17')),to18:Number(val('vcTo18')),extend:Number(val('vcExtend'))};
 for(let k of ['vcTo17','vcTo18','vcExtend'])if(val(k)==='')throw Error('請填寫費率');
 Object.assign(plan,{kind:val('vcKind'),title:val('vcTitle').trim(),start:val('vcStart'),end:val('vcEnd'),rates});
}
function renderDays(){
 let host=el('vcDays');host.replaceChildren();let days=[];try{days=C.dates(plan.start,plan.end)}catch(e){}
 for(let d of days){let l=h('label'),x=h('input');x.type='checkbox';x.checked=plan.days.includes(d);x.disabled=closed.includes(d);x.onchange=()=>{if(!x.checked&&R.hasDate(plan,d)){x.checked=true;status('當日已有幼兒編班，請先清除');return}if(!x.checked&&Object.keys(S.ensure(plan).assignments).some(k=>S.slotParts(k).date===d)){x.checked=true;status('當日已有排班，請先清除');return}if(!x.checked&&Object.values(plan.requests).some(a=>a.date===d&&a.status!=='cancelled')){x.checked=true;status('當日已有加托紀錄，請先取消');return}plan.days=x.checked?[...plan.days,d].sort():plan.days.filter(z=>z!==d);change();renderDays();renderDaily()};l.append(x,d.slice(5)+(x.disabled?' 休園':''));host.append(l);}
 el('vcDaysSummary').textContent='服務日：'+plan.days.length+' 天（可逐日調整）';
 options(el('vcDate'),plan.days.map(d=>[d,d]),val('vcDate'));vsUpdateDays();
}
function generate(){try{sync();let days=C.defaultDays(plan.start,plan.end,closed);if(plan.days.some(d=>!days.includes(d)&&R.hasDate(plan,d)))throw Error('期間調整將移除既有幼兒編班，請先清除');if(Object.keys(S.ensure(plan).assignments).some(k=>!days.includes(S.slotParts(k).date)))throw Error('期間調整將移除已有老師排班的服務日，請先清除排班');if(Object.values(plan.requests).some(a=>a.status!=='cancelled'&&!days.includes(a.date)))throw Error('期間調整將移除既有加托，請先取消加托');plan.days=days;change();renderDays();renderDaily();status('已產生服務日，請核對國定假日及園方休園安排。')}catch(e){say(e)}}
function filtered(){let q=val('vcSearch').trim(),c=val('vcClass');return roster.filter(x=>(!c||x.morning_class_id===c)&&(!q||x.name.includes(q)))}
function applyReg(p,c,v){C.setRegistration(p,c.id,['16','17','18'].includes(v)?'enrolled':v,Number(v))}
function renderRoster(){
 let list=el('vcRosters');list.replaceChildren();let counts={unconfirmed:0,none:0,enrolled:0};
 for(let c of roster)counts[plan.registrations[c.id]?.status||'unconfirmed']++;
 el('vcRegStats').textContent='全園 '+roster.length+' 人｜報名 '+counts.enrolled+'｜不參加 '+counts.none+'｜未確認 '+counts.unconfirmed;
 for(let c of filtered()){let r=plan.registrations[c.id]||{status:'unconfirmed'},x=h('div',undefined,'vcitem'),s=h('select');options(s,Object.entries(names),r.status==='enrolled'?String(r.end):r.status);s.onchange=()=>{try{applyReg(plan,c,s.value);change();renderRoster();renderDaily()}catch(e){say(e);renderRoster()}};x.append(h('strong',c.name),h('small',className(c)),s);list.append(x)}
}
function bulk(){let r=filtered();if(!r.length||!confirm('確定調整目前顯示的 '+r.length+' 位幼兒？'))return;try{let copy=clone(plan);for(let c of r)applyReg(copy,c,val('vcBulk'));plan=copy;change();renderRoster();renderDaily()}catch(e){say(e)}}
function quote(){try{sync();let q=C.quote(plan,val('vcChild'),val('vcDate'),Number(val('vcEndHour')),Number(val('vcHour')));el('vcQuote').textContent='整日加托 '+money(q.base)+' ＋ 課後／延托 '+money(q.extra)+' ＝ '+money(q.total);return q}catch(e){el('vcQuote').textContent=e.message;return null}}
function renderDaily(){
 let d=val('vcDate'),rows=C.daily(plan,roster,d),r=el('vcRequests'),list=el('vcDaily');r.replaceChildren();list.replaceChildren();
 for(let [k,a] of Object.entries(plan.requests).filter(([k,a])=>a.date===d)){let x=h('div',undefined,'vcitem'),c=roster.find(y=>y.id===a.id);x.append(h('strong',(c?.name||'不在目前名冊')+'｜'+a.quote.start+':00–'+a.desired+':00'),h('small',({pending:'待審',approved:'核准試算',cancelled:'已取消'})[a.status]+'｜'+money(a.quote.total)+'｜'+a.reason));if(a.status==='pending')x.append(btn('模擬核准',()=>{try{sync();C.check(plan,closed);C.decide(plan,k,'approved');change();renderDaily()}catch(e){say(e)}}));if(a.status!=='cancelled')x.append(btn('取消',()=>{if(confirm('取消加托草稿？')){C.decide(plan,k,'cancelled');change();renderDaily()}}));r.append(x)}
 let attend=rows.filter(x=>x.attending),due=attend.filter(x=>x.additionalDue>0),total=due.reduce((n,x)=>n+x.additionalDue,0);
 el('vcDailyStats').textContent=d?'應到 '+attend.length+' 人｜不需到園 '+rows.filter(x=>x.status==='none'&&!x.attending).length+'（含待審）｜未確認 '+rows.filter(x=>x.status==='unconfirmed').length+'｜臨時應收 '+money(total)+'（'+due.length+' 人，非正式收款）':'請先設定服務日';
 for(let x of rows){let z=h('div',undefined,'vcitem');z.append(h('strong',x.name+'｜'+(x.end?x.end+':00接回':'不排接送')),h('small',x.tag+(x.pending&&x.attending?'｜加托待審':'')+(x.additionalDue?'｜當日加托應收 '+money(x.additionalDue):'')));list.append(z)}
 quote();vrRender();
}
function add(){try{sync();if(!val('vcChild'))throw Error('請選幼兒');C.check(plan,closed);C.request(plan,val('vcChild'),val('vcDate'),Number(val('vcEndHour')),Number(val('vcHour')),val('vcReason'));change();el('vcReason').value='';renderDaily();status('已建立加托草稿，尚未核准或產生正式收費。')}catch(e){say(e)}}
async function save(){
 if(busy)return;busy=true;el('vcSave').disabled=true;try{sync();C.check(plan,closed);S.validate(plan,staff);if(plans.some(x=>id!==x.id&&C.overlap(plan,x.plan)))throw Error('寒暑假期間不可重疊');
 await admin();let saved;
 if(demo){saved={id,revision:rev+1,plan:clone(plan)};plans=plans.filter(x=>x.id!==id);plans.push(saved);localStorage.setItem('leye-vacation-demo-v1',JSON.stringify(plans))}
 else saved=await rpc('leye_vacation_draft_save',{p_id:id,p_revision:rev,p_plan:plan});
 rev=saved.revision;plans=plans.filter(x=>x.id!==id);plans.push(saved);dirty=false;populatePlans();status('已儲存草稿版本 '+rev+'；沒有正式收費或通知。');
 }catch(e){say(e)}finally{busy=false;el('vcSave').disabled=false}
}
// Runs inside the vacation panel's closure so schedule revisions are saved with the same plan.
const S=globalThis.LeyeVacationSchedule;
let staff=[],vsEdit=null,vsSource=null,vsPending=null;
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
 let item=h('div',undefined,'vcitem');item.append(h('strong',g.name+'｜'+periodNames[g.period]),h('small','正式 '+g.formal+' 欄｜支援 '+g.support+' 欄'),btn('編輯',()=>{vsEdit=g.id;el('vsName').value=g.name;el('vsPeriod').value=g.period;el('vsFormal').value=String(g.formal);el('vsSupport').value=String(g.support);el('vsGroupSave').textContent='儲存班級設定'}),btn('移除',()=>{try{if(confirm('確認移除此假期班級？')){if(R.hasGroup(plan,g.id))throw Error('尚有幼兒分組，請先移除');S.removeGroup(plan,staff,g.id);change();vsRender()}}catch(e){vsStatus(e.message)}}));root.append(item);
 let block=h('div',undefined,'vsGroup');block.append(h('strong',g.name+'　'+periodNames[g.period]));
 if(date)for(let x of S.coverage(plan,date,mode).filter(x=>x.g.id===g.id)){
 let item=h('div',undefined,'vcitem'+(vsSource===x.k?' vsMove':'')),s=h('select');
 let choices=[['','未排班'],...staff.filter(t=>t.active!==false&&t.role!=='admin_viewer').map(t=>[t.id,t.display_name])];if(x.staffId&&!choices.some(t=>t[0]===x.staffId))choices.push([x.staffId,staffLabel(x.staffId)]);
 options(s,choices,x.staffId||'');s.onchange=()=>{try{S.assign(plan,staff,x.k,s.value);change();vsRender()}catch(e){vsRender();vsStatus(e.message)}};
 let move=btn(vsSource===x.k?'取消選取':vsSource?'交換／移至此欄':'選取換班',()=>vsMove(x.k,x.staffId));
 move.disabled=!vsSource&&!x.staffId;
 item.draggable=!!x.staffId;item.ondragstart=e=>{vsSource=x.k;e.dataTransfer.setData('text/plain',x.k)};item.ondragover=e=>e.preventDefault();item.ondrop=e=>{e.preventDefault();if(vsSource&&vsSource!==x.k)vsMove(x.k,x.staffId)};
 item.append(h('small',(x.type==='formal'?'正式老師':'支援老師')+' '+x.i),s,move);block.append(item);
 }
 day.append(block)
 }
 let slots=date?S.coverage(plan,date,mode):[],filled=slots.filter(x=>x.staffId).length;
 vsStatus(date?'本日已排 '+filled+'／'+slots.length+' 欄；空缺 '+(slots.length-filled)+' 欄。':'先設定有效服務日，才能排班。');
 let tbl=h('table'),head=h('tr');head.append(h('th','日期'));let cols=groups.flatMap(g=>['formal','support'].flatMap(t=>Array.from({length:g[t]},(_,i)=>({g,t,i:i+1}))));for(let x of cols)head.append(h('th',x.g.name+' '+(x.t==='formal'?'正式':'支援')+x.i));tbl.append(head);
 for(let d of plan.days){let row=h('tr');row.append(h('td',d));for(let x of cols){let id=out.assignments[S.slotKey(d,x.g.id,x.t,x.i)];row.append(h('td',id?staffLabel(id):'—'))}tbl.append(row)}el('vsMonth').replaceChildren(tbl);vrRender();
}
function vsMove(k,staffId){try{if(!vsSource){if(!staffId)throw Error('來源欄位未排老師');vsSource=k;vsRender();return}if(vsSource===k){vsSource=null;vsRender();return}let a=S.ensure(plan).groups.find(g=>g.id===S.slotParts(vsSource).group),b=S.ensure(plan).groups.find(g=>g.id===S.slotParts(k).group);if(a?.period!==b?.period&&!confirm('兩個課後班的結束時間不同，確定換班？'))return;S.swap(plan,staff,vsSource,k);vsSource=null;change();vsRender()}catch(e){vsSource=null;vsRender();vsStatus(e.message)}}
function vsSaveGroup(){try{let g={id:vsEdit||crypto.randomUUID(),name:val('vsName').trim(),period:val('vsPeriod'),formal:Number(val('vsFormal')),support:Number(val('vsSupport'))};if(!val('vsFormal')||!val('vsSupport'))throw Error('請填寫人力欄數');S.upsertGroup(plan,staff,g);change();vsReset();vsRender()}catch(e){vsStatus(e.message)}}
function csvEncode(rows,cols){return '\ufeff'+[cols,...rows.map(r=>cols.map(c=>r[c]??''))].map(x=>x.map(v=>{let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(',')).join('\r\n')}
function csvParse(s){s=s.replace(/^\ufeff/,'');let rows=[],r=[],v='',quoted=false;for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){v+='"';i++}else quoted=false}else v+=c}else if(c==='"'&&!v)quoted=true;else if(c===','){r.push(v);v=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;r.push(v);if(r.some(Boolean))rows.push(r);r=[];v=''}else v+=c}if(quoted)throw Error('CSV 引號不完整');r.push(v);if(r.some(Boolean))rows.push(r);let header=rows.shift()||[];if(new Set(header).size!==header.length)throw Error('欄名重複');return rows.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]??''])))}
function download(text,name){let url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=h('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
el('vsMode').onchange=()=>{vsSource=null;vsPending=null;el('vsImportPreview').replaceChildren();el('vsImportApply').disabled=true;vsReset();vsUpdateDays()};
el('vsDate').onchange=vsUpdateDays;el('vsGroupSave').onclick=vsSaveGroup;el('vsGroupCancel').onclick=vsReset;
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
function viReset(){viGeneration++;viPending={};el('viRosterRoute').checked=false;for(const k of ['Date','Roster','Group']){el('vi'+k+'File').value='';el('vi'+k+'Apply').disabled=true;el('vi'+k+'Preview').textContent='請先選擇檔案。'}}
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
async function viPreview(kind){const out=el('vi'+kind+'Preview'),apply=el('vi'+kind+'Apply'),files=[...el('vi'+kind+'File').files],file=files[0];viPending[kind]=null;apply.disabled=true;if(!file)return;const generation=++viGeneration;try{if(!plan||busy)throw Error('請先開啟草稿');sync();const selected=id,basis=JSON.stringify(plan),route=kind==='Roster'&&el('viRosterRoute').checked;const imported=kind==='Roster'?await viReadRoster(files):null,rows=kind==='Roster'?(imported.school?.rows||imported.rows):await viRead(file);if(generation!==viGeneration||id!==selected||JSON.stringify(plan)!==basis||(kind==='Roster'&&route!==el('viRosterRoute').checked))throw Error('草稿或匯入選項已變更，請重新預覽');let r;
 if(kind==='Date'){r=I.serviceDates(plan,C,S,R,closed,rows);out.replaceChildren(h('strong','服務日 '+r.dates.length+' 天｜新增 '+r.added.length+'｜移除 '+r.removed.length),h('p',r.dates.join('、')));if(r.removed.length)out.append(h('p','將移除：'+r.removed.join('、')))}
 else if(kind==='Roster'){r=rows.length?I.registrations(plan,C,S,R,roster,classes,rows):{plan:clone(plan),changes:[],matched:0};let sch=imported.school,g=null;if(sch&&route){g=School.applyGroups(r.plan,C,S,R,roster,sch.details);r.plan=g.plan;}
 out.replaceChildren(h('strong','核對 '+(sch?.matched??r.matched)+' 位｜變更 '+r.changes.length+' 位｜未列入及空白不變更'),...r.changes.map(c=>h('small',c.child+'：'+viLabel(c.before)+' → '+viLabel(c.after),'vcitem')));
 if(sch){out.append(h('p','從園方原始格式辨識班級：'+sch.groups.join('、')),h('p','待核對課後接回時間 '+sch.pending.length+' 位'),...sch.pending.map(x=>h('small',x,'vcitem')));if(g){out.append(h('p','將帶入 '+g.applied.length+' 筆日間／課後分班｜未匹配 '+g.unmatched.length+' 項'),...g.unmatched.map(x=>h('small',x,'vcitem')))}else out.append(h('p','目前僅匯入報名時段。勾選上方班級帶入選項可預覽自動匹配。'));for(const d of sch.details)out.append(h('small',[d.name,d.grade?'（'+d.grade+'班）':'',d.day?'日間 '+d.day:'',d.after?'課後 '+d.after:'',d.end?d.end+':00接回':'待核對'].filter(Boolean).join('｜'),'vcitem'))}
 }
 else{r=I.childGroups(plan,C,S,R,roster,classes,rows);out.replaceChildren(h('strong','核對 '+r.matched+' 筆｜填入 '+r.changes.length+' 筆｜不覆蓋不同編班'),...r.changes.slice(0,30).map(c=>h('small',[c.date,c.child,c.day,c.after].filter(Boolean).join('｜'),'vcitem')))}
 viPending[kind]={id,basis,plan:r.plan,route};apply.disabled=false;
 }catch(e){if(generation===viGeneration)out.textContent=e.message}}
function viApply(kind){const p=viPending[kind],out=el('vi'+kind+'Preview'),apply=el('vi'+kind+'Apply');if(!p)return;try{sync();if(p.id!==id||p.basis!==JSON.stringify(plan)||busy||(kind==='Roster'&&p.route!==el('viRosterRoute').checked))throw Error('預覽後草稿已變更，請重新匯入');plan=p.plan;el('vcStart').value=plan.start;el('vcEnd').value=plan.end;change();viReset();renderDays();renderRoster();renderDaily();out.textContent='已匯入本期草稿；請按儲存寒暑假計畫草稿。沒有新增園務身分、發布模式或通知。';status('匯入完成，尚未儲存草稿。')}catch(e){viPending[kind]=null;apply.disabled=true;out.textContent=e.message}}
for(const k of ['Date','Roster','Group']){el('vi'+k+'File').onchange=()=>viPreview(k);el('vi'+k+'Apply').onclick=()=>viApply(k)}
el('viRosterRoute').onchange=()=>viPreview('Roster');

async function releaseReview(){
 const out=el('vcReleaseResult');out.hidden=false;out.replaceChildren();
 if(demo){out.textContent='離線示範不能進行資料庫驗收。';return}
 if(!plan||!id||!rev||dirty){out.textContent='請先儲存最新草稿，再執行上線資料檢查。';return}
 if(busy)return;busy=true;el('vcReleaseReview').disabled=true;
 try{
  await admin();const r=await rpc('leye_vacation_release_review',{p_id:id,p_revision:rev});
  if(r?.review_only!==true||r?.revision!==rev||r?.id!==id||!Array.isArray(r.issues)||!Array.isArray(r.daily_roster))throw Error('驗收回傳格式錯誤，不能確認。');
  out.append(h('strong',r.ready_for_integration_test?'資料庫檢查通過（仍未上線）':'資料尚需修正，不可發布'),h('p','應到園人次 '+r.daily_roster.length+'｜臨時應收試算 NT$'+r.additional_due_preview));
  const messages={REGISTRATION_UNCONFIRMED:'報名狀態未確認',DAY_GROUP_REQUIRED:'缺少日間班級',AFTER_GROUP_REQUIRED:'缺少或不符課後班級',AFTER_GROUP_NOT_ALLOWED:'16點接回不應有課後班',DAY_STAFF_SLOT_REQUIRED:'日間正式老師缺班',AFTER_STAFF_SLOT_REQUIRED:'課後正式老師缺班',INACTIVE_SCHEDULE_STAFF:'排班包含無效老師'};
  for(const issue of r.issues.slice(0,100)){const child=roster.find(c=>c.id===issue.child_id);out.append(h('p',[messages[issue.code]||issue.code,issue.date,child?.name,issue.slot].filter(Boolean).join('｜')))}
  if(r.issues.length>100)out.append(h('p','另有 '+(r.issues.length-100)+' 項待處理'));
  const legacy=await rpc('leye_vacation_legacy_overlap_review',{p_start:plan.start,p_end:plan.end});
  if(!legacy||!Number.isSafeInteger(legacy.total)||!Array.isArray(legacy.conflicts))throw Error('無法確認一般學期重疊紀錄');
  out.append(h('p',legacy.total?'一般學期尚有 '+legacy.total+' 筆同日期紀錄：先核對，不可發布。':'一般學期同日期紀錄檢查：零衝突。'));
  out.append(h('small','僅驗收草稿；不發送通知、不啟用寒暑假、不建立正式帳務。'));


 }catch(e){out.textContent='檢查未通過：'+(e?.message||String(e));}finally{busy=false;el('vcReleaseReview').disabled=false}
}

el('vcReleaseReview').onclick=releaseReview;
el('vcLoad').onclick=load;el('vcNew').onclick=()=>open(null);el('vcOpen').onclick=()=>{let p=plans.find(x=>x.id===val('vcPlans'));if(p)open(p);else status('請選擇計畫')};
el('vcGenerate').onclick=generate;el('vcBulkApply').onclick=bulk;el('vcRequest').onclick=add;el('vcSave').onclick=save;
for(let k of ['vcClass','vcSearch'])el(k).oninput=()=>{if(plan)renderRoster()};
for(let k of ['vcKind','vcTitle','vcStart','vcEnd','vcTo17','vcTo18','vcExtend'])el(k).oninput=()=>{if(plan){change();quote()}};
el('vcDate').onchange=renderDaily;
el('vcChild').onchange=()=>{let r=plan?.registrations[val('vcChild')];el('vcHour').value=String(r?.status==='enrolled'&&r.end<18?r.end:8);quote()};
for(let k of ['vcHour','vcEndHour'])el(k).onchange=quote;
if(demo){el('leyeVacationPanel').open=true;load()}
})();

