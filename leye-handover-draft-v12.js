// Draft only, no publishing. Independent of vacation panel.
// Pure candidate preflight. Never writes, authenticates, or publishes.
(function(root,f){const x=f();if(typeof module==='object'&&module.exports)module.exports=x;else root.LeyeRegistryPlanner=x})(globalThis,function(){
'use strict';
const day=86400000, own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const str=v=>typeof v==='string'?v.trim():'', obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const tick=d=>Date.parse(d+'T00:00:00Z'), iso=n=>new Date(n).toISOString().slice(0,10), wd=d=>(new Date(tick(d)).getUTCDay()+6)%7+1;
const mins=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
const key=(...x)=>JSON.stringify(x), clone=v=>JSON.parse(JSON.stringify(v)), goodId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
const types=['morning','aftercare'], modes=['regular','vacation'];
const duty=['morning','aftercare','vacation_day','vacation_aftercare'];
const norm=v=>str(v).normalize('NFKC').toLocaleLowerCase('zh-TW');
const kinds=(c)=>c.kind==='morning'?['幼幼','混齡']:['toddler','mixed'];
function blank(start,end){return {schema:1,start,end,classes:[],people:[],shifts:[],exceptions:[],rotations:[],rotationExceptions:[],closed:[]}}
function inspect(plan,source){
 const issues=[],warnings=[],tasks=[],shifts=[],rotations=[],history=[];
 const err=(code,label)=>{if(issues.length<500)issues.push({code,label})},warn=(code,label)=>{if(warnings.length<500)warnings.push({code,label})},task=(code,label)=>tasks.push({code,label});
 const result=(classes=[],people=[])=>({issues,warnings,tasks,classes,people,shifts,rotations,history,readyForReview:issues.length===0,canPublish:false});
 if(!obj(plan)||plan.schema!==1||!obj(source)||!date(plan.start)||!date(plan.end)||plan.end<plan.start||tick(plan.end)-tick(plan.start)>365*day||
 !['classes','people','shifts','exceptions','rotations','rotationExceptions','closed'].every(k=>Array.isArray(plan[k])&&plan[k].length<=500)||
 !['classes','people','occupied','rotationEligible'].every(k=>Array.isArray(source[k]))){err('INVALID_INPUT','日期、草稿或來源名冊格式錯誤；單次最多366日');return result()}
 const items=['classes','people','shifts','exceptions','rotations','rotationExceptions'];
 if(!items.every(k=>plan[k].every(obj))||!['classes','people','occupied','rotationEligible'].every(k=>source[k].every(obj))){err('INVALID_ROW','草稿或來源有不完整項目');return result()}
 const roomMap=new Map(), personMap=new Map();
 for(const c of source.classes){if(!goodId(c.id)||!types.includes(c.kind)||roomMap.has(key(c.kind,c.id))||!str(c.name)||typeof c.active!=='boolean'){err('BAD_SOURCE_CLASS','班級原始資料有錯');continue}roomMap.set(key(c.kind,c.id),clone(c))}
 for(const p of source.people){if(!goodId(p.id)||personMap.has(p.id)||!str(p.name)||!['staff','external'].includes(p.kind)||typeof p.active!=='boolean'){err('BAD_SOURCE_PERSON','人員原始資料有錯');continue}personMap.set(p.id,clone(p))}
 const changed=new Set(), disabled=[];
 for(const c of plan.classes){
  const k=key(c.kind,c.id), old=roomMap.get(k), label=str(c.name)||old?.name||c.id;
  if(!types.includes(c.kind)||!goodId(c.id)||changed.has(k)||!['add','edit','retire','merge'].includes(c.action)||!str(c.reason)||str(c.reason).length>500){err('INVALID_CLASS_CHANGE','班級異動需唯一識別、操作類型與原因');continue}changed.add(k);
  if(c.action==='add'&&(old||!c.id.startsWith('new-'))||c.action!=='add'&&(!old||!old.active)){err('CLASS_STATE',label+'：新增代碼或現有班級狀態不正確');continue}
  if(['retire','merge'].includes(c.action)){roomMap.set(k,{...old,active:false});disabled.push(c);history.push({kind:c.kind,id:c.id,before:clone(old),after:clone(roomMap.get(k)),effective:plan.start});continue;}
  const next={...old,...clone(c),active:true,name:str(c.name)};delete next.reason;delete next.action;
  if(!next.name||next.name.length>60||!kinds(next).includes(next.type)||!/^\d{0,8}$/.test(next.extension||'')){err('CLASS_FIELDS',label+'：名稱、類型、分機不正確');continue;}
  if(old&&old.type!==next.type){err('CLASS_TYPE_IMMUTABLE',label+'：種類變更必須新增班級後搬遷');continue;}
  if(c.kind==='aftercare'){
   if(next.type==='mixed'&&!['17:00','18:00'].includes(next.endTime)||next.type==='toddler'&&next.endTime!==null||![1,2].includes(next.slots)||!Number.isInteger(next.order)||next.order<0||!Array.isArray(next.aliases)||next.aliases.some(a=>!str(a)||str(a).length>60)||next.aliases.length>12||!goodId(next.route)){err('CARE_FIELDS',label+'：接回時段、欄位、排序、別名或延托目的班不正確');continue;}
   if(old&&old.endTime!==next.endTime){err('CARE_TIME_IMMUTABLE',label+'：接回時段變更須建立新班');continue;}
   if(old&&old.name!==next.name&&!next.aliases.some(a=>norm(a)===norm(old.name)))next.aliases.push(old.name);
   next.aliases=[...new Map(next.aliases.map(a=>[norm(a),str(a)])).values()];
   if(next.aliases.length>12)err('ALIAS_LIMIT',label+'：含原班名的別名數超過12');
   if(old&&next.slots<old.slots){
    const dep=source.dependencies?.[k];if(source.date!==plan.start||!dep||dep.verified!==true||!Number.isSafeInteger(dep.slot2)||dep.slot2<0)err('SLOT_DEP_UNKNOWN',label+'：尚未核對第二欄排班');
    else if(dep.slot2>0)err('SLOT_DEP',label+'：第二欄仍有 '+dep.slot2+' 筆現行／未來排班');
    task('SLOT_REDUCTION',label+'：縮減正式教師欄位，需核對普通與假期排班');
   }
  }
  roomMap.set(k,next);history.push({kind:c.kind,id:c.id,before:old?clone(old):null,after:clone(next),effective:plan.start});
 }
 const rooms=[...roomMap.values()], nameIndex=new Map();
 for(const c of rooms.filter(x=>x.active)){
  for(const a of [c.name,...(c.kind==='aftercare'&&Array.isArray(c.aliases)?c.aliases:[])]){
   if(!str(a))continue;const k=key(c.kind,norm(a));if(nameIndex.has(k)&&nameIndex.get(k)!==c.id)err('CLASS_ALIAS_CONFLICT',c.name+'：班名／Excel別名重複（'+a+'）');else nameIndex.set(k,c.id);
  }
  if(c.kind==='aftercare'){
   const target=roomMap.get(key('aftercare',c.route));
   if(!target?.active||target.type!==c.type||c.type==='mixed'&&target.endTime!=='18:00')err('ROUTE_INVALID',c.name+'：延托目的班未啟用、類型不同或非18點班');
  }
 }
 for(const c of disabled){
  const old=source.classes.find(x=>x.kind===c.kind&&x.id===c.id), dep=source.dependencies?.[key(c.kind,c.id)];
  if(c.action==='merge'){const target=roomMap.get(key(c.kind,c.target));if(!target?.active||target.id===c.id||target.type!==old.type||(c.kind==='aftercare'&&target.endTime!==old.endTime))err('MERGE_TARGET',old.name+'：合併目的班須為不同且同類型／時段的啟用班');}
  if(source.date!==plan.start||!dep||dep.verified!==true||!obj(dep.counts)||!Object.keys(dep.counts).length||Object.values(dep.counts).some(n=>!Number.isSafeInteger(n)||n<0))err('DEPS_UNKNOWN',old.name+'：未取得指定生效日的完整依賴檢查');
  else for(const [type,n] of Object.entries(dep.counts))if(n>0){err('LIVE_DEPENDENCY',old.name+'：'+type+' 尚有 '+n+' 筆');task('MIGRATE_DEP',old.name+'：處理 '+type+'，保留歷史後重新檢查')}
  task('RETIRE_CLASS',old.name+'：'+(c.action==='merge'?'先搬遷至指定班級再停用':'停用前清除現行及未來依賴')+'；不刪歷史、不重用原代碼');
 }
 const personChanged=new Set();
 for(const p of plan.people){
  const old=personMap.get(p.id);
  if(!goodId(p.id)||personChanged.has(p.id)||!['add','edit','retire'].includes(p.action)||!str(p.reason)||str(p.reason).length>500){err('PERSON_CHANGE','支援異動格式或原因錯誤');continue}personChanged.add(p.id);
  if(p.action==='add'){
   if(old||!p.id.startsWith('ext-')||!str(p.name)||str(p.name).length>60){err('EXTERNAL_NEW','外部支援須使用新獨立識別碼及姓名');continue;}
   personMap.set(p.id,{id:p.id,name:str(p.name),kind:'external',active:true,login:false});task('EXTERNAL_ADD',p.name+'：僅建立排班識別，不產生帳號／資料權限');
  }else if(!old||old.kind!=='external'||!old.active){err('EXTERNAL_ONLY','教師身分異動請使用人員生命週期，這裡僅管理外部支援');}
  else if(p.action==='edit'){if(!str(p.name)||str(p.name).length>60){err('EXTERNAL_NAME','外部支援姓名錯誤');continue}personMap.set(p.id,{...old,name:str(p.name)});}
  else {personMap.set(p.id,{...old,active:false});const n=source.externalDependencies?.[p.id];if(source.date!==plan.start||!Number.isSafeInteger(n)||n<0)err('EXTERNAL_DEPS_UNKNOWN',old.name+'：尚未核對未來既有支援班表');else if(n>0)err('EXTERNAL_DEPS',old.name+'：仍有 '+n+' 筆未來支援排班，須先撤換');task('EXTERNAL_RETIRE',old.name+'：停止未來排班、保留原紀錄');}
 }
 // Explicit dates; weekends may be deliberately chosen, closures never scheduled.
 const closed=new Set();
 for(const d of plan.closed){if(!date(d)||d<plan.start||d>plan.end||closed.has(d))err('CLOSED_DATE','停止服務日期錯誤或重複');else closed.add(d)}
 const dates=[];for(let t=tick(plan.start);t<=tick(plan.end);t+=day)dates.push(iso(t));
 const dayset=new Set(dates);
 if(source.modeVerified===true)for(const d of dates)if(source.modeByDate?.[d]==='closed')closed.add(d);
 if(source.modeVerified!==true||!obj(source.modeByDate)||dates.some(d=>!['regular','vacation','closed'].includes(source.modeByDate[d])))err('MODE_CALENDAR_UNVERIFIED','尚未核對逐日一般學期／寒暑假／休園模式');
 const dayRange=r=>date(r.from)&&date(r.to)&&r.from>=plan.start&&r.to<=plan.end&&r.from<=r.to;
 const validDays=v=>Array.isArray(v)&&v.length>0&&v.every(d=>Number.isInteger(d)&&d>=1&&d<=7)&&new Set(v).size===v.length;
 const activePerson=id=>personMap.get(id)?.active===true;
 const scheduled=new Map();
 function checkShift(r,d){
  const room=roomMap.get(key(r.kind,r.classId)), p=personMap.get(r.personId), start=mins(r.start),end=mins(r.end), label=d+' '+(p?.name||r.personId);
  if(!room?.active||!p?.active||!duty.includes(r.duty)||closed.has(d)){err('SHIFT_TARGET',label+'：班級、人員、服務模式或休園日不合格');return false;}
  const isCare=['aftercare','vacation_aftercare'].includes(r.duty);
  const expectedMode=r.duty.startsWith('vacation_')?'vacation':'regular';
  if(source.modeByDate?.[d]!==expectedMode){err('SHIFT_MODE',label+'：日期服務模式與班表區段不一致');return false;}
  const morningBounds=r.duty==='morning'?[mins(source.regularMorning?.start),mins(source.regularMorning?.end)]:[480,960];
  if(r.duty==='morning'&&(!morningBounds.every(Number.isFinite)||morningBounds[0]>=morningBounds[1])){err('SERVICE_WINDOW_UNKNOWN',label+'：一般學期上午支援時段須先由行政核對服務時間');return false;}
  if(r.duty==='morning'&&r.kind!=='morning'||r.duty==='aftercare'&&r.kind!=='aftercare'||r.duty==='vacation_day'&&r.kind!=='morning'||r.duty==='vacation_aftercare'&&r.kind!=='aftercare'){err('SHIFT_KIND',label+'：班級種類與工作區段不相容');return false;}
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||(isCare&&(start<960||end>1080))||(!isCare&&(start<morningBounds[0]||end>morningBounds[1]))||(isCare&&room.endTime&&end>mins(room.endTime))){err('SHIFT_TIME',label+'：支援時段須符合已核對的一般服務時段或假期08–16／16–17或18');return false;}
  if(!['support','formal'].includes(r.position)||r.position==='formal'&&(p.kind!=='staff'||!isCare||!Number.isInteger(r.slot)||r.slot<1||r.slot>room.slots)||r.position==='support'&&r.slot!==null){err('SHIFT_SLOT',label+'：支援不可借用正式教師欄位');return false;}
  if(r.position==='formal'&&!['admin','class_teacher','aftercare_teacher'].includes(p.role)){err('SHIFT_ROLE',label+'：職務無法安排正式課後班');return false;}
  if(shifts.length>=12000){if(!issues.some(x=>x.code==='SHIFT_LIMIT'))err('SHIFT_LIMIT','班表展開超過12,000筆，請縮短規劃期間或分組。');return false;}const row={...r,date:d,fromMin:start,toMin:end};shifts.push(row);return true;
 }
 for(const r of plan.shifts){
  if(!goodId(r.id)||scheduled.has(r.id)||!dayRange(r)||!validDays(r.days)||!obj(r)||!str(r.reason)||str(r.reason).length>500){err('SHIFT_RULE','重複班表識別碼、日期、星期或原因錯誤');continue;}scheduled.set(r.id,r);
  // Validate even if recurrence hits no service days.
  const applicable=dates.filter(d=>d>=r.from&&d<=r.to&&r.days.includes(wd(d))&&!closed.has(d));if(!applicable.length)err('SHIFT_EMPTY',r.id+'：指定期間沒有服務日');
 }
 const ex=new Map();
 for(const e of plan.exceptions){const r=scheduled.get(e.ruleId),k=key(e.ruleId,e.date);
  if(!r||!dayset.has(e.date)||e.date<r.from||e.date>r.to||!r.days.includes(wd(e.date))||closed.has(e.date)||ex.has(k)||!['cancel','replace'].includes(e.action)||!str(e.reason)||str(e.reason).length>500||e.action==='replace'&&!activePerson(e.personId)){err('SHIFT_EXCEPTION','單日取消／代班錯誤、重複或原班表不存在');continue}ex.set(k,e);
 }
 for(const r of scheduled.values())for(const d of dates){
  if(d<r.from||d>r.to||!r.days.includes(wd(d))||closed.has(d))continue;
  const e=ex.get(key(r.id,d));if(e?.action==='cancel')continue;checkShift(e?.action==='replace'?{...r,personId:e.personId}:r,d);
 }
 // Existing occupied shifts supplied by server must be complete, never guessed from names.
 if(source.date!==plan.start||source.end!==plan.end||source.scheduleVerified!==true)err('SCHEDULE_UNVERIFIED','尚未取得同一期間的既有排班、支援及假期班表檢查');
 const checks=[...shifts];
 for(const r of source.occupied){if(!dayset.has(r.date))continue;if(closed.has(r.date))err('CLOSED_EXISTING_SHIFT',r.date+'：休園日仍有既有排班，須另處理');const a=mins(r.start),b=mins(r.end);if(!activePerson(r.personId)||!roomMap.get(key(r.kind,r.classId))?.active||!Number.isFinite(a)||!Number.isFinite(b)||a>=b||!duty.includes(r.duty)||!['formal','support'].includes(r.position)||r.position==='formal'&&(!Number.isInteger(r.slot)||r.slot<1||r.slot>(roomMap.get(key(r.kind,r.classId))?.slots||0))){err('SOURCE_SHIFT_UNKNOWN','既有區段有未辨識人員、班級或時段／欄位，需先核對');continue;}checks.push({...r,fromMin:a,toMin:b,existing:true});}
 const byPerson=new Map(),bySlot=new Map();
 function conflicts(map,k,r,code,label){const all=map.get(k)||[];for(const x of all)if(r.fromMin<x.toMin&&x.fromMin<r.toMin&&!(x.existing&&r.existing))err(code,r.date+' '+label);all.push(r);map.set(k,all);}
 for(const r of checks){conflicts(byPerson,key(r.date,r.personId),r,'PERSON_OVERLAP',(personMap.get(r.personId)?.name||r.personId)+' 同時有重疊排班');if(r.position==='formal')conflicts(bySlot,key(r.date,r.kind,r.classId,r.slot),r,'SLOT_OVERLAP',(roomMap.get(key(r.kind,r.classId))?.name||r.classId)+' 正式欄位 '+r.slot+' 重複');}
 // Rotation is notification duty, not a new permission or physical shift.
 const eligible=new Set(source.rotationEligible.map(r=>key(r.classId,r.personId)));
 const rotRules=new Map(),rotEx=new Map(),rotDates=new Set(),rotPeople=new Set();
 for(const r of plan.rotations){
  if(!goodId(r.id)||rotRules.has(r.id)||!dayRange(r)||!date(r.anchor)||wd(r.anchor)!==1||r.anchor>r.from||!validDays(r.days)||!Array.isArray(r.cycle)||!r.cycle.length||new Set(r.cycle).size!==r.cycle.length||!roomMap.get(key('morning',r.classId))?.active||!str(r.reason)||str(r.reason).length>500||r.cycle.some(p=>!activePerson(p)||personMap.get(p)?.kind!=='staff'||personMap.get(p)?.role!=='class_teacher'||!eligible.has(key(r.classId,p)))){err('ROTATION_RULE','輪值須由已核對該班導師依固定順序、日期及週一作為起算日');continue;}rotRules.set(r.id,r);
 }
 for(const e of plan.rotationExceptions){
  const r=rotRules.get(e.ruleId),k=key(e.ruleId,e.date);
  if(!r||!dayset.has(e.date)||e.date<r.from||e.date>r.to||!r.days.includes(wd(e.date))||closed.has(e.date)||rotEx.has(k)||!activePerson(e.personId)||personMap.get(e.personId)?.role!=='class_teacher'||!eligible.has(key(r.classId,e.personId))||!str(e.reason)||str(e.reason).length>500){err('ROTATION_EXCEPTION','輪值臨時代班必須是該班已核對在職教師');continue;}rotEx.set(k,e);
 }
 for(const r of rotRules.values())for(const d of dates){if(d<r.from||d>r.to||!r.days.includes(wd(d))||closed.has(d))continue;if(source.modeByDate?.[d]!=='regular'){err('ROTATION_MODE',d+'：班導輪值僅適用一般學期，假期需專用班表');continue;}const p=rotEx.get(key(r.id,d))?.personId||r.cycle[Math.floor((tick(d)-tick(r.anchor))/(7*day))%r.cycle.length];const k=key(d,r.classId),pk=key(d,p);
  if(rotDates.has(k))err('ROTATION_DUP',d+'：同班輪值有兩個責任人');
  if(rotPeople.has(pk))err('ROTATION_MULTI_CLASS',d+'：同一人輪值多班，須人工確認安排');
  if(rotations.length>=12000){if(!issues.some(x=>x.code==='ROTATION_LIMIT'))err('ROTATION_LIMIT','輪值展開超過12,000筆，請縮短期間；');continue;}rotDates.add(k);rotPeople.add(pk);rotations.push({date:d,classId:r.classId,personId:p,ruleId:r.id});
 }
 if(plan.rotations.length&&source.rotationVerified!==true)err('ROTATION_UNVERIFIED','尚未核對現行每週輪值與日期代班');
 if(source.vacationVerified!==true||typeof source.vacationOverlap!=='boolean')err('VACATION_UNVERIFIED','尚未核對 Dot 已發布假期服務日期／班表；不可直接生效');
 if(source.vacationOverlap===true)err('VACATION_OVERLAP','異動期間碰到已發布寒暑假基準，需要透過共同營運異動重新驗證');
 if(!plan.classes.length&&!plan.people.length&&!plan.shifts.length&&!plan.rotations.length)warn('EMPTY_DRAFT','目前沒有規劃異動');
 return result(rooms,[...personMap.values()]);
}
return {blank,inspect,key};
});

// Candidate panel: mount in admin settings only after a trusted source adapter is provided.
// No direct network, credentials, publication or LINE implementation in this file.
(function(root){'use strict';
const C=root.LeyeRegistryPlanner;
function mount(container,{source,plan,api=null,testOnly=false,embedded=false,onChange=null}){
 if(!C||!container||!source||!plan)throw Error('REGISTRY_PANEL_CONFIG');
 let model=JSON.parse(JSON.stringify(plan)),result=null,dirty=false,busy=false,record=null,editing=null;
 const h=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const button=(label,fn)=>{const b=h('button',label);b.type='button';b.onclick=fn;return b;};
 const section=(title)=>{const x=h('section');x.append(h('h3',title));container.append(x);return x;};
 const status=h('p',testOnly?'虛構資料測試・不連正式平台':'草稿模式・尚未開放正式生效');status.setAttribute('role','status');
 container.replaceChildren(h('h2','班級與排班設定'),status);
 const period=section('生效期間'), fields=new Map();
 function field(parent,id,label,type='text',value='',options=[]){
  const w=h('label',label), el=h(type==='select'?'select':type==='textarea'?'textarea':'input');
  if(type!=='select'&&type!=='textarea')el.type=type;
  if(type==='select')for(const [v,t] of options){const op=h('option',t);op.value=v;el.append(op);}
  el.setAttribute('aria-label',label);el.value=value??'';w.append(el);parent.append(w);fields.set(id,el);return el;
 }
 const start=field(period,'start','開始日期','date',model.start),end=field(period,'end','結束日期','date',model.end);
 const editor=section('新增／修改班級或排班'), type=field(editor,'type','異動種類','select','classes',[['classes','一般班級／課後班'],['people','外部支援人員'],['shifts','課後／支援排班'],['exceptions','單日取消或代班'],['rotations','每週班導輪值'],['rotationExceptions','單日輪值代班'],['closed','停止服務日']]);
 const dynamic=h('div');editor.append(dynamic);
 const list=section('本次草稿'),out=section('檢查班級與排班'), store=section('草稿保存');
 if(embedded){store.hidden=true;start.disabled=true;end.disabled=true}
 const details=h('div');list.append(details);
 const report=h('div');out.append(report);
 const loadId=field(store,'loadId','已儲存草稿','select','',[['','請先更新草稿清單']]);
 function chooseDraft(row){let o=[...loadId.children].find(x=>x.value===row.id);if(!o){o=h('option',row.plan?.start+' ～ '+row.plan?.end+'｜R'+row.revision);o.value=row.id;loadId.append(o);}loadId.value=row.id;}
 const cancelReason=field(store,'cancelReason','取消原因','text','');
 const text=id=>String(fields.get(id)?.value??'').trim();
 const val=(id,v)=>{if(fields.has(id))fields.get(id).value=v??''};
 const addChoice=(items)=>[['','請選擇'],...items];
 const inspect=()=>C.inspect(model,source);
 const fresh=()=>{dirty=true;report.replaceChildren(h('p','草稿已修改，請重新檢查班級與排班。'));renderList();if(embedded&&typeof onChange==='function')onChange(JSON.parse(JSON.stringify(model)));};
 const readDate=()=>{model.start=start.value;model.end=end.value;fresh();};
 start.onchange=readDate;end.onchange=readDate;
 const activeRooms=()=>inspect().classes.filter(c=>c.active);
 const activePeople=()=>inspect().people.filter(p=>p.active);
 const id=prefix=>prefix+(root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
 function optionsRooms(kind){return addChoice(activeRooms().filter(c=>c.kind===kind).map(c=>[c.id,c.name+'｜'+c.id]));}
 function optionsPeople(){return addChoice(activePeople().map(p=>[p.id,p.name+'｜'+(p.kind==='external'?'外部支援':'在職教師')+'｜'+p.id]));}
 function days(el){return String(el).split(',').filter(x=>x.trim()).map(Number)}
 const names={classes:'班級異動',people:'外部支援',shifts:'排班規則',exceptions:'單日班表代班',rotations:'每週輪值',rotationExceptions:'單日輪值代班',closed:'停止服務日'};const actionNames={add:'新增',edit:'修改',retire:'停用',merge:'合併',replace:'代班',cancel:'取消',morning:'平日白天',aftercare:'平日課後',vacation_day:'寒暑假加托',vacation_aftercare:'寒暑假課托'};
 function form(prefill=null){
  dynamic.replaceChildren();const k=type.value;const f=(a,b,c,d,e)=>field(dynamic,a,b,c,d,e);
  const v=(k,d='')=>prefill?.[k]??d;
  if(k==='classes'){
   const kind=f('kind','班級類別','select',v('kind','morning'),[['morning','一般班級'],['aftercare','課後班']]);
   const action=f('action','操作','select',v('action','add'),[['add','新增'],['edit','修改'],['retire','停用'],['merge','合併（待搬遷）']]);
   const controls=h('div');dynamic.append(controls);
   function classFields(fill){
    controls.replaceChildren();const g=(a,b,c,d,e)=>field(controls,a,b,c,d,e);
    const ck=kind.value,act=action.value,existing=source.classes.filter(c=>c.kind===ck&&c.active);
    let target=null;
    if(act!=='add')target=g('classId','原班級','select',fill?.id||'',addChoice(existing.map(c=>[c.id,c.name+'｜'+c.id])));
    const old=fill||existing.find(c=>c.id===target?.value)||null;
    if(act==='merge')g('target','遷入班級','select',old?.target||'',optionsRooms(ck));
    if(act==='add'||act==='edit'){
     g('name','班名','text',old?.name||'');g('classType','班級種類','select',old?.type||(ck==='morning'?'混齡':'mixed'),ck==='morning'?[['混齡','混齡'],['幼幼','幼幼']]:[['mixed','混齡'],['toddler','幼幼']]);g('extension','分機','text',old?.extension||'');
     if(ck==='morning')g('english','英文班名','text',old?.english||'');
     else {g('endTime','接回時間','select',old?.endTime||'18:00',[['17:00','17:00'],['18:00','18:00'],['','幼幼依安排']]);g('slots','正式教師欄數','select',String(old?.slots||2),[['1','1'],['2','2']]);g('order','顯示排序','number',old?.order??10);g('aliases','Excel別名（逗號分隔）','text',(old?.aliases||[]).join(','));g('route','延托目的班','select',old?.route===old?.id&&old?.id?'SELF':old?.route||'', [['SELF','本班'],...optionsRooms('aftercare')]);}
    }
    if(target)target.onchange=()=>{const row=existing.find(c=>c.id===target.value);classFields(row||null)};
   }
   classFields(prefill);kind.onchange=()=>classFields(null);action.onchange=()=>classFields(null);
  }else if(k==='people'){
   const a=f('action','操作','select',v('action','add'),[['add','新增外部支援'],['edit','改名'],['retire','停止支援']]);const g=h('div');dynamic.append(g);
   function refresh(p){g.replaceChildren();if(a.value!=='add')field(g,'personId','原支援人員','select',p?.id||'',addChoice(source.people.filter(p=>p.kind==='external'&&p.active).map(p=>[p.id,p.name+'｜'+p.id])));if(a.value!=='retire')field(g,'name','人員姓名','text',p?.name||'');}
   refresh(prefill);a.onchange=()=>refresh(null); 
  }else if(k==='shifts'){
   const d=f('duty','服務區段','select',v('duty','morning'),[['morning','一般學期上午支援'],['aftercare','一般學期課後'],['vacation_day','寒暑假托育 08–16'],['vacation_aftercare','寒暑假課後']]); 
   const cls=f('classId','班級','select',v('classId'),optionsRooms(['aftercare','vacation_aftercare'].includes(d.value)?'aftercare':'morning'));
   d.onchange=()=>{cls.replaceChildren();for(const [a,b] of optionsRooms(['aftercare','vacation_aftercare'].includes(d.value)?'aftercare':'morning')){const o=h('option',b);o.value=a;cls.append(o)}val('timeStart',d.value.includes('aftercare')?'16:00':'08:00');val('timeEnd',d.value.includes('aftercare')?'18:00':'16:00')};
   f('personId','排班人員','select',v('personId'),optionsPeople());f('position','欄位','select',v('position','support'),[['support','支援'],['formal','正式課後教師']]);f('slot','正式欄位（支援不使用）','select',String(v('slot',1)),[['1','第1欄'],['2','第2欄']]);
   f('from','起日','date',v('from',model.start));f('to','迄日','date',v('to',model.end));f('days','星期（1一、2二…7日，以逗號分隔）','text',(v('days',[1,2,3,4,5])).join(','));f('timeStart','開始','time',v('start','08:00'));f('timeEnd','結束','time',v('end','16:00'));
  }else if(k==='exceptions'||k==='rotationExceptions'){
   f('ruleId','原規則','select',v('ruleId'),addChoice(model[k==='exceptions'?'shifts':'rotations'].map(r=>[r.id,r.id+'｜'+r.classId])));f('date','異動日期','date',v('date',model.start));
   if(k==='exceptions')f('action','操作','select',v('action','replace'),[['replace','指定代班'],['cancel','取消該日']]);
   f('personId','代班人員（取消不用選）','select',v('personId'),optionsPeople());
  }else if(k==='rotations'){
   f('classId','班級','select',v('classId'),optionsRooms('morning'));f('from','起日','date',v('from',model.start));f('to','迄日','date',v('to',model.end));f('anchor','輪值起算週一','date',v('anchor',model.start));f('days','星期（1–7，逗號分隔）','text',(v('days',[1,2,3,4,5])).join(','));
   const info=h('p','依序選擇導師（最多8位；未使用欄位留空；必須為該班已核對導師）');dynamic.append(info);
   for(let n=0;n<8;n++)f('cycle'+n,'第'+(n+1)+'位','select',prefill?.cycle?.[n]||'',optionsPeople());
  }else f('date','停止服務日','date',typeof prefill==='string'?prefill:model.start);
  if(k!=='closed')f('reason','異動原因','textarea',v('reason'));
  dynamic.append(button(editing?'更新此項':'加入草稿',add));
 }
 function add(){
  const k=type.value,old=editing?.k===k?model[k][editing.i]:null,r={reason:text('reason')};let x;
  if(k==='classes'){
   r.kind=text('kind');r.action=text('action');r.id=r.action==='add'?(old?.id||id('new-')):text('classId');
   if(r.action==='merge')r.target=text('target');
   if(['add','edit'].includes(r.action)){
    Object.assign(r,{name:text('name'),type:text('classType'),extension:text('extension')});if(r.kind==='morning')r.english=text('english');else Object.assign(r,{endTime:text('endTime')||null,slots:Number(text('slots')),order:Number(text('order')),aliases:text('aliases').split(',').map(x=>x.trim()).filter(Boolean),route:text('route')==='SELF'?r.id:text('route')});
   }x=r;
  }else if(k==='people'){Object.assign(r,{action:text('action'),id:text('action')==='add'?(old?.id||id('ext-')):text('personId')});if(r.action!=='retire')r.name=text('name');x=r;}
  else if(k==='shifts'){const d=text('duty');x={...r,id:old?.id||id('shift-'),duty:d,kind:d.includes('aftercare')?'aftercare':'morning',classId:text('classId'),personId:text('personId'),position:text('position'),slot:text('position')==='formal'?Number(text('slot')):null,from:text('from'),to:text('to'),days:days(text('days')),start:text('timeStart'),end:text('timeEnd')};}
  else if(k==='rotations')x={...r,id:old?.id||id('rot-'),classId:text('classId'),from:text('from'),to:text('to'),anchor:text('anchor'),days:days(text('days')),cycle:Array.from({length:8},(_,i)=>text('cycle'+i)).filter(Boolean)};
  else if(k==='exceptions')x={...r,ruleId:text('ruleId'),date:text('date'),action:text('action'),...(text('action')==='replace'?{personId:text('personId')}:{})};
  else if(k==='rotationExceptions')x={...r,ruleId:text('ruleId'),date:text('date'),personId:text('personId')};
  else x=text('date');
  if(k!=='closed'&&!r.reason){status.textContent='請填寫異動原因';return;}
  if(old!==null&&editing)model[k][editing.i]=x;else model[k].push(x);editing=null;fresh();form();status.textContent='已加入草稿，尚未生效';
 }
 function renderList(){details.replaceChildren();for(const [k,n] of Object.entries(names))for(let i=0;i<model[k].length;i++){
  const x=model[k][i],row=h('article');row.append(h('strong',n+'｜'+(typeof x==='string'?x:x.name||x.classId||x.ruleId||x.id)),h('p',typeof x==='string'?'':[(actionNames[x.action||x.duty]||''),x.from&&x.to?x.from+' ～ '+x.to:x.date||'',x.reason||''].filter(Boolean).join(' · ')),button('編輯',()=>{editing={k,i};type.value=k;form(x)}),button('移除異動',()=>{model[k].splice(i,1);editing=null;fresh();form()}));details.append(row);}
  if(!details.children.length)details.append(h('p','尚無異動項目'));
 }
 type.onchange=()=>{editing=null;form()};
 function preview(){result=inspect();report.replaceChildren(h('p',result.readyForReview?'草稿預檢無已知阻擋；仍不可正式發布':'仍有 '+result.issues.length+' 項必須處理'),h('p','班級 '+result.classes.filter(x=>x.active).length+'｜展開排班 '+result.shifts.length+'｜輪值 '+result.rotations.length));
  for(const item of [...result.issues,...result.warnings,...result.tasks])report.append(h('p',item.label));
  const table=h('table'),head=h('tr');for(const x of ['日期','班級','人員','時段'])head.append(h('th',x));table.append(head);
  for(const s of result.shifts.slice(0,100)){const tr=h('tr');for(const x of [s.date,result.classes.find(c=>c.id===s.classId&&c.kind===s.kind)?.name||s.classId,result.people.find(p=>p.id===s.personId)?.name||s.personId,s.start+'–'+s.end])tr.append(h('td',x));table.append(tr)}
  if(result.shifts.length)report.append(table);if(result.shifts.length>100)report.append(h('p','預覽前100筆，其餘已納入檢查。'));return result;
 }
 out.insertBefore(button('檢查班級與排班',preview),report);
 async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status.textContent='操作未完成：'+(e?.message==='DRAFT_CHANGED_RELOAD'?'草稿被其他行政更新，請重新載入':globalThis.leyeUiMessage?.(e)||'無法連線，請重新整理。')}finally{busy=false;}}
 store.append(button('更新草稿清單',()=>run(async()=>{if(!api?.list)throw Error('尚未串接行政草稿清單');const rows=await api.list();if(!Array.isArray(rows))throw Error('草稿清單格式錯誤');const current=record?.id||'';loadId.replaceChildren();const blank=h('option','請選擇草稿');blank.value='';loadId.append(blank);for(const r of rows){const o=h('option',r.start+' ～ '+r.end+'｜R'+r.revision+'｜'+(r.status==='cancelled'?'已取消':'草稿'));o.value=r.id;loadId.append(o);}loadId.value=current;status.textContent='已更新草稿清單';})),button('儲存草稿',()=>run(async()=>{if(!api)throw Error('尚未串接行政草稿資料庫');if(record?.status==='cancelled')throw Error('草稿已取消，請另建新草稿');const row=await api.save(record?.id||root.crypto.randomUUID(),record?.revision||0,JSON.parse(JSON.stringify(model)));record=row;dirty=false;chooseDraft(row);status.textContent='已儲存草稿 R'+row.revision+'，尚未生效';})),button('載入草稿',()=>run(async()=>{if(!api)throw Error('尚未串接行政草稿資料庫');if(dirty)throw Error('請先儲存或使用「放棄未存變更」');if(!loadId.value)throw Error('請選擇已儲存草稿');const row=await api.get(loadId.value);record=row;model=JSON.parse(JSON.stringify(row.plan));start.value=model.start;end.value=model.end;editing=null;renderList();form();report.replaceChildren(h('p','請重新預檢'));status.textContent='已載入 '+row.status+' 草稿 R'+row.revision;})),button('放棄未存變更',()=>{model=JSON.parse(JSON.stringify(record?.plan||plan));dirty=false;start.value=model.start;end.value=model.end;editing=null;renderList();form();report.replaceChildren(h('p','請重新預檢'));status.textContent='已還原本次未存變更';}),button('另建新草稿',()=>{if(dirty){status.textContent='請先儲存或放棄變更';return;}record=null;loadId.value='';model=C.blank(start.value,end.value);renderList();form();report.replaceChildren(h('p','請重新預檢'));}),button('取消已儲存草稿',()=>run(async()=>{if(!api||!record||dirty||!cancelReason.value.trim())throw Error('請先儲存／載入並填寫取消原因');record={...record,...await api.cancel(record.id,record.revision,cancelReason.value.trim())};status.textContent='已取消草稿；歷史版本保留';})));
 renderList();form();
 return {preview,getPlan:()=>JSON.parse(JSON.stringify(model))};
}
root.LeyeRegistryPanel={mount};
})(globalThis);

// Draft-only transition model. No database or LINE operations.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeTermTransition=api})(globalThis,function(){
'use strict';
const own=(o,k)=>Object.hasOwn(o||{},k),fail=m=>{throw Error(m)},clone=x=>JSON.parse(JSON.stringify(x)),norm=x=>String(x??'').normalize('NFKC').trim(),uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x),date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const CATEGORIES={children:'幼生異動',morning:'白天班級',teachers:'班級導師／教師身分',careRoster:'課後名單',careClasses:'課後班級',guardians:'家長重新綁定',other:'排班與其他設定'};
const AGE={'幼':'幼幼班','幼幼':'幼幼班','幼幼班':'幼幼班','小':'小班','小班':'小班','中':'中班','中班':'中班','大':'大班','大班':'大班'};
const EXCEPTIONS={pending:'緩讀／留園待確認',approved_pending_placement:'暫緩入學已核定・園所待確認',approved_this_school:'暫緩入學已核定・續讀本園',other_confirmed_retained:'其他已確認續讀'};
function hasEdits(b){return Object.keys(b.term.children).length+Object.keys(b.term.staff).length+b.term.newChildren.length+b.term.newStaff.length+Object.values(b.registry).filter(Array.isArray).reduce((s,x)=>s+x.length,0)>0}
function configure(b,mode,decision,sourceEnd,selected){
 if(!['semester','school_year'].includes(mode)||!['none','change'].includes(decision)||mode==='school_year'&&decision!=='change'||!date(sourceEnd)||sourceEnd>=b.term.start)fail('請核對前一學期結束日及轉換類型');
 if((sourceEnd==='2027-01-20'&&mode!=='semester')||(sourceEnd==='2027-06-30'&&mode!=='school_year')||(b.term.start==='2027-02-11'&&(mode!=='semester'||sourceEnd!=='2027-01-20')))fail('所選官方學期的接續類型或結束日不一致。');
 if(decision==='none'&&hasEdits(b))fail('草稿已有異動；請先移除異動項目，才能確認無需異動。');
 const old=b.transition;if(old&&(old.sourceEnd!==sourceEnd||old.mode!==mode)&&(old.batchGraduateIds.length||Object.keys(old.exceptions).length||Object.keys(old.gradeByChild).length))fail('已經匯入年齡組或登記例外，不能直接變更前學期日期／類型。請另建正確草稿。');
 if(Object.entries(b.term.children).some(([id,x])=>x.action==='graduate'&&(!old||mode!=='school_year'||!old.batchGraduateIds.includes(id)||old.gradeByChild[id]!=='大班'||own(old.exceptions,id))))fail('已有未核對的畢業異動，請先移除，再透過大班畢業區確認。');
 const keys=mode==='school_year'?Object.keys(CATEGORIES):decision==='none'?[]:[...new Set(selected)].filter(k=>own(CATEGORIES,k));
 if(decision==='change'&&!keys.length)fail('至少選擇要異動的一個項目。');
 b.transition={schema:2,mode,decision,sourceEnd,items:Object.fromEntries(keys.map(k=>[k,'pending'])),guardianPlan:mode==='school_year'?'rebind':'keep',gradeByChild:old?.gradeByChild??{},gradeSource:old?.gradeSource??'none',exceptions:old?.exceptions??{},batchGraduateIds:old?.batchGraduateIds??[],graduationDate:sourceEnd,exitDate:old?.mode===mode&&old?.sourceEnd===sourceEnd?old.exitDate:null};
 // No implicit official transfer/termination date. A later authority-backed stage is required.
}
function onEdit(b){const t=b.transition;if(!t)return;
 if(t.decision==='none'&&hasEdits(b))t.decision='change';
 const mark=k=>{t.items[k]='pending'};
 if(Object.keys(b.term.children).length&&(!own(t.items,'children')&&!own(t.items,'careRoster'))||b.term.newChildren.length)mark('children');
 if(Object.keys(b.term.staff).length||b.term.newStaff.length)mark('teachers');
 if(b.registry.classes.some(x=>x.kind==='morning'))mark('morning');
 if(b.registry.classes.some(x=>x.kind==='aftercare'))mark('careClasses');
 if(['people','shifts','exceptions','rotations','rotationExceptions','closed'].some(k=>b.registry[k].length))mark('other');
 for(const k of Object.keys(t.items))mark(k);
 t.batchGraduateIds=t.batchGraduateIds.filter(id=>b.term.children[id]?.action==='graduate');for(const [id,x] of Object.entries(b.term.children))if(x.action==='graduate'&&(t.mode!=='school_year'||!t.batchGraduateIds.includes(id)||t.gradeByChild[id]!=='大班'||own(t.exceptions,id)))fail('畢業請透過大班畢業區，先核對年齡組及留園例外。');for(const id of Object.keys(t.exceptions))if(['graduate','exit'].includes(b.term.children[id]?.action))fail('此幼兒有留園例外，請先依法核對，不可直接畢業或轉出。')
 }
function gradeRows(matrix,refs){
 if(!Array.isArray(matrix)||!matrix.length||matrix.length>2001)fail('年齡組名冊無資料或超過2000列');
 const header=(matrix[0]||[]).map(norm),find=keys=>header.findIndex(k=>keys.includes(k));
 if(new Set(header.filter(Boolean)).size!==header.filter(Boolean).length)fail('欄位名稱重複');
 const n=find(['幼兒姓名','幼生姓名','姓名']),c=find(['校內識別碼','幼兒編號','學號']),g=find(['年齡組','年級','年齡班','年段','組別']);
 if(n<0||c<0)fail('名冊需有幼兒姓名及校內識別碼，不能只按姓名猜測');
 const known=refs.children.filter(x=>x.active===true),out={},seen=new Set();
 for(const [i,row] of matrix.slice(1).entries()){
  if(!row.some(x=>norm(x)))continue;
  const name=norm(row[n]),code=norm(row[c]),suffix=name.match(/\(([大中小幼]|幼幼)(?:班)?\)$/),plain=suffix?name.slice(0,suffix.index).trim():name;
  const column=g<0?'':norm(row[g]),grade=AGE[column]||(!column&&suffix?AGE[suffix[1]]:null);
  if(!name||!code||!grade||column&&!own(AGE,column)||suffix&&grade!==AGE[suffix[1]])fail('第 '+(i+2)+' 列：姓名、校內識別碼或年齡組不明確');
  const hits=known.filter(x=>norm(x.school_code)===code);
  if(hits.length!==1||norm(hits[0].name)!==plain||!uuid(hits[0].id)||seen.has(hits[0].id))fail('第 '+(i+2)+' 列：校內識別碼與姓名不符、重複或非在園幼兒');
  const id=hits[0].id;seen.add(id);out[id]=grade;
 }
 if(!seen.size)fail('名冊無可辨識資料');return out;
}
function assertTransition(b){if(!b.transition||b.transition.mode!=='school_year'||b.transition.decision!=='change')fail('請先設定跨學年交接');return b.transition}
function replaceGrades(b,grades,refs){
 const t=assertTransition(b);if(!grades||typeof grades!=='object'||Array.isArray(grades)||!Object.keys(grades).length||Object.keys(grades).length>1000)fail('年齡組資料錯誤');
 const active=new Set(refs.children.filter(x=>x.active===true).map(x=>x.id));
 for(const [id,a] of Object.entries(grades))if(!active.has(id)||!uuid(id)||!Object.values(AGE).includes(a))fail('年齡組名冊已不是目前有效資料');
 for(const id of [...t.batchGraduateIds,...Object.keys(t.exceptions)])if(grades[id]!=='大班')fail('目前有畢業或留園例外，請先核對新舊年齡組名冊');
 t.gradeByChild=clone(grades);t.gradeSource='roster_excel';t.items.children='pending';
}
function setException(b,id,status,refs){
 const t=assertTransition(b);if(!refs.children.some(x=>x.id===id&&x.active===true)||t.gradeByChild[id]!=='大班'||!own(EXCEPTIONS,status))fail('請選擇已核對的大班幼兒及有效例外狀態');
 const old=b.term.children[id];if(old&&['graduate','exit'].includes(old.action)){
  // An exception is explicit and prevents any future bulk-graduation. Remove the planned graduation only, never other exit records.
  if(old.action==='exit')fail('已有轉出異動，請先由行政核對並移除。');
  delete b.term.children[id];t.batchGraduateIds=t.batchGraduateIds.filter(x=>x!==id);
 }
 t.exceptions[id]=status;t.items.children='pending';
}
function clearException(b,id){const t=assertTransition(b);if(!own(t.exceptions,id))fail('無留園例外');delete t.exceptions[id];t.items.children='pending'}
function eligible(b,refs){
 const t=assertTransition(b);
 return refs.children.filter(x=>x.active===true&&t.gradeByChild[x.id]==='大班'&&!own(t.exceptions,x.id)&&(!own(b.term.children,x.id)||b.term.children[x.id].action==='graduate')).map(x=>x.id)
}
function applyGraduation(b,ids,refs){
 const t=assertTransition(b);if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)fail('請至少選擇一位大班幼兒');
 const available=new Set(eligible(b,refs));for(const id of ids)if(!available.has(id))fail('名單含不符合資格或異動衝突的幼兒，請重新核對。');
 for(const id of ids){b.term.children[id]={action:'graduate'};if(!t.batchGraduateIds.includes(id))t.batchGraduateIds.push(id)}
 t.items.children='pending';t.graduationDate=t.sourceEnd;
}
return {CATEGORIES,AGE,EXCEPTIONS,hasEdits,configure,onEdit,gradeRows,replaceGrades,setException,clearException,eligible,applyGraduation};
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeHandoverDraftWorkspace=api})(globalThis,function(){
'use strict';
const clone=x=>JSON.parse(JSON.stringify(x)),fail=x=>{throw Error(x)},isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const validPeriod=(s,e)=>isDate(s)&&isDate(e)&&s<=e&&(Date.parse(e)-Date.parse(s))/86400000<=365;
const uuid=()=>globalThis.crypto.randomUUID();
function blank(title,start,end){if(!validPeriod(start,end)||typeof title!=='string'||!title.trim()||title.length>120)fail('INVALID_PERIOD');
return {term:{schema:1,title:title.trim(),start,end,children:{},staff:{},newChildren:[],newStaff:[]},registry:{schema:1,start,end,classes:[],people:[],shifts:[],exceptions:[],rotations:[],rotationExceptions:[],closed:[]},guardianSetup:{}}}
function createRPC(client,{enabled=false}={}){
 async function call(name,args={}){if(!enabled)fail('DRAFT_ACCESS_CLOSED');const {data,error}=await client.rpc('leye_handover_draft_'+name,args);if(error){const code=['DRAFT_CHANGED_RELOAD','DRAFT_PERIOD_OVERLAP','DRAFT_CANCELLED','DRAFT_ACCESS_CLOSED','ADMIN_ONLY','INVALID_DRAFT','DRAFT_NOT_FOUND'].find(x=>(error.message||'').includes(x));fail(code||'REQUEST_FAILED')}if(data==null)fail('REQUEST_FAILED');return data}
 async function scheduleCall(name,args){if(!enabled)fail('DRAFT_ACCESS_CLOSED');const {data,error}=await client.rpc('leye_term_schedule_'+name+'_v1',args);if(error){const codes=['DRAFT_CHANGED_RELOAD','DRAFT_ACCESS_CLOSED','ADMIN_ONLY','TERM_CHANGES_NOT_READY','INVALID_PREPARE_DATE','OFFICIAL_TERM_NOT_MATCHED','FIXED_CARE_CHANGED','SCHEDULE_EXISTS','SCHEDULE_CANCEL_NOT_AVAILABLE'];fail(codes.find(x=>String(error.message||'').includes(x))||'REQUEST_FAILED')}if(!data||typeof data.state!=='string')fail('INVALID_RESPONSE');return data}
 return {list:()=>call('list'),get:id=>call('get',{p_id:id}),save:(id,revision,bundle)=>call('save',{p_id:id,p_revision:revision,p_bundle:bundle}),cancel:(id,revision,reason)=>call('cancel',{p_id:id,p_revision:revision,p_reason:reason}),review:(id,revision)=>call('review',{p_id:id,p_revision:revision}),
 scheduleGet:id=>scheduleCall('get',{p_draft:id}),scheduleConfirm:(id,rev,prepare)=>scheduleCall('confirm',{p_draft:id,p_revision:rev,p_prepare:prepare}),scheduleCancel:(id,plan)=>scheduleCall('cancel',{p_draft:id,p_id:plan})};
}
function controller(api,{makeId=uuid}={}){
 let record=null,dirty=false,review=null,busy=false,epoch=0;
 const state=()=>({record:record&&clone(record),dirty,review:review&&clone(review),busy});
 function mutate(f,metadata=false){if(busy)fail('BUSY');if(!record||record.status!=='draft')fail('DRAFT_NOT_EDITABLE');const b=clone(record.bundle);f(b);if(!metadata&&b.transition)globalThis.LeyeTermTransition.onEdit(b);record.bundle=b;dirty=true;review=null;epoch++}
 function newDraft(title,start,end){if(busy||dirty)fail('UNSAVED_CHANGES');record={id:makeId(),revision:0,status:'draft',bundle:blank(title,start,end),canPublish:false};dirty=true;review=null;epoch++;return state()}
 async function operation(f){if(busy)fail('BUSY');busy=true;const ticket=++epoch;try{return await f(ticket)}finally{busy=false}}
 function ensure(ticket){if(ticket!==epoch)fail('SESSION_OR_SELECTION_CHANGED')}
 function validateReply(r,id,rev,status){if(!r||r.id!==id||r.revision!==rev||r.status!==status||r.canPublish!==false)fail('UNSAFE_RESPONSE')}
 async function load(id){if(dirty)fail('UNSAVED_CHANGES');return operation(async(ticket)=>{const r=await api.get(id);ensure(ticket);if(!r||r.id!==id||!Number.isSafeInteger(r.revision)||r.revision<1||!['draft','cancelled'].includes(r.status)||r.canPublish!==false||!r.bundle?.term||!r.bundle?.registry)fail('INVALID_RESPONSE');record=clone(r);dirty=false;review=null;return state()})}
 async function save(){if(!record||record.status!=='draft')fail('DRAFT_NOT_EDITABLE');return operation(async(ticket)=>{const r=record;const v=await api.save(r.id,r.revision,clone(r.bundle));ensure(ticket);validateReply(v,r.id,r.revision+1,'draft');record={...r,revision:v.revision};dirty=false;review=null;return state()})}
 async function cancel(reason){if(!record||record.revision<1||record.status!=='draft'||dirty)fail('SAVE_OR_DISCARD_FIRST');if(typeof reason!=='string'||!reason.trim()||reason.length>500)fail('INVALID_CANCEL');return operation(async(ticket)=>{const r=record;const v=await api.cancel(r.id,r.revision,reason.trim());ensure(ticket);validateReply(v,r.id,r.revision+1,'cancelled');record={...r,revision:v.revision,status:'cancelled'};review=null;return state()})}
 async function check(){if(!record||record.revision<1||dirty||record.status!=='draft')fail('SAVE_OR_DISCARD_FIRST');return operation(async(ticket)=>{const v=await api.review(record.id,record.revision);ensure(ticket);if(!v||v.id!==record.id||v.revision!==record.revision||v.complete!==false||v.canPublish!==false||typeof v.sourceChanged!=='boolean'||!Array.isArray(v.unknowns))fail('UNSAFE_RESPONSE');review=clone(v);return state()})}
 function discard(){if(busy)fail('BUSY');record=null;dirty=false;review=null;epoch++}
 function invalidate(){record=null;dirty=false;review=null;epoch++}
 function period(title,start,end){if(!validPeriod(start,end)||!title.trim()||title.length>120)fail('INVALID_PERIOD');mutate(b=>{if(b.transition&&(start!==b.term.start||end!==b.term.end))fail('已有學期轉換設定，不能直接修改目標日期');b.term.title=title.trim();b.term.start=b.registry.start=start;b.term.end=b.registry.end=end})}
 function setChild(id,r){if(!/^[\da-f-]{36}$/i.test(id)||!['keep','transfer','graduate','exit'].includes(r.action))fail('INVALID_CHILD');mutate(b=>{b.term.children[id]=clone(r)})}
 function setStaff(id,r){if(!/^[\da-f-]{36}$/i.test(id)||!['keep','edit','leave'].includes(r.action))fail('INVALID_STAFF');mutate(b=>{b.term.staff[id]=clone(r)})}
 function newChild(r,guardians=['parent']){const id='new-child-'+makeId();mutate(b=>{b.term.newChildren.push({...clone(r),draftId:id});b.guardianSetup[id]=clone(guardians)});return id}
 function newStaff(r){const id='new-staff-'+makeId();mutate(b=>b.term.newStaff.push({...clone(r),draftId:id}));return id}
 function setRegistry(registry){if(registry?.start!==record?.bundle.term.start||registry?.end!==record?.bundle.term.end)fail('MISMATCH_PERIOD');mutate(b=>{b.registry=clone(registry)})}
 function importNextCare(ref,flags,rows){mutate(b=>globalThis.LeyeNextTermCare.apply(b,ref,flags,rows))}
 function importChildren(rows){if(!Array.isArray(rows)||!rows.length||rows.length>2000)fail('INVALID_IMPORT');mutate(b=>{for(const r of rows){if(r.kind==='existing'){if(Object.hasOwn(b.term.children,r.id)||!['keep','transfer','graduate','exit'].includes(r.shape.action))fail('IMPORT_CONFLICT');b.term.children[r.id]=clone(r.shape)}else if(r.kind==='new'){if(b.term.newChildren.some(x=>x.code===r.shape.code))fail('IMPORT_CONFLICT');const id='new-child-'+makeId();b.term.newChildren.push({...clone(r.shape),draftId:id});b.guardianSetup[id]=['parent']}else fail('INVALID_IMPORT')}})}
 function remove(type,id){mutate(b=>{if(['children','staff'].includes(type))delete b.term[type][id];else if(['newChildren','newStaff'].includes(type)){b.term[type]=b.term[type].filter(x=>x.draftId!==id);if(type==='newChildren')delete b.guardianSetup[id]}else fail('INVALID_TYPE')})}
 function configureTransition(mode,decision,sourceEnd,selected){mutate(b=>globalThis.LeyeTermTransition.configure(b,mode,decision,sourceEnd,selected),true)}
 function reviewTransition(key,status){mutate(b=>{if(!b.transition||!Object.hasOwn(b.transition.items,key)||!['pending','reviewed'].includes(status))fail('INVALID_TRANSITION_REVIEW');b.transition.items[key]=status},true)}
 function replaceGradeRoster(grades,refs){mutate(b=>globalThis.LeyeTermTransition.replaceGrades(b,grades,refs),true)}
 function setGraduationException(id,status,refs){mutate(b=>globalThis.LeyeTermTransition.setException(b,id,status,refs),true)}
 function clearGraduationException(id){mutate(b=>globalThis.LeyeTermTransition.clearException(b,id),true)}
 function batchGraduate(ids,refs){mutate(b=>globalThis.LeyeTermTransition.applyGraduation(b,ids,refs),true)}
 function setProposedExitDate(date){mutate(b=>{const t=b.transition;if(!t||t.mode!=='school_year'||date&&(date<t.graduationDate||date>=b.term.start||!isDate(date)))fail('請核對轉出日：不可早於課程結束或晚於新學期開始。');t.exitDate=date||null;t.items.children='pending'},true)}
 return {state,newDraft,load,save,cancel,check,discard,invalidate,period,setChild,setStaff,newChild,newStaff,setRegistry,importChildren,importNextCare,remove,configureTransition,reviewTransition,replaceGradeRoster,setGraduationException,clearGraduationException,batchGraduate,setProposedExitDate,list:()=>api.list()};
}
return {blank,createRPC,controller,validPeriod};
});

(function(root){'use strict';
const messages={INVALID_PERSON:'請選擇或填寫幼兒／教師姓名',INVALID_CHILD:'幼兒資料不完整，請重新選擇',INVALID_STAFF:'教師資料不完整，請重新選擇',INVALID_IMPORT:'匯入資料格式錯誤，請重新核對',IMPORT_CONFLICT:'名冊已有相同異動，請先核對後再匯入',IMPORT_STALE:'草稿已變更，請重新上傳名冊',INVALID_CANCEL:'請填寫取消原因（最多 500 字）',BUSY:'正在處理，請稍候',SESSION_OR_SELECTION_CHANGED:'登入狀態或草稿已變更，請重新讀取',UNSAFE_RESPONSE:'未能確認安全的儲存結果，請重新讀取草稿',INVALID_RESPONSE:'草稿資料格式有誤，請重新讀取',DRAFT_NOT_FOUND:'查無草稿，請更新草稿清單',DRAFT_CANCELLED:'此草稿已取消，不可編輯',INVALID_DRAFT:'草稿資料有誤，請核對','畢業請透過大班畢業區，先核對年齡組及留園例外。':'畢業請透過大班畢業區，先核對年齡組及留園例外。','畢業請改由大班畢業區確認，匯入名冊不可直接標記畢業。':'畢業請改由大班畢業區確認，匯入名冊不可直接標記畢業。',ADMIN_ONLY:'僅有效的在職行政可以操作',DRAFT_ACCESS_CLOSED:'行政草稿尚未開放',DRAFT_CHANGED_RELOAD:'另一位行政已更新，請放棄本機變更後重新載入',DRAFT_PERIOD_OVERLAP:'期間與其他未取消草稿重疊',UNSAVED_CHANGES:'請先儲存或放棄未存變更',SAVE_OR_DISCARD_FIRST:'請先儲存或放棄未存變更',INVALID_PERIOD:'請確認名稱及日期',DRAFT_NOT_EDITABLE:'此草稿不能編輯',REQUEST_FAILED:'操作失敗，請重新載入',REFERENCE_PERIOD_MISMATCH:'草稿期間與參考資料不同，請先放棄本機變更並重新選擇日期'};
// Embed a compact transition step and grade-preview panel in the existing draft editor.
function mountTransitionPanel(container,{C,refs,referencePeriod,field,h,b,err,stat,show}){
 const T=root.LeyeTermTransition,state=C.state(),bundle=state.record.bundle,t=bundle.transition;
 const title=h('h3','2. 選擇轉換方式'),wrap=h('section');wrap.className='termStep';wrap.append(title,h('p','課後每學期重新編班；其他項目有變更才勾選。跨學年須另確認畢業、新生與教師。'));
 container.append(wrap);const line=h('div');wrap.append(line);
 const mode=field(line,'轉換方式','select',[['','請選擇'],['semester','上學期換下學期'],['school_year','下學期換新學年']],t?.mode||(referencePeriod?.title==='115學年度第二學期'?'semester':''));
 const source=field(line,'上個學期最後上課日','date',[],t?.sourceEnd||(mode.value==='semester'?'2027-01-20':''));
 const prior=field(line,'選擇上個學期','select',[['','手動調整'],['2027-01-20','115上學期（1/20）'],['2027-06-30','115下學期（6/30）']],source.value);
 prior.onchange=()=>{if(prior.value)source.value=prior.value};
 const choice=field(line,'有沒有名冊或班級異動？','select',[['','請選擇'],['none','無需異動'],['change','需要異動']],t?.decision||(mode.value?'change':''));
 const checks=h('div');checks.className='termChecks';wrap.append(checks);
 function drawChecks(){
  checks.replaceChildren();choice.disabled=mode.value==='school_year';if(choice.disabled)choice.value='change';
  if(!mode.value||choice.value!=='change'){updateTransitionButton();return;}
  checks.append(h('p',mode.value==='school_year'?'跨學年：必要項目均須核對，僅處理有差異的內容。':'勾選本期需要調整的項目。'));
  for(const [key,name] of Object.entries(T.CATEGORIES)){const lab=h('label'),input=h('input');input.type='checkbox';input.setAttribute('aria-label',name);input.dataset.transitionKey=key;input.checked=mode.value==='school_year'||!!t?.items?.[key]||(['careRoster','careClasses'].includes(key)&&(!t||t.decision==='none'));input.disabled=mode.value==='school_year';lab.append(input,h('span',name));checks.append(lab);input.onchange=updateTransitionButton}updateTransitionButton()
 }
 let transitionButton=null;function updateTransitionButton(){if(transitionButton)transitionButton.disabled=!mode.value||!choice.value||!source.value||!root.LeyeHandoverDraftWorkspace.validPeriod(source.value,source.value)||source.value>=bundle.term.start||(choice.value==='change'&&!checks.querySelector('[data-transition-key]:checked'));}
 mode.onchange=()=>{if(!t&&mode.value==='school_year'&&bundle.term.start>'2027-06-30'&&bundle.term.start<'2027-10-01'){source.value='2027-06-30';prior.value='2027-06-30'}drawChecks()};source.oninput=updateTransitionButton;prior.onchange=()=>{if(prior.value)source.value=prior.value;updateTransitionButton()};choice.onchange=drawChecks;drawChecks();
 transitionButton=b('確認轉換方式',()=>{try{C.configureTransition(mode.value,choice.value,source.value,[...checks.querySelectorAll('[data-transition-key]:checked')].map(x=>x.dataset.transitionKey));show();stat.textContent='轉換方式已記錄，請再儲存草稿。'}catch(e){err(e)}});transitionButton.className='btn btnBlue';wrap.append(transitionButton);updateTransitionButton();
 if(!t){wrap.append(h('p','請先確認轉換方式，再處理名冊異動。'));return}if(t.decision==='none'&&t.mode==='semester'){const reclass=b('開始下學期課後重新編班',()=>{try{C.configureTransition(t.mode,'change',t.sourceEnd,['careRoster','careClasses']);show();stat.textContent='已改為課後重新編班草稿，請核對班級與名冊後儲存。'}catch(e){err(e)}});reclass.className='btn btnBlue';wrap.append(h('p','目前草稿仍設為無需異動。依本園每學期重新編班的作法，請從下方開始。'),reclass);}
 const statuses=h('details');statuses.append(h('summary','逐項確認異動（行政核對）'));
 if(!Object.keys(t.items).length)statuses.append(h('p','已選無需名冊異動；系統仍須核對日期、班表、正確通知及一般營運來源。'));
 for(const [k,value] of Object.entries(t.items)){let row=h('div');row.append(h('span',T.CATEGORIES[k]+'：'+(value==='reviewed'?'行政已確認':'待確認')),b(value==='reviewed'?'改回待確認':'確認無誤',()=>{try{C.reviewTransition(k,value==='reviewed'?'pending':'reviewed');show()}catch(e){stat.textContent=(globalThis.leyeUiMessage?.(e)||'操作未完成，請重新核對。')}}));statuses.append(row)}
 wrap.append(statuses);
 if(t.mode!=='school_year')return;
 const grad=h('section');grad.append(h('h3','3. 大班畢業與緩讀'),h('p','先上傳年齡組名冊，再確認緩讀或留園幼兒，最後全選可畢業大班。轉出、轉班及留園例外不會被覆蓋。'));
 wrap.append(grad);
 const template=b('下載年齡組範本',()=>{if(typeof XLSX==='undefined'){stat.textContent='Excel 元件尚未載入';return}const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['幼兒姓名','校內識別碼','年齡組']]),'年齡組名冊');XLSX.writeFile(book,'年齡組名冊範本.xlsx')});
 const file=h('input');file.type='file';file.accept='.xlsx,.xls';file.setAttribute('aria-label','年齡組 Excel 名冊');let pending=null;const gradeOut=h('p'),gradeApply=b('確認年齡組名冊',()=>{try{if(!pending||pending.basis!==JSON.stringify(C.state().record.bundle))throw Error('草稿已異動，請重新匯入年齡組名冊');C.replaceGradeRoster(pending.grades,refs);show();stat.textContent='已載入年齡組草稿。未列入者不視為大班，不會自動畢業。'}catch(e){gradeOut.textContent=(globalThis.leyeUiMessage?.(e)||'操作未完成，請重新核對。')}});gradeApply.disabled=true;
 file.onchange=async()=>{pending=null;gradeApply.disabled=true;const basis=JSON.stringify(C.state().record.bundle);try{if(!file.files?.[0]||file.files[0].size>2*1024*1024||typeof XLSX==='undefined')throw Error('請選擇2MB以內Excel');const book=XLSX.read(await file.files[0].arrayBuffer(),{type:'array'});if(basis!==JSON.stringify(C.state().record.bundle))throw Error('草稿已修改，請重新匯入');const sheets=book.SheetNames.filter(n=>n!=='填寫說明');if(sheets.length!==1)throw Error('請使用單一已核對的年齡組工作表');const grades=T.gradeRows(XLSX.utils.sheet_to_json(book.Sheets[sheets[0]],{header:1,raw:false,defval:''}),refs);const count=Object.values(grades).filter(x=>x==='大班').length;pending={basis,grades};gradeOut.textContent='已辨識 '+Object.keys(grades).length+' 名；大班 '+count+' 名；其餘在園幼兒未辨識 '+refs.children.filter(x=>x.active===true&&!Object.hasOwn(grades,x.id)).length+' 名。請先核對。';gradeApply.disabled=false}catch(e){gradeOut.textContent=(globalThis.leyeUiMessage?.(e)||'操作未完成，請重新核對。')}};
 const gradeLabel=h('label','上傳年齡組名冊');gradeLabel.append(file);grad.append(template,gradeLabel,gradeOut,gradeApply);
 const active=refs.children.filter(x=>x.active===true),big=active.filter(x=>t.gradeByChild[x.id]==='大班'),unknown=active.filter(x=>!Object.hasOwn(t.gradeByChild,x.id)).length;
 grad.append(h('p','已辨識大班 '+big.length+' 名；年齡組未辨識 '+unknown+' 名。'));
 grad.append(h('p','畢業草稿日期：'+t.graduationDate+'（前學期教保課程結束日）。學籍轉出與暑期服務終止仍須依正式園籍核對；本操作絕不關閉暑期服務。'));
 const exitLine=h('div'),exit=field(exitLine,'預計學籍轉出日（核對後填寫）','date',[],t.exitDate||'');
 const exitButton=b('設定轉出日',()=>{try{C.setProposedExitDate(exit.value);show();stat.textContent='已記錄預計轉出日，請再儲存草稿；正式學籍不變。'}catch(e){err(e)}});const updateExit=()=>{exitButton.disabled=exit.value===(t.exitDate||'')||!!exit.value&&(exit.value<t.graduationDate||exit.value>=bundle.term.start)};exit.oninput=updateExit;updateExit();exitLine.append(exitButton);grad.append(exitLine,h('small','轉出日期可先留白，正式學籍與暑期服務須另核對。'));
 if(!big.length){grad.append(h('p','尚無可靠的大班資料，不能自動選取。請上傳園方核對年齡組名冊。'));return}
 const eligible=new Set(T.eligible(bundle,refs)),rows=h('div'),picked=new Map(),summary=h('p');let selectedCount=()=>[...picked.values()].filter(x=>x.checked).length;
 const apply=b('加入畢業草稿',()=>{try{const ids=[...picked].filter(([,x])=>x.checked).map(([id])=>id);C.batchGraduate(ids,refs);show();stat.textContent='已將 '+ids.length+' 名加入畢業草稿，請再儲存；正式名冊與暑假服務不變。'}catch(e){stat.textContent=(globalThis.leyeUiMessage?.(e)||'操作未完成，請重新核對。')}});apply.disabled=true;
 const selectAll=b('全選可畢業大班',()=>{for(const [id,x] of picked)x.checked=eligible.has(id);count()}),clearAll=b('取消全選',()=>{for(const x of picked.values())x.checked=false;count()});
 function count(){const n=selectedCount();summary.textContent='本次選取 '+n+' 名；排除未辨識、留園例外與異動衝突。';apply.disabled=n===0;selectAll.disabled=eligible.size===0||n===eligible.size;clearAll.disabled=n===0}
 grad.append(selectAll,clearAll,summary,rows,apply);
 for(const child of big){const id=child.id,row=h('div'),lab=h('label',child.name),x=h('input');x.type='checkbox';x.setAttribute('aria-label','畢業選取 '+child.name);x.disabled=!eligible.has(id);x.onchange=count;lab.append(x);picked.set(id,x);row.append(lab);
  const ex=t.exceptions[id],existing=bundle.term.children[id]?.action;row.append(h('span',ex?T.EXCEPTIONS[ex]:existing==='graduate'?'已列入畢業草稿':existing?'已有其他異動，須先核對':'可選取'));
  const sel=field(row,'緩讀／留園例外','select',[['','無／取消例外'],...Object.entries(T.EXCEPTIONS)],ex||'');
  const exceptionButton=b('記錄留園例外',()=>{try{if(sel.value)C.setGraduationException(id,sel.value,refs);else if(ex)C.clearGraduationException(id);else return;show();stat.textContent='已記錄留園例外，仍需儲存草稿；正式學籍未改變。'}catch(e){err(e)}});const updateException=()=>{exceptionButton.disabled=sel.value===(ex||'')};sel.onchange=updateException;updateException();row.append(exceptionButton);rows.append(row)
 }count();
 const exceptions=Object.values(t.exceptions),pendingCount=exceptions.filter(x=>x==='pending'||x==='approved_pending_placement').length;
 grad.append(h('p','留園例外 '+exceptions.length+' 名（待確認 '+pendingCount+' 名）。待確認者不能批次畢業，也不能視為已核准續讀。'));
}

function mount(container,{api,refs,registrySource,practice=false,referencePeriod=null}){
 const d=container.ownerDocument||document,C=root.LeyeHandoverDraftWorkspace.controller(api),h=(t,txt)=>{let e=d.createElement(t);if(txt!=null)e.textContent=txt;return e};
 const b=(txt,fn)=>{const e=h('button',txt);e.type='button';e.onclick=fn;return e};
 const stat=h('p',practice?'虛構資料練習，不會寫入正式平台':'可安排無需異動的下學期；涉及名冊異動仍只儲存草稿。');stat.setAttribute('role','status');
 const list=h('select'),editor=h('section'),meta=h('div'),summary=h('div'),report=h('div'),registryHost=h('div'),scheduleHost=h('section');scheduleHost.hidden=true;list.setAttribute('aria-label','已儲存的學期草稿');
 const top=h('details'),readLoad=h('div'),saving=h('section'),extra=h('details'),advancedEditor=h('details');extra.className='termAdvanced';extra.append(h('summary','其他操作（放棄／取消草稿）'));advancedEditor.append(h('summary','進階：手動名冊異動（舊草稿）'));const setupHint=h('p','請設定學期名稱與日期。');const noPublish=h('p','只儲存行政草稿，不影響現在的班級、權限與接送通知。');noPublish.className='helper';container.replaceChildren(h('h2','學期轉換（行政草稿）'),stat,top,meta,editor,advancedEditor,registryHost,summary,saving,scheduleHost,report,extra);top.className='termAdvanced';top.open=true;top.append(h('summary','學期資料與其他草稿操作'),h('h3','1. 新增或開啟草稿'),setupHint);saving.append(h('h3','儲存與檢查'),noPublish);
 function field(parent,label,type='text',options=[],value=''){let l=h('label',label),e=h(type==='select'?'select':'input');if(type!=='select')e.type=type;else for(const [v,t] of options){let o=h('option',t);o.value=v;e.append(o)}e.setAttribute('aria-label',label);e.value=value??'';l.append(e);parent.append(l);return e}
 const title=field(top,'學期名稱','text',[],referencePeriod?.title??''),start=field(top,'新學期開始日','date'),end=field(top,'新學期結束日','date');
 if(referencePeriod){start.value=referencePeriod.start;end.value=referencePeriod.end;start.disabled=true;end.disabled=true;start.parentElement.hidden=true;end.parentElement.hidden=true;top.append(h('p','新學期：'+referencePeriod.start+' ～ '+referencePeriod.end));}
 const checkPeriod=(a,b)=>{if(referencePeriod&&(a!==referencePeriod.start||b!==referencePeriod.end))throw Error('REFERENCE_PERIOD_MISMATCH')};
 const err=e=>{const msg=String(e?.message??e??'');stat.textContent=messages[msg]||(/[㐀-鿿]/.test(msg)?msg.replace(/[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+/g,'系統檢查未通過'):globalThis.leyeUiMessage?.(e)||'操作未完成，請檢查資料或重新讀取。')};
 let uiBusy=false,controls=null;
 const run=async(fn)=>{if(uiBusy)return;uiBusy=true;updateControls();try{await fn()}catch(e){err(e)}finally{uiBusy=false;updateControls()}};
 function updateControls(){if(!controls)return;const st=C.state(),r=st.record,editing=r?.status==='draft',hasPeriod=root.LeyeHandoverDraftWorkspace.validPeriod(start.value,end.value)&&!!title.value.trim()&&title.value.trim().length<=120,working=uiBusy||st.busy,saved=editing&&r.revision>0&&!st.dirty;
 controls.create.disabled=working||st.dirty||!hasPeriod;controls.update.hidden=!editing;controls.update.disabled=working||!editing||!hasPeriod||(r.bundle.term.title===title.value.trim()&&r.bundle.term.start===start.value&&r.bundle.term.end===end.value);controls.list.disabled=working;controls.load.disabled=working||st.dirty||!list.value||list.selectedOptions[0]?.disabled===true;controls.save.disabled=working||!editing||!st.dirty;controls.review.disabled=working||!saved;controls.discard.disabled=working||!st.dirty;controls.cancel.disabled=working||!saved||!controls.reason.value.trim()||controls.reason.value.trim().length>500;
 setupHint.textContent=st.dirty?'目前有未儲存異動，請先儲存草稿或放棄變更。':!hasPeriod?'請先填寫學期名稱與完整日期。':'可以新增草稿，或從清單開啟已儲存的草稿。';
 }

 const roles=[['class_teacher','班級導師'],['aftercare_teacher','課後／支援'],['admin_viewer','行政查看'],['admin','行政管理（待獨立核對）']];
 function opts(k){const rows=(refs[k]||[]).filter(x=>x.active!==false).map(x=>[x.id,x.name||x.display_name||x.id]);if(k==='classes'||k==='care'){const current=C.state().record?.bundle.registry.classes||[];for(const x of current)if(x.action==='add'&&x.kind===(k==='classes'?'morning':'aftercare'))rows.push([x.id,x.name+'（草稿新班）'])}return [['','請選擇'],...rows]}
 let nextCareEpoch=0;
 function mountNextCare(parent,r){
  const api=root.LeyeNextTermCare;if(!api||practice)return;
  const ticket=++nextCareEpoch,box=h('details');box.append(h('summary','課後重新編班名冊（Excel）'));parent.append(box);
  const status=h('p','點開後核對幼生、課後班級及名冊。'),view=h('div'),actions=h('div'),file=h('input');file.type='file';file.accept='.xlsx,.xls';file.setAttribute('aria-label','下學期課後名冊 Excel');
  const link=h('a','查看已儲存下學期名冊');link.href='admin.html?v=next-term-care-v1&termRoster=1&termDraft='+encodeURIComponent(r.id)+'#manageRosterSection';link.className='btn btnGray';
  box.append(h('p','只處理新學期固定課後；現行學期不受影響。未填時段者列為待確認。'),status,actions,view);if(r.revision>0&&!C.state().dirty)box.append(link);else box.append(h('small','儲存草稿後，可在第二後台查看最新名冊。'));
  let flags=null,current=null,pending=null,loading=false;
  const same=()=>ticket===nextCareEpoch&&box.isConnected&&C.state().record?.id===r.id&&C.state().record?.revision===r.revision;
  const download=b('下載編班名冊範本',()=>{try{if(!current||typeof XLSX==='undefined')throw Error('Excel 元件尚未載入');const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([['幼兒姓名','校內識別碼','原班','課後班級','接回時間','現行安排參考班級','現行安排參考時間'],...current.rows.map(x=>[x.name,x.code,x.morningName,x.status==='assigned'?x.careName:'',x.status==='assigned'||x.status==='none'?x.pickup:'',x.referenceCareName||'',x.referencePickup||''])]);XLSX.utils.book_append_sheet(wb,ws,'課後編班名冊');XLSX.writeFile(wb,'新學期課後編班名冊.xlsx')}catch(e){status.textContent=e.message}});
  const full=h('input');full.type='checkbox';const fullLabel=h('label','本檔是完整參加名單，未列入者皆不參加');fullLabel.append(full);
  const apply=b('將名冊加入草稿',()=>{try{if(!same()||!pending||pending.basis!==JSON.stringify(C.state().record.bundle))throw Error('草稿已變更，請重新檢查名冊');let rows=[...pending.rows];if(full.checked){const ids=new Set(rows.map(x=>x.id));const rest=current.rows.filter(x=>!ids.has(x.id)).map(x=>({id:x.id,pickup:'16:00',careId:''}));if(!confirm('確定其餘 '+rest.length+' 位幼兒全部設為不參加？這只會改變新學期草稿。'))return;rows.push(...rest)}C.importNextCare(refs,flags,rows);show();stat.textContent='已加入 '+rows.length+' 筆課後編班，請儲存草稿。'}catch(e){status.textContent=e.message}});
  full.onchange=()=>{if(!pending||!same())return;try{const copy=JSON.parse(pending.basis),rows=[...pending.rows],ids=new Set(rows.map(x=>x.id)),rest=full.checked?current.rows.filter(x=>!ids.has(x.id)).map(x=>({id:x.id,pickup:'16:00',careId:''})):[];rows.push(...rest);api.apply(copy,refs,flags,rows);status.textContent=full.checked?'已辨識 '+pending.rows.length+' 筆；另有 '+rest.length+' 位未列入者將設為不參加（草稿）。':'已辨識 '+pending.rows.length+' 筆；未列入者保持原草稿狀態。';api.render(view,api.projection(refs,copy,flags));}catch(e){status.textContent=e.message;apply.disabled=true}};
  actions.append(download,file,fullLabel,apply);
  download.disabled=file.disabled=apply.disabled=true;
  async function load(){if(loading||flags||!same())return;loading=true;try{flags=await api.loadFlags(supabaseClient,r.bundle.term.start);if(!same())return;current=api.projection(refs,C.state().record.bundle,flags);status.textContent='已讀取 '+current.counts.total+' 位幼兒；先下載範本或選檔。';api.render(view,current);download.disabled=file.disabled=false}catch(e){if(same()){flags=null;status.textContent=e.message}}finally{loading=false}}
  box.addEventListener('toggle',()=>{if(box.open)void load()});
  file.onchange=async()=>{pending=null;full.checked=false;apply.disabled=true;try{if(!same()||!flags||!file.files?.[0]||file.files[0].size>2*1024*1024||typeof XLSX==='undefined')throw Error('請選擇 2MB 以內 Excel');const basis=JSON.stringify(C.state().record.bundle),book=XLSX.read(await file.files[0].arrayBuffer(),{type:'array'});if(!same()||basis!==JSON.stringify(C.state().record.bundle))throw Error('草稿已修改，請重新匯入');const sheets=book.SheetNames.filter(n=>n!=='填寫說明');if(sheets.length!==1)throw Error('請使用單一名冊工作表');current=api.projection(refs,C.state().record.bundle,flags);const rows=api.parse(XLSX.utils.sheet_to_json(book.Sheets[sheets[0]],{header:1,raw:true,defval:''}),current);pending={basis,rows};status.textContent='已辨識 '+rows.length+' 筆；請先檢查，再加入草稿。未列入者保持原草稿狀態。';const copy=JSON.parse(basis);api.apply(copy,refs,flags,rows);api.render(view,api.projection(refs,copy,flags));apply.disabled=false}catch(e){status.textContent=e.message}}
 }
 let scheduleEpoch=0;
 const scheduleErrors={DRAFT_CHANGED_RELOAD:'已儲存草稿版本變更，請重新開啟並核對。',TERM_CHANGES_NOT_READY:'此版本含名冊異動，正式切換尚未開放。',INVALID_PREPARE_DATE:'預備日期須從明天起，且在正式上課日前。',OFFICIAL_TERM_NOT_MATCHED:'草稿日期與最新官方行事曆不一致，請重新核對。',FIXED_CARE_CHANGED:'固定課後照顧名冊或日期有異動，請先在第二後台確認。',SCHEDULE_EXISTS:'本學期已有有效排程，請先取消原排程。',SCHEDULE_CANCEL_NOT_AVAILABLE:'已開始上課，不能取消此排程。',ADMIN_ONLY:'需在職行政有效登入。',DRAFT_ACCESS_CLOSED:'學期草稿功能尚未開放。',REQUEST_FAILED:'排程讀取或儲存失敗，請更新資料。'};
 function renderSchedule(){
  const ticket=++scheduleEpoch,state=C.state(),r=state.record;scheduleHost.replaceChildren();scheduleHost.hidden=true;
  if(practice||!r||r.status!=='draft'||!r.revision||typeof api.scheduleGet!=='function')return;
  scheduleHost.hidden=false;scheduleHost.append(h('h3','3. 預定學期切換'));
  const status=h('p','正在讀取排程…');status.setAttribute('role','status');scheduleHost.append(status);
  const same=()=>ticket===scheduleEpoch&&C.state().record?.id===r.id&&C.state().record?.revision===r.revision;
  const eligible=r.bundle.transition?.mode==='semester'&&r.bundle.transition?.decision==='none';
  const labels={scheduled:'已安排，等待預備日',preparation:'已進入新學期準備',teaching:'已到正式上課日',ended:'學期已結束',blocked:'已暫停，需重新核對草稿',cancelled:'排程已取消'};
  const message=e=>scheduleErrors[String(e?.message??e)]||'操作未完成，請重新讀取。';
  const showStatus=x=>{
   if(!same())return;
   if(x.state!=='none'&&x.state!=='cancelled'){
    status.textContent=(labels[x.state]||'狀態待核對')+'｜預備日 '+x.prepare_on+'｜正式上課 '+x.course_start;
    if(x.reason)status.textContent+='｜'+message(x.reason);
    if(['scheduled','preparation','blocked'].includes(x.state)&&x.today<x.course_start){
     const cancelButton=b('取消排程',async()=>{if(cancelButton.disabled||!same()||!confirm('確定取消這份預定切換？原草稿仍保留。'))return;cancelButton.disabled=true;try{await api.scheduleCancel(r.id,x.id);if(same())renderSchedule()}catch(e){if(same()){status.textContent=message(e);cancelButton.disabled=false}}});scheduleHost.append(cancelButton);
    }
    return;
   }
   if(!eligible){status.textContent='有名冊或人員異動的學期目前仍只可儲存草稿；需完成正式轉換驗收。';return;}
   if(state.dirty){status.textContent='請先儲存目前異動，才可安排此版本。';return;}
   status.textContent='尚未設定排程。無需異動的下學期將沿用原有名冊與申請規則；不會重新建立家長綁定、修改記點或通知。';
   const line=h('div'),suggest=r.bundle.term.start.slice(0,4)+'-02-01',tomorrow=new Date(Date.parse(x.today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
   const source=r.bundle.transition.sourceEnd,afterSource=new Date(Date.parse(source+'T00:00:00Z')+86400000).toISOString().slice(0,10);
   const min=tomorrow>afterSource?tomorrow:afterSource;
   const day=field(line,'預定開始準備日期','date',[],suggest>=min&&suggest<=r.bundle.term.start?suggest:min);day.min=min;day.max=r.bundle.term.start;
   line.append(h('p','正式上課日：'+r.bundle.term.start+'（依已儲存草稿）'));
   const submit=b('確認排程',async()=>{if(submit.disabled||!same()||C.state().dirty)return;const chosen=day.value;if(!confirm('確定在 '+chosen+' 進入下學期準備，'+r.bundle.term.start+' 正式上課？不修改原有名冊、權限及通知。'))return;submit.disabled=true;try{const v=await api.scheduleConfirm(r.id,r.revision,chosen);if(same()){renderSchedule();stat.textContent='已儲存預定切換；目前園務資料不變。'}}catch(e){if(same()){status.textContent=message(e);update()}}});
   const update=()=>{submit.disabled=!same()||C.state().dirty||!root.LeyeHandoverDraftWorkspace.validPeriod(day.value,day.value)||day.value<min||day.value>r.bundle.term.start};day.addEventListener('input',update);line.append(submit);scheduleHost.append(line);update();
  };
  Promise.resolve(api.scheduleGet(r.id)).then(showStatus,e=>{if(same())status.textContent=message(e)});
 }
 function show(){
  const state=C.state(),r=state.record;nextCareEpoch++;renderSchedule();
  meta.replaceChildren();editor.replaceChildren();summary.replaceChildren();registryHost.replaceChildren();report.replaceChildren();advancedEditor.replaceChildren(h('summary','進階：手動名冊異動（舊草稿）'));advancedEditor.hidden=true;updateControls();
  top.open=!r; saving.hidden=!r; if(!r)return;title.value=r.bundle.term.title;start.value=r.bundle.term.start;end.value=r.bundle.term.end;
  meta.append(h('h2',r.bundle.term.title),h('p',r.bundle.term.start+' ～ '+r.bundle.term.end),h('p','第 '+r.revision+' 版｜'+(r.status==='cancelled'?'已取消':state.dirty?'有未儲存異動':'已儲存')+'｜名冊批次異動尚未開放'));
  if(r.status!=='draft')return;
  if(!practice&&root.LeyeFeeExemptionUI){
   const box=h('section');box.hidden=true;box.className='termStep';const result=h('p','正在核對本學期免收費名單…');box.append(h('h3','每學期必須核對：免收費名單'),result);meta.append(box);
   const go=b('核對／設定本學期名單',()=>{const t=root.LeyeFeeExemption.termForDate(r.bundle.term.start);root.LeyeFeeExemptionUI.jump(t.year,t.semester)});go.className='btn btnBlue';box.append(go);
   const update=()=>{root.LeyeFeeExemptionUI.statusForTerm(r.bundle.term.start).then(x=>{if(box.isConnected){box.hidden=!x.billing_enabled;result.textContent=x.state==='confirmed'?'已核對 '+x.count+' 位'+(x.billing_enabled?'（自動免收費已啟用）':'（尚未啟用自動免收費）'):x.state==='draft'?'已暫存 '+x.count+' 位，請完成確認。':'尚未核對本學期名單；舊學期不會直接沿用。'}}).catch(()=>{if(box.isConnected)result.textContent='免收費名單狀態未能讀取，請重新核對。'})};
   update();const refresh=b('更新核對狀態',update);box.append(refresh);
  }
  mountTransitionPanel(editor,{C,refs,referencePeriod,field,h,b,err,stat,show});
  if(r.bundle.transition?.decision==='none'){if(state.review){report.append(h('h3',state.review.sourceChanged?'營運來源已變動，需重新核對':'來源指紋未變，仍不可正式生效'),h('p','待核對項目：'+state.review.unknowns.length))}return;}
  const transition=r.bundle.transition,chosen=transition?new Set(Object.keys(transition.items)):null,formHost=transition?editor:advancedEditor;if(!transition)advancedEditor.hidden=false;
  const showChildren=!chosen||chosen.has('children')||chosen.has('careRoster'),showSchools=!chosen||chosen.has('children'),showTeachers=!chosen||chosen.has('teachers');
  if(chosen?.has('careRoster'))mountNextCare(formHost,r);
  const section=h('div'),typeOptions=[...(showChildren?[['children','在園幼兒（留班／轉班／轉出）']]:[]),...(showTeachers?[['staff','在職教師（調班／離職）']]:[]),...(showSchools?[['newChildren','新生']]:[]),...(showTeachers?[['newStaff','新進教師']]:[])];
  if(typeOptions.length){const individual=h('details');individual.className='termAdvanced';individual.append(h('summary','個別幼生／教師異動'),section);formHost.append(individual);}
  const type=field(section,'異動項目','select',typeOptions,typeOptions[0]?.[0]||''),form=h('div');section.append(form);
  function draw(){
   form.replaceChildren();const k=type.value,existing=k==='children'||k==='staff',kid=k==='children'||k==='newChildren',term=C.state().record.bundle.term;
   const who=existing?field(form,kid?'幼兒':'教師','select',opts(k)):field(form,kid?'新生姓名':'新進教師姓名');
   const action=existing?field(form,'異動','select',kid?(showSchools?[['keep','留班'],['transfer','轉班'],...(!transition?[['graduate','畢業（舊草稿）']]:[]),['exit','轉出']]:[['keep','僅更新課後名單']]):[['keep','留任'],['edit','調職／調班'],['leave','離職']]):null;
   const code=k==='newChildren'?field(form,'校內識別碼'):null,seat=kid?field(form,'座號','number'):null,role=kid?null:field(form,'職務','select',roles,roles[0][0]);
   const room=field(form,'一般班級','select',opts('classes')),care=field(form,'課後班級','select',[['','無課後'],...opts('care').slice(1)]),pickup=kid?field(form,'接回時間','select',[['','16:00／無課後'],['17:00','17:00'],['18:00','18:00']]):null;
   function fill(){if(!existing)return;const old=term[k][who.value],base=(refs[k]||[]).find(x=>x.id===who.value);if(!base)return;
    if(action)action.value=old?.action||'keep';if(base.careAmbiguous||base.assignmentAmbiguous)stat.textContent='既有分班或課後資料不唯一，請核對後明確選擇。';room.value=old?.classId??base.morning_class_id??'';care.value=old?.careId??base.careId??'';if(seat)seat.value=old?.seat??base.seat_no??'';if(role)role.value=old?.role??base.role??'';if(pickup)pickup.value=old?.pickup??base.pickup??''}
   who.onchange=fill;fill();if(k==='children'&&!showSchools){room.disabled=true;seat.disabled=true;}
   form.append(b('記錄此筆異動',()=>{try{
    if(!who.value.trim())throw Error('INVALID_PERSON');
    const a=action?.value,common={classId:room.value,careId:care.value},krow=kid?{...common,seat:seat.value?Number(seat.value):null,pickup:pickup.value}:{...common,role:role.value};
    if(k==='children')C.setChild(who.value,['graduate','exit'].includes(a)?{action:a}:{...krow,action:a});
    else if(k==='staff')C.setStaff(who.value,a==='leave'?{action:a}:{...krow,action:a});
    else if(k==='newChildren')C.newChild({...krow,name:who.value.trim(),code:code.value.trim()});
    else C.newStaff({...krow,display_name:who.value.trim()});stat.textContent='已記錄此筆異動，請再儲存整份草稿。';show();
   }catch(e){err(e)}}));
  }
  type.onchange=draw;if(typeOptions.length)draw();
  const rosterImport=h('details');rosterImport.append(h('summary','上傳幼生名冊（Excel）'));
  const importOut=h('div'),file=h('input');file.type='file';file.accept='.xlsx,.xls';file.setAttribute('aria-label','新學期 Excel 幼兒名冊');
  let pending=null,ticket=0;
  const apply=b('加入名冊草稿',()=>{try{if(!pending||pending.basis!==JSON.stringify(C.state().record.bundle))throw Error('IMPORT_STALE');C.importChildren(pending.rows);show();stat.textContent='名冊已批次加入草稿，未修改正式名冊。'}catch(e){err(e)}});apply.disabled=true;
  file.onchange=async()=>{pending=null;apply.disabled=true;const t=++ticket;try{if(!file.files?.[0]||file.files[0].size>2*1024*1024||typeof XLSX==='undefined')throw Error('請選擇2MB以內Excel');const basis=JSON.stringify(C.state().record.bundle),book=XLSX.read(await file.files[0].arrayBuffer(),{type:'array'});if(t!==ticket||basis!==JSON.stringify(C.state().record.bundle))throw Error('草稿已變更，請重新匯入');const sheets=book.SheetNames.filter(n=>n!=='填寫說明');if(sheets.length!==1)throw Error('請使用單一名冊工作表');const rows=root.LeyeHandoverRoster.preview(root.LeyeHandoverRoster.matrixToRows(XLSX.utils.sheet_to_json(book.Sheets[sheets[0]],{header:1,raw:false,defval:''})),refs,C.state().record.bundle);if(transition&&rows.some(r=>r.kind==='existing'&&r.shape.action==='graduate'))throw Error('畢業請改由大班畢業區確認，匯入名冊不可直接標記畢業。');pending={basis,rows};importOut.replaceChildren(h('p','預覽 '+rows.length+' 筆；未列入的幼兒維持原狀，沒有自動畢業或退園。'),...rows.slice(0,40).map(r=>h('p',r.name+'｜'+(r.kind==='new'?'新增':({keep:'留班',transfer:'轉班',graduate:'畢業',exit:'轉出'})[r.shape.action]||'待核對'))));apply.disabled=false}catch(e){importOut.textContent=(globalThis.leyeUiMessage?.(e)||'匯入未完成，請重新核對。')}};
  const template=b('下載幼生名冊範本',()=>{if(typeof XLSX==='undefined'){stat.textContent='Excel 元件尚未載入';return}const book=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([['幼兒姓名','校內識別碼','異動','一般班級','座號','課後班級','接回時間']]);XLSX.utils.book_append_sheet(book,ws,'幼兒名冊');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['填寫說明'],[transition?'異動：留班、轉班、升班、轉出、新生、轉入。畢業請在大班畢業區確認。':'異動：留班、轉班、升班、畢業、轉出、新生、轉入。'],['請依校內識別碼比對既有名冊；未列出幼兒不會被停用。'],['接回時間：16:00（無課後）、17:00 或18:00。']]),'填寫說明');XLSX.writeFile(book,'新學期幼兒名冊範本.xlsx')});
  const importLabel=h('label','選擇幼生名冊檔案');importLabel.append(file);rosterImport.append(template,importLabel,importOut,apply);if(showSchools)formHost.append(rosterImport);

  function renderSummary(){const detail=h('details');detail.className='termAdvanced';const term=C.state().record.bundle.term,n=Object.keys(term.children).length+Object.keys(term.staff).length+term.newChildren.length+term.newStaff.length;detail.append(h('summary','本次名冊異動（'+n+' 筆）'));summary.replaceChildren(detail);
   for(const k of ['children','staff','newChildren','newStaff']){const t=C.state().record.bundle.term;
    const rows=Array.isArray(t[k])?t[k].map(x=>[x.draftId,x]):Object.entries(t[k]);for(const [id,x] of rows){const ref=(refs[k]||[]).find(z=>z.id===id);detail.append(h('p',(ref?.name||ref?.display_name||x.name||x.display_name||'名冊資料待核對')+'｜'+(k==='newChildren'?'新生':k==='newStaff'?'新進教師':k==='staff'?({keep:'留任',edit:'調職／調班',leave:'離職'})[x.action]||'待核對':({keep:!showSchools?'更新課後':'留班',transfer:'轉班',graduate:'畢業草稿',exit:'轉出'})[x.action]||'待核對')),b('移除異動',()=>{C.remove(k,id);show()}))}}
  }renderSummary();
  if((!chosen||chosen.has('morning')||chosen.has('careClasses')||chosen.has('other'))&&registrySource&&root.LeyeRegistryPanel){
   // Embedded registry editor modifies only this unified draft; does not issue a separate RPC.
   const target=h('div');if(transition){const settings=h('details');settings.className='termAdvanced';settings.append(h('summary','班級與排班設定'),target);registryHost.append(settings);}else formHost.append(target);root.LeyeRegistryPanel.mount(target,{source:registrySource,plan:r.bundle.registry,embedded:true,testOnly:practice,onChange:plan=>{try{C.setRegistry(plan);stat.textContent='已記錄班級與排班異動，請儲存整份草稿。';renderSummary();updateControls()}catch(e){err(e)}}});
  }else if(!chosen||chosen.has('morning')||chosen.has('careClasses')||chosen.has('other'))registryHost.append(h('p','班級、支援及排班權威來源尚未接入；不能當作已核對。'));
  if(state.review){report.append(h('h3',state.review.sourceChanged?'營運來源已變動，需重新核對':'來源指紋未變，仍不可正式生效'),h('p','待核對項目：'+state.review.unknowns.length))}
 }
 const create=b('新增草稿',()=>run(async()=>{checkPeriod(start.value,end.value);C.newDraft(title.value,start.value,end.value);show();stat.textContent='已建立草稿，請選擇轉換方式。'}));
 const update=b(referencePeriod?'更新學期名稱':'更新名稱與日期',()=>run(async()=>{checkPeriod(start.value,end.value);C.period(title.value,start.value,end.value);show();stat.textContent='學期名稱／日期已更新，請儲存草稿。'}));
 const refresh=b('更新草稿清單',()=>run(async()=>{const selected=list.value;list.replaceChildren(h('option','選擇已儲存草稿'));list.options[0].value='';for(const r of await C.list()){let o=h('option',r.title+'｜第 '+r.revision+' 版｜'+(r.status==='cancelled'?'已取消':'草稿'));o.value=r.id;if(referencePeriod&&(r.start!==referencePeriod.start||r.end!==referencePeriod.end))o.disabled=true;list.append(o)}if([...list.options].some(o=>o.value===selected&&!o.disabled))list.value=selected;stat.textContent='草稿清單已更新，請選擇要開啟的草稿。'}));
 const load=b('開啟草稿',()=>run(async()=>{await C.load(list.value);try{let t=C.state().record.bundle.term;checkPeriod(t.start,t.end)}catch(e){C.invalidate();show();throw e}show();stat.textContent='已開啟草稿。'}));
 const save=b('儲存草稿',()=>run(async()=>{await C.save();show();void root.LeyeHandoverMount?.refreshSaved();stat.textContent='草稿已儲存，尚未正式生效。'}));save.className='btn btnGreen';save.id='handoverSaveDraft';
 const review=b('檢查草稿',()=>run(async()=>{await C.check();show();stat.textContent='已核對目前營運參考資料；名冊批次異動仍關閉。'}));
 const discard=b('放棄未儲存異動',()=>{if(confirm('確定放棄尚未儲存的異動並關閉草稿？已儲存的版本不會被刪除。')){C.discard();show();stat.textContent='已關閉草稿，尚未儲存的異動已放棄。'}});
 const reason=field(extra,'取消草稿原因'),cancel=b('取消已儲存草稿',()=>run(async()=>{if(confirm('取消後歷史版本保留，不能再編輯。確定取消這份草稿？')){await C.cancel(reason.value);show();void root.LeyeHandoverMount?.refreshSaved();stat.textContent='已取消草稿，歷史版本保留。'}}));
 top.append(create,update);readLoad.className='termActions';readLoad.append(refresh,list,load);const older=h('details');older.className='termAdvanced';older.append(h('summary','更多草稿操作'),readLoad);top.append(older);saving.className='termActions';saving.append(save,review);extra.append(discard,cancel);
 controls={create,update,list:refresh,load,save,review,discard,cancel,reason};for(const e of [title,start,end,reason])e.addEventListener('input',updateControls);list.addEventListener('change',updateControls);updateControls();
 return {invalidate:()=>{C.invalidate();show()},controller:C,newOfficialDraft:()=>{checkPeriod(start.value,end.value);C.newDraft(title.value,start.value,end.value);show();stat.textContent='已建立新草稿，請確認轉換方式。'},openDraft:async(id)=>{await C.load(id);const t=C.state().record.bundle.term;checkPeriod(t.start,t.end);show();stat.textContent='已開啟草稿。'}};
}
root.LeyeHandoverDraftPanel={mount};
})(globalThis);

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeHandoverReference=api})(globalThis,function(){
'use strict';
const fail=m=>{throw Error(m)},isArray=Array.isArray,cl=x=>JSON.parse(JSON.stringify(x));
function project(data,start,end){
 if(!data||data.version!==1||data.start!==start||data.end!==end||data.complete!==false||data.canPublish!==false||!/^([0-9a-f]{64})$/.test(data.sourceDigest||'')||!['children','staff','classes','care','rotationEligible','unknowns'].every(k=>isArray(data[k])))fail('UNSAFE_REFERENCE');
 for(const key of ['children','staff','classes','care']){const rows=data[key];if(rows.some(x=>!x||typeof x.id!=='string'||typeof x.active!=='boolean')||new Set(rows.map(x=>x.id)).size!==rows.length)fail('INVALID_REFERENCE');}
 const refs={children:data.children.map(x=>({id:x.id,name:x.name,active:x.active,school_code:x.school_code,seat_no:x.seat_no,morning_class_id:x.morning_class_id,careId:x.careId,pickup:x.pickup,careAmbiguous:x.careAmbiguous===true})),staff:data.staff.map(x=>({id:x.id,display_name:x.display_name,active:x.active,role:x.role,morning_class_id:x.morning_class_id,careId:x.careId,assignmentAmbiguous:x.assignmentAmbiguous===true})),classes:data.classes.map(x=>({id:x.id,name:x.name,active:x.active,type:x.type})),care:data.care.map(x=>({id:x.id,name:x.name,active:x.active,type:x.type,endTime:x.endTime}))};
 // Do not manufacture dynamic route, staffing slot or dependency information from old constants.
 const registrySource={date:start,end,classes:[...data.classes.map(x=>({id:x.id,name:x.name,kind:'morning',type:x.type,active:x.active})),...data.care.map(x=>({id:x.id,name:x.name,kind:'aftercare',type:x.type,active:x.active,endTime:x.endTime??null,route:null,slots:null,order:null,aliases:[]}))],people:refs.staff.map(x=>({id:x.id,name:x.display_name,kind:'staff',role:x.role,active:x.active})),occupied:[],rotationEligible:cl(data.rotationEligible),modeByDate:{},modeVerified:false,scheduleVerified:false,rotationVerified:false,vacationVerified:false,vacationOverlap:false,dependencies:{},externalDependencies:{}};
 return {refs,registrySource,start,end,sourceDigest:data.sourceDigest,unknowns:cl(data.unknowns),complete:false,canPublish:false};
}
async function load(client,start,end){const {data,error}=await client.rpc('leye_handover_draft_reference',{p_start:start,p_end:end});if(error)fail(error.message?.includes('DRAFT_ACCESS_CLOSED')?'DRAFT_ACCESS_CLOSED':error.message?.includes('ADMIN_ONLY')?'ADMIN_ONLY':'REFERENCE_FAILED');return project(data,start,end)}
return {project,load}
});

(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeHandoverRoster=api})(globalThis,function(){
'use strict';
const str=x=>String(x??'').trim(),fail=m=>{throw Error(m)},clone=x=>JSON.parse(JSON.stringify(x));
function matrixToRows(a){
 const head=(a[0]||[]).map(str),required=['幼兒姓名','校內識別碼','異動','一般班級','座號','課後班級','接回時間'];
 if(required.some(v=>!head.includes(v))||new Set(head).size!==head.length)fail('請使用新學期名冊範本，保留七個欄位');
 if(a.length>2001)fail('單次最多2000列');
 return a.slice(1).filter(r=>r.some(v=>str(v))).map(r=>Object.fromEntries(head.map((k,i)=>[k,r[i]??''])));
}
function preview(rows,refs,bundle){
 let out=[],seenCodes=new Set(),seenChild=new Set();
 const sourceRooms=[...refs.classes.filter(x=>x.active),...bundle.registry.classes.filter(x=>x.action==='add'&&x.kind==='morning').map(x=>({id:x.id,name:x.name}))],sourceCare=[...refs.care.filter(x=>x.active),...bundle.registry.classes.filter(x=>x.action==='add'&&x.kind==='aftercare').map(x=>({id:x.id,name:x.name}))];
 const group=(source,v)=>{if(!v)return '';const ms=source.filter(x=>x.id===v||x.name===v);if(ms.length!==1)fail('班級找不到或不唯一：'+v);return ms[0].id};
 for(const [i,r] of rows.entries()){try{
 const name=str(r.幼兒姓名),code=str(r.校內識別碼),action=({'留班':'keep','轉班':'transfer','升班':'transfer','畢業':'graduate','轉出':'exit','新生':'new','轉入':'new'})[str(r.異動)];
 if(!name||!code||!action||seenCodes.has(code))fail('姓名、識別碼、異動必填且識別碼不可重複');seenCodes.add(code);
 const hits=refs.children.filter(x=>str(x.school_code)===code);if(hits.length>1)fail('識別碼不唯一');
 let p=hits[0];if(action==='new'&&p)fail('已存在園務名冊，不可當新生重複建立');if(action!=='new'&&(!p||p.name!==name||seenChild.has(p.id)))fail('既有幼兒識別碼及姓名不符或重複');if(p)seenChild.add(p.id);
 if(p&&Object.hasOwn(bundle.term.children,p.id))fail('草稿已有此幼兒異動，請先移除或手動核對');
 if(action==='new'&&bundle.term.newChildren.some(x=>x.code===code))fail('草稿已有同識別碼新生');
 if(['graduate','exit'].includes(action)){out.push({kind:'existing',id:p.id,name,shape:{action}});continue}
 const classId=group(sourceRooms,str(r.一般班級)),careId=group(sourceCare,str(r.課後班級));let pickup=str(r.接回時間).replace(':00','');
 if(!classId||!['','16','17','18'].includes(pickup)||careId&&(!['17','18'].includes(pickup))||!careId&&['17','18'].includes(pickup))fail('班級及課後接回時間不一致');if(pickup==='16')pickup='';
 const seat=str(r.座號)?Number(r.座號):null;if(seat!==null&&(!Number.isInteger(seat)||seat<1||seat>99))fail('座號需1–99整數');
 const shape={classId,careId,pickup,seat};if(action==='new')out.push({kind:'new',name,shape:{...shape,name,code}});else out.push({kind:'existing',id:p.id,name,shape:{...shape,action}});
 }catch(e){fail('第 '+(i+2)+' 列：'+e.message)}}
 if(!out.length)fail('名冊沒有資料');return out;
}
return {matrixToRows,preview}
});

(function(root){'use strict';
const by=id=>document.getElementById(id),host=()=>by('leyeHandoverMount');
let panel=null,generation=0,busy=false,verifiedUser=null,savedTicket=0,savedLoaded=false;
// Official calendar catalog is read-only. Fallback only to the previously verified 115 snapshot.
const verified115={academic_year:115,issued_on:'2026-06-15',document_number:'中市教小字第1150051624號函',source_url:'https://school.tc.edu.tw/open-message/064607/get-file/6a5dc5de530bf50b600b53ce',first_start:'2026-08-31',first_end:'2027-01-20',second_start:'2027-02-11',second_end:'2027-06-30'};
function parseOfficialCatalog(rows){
 if(!Array.isArray(rows)||rows.length>101)throw Error('官方行事曆格式有誤');
 const terms=Object.create(null),years=new Set(),date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 for(const r of rows){
  const y=r?.academic_year;
  if(!Number.isInteger(y)||y<100||y>200||years.has(y)||!date(r.issued_on)||typeof r.document_number!=='string'||!r.document_number.trim()||typeof r.source_url!=='string'||!/^https:\/\/([a-zA-Z0-9-]+\.)*tc\.edu\.tw\/[^\s]+$/.test(r.source_url))throw Error('官方行事曆來源無法確認');
  const g=y+1911;years.add(y);
  for(const [i,start,end,min,max] of [[1,r.first_start,r.first_end,g+'-08-01',(g+1)+'-01-31'],[2,r.second_start,r.second_end,(g+1)+'-02-01',(g+1)+'-07-31']]){
   if(!date(start)||!date(end)||start>end||start<min||end>max)throw Error('官方學期日期超出學年度');
   terms[y+'-'+i]={title:y+'學年度第'+(i===1?'一':'二')+'學期',start,end,issued_on:r.issued_on,document_number:r.document_number,source_url:r.source_url};
  }
 }
 return terms
}
let officialTerms=parseOfficialCatalog([verified115]),calendarTicket=0,calendarLoading=false;
function renderOfficialInfo(period,message){
 const info=by('leyeHandoverOfficialInfo');info.replaceChildren(document.createTextNode(message));
 if(period){const link=document.createElement('a');link.href=period.source_url;link.textContent='查看正式公文';link.target='_blank';link.rel='noopener noreferrer';info.append(document.createTextNode(' ｜ '+period.issued_on+' '+period.document_number+' ｜ '),link)}
}
function renderOfficialSelect(message){
 const sel=by('leyeHandoverOfficialTerm'),old=sel.value;sel.replaceChildren(new Option('選擇學期（手動輸入也可以）',''));
 for(const key of Object.keys(officialTerms).sort((a,b)=>Number(b.split('-')[0])-Number(a.split('-')[0])||Number(a.split('-')[1])-Number(b.split('-')[1])))sel.add(new Option(officialTerms[key].title,key));
 if(Object.hasOwn(officialTerms,old))sel.value=old;
 renderOfficialInfo(officialTerms[sel.value],message);
}
async function refreshOfficial(){
 if(calendarLoading)return;calendarLoading=true;const ticket=++calendarTicket;by('leyeHandoverCalendarRefresh').disabled=true;by('leyeHandoverApplyOfficial').disabled=true;
 try{
  const {data,error}=await supabaseClient.rpc('leye_official_calendar_list_v1');if(ticket!==calendarTicket)return;
  if(error)throw Error('讀取失敗');
  const rows=Array.isArray(data)?data:null;if(!rows)throw Error('格式有誤');
  officialTerms=parseOfficialCatalog(rows.some(x=>x.academic_year===115)?rows:[...rows,verified115]);
  renderOfficialSelect('已讀取正式公告；未公告年度不會預填。選擇學期後帶入課程日期，暑托日期另行設定。');
 }catch(e){if(ticket===calendarTicket){officialTerms=parseOfficialCatalog([verified115]);renderOfficialSelect('官方資料暫時無法更新，仍可使用已核對的 115 學年度或手動輸入日期。')}}
 finally{if(ticket===calendarTicket){calendarLoading=false;by('leyeHandoverCalendarRefresh').disabled=false;by('leyeHandoverApplyOfficial').disabled=false}}
}
function officialTitle(start,end){
 // Only prefill an unambiguous verified school-term range; leave unverified years blank.
 const matches=Object.values(officialTerms).filter(p=>start>=p.start&&end<=p.end);
 return matches.length===1?matches[0].title:'';
}
function applyOfficial(){
 const stat=by('leyeHandoverStatus'), selected=by('leyeHandoverOfficialTerm').value;
 if(busy){stat.textContent='正在載入參考名冊，請稍候。';return}
 if(panel?.controller.state().dirty){stat.textContent='請先儲存或放棄未存異動，再帶入官方日期。';return}
 if(!Object.hasOwn(officialTerms,selected)){stat.textContent='請選擇已核對的官方學期；其他年度可手動填寫。';return}
 const period=officialTerms[selected];
 by('leyeHandoverStart').value=period.start;
 by('leyeHandoverEnd').value=period.end;
 stat.textContent='已帶入 '+period.title+'：'+period.start+' ～ '+period.end+'；可依園所調整後，再按「讀取現有名冊」。現有草稿、寒暑假服務日及正式營運皆未變更。';
}

function clear(){generation++;busy=false;panel?.invalidate();panel=null;host()?.replaceChildren();if(by('leyeHandoverLoad'))by('leyeHandoverLoad').disabled=false}
function hide(){verifiedUser=null;savedTicket++;savedLoaded=false;const saved=by('leyeHandoverSaved');if(saved)saved.textContent='展開後讀取草稿。';calendarTicket++;calendarLoading=false;officialTerms=parseOfficialCatalog([verified115]);by('leyeHandoverCalendarRefresh').disabled=false;by('leyeHandoverApplyOfficial').disabled=false;renderOfficialSelect('尚未讀取；已核對的 115 學年度可使用。');clear();by('leyeHandoverPanel').hidden=true;by('leyeHandoverLink').hidden=true}
async function loadSaved(){
 const host=by('leyeHandoverSaved');if(!host||!verifiedUser)return;
 const ticket=++savedTicket,identity=verifiedUser;host.textContent='正在讀取草稿…';
 try{const rows=await root.LeyeHandoverDraftWorkspace.createRPC(supabaseClient,{enabled:true}).list();
 if(ticket!==savedTicket||identity!==verifiedUser)return;
 if(!Array.isArray(rows))throw Error('草稿清單格式有誤');
 host.replaceChildren();const active=rows.filter(r=>r.status==='draft'&&root.LeyeHandoverDraftWorkspace.validPeriod(r.start,r.end)).sort((a,b)=>b.start.localeCompare(a.start));
 if(!active.length)host.textContent='目前尚無已儲存草稿，請在下方新增學期。';
 for(const r of active){const card=document.createElement('article');card.className='termDraftCard';const info=document.createElement('div'),name=document.createElement('strong'),dates=document.createElement('p'),state=document.createElement('p'),openButton=document.createElement('button');name.textContent=r.title;dates.textContent=r.start+' ～ '+r.end;state.textContent='已儲存・第 '+r.revision+' 版・尚未正式生效';info.append(name,dates,state);openButton.type='button';openButton.className='btn btnBlue';openButton.textContent='開啟編輯';openButton.onclick=()=>{if(busy||panel?.controller.state().dirty){by('leyeHandoverStatus').textContent='請先儲存或放棄未存異動。';return}by('leyeHandoverStart').value=r.start;by('leyeHandoverEnd').value=r.end;void open(r.id)};card.append(info,openButton);host.append(card);}
 savedLoaded=true;
 }catch(e){if(ticket===savedTicket&&identity===verifiedUser){host.textContent='草稿讀取未完成，請按重新讀取。';savedLoaded=false}}
}
function show(userId){
 const id=typeof userId==='string'&&userId?userId:null;
 if(id&&id===verifiedUser){by('leyeHandoverPanel').hidden=false;by('leyeHandoverLink').hidden=false;return}
 if(verifiedUser&&verifiedUser!==id)hide();
 verifiedUser=id;clear();void refreshOfficial();by('leyeHandoverPanel').hidden=false;by('leyeHandoverLink').hidden=false;
 if(location.hash==='#leyeHandoverPanel'&&performance.getEntriesByType?.('navigation')?.[0]?.type!=='reload')by('leyeHandoverPanel').open=true;
 if(by('leyeHandoverPanel').open&&verifiedUser)void loadSaved();
 const q=new URLSearchParams(location.search),draft=q.get('termDraft'),a=q.get('termStart'),b=q.get('termEnd');if(draft&&/^[0-9a-f-]{36}$/i.test(draft)&&root.LeyeHandoverDraftWorkspace.validPeriod(a,b)){by('leyeHandoverStart').value=a;by('leyeHandoverEnd').value=b;void open(draft)}
}
async function startOfficial(){
 const period=officialTerms[by('leyeHandoverOfficialTerm').value],stat=by('leyeHandoverStatus');
 if(!period){stat.textContent='請先選擇官方學期。';return}
 if(busy||panel?.controller.state().dirty){stat.textContent='請先儲存或放棄未存異動。';return}
 applyOfficial();const id=verifiedUser,ticket=generation;
 try{const rows=await root.LeyeHandoverDraftWorkspace.createRPC(supabaseClient,{enabled:true}).list();
 if(id!==verifiedUser||ticket!==generation||busy||panel?.controller.state().dirty)return;
 const matches=rows.filter(r=>r.status==='draft'&&r.start===period.start&&r.end===period.end);
 if(matches.length>1){stat.textContent='同一學期有多份草稿，請從已儲存清單選擇。';return}
 if(by('leyeHandoverStart').value!==period.start||by('leyeHandoverEnd').value!==period.end)return;
 await open(matches.length?matches[0].id:'new-official');
 }catch(e){stat.textContent='無法核對已有草稿，請重新讀取。'}
}
async function open(requested=null){
 if(busy)return;
 const a=by('leyeHandoverStart').value,b=by('leyeHandoverEnd').value,stat=by('leyeHandoverStatus');
 if(!root.LeyeHandoverDraftWorkspace.validPeriod(a,b)){stat.textContent='請先設定完整的學期起訖日期。';return}
 if(panel?.controller.state().dirty){stat.textContent='請先儲存或放棄未存異動，再更新參考名冊。';return}
 const ticket=++generation;busy=true;by('leyeHandoverLoad').disabled=true;
 try{
 const {data:actor,error}=await supabaseClient.rpc('admin_session_profile');
 if(ticket!==generation)return;
 if(error||!actor||actor.role!=='admin'||actor.active!==true)throw Error('ADMIN_ONLY');
 const src=await root.LeyeHandoverReference.load(supabaseClient,a,b);
 if(ticket!==generation)return;
 panel?.invalidate();
 panel=root.LeyeHandoverDraftPanel.mount(host(),{api:root.LeyeHandoverDraftWorkspace.createRPC(supabaseClient,{enabled:true}),refs:src.refs,registrySource:src.registrySource,referencePeriod:{start:a,end:b,title:officialTitle(a,b)},practice:false});
 if(requested==='new-official'){panel.newOfficialDraft()}else if(typeof requested==='string'){try{await panel.openDraft(requested)}catch(e){if(ticket===generation){panel?.invalidate();stat.textContent='指定草稿已異動，請從清單重新開啟。'}return}}
 if(ticket===generation){stat.textContent='已開啟學期準備。名冊異動只儲存草稿。';if(typeof requested==='string')host().scrollIntoView({block:'start',behavior:'smooth'});}
 }catch(e){if(ticket!==generation)return;host().replaceChildren();panel=null;stat.textContent=e.message==='DRAFT_ACCESS_CLOSED'?'園務草稿功能尚未開放；原本的園務及寒暑假功能不受影響。':e.message==='ADMIN_ONLY'?'需要在職行政的有效登入。':'參考名冊讀取失敗；請重新登入或稍後再試。';
 }finally{if(ticket===generation){busy=false;by('leyeHandoverLoad').disabled=false}}
}
root.LeyeHandoverMount={show,hide,refreshSaved:loadSaved};
by('leyeHandoverSavedRefresh')?.addEventListener('click',loadSaved);
by('leyeHandoverPanel').addEventListener('toggle',()=>{if(by('leyeHandoverPanel').open&&!savedLoaded&&verifiedUser)void loadSaved()});
by('leyeHandoverStartOfficial')?.addEventListener('click',startOfficial);
by('leyeHandoverLoad').addEventListener('click',open);
by('leyeHandoverApplyOfficial').addEventListener('click',applyOfficial);
by('leyeHandoverCalendarRefresh').addEventListener('click',refreshOfficial);
by('leyeHandoverOfficialTerm').addEventListener('change',()=>renderOfficialInfo(officialTerms[by('leyeHandoverOfficialTerm').value],'選擇學期後按「帶入學期日期」；不會更動任何已儲存草稿。'));
if(supabaseClient.auth?.onAuthStateChange)supabaseClient.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){hide();by('leyeHandoverStatus').textContent='已登出。'}if(event==='SIGNED_IN'&&verifiedUser&&session?.user?.id!==verifiedUser){hide();by('leyeHandoverStatus').textContent='登入帳號已變更，請重新整理並驗證行政身分。'}});
})(globalThis);
