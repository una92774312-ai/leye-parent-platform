/* One monthly schedule entry: ordinary assignments remain on existing RPCs; holiday drafts have isolated read/write paths. */
(function(){
"use strict";
const h=(tag,text,cls)=>{let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(t,f)=>{let e=h('button',t,'btn btnGray');e.type='button';e.onclick=f;return e};
const options=(e,pairs,selected)=>{e.replaceChildren(...pairs.map(([v,t])=>new Option(t,v)));if(pairs.some(x=>x[0]===selected))e.value=selected};
const clone=x=>JSON.parse(JSON.stringify(x));
const errors={ACTIVE_SESSION_REQUIRED:'行政登入已失效，請從教職員平台重新登入。',ADMIN_ONLY:'此功能僅限行政管理老師。',DRAFT_CHANGED_RELOAD:'寒暑假計畫已異動，請重新讀取月班表。',OPERATING_PLAN_CANNOT_LINK:'此計畫已開始營運，不能透過草稿班表覆蓋。',INVALID_INTAKE_SHIFT:'教師班表格式或任職狀態有誤。',INCOMPLETE_SCOPE_ROSTER:'幼兒名冊已異動，先到第三後台核對名冊。',PLAN_TEACHER_GROUPS_DO_NOT_MATCH_INTAKE:'老師班級與原計畫不一致，請核對。',DUPLICATE_SHIFT:'同一老師不能重複排班。',INVALID_INTAKE_CHILD:'幼生學籍或原班級已變動，請重新核對名冊。',INVALID_INTAKE_CHILD_DAYS:'幼生的服務日或接回時段需重新核對。',PLAN_GROUPS_DO_NOT_MATCH_INTAKE:'白天或課後分班不符合本計畫。'};
function vacationError(e){let x=String(e?.message??e??'');for(const k of Object.keys(errors))if(x.includes(k))return errors[k];if(/network|fetch|timeout|offline/i.test(x))return '網路連線暫時中斷，請稍後重新讀取。';if(/[\u3400-\u9fff]/.test(x))return x.replace(/[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+/g,'系統檢查未通過');return '操作暫時未完成，請重新讀取月班表。'}
async function rpc(n,args={}){const {data,error}=await supabaseClient.rpc(n,args);if(error)throw error;return data}
async function verifyAdmin(staffId,userId){if(currentStaff?.id!==staffId||currentStaff?.role!=='admin'||currentStaff?.active!==true||currentUser?.id!==userId)throw Error('行政登入已失效，請重新登入');const p=await rpc('admin_session_profile');if(p?.id!==staffId||p?.role!=='admin'||p.active!==true)throw Error('行政管理權限已異動，請重新登入')}
async function recover(staffId,userId,alive){if(typeof teacherSessionClient==='undefined'||!teacherSessionClient.auth?.getSession||!teacherSessionClient.auth?.getUser||!supabaseClient.auth?.setSession||!alive())return false;
 try{const s=await teacherSessionClient.auth.getSession();const t=s.data?.session;if(s.error||!t?.access_token||!t.refresh_token||t.user?.id!==userId)return false;
 const [u,p,v]=await Promise.all([teacherSessionClient.auth.getUser(),teacherSessionClient.rpc('admin_session_profile'),teacherSessionClient.rpc('leye_vacation_drafts')]);
 if(u.error||u.data?.user?.id!==userId||p.error||p.data?.id!==staffId||p.data?.role!=='admin'||p.data?.active!==true||v.error||!Array.isArray(v.data)||!alive())return false;
 const x=await supabaseClient.auth.setSession({access_token:t.access_token,refresh_token:t.refresh_token});return !x.error&&x.data?.session?.user?.id===userId&&alive();
 }catch(_){return false}}
function holidayMonthBoard(r,p,context,allStaff,baseCurrent,conflicts,initialMonth,initialMode,initialDate,onSave){
 const root=h('details');root.id='leyeVacationScheduleBoard';root.className='vcitem';root.append(h('summary','📅 月排班／拖曳換班（寒暑假）'));
 const original=r.shifts.map(({staff_id,date,mode,group,end})=>({staff_id,date,mode,group,end}));
 const children=r.children.map(({child_id,original_class_id,days})=>({child_id,original_class_id,days:clone(days)}));
 const dates=clone(p.plan.days),dateSet=new Set(dates),groups=p.plan.schedule?.groups||[];
 let rows=clone(original),month=initialMonth||dates[0]?.slice(0,7),mode=initialMode||'after',half='all',onlyFilled=true,selection=null,saving=false,saveUncertain=false,dragFrom=null;
 const excluded=new Set((context.staff||[]).map(x=>x.id));const eligible=s=>s?.active===true&&['admin','class_teacher','aftercare_teacher'].includes(s.role)&&!excluded.has(s.id);
 const staffById=new Map(allStaff.map(s=>[s.id,s])),name=id=>staffById.get(id)?.display_name||'教師待核對';
 const current=()=>!saveUncertain&&baseCurrent();
 const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const editable=t=>current()&&dateSet.has(t.date)&&!conflicts.has(t.date)&&t.date>=today()&&eligible(staffById.get(t.staff_id));
 const colors=['#f7dce1','#dbead9','#fce8c8','#dce8fb','#e9ddf4','#f9dfcf','#dcece8','#e8ebcc'];
 const color=id=>colors[[...String(id)].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)%colors.length];
 const controls=h('div',undefined,'scheduleSheetToolbar'),title=h('div',undefined,'scheduleSheetToolbarTitle'),toolbar=h('div',undefined,'scheduleDbControls');
 const monthSelect=h('select'),dayTab=btn('白天加托｜08:00–16:00',()=>switchMode('day')),afterTab=btn('課托｜16:00–18:00',()=>switchMode('after'));
 monthSelect.setAttribute('aria-label','排班月份');options(monthSelect,[...new Set(dates.map(x=>x.slice(0,7)))].map(x=>[x,x.replace('-','年')+'月']),month);
 const filterButtons=[['all','整月'],['first','1–15 日'],['second','16 日起']].map(([k,t])=>{const b=btn(t,()=>{half=k;render()});b.className='scheduleSheetFilter';return[k,b]});
 const filled=btn('只看有排班日期',()=>{onlyFilled=!onlyFilled;render()});filled.className='scheduleSheetFilter';dayTab.className=afterTab.className='scheduleSheetFilter';
 toolbar.append(monthSelect,dayTab,afterTab,...filterButtons.map(x=>x[1]),filled);controls.append(title,toolbar);
 const help=h('div','同一天、同一時段可點選或拖曳互換老師；右側可選未排班老師。原班級時段保留，修改後確認儲存。','scheduleEditBar');help.id='holidayScheduleHelp';help.setAttribute('role','status');
 const actions=h('div',undefined,'scheduleDbControls'),clear=btn('取消選取（Esc）',()=>{selection=null;updateSelection();message('已取消選取。')}),undo=btn('還原未儲存異動',()=>{rows=clone(original);selection=null;message('已還原未儲存異動。');render()}),save=btn('儲存班表異動',saveEdits);
 save.id='holidayScheduleSave';save.className='btn btnGreen';actions.append(clear,undo,save);
 const workspace=h('div',undefined,'holidayScheduleWorkspace'),frame=h('div',undefined,'scheduleSheetFrame');frame.tabIndex=0;frame.setAttribute('aria-label','寒暑假月排班表，可左右捲動');
 const aside=h('aside',undefined,'holidaySchedulePool'),poolDate=h('select'),search=h('input'),poolStatus=h('p'),pool=h('div',undefined,'holidaySchedulePoolList');
 poolDate.setAttribute('aria-label','選擇代課日期');search.type='search';search.placeholder='搜尋老師姓名';search.setAttribute('aria-label','搜尋代課老師');aside.append(h('h4','可代課老師'),h('small','以下為本假期該時段未排班教師，仍須確認可出勤。'),poolDate,poolStatus,search,pool);workspace.append(frame,aside);
 const adjustment=h('div',undefined,'scheduleDbControls');const endLabel=h('small','選取課後教師可調整下班時間：'),endInput=h('select'),endApply=btn('調整下班時間',changeEnd);
 options(endInput,[['17','17:00'],['18','18:00']],'17');endInput.setAttribute('aria-label','老師下班時間');adjustment.append(endLabel,endInput,endApply);
 const details=h('details');details.append(h('summary','查看尚未儲存的異動'));const diff=h('div',undefined,'scheduleSheetDiffList');details.append(diff);
 const style=h('style');style.textContent='#leyeVacationScheduleBoard .holidayScheduleWorkspace{display:grid;grid-template-columns:minmax(0,1fr) 184px;gap:12px;align-items:start}#leyeVacationScheduleBoard .scheduleSheetFrame{min-width:0;border:1px solid #dce6e9;border-radius:9px}#leyeVacationScheduleBoard .holidaySchedulePool{background:#f8faf9;border:1px solid #d9e5df;border-radius:9px;padding:10px;min-width:0}#leyeVacationScheduleBoard .holidaySchedulePool h4{margin:0 0 7px}#leyeVacationScheduleBoard .holidaySchedulePool select,#leyeVacationScheduleBoard .holidaySchedulePool input{width:100%;min-width:0;box-sizing:border-box;padding:6px;font-size:.86rem}#leyeVacationScheduleBoard .holidaySchedulePoolList{max-height:440px;overflow:auto;display:grid;gap:5px;margin-top:8px}#leyeVacationScheduleBoard .holidayTeacher{display:block;width:100%;min-height:40px;box-sizing:border-box;margin:0;cursor:grab;text-align:center;color:#36404a;border:1px solid #d9e1df;background:var(--teacher-color,#eef2f4);padding:7px 4px;border-radius:7px;font-size:.84rem;font-weight:750;touch-action:manipulation;white-space:normal}#leyeVacationScheduleBoard .holidayTeacher:disabled{cursor:default;opacity:.8}#leyeVacationScheduleBoard .holidayPicked{outline:2px solid #547baf;outline-offset:1px}#leyeVacationScheduleBoard .holidayDrop{outline:2px dashed #547baf;outline-offset:-2px}#leyeVacationScheduleBoard .scheduleEditBar{background:#f4f7fa;color:#35516b;border:1px solid #dbe5ee;border-radius:8px;padding:10px;margin:8px 0;font-size:.85rem}#leyeVacationScheduleBoard .scheduleDbControls{margin:8px 0}#leyeVacationScheduleBoard .scheduleDbControls button{min-height:38px}#leyeVacationScheduleBoard tr[data-holiday-day-selected="true"] .scheduleDateCell,#leyeVacationScheduleBoard tr[data-holiday-day-selected="true"] .scheduleWeekCell{background:#deedf8!important;color:#285980}@media(max-width:650px){#leyeVacationScheduleBoard .holidayScheduleWorkspace{grid-template-columns:minmax(0,1fr)}#leyeVacationScheduleBoard .holidaySchedulePoolList{grid-template-columns:repeat(2,minmax(0,1fr));max-height:180px}#leyeVacationScheduleBoard .scheduleSheetFrame{max-height:360px}#leyeVacationScheduleBoard .scheduleDateHeader,#leyeVacationScheduleBoard .scheduleDateCell{width:58px;min-width:58px}#leyeVacationScheduleBoard .scheduleWeekHeader,#leyeVacationScheduleBoard .scheduleWeekCell{left:58px;width:30px;min-width:30px}#leyeVacationScheduleBoard .scheduleTeacherCell{min-width:98px;width:98px;max-width:98px}}';
 root.append(style,controls,help,actions,workspace,adjustment,details,h('small','只修改尚未營運的寒暑假行政草稿，不變更平日排班、幼兒名冊、收費或通知。'));
 function message(t){help.textContent=t}
 function switchMode(m){mode=m;selection=null;render();message('已切換'+(m==='day'?'白天班':'課後班')+'。')}
 function monthDates(){return dates.filter(x=>x.startsWith(month))}
 function activeDay(){return poolDate.value}
 function candidates(){let day=activeDay();if(!dateSet.has(day)||conflicts.has(day)||day<today()||!current())return [];const used=new Set(rows.filter(x=>x.date===day&&x.mode===mode).map(x=>x.staff_id));return allStaff.filter(s=>eligible(s)&&!used.has(s.id)).sort((a,b)=>a.display_name.localeCompare(b.display_name,'zh-Hant'))}
 function changes(){return rows.map((x,i)=>({before:original[i],after:x,i})).filter(x=>JSON.stringify(x.before)!==JSON.stringify(x.after))}
 function checkCoverage(next){
  const seen=new Set();for(const t of next){const k=t.date+'|'+t.mode+'|'+t.staff_id;if(seen.has(k))throw Error('老師同一天、同一時段不能重複排班。');seen.add(k)}
  for(const c of children)for(const d of c.days){if(d.end==null)continue;if(!next.some(t=>t.date===d.date&&t.mode==='day'&&t.group===d.day_group))throw Error('白天班仍須保留教師。');if(Number(d.end)>16&&!next.some(t=>t.date===d.date&&t.mode==='after'&&t.group===d.after_group&&Number(t.end)>=Number(d.end)))throw Error('此調整會使課後班缺少留到幼兒接回時間的老師。')}
 }
 function chooseSlot(i){const t=rows[i];if(!editable(t)){selection=null;message('此教師或日期不開放調整，請先核對身分與服務日。');updateSelection();return}if(activeDay()!==t.date){poolDate.value=t.date;renderPool();highlightDay()}selection={kind:'slot',i,date:t.date};message('已選 '+name(t.staff_id)+'｜'+t.date+' '+t.group+'，請選同日老師或右側代課老師。');updateSelection()}
 function choosePool(id){if(!candidates().some(s=>s.id===id)){message('這位老師的代課資格需重新核對。');return}selection={kind:'pool',id,date:activeDay()};message('已選 '+name(id)+'，請點選同一天要替換的老師。');updateSelection()}
 function applySelection(target){
  if(!selection||saving||!current())return;
  const t=rows[target];if(!editable(t)||selection.date!==t.date||t.mode!==mode){message('只能調整同一天、同一時段且尚未過去的有效教師班表。');return}
  let next=clone(rows);
  try{
   if(selection.kind==='slot'){const source=selection.i;if(source===target){selection=null;updateSelection();return}const u=rows[source];if(!editable(u)||u.mode!==t.mode||u.date!==t.date)throw Error('只能互換同日同時段的老師。');if(u.group===t.group&&u.end===t.end){selection=null;message('兩位老師在相同班級與時段，不需要交換。');updateSelection();return}next[source].staff_id=t.staff_id;next[target].staff_id=u.staff_id;message(name(u.staff_id)+' 與 '+name(t.staff_id)+' 已互換（尚未儲存）。');}
   else{if(!candidates().some(s=>s.id===selection.id))throw Error('此老師在該時段已有排班或不具代課資格。');next[target].staff_id=selection.id;message(name(t.staff_id)+' 已替換為 '+name(selection.id)+'（尚未儲存）。')}
   checkCoverage(next);rows=next;selection=null;render();
  }catch(e){message(vacationError(e))}
 }
 function changeEnd(){if(selection?.kind!=='slot'||mode!=='after')return;const i=selection.i,t=rows[i];if(!editable(t))return;try{const next=clone(rows);next[i].end=Number(endInput.value);checkCoverage(next);rows=next;selection=null;message('已調整老師下班時間（尚未儲存）。');render()}catch(e){message(vacationError(e))}}
 function updateSelection(){root.querySelectorAll('.holidayPicked').forEach(x=>x.classList.remove('holidayPicked'));if(selection){const el=selection.kind==='slot'?root.querySelector('[data-holiday-slot="'+selection.i+'"]'):root.querySelector('[data-holiday-pool="'+CSS.escape(selection.id)+'"]');el?.classList.add('holidayPicked')}const editing=selection?.kind==='slot'&&mode==='after'&&editable(rows[selection.i]);adjustment.hidden=!editing;adjustment.style.display=editing?'flex':'none';if(editing)endInput.value=String(rows[selection.i].end)}
 function highlightDay(){frame.querySelectorAll('tr[data-holiday-date]').forEach(tr=>tr.dataset.holidayDaySelected=String(tr.dataset.holidayDate===activeDay()))}
 function renderPool(){pool.replaceChildren();const list=candidates();poolStatus.textContent=activeDay()+'｜'+list.length+' 位未排班候選';for(const s of list){if(!s.display_name.includes(search.value.trim()))continue;const b= h('button',s.display_name,'holidayTeacher');b.type='button';b.draggable=true;b.dataset.holidayPool=s.id;b.style.setProperty('--teacher-color',color(s.id));b.onclick=()=>{if(selection?.kind==='slot'){const idx=selection.i;choosePool(s.id);applySelection(idx)}else choosePool(s.id)};b.ondragstart=e=>{choosePool(s.id);dragFrom='pool:'+s.id;e.dataTransfer.setData('text/plain',dragFrom);e.dataTransfer.effectAllowed='move'};b.ondragend=()=>{dragFrom=null;root.querySelectorAll('.holidayDrop').forEach(el=>el.classList.remove('holidayDrop'))};pool.append(b)}updateSelection()}
 function render(){
  const oldDate=poolDate.value||initialDate;options(poolDate,monthDates().map(x=>[x,x]),monthDates().includes(oldDate)?oldDate:monthDates().find(x=>x>=today())||monthDates()[0]);title.textContent='寒暑假班表｜'+month.replace('-','/')+'｜'+(mode==='day'?'白天加托（08:00–16:00）':'課後托育（16:00–18:00）');
  dayTab.setAttribute('aria-pressed',String(mode==='day'));afterTab.setAttribute('aria-pressed',String(mode==='after'));for(const [k,b] of filterButtons)b.setAttribute('aria-pressed',String(k===half));filled.textContent=onlyFilled?'包含未排班日期':'只看有排班日期';filled.setAttribute('aria-pressed',String(onlyFilled));
  const g=groups.filter(x=>mode==='day'?x.period==='day':x.period!=='day');const maxSlots=g.map(x=>Math.max(1,...monthDates().map(d=>rows.filter(t=>t.date===d&&t.mode===mode&&t.group===x.name).length)));
  const table=h('table',undefined,'scheduleExcelTable'),thead=h('thead'),head=h('tr'),sub=h('tr');const dh=h('th','日期','scheduleDateHeader'),wh=h('th','星期','scheduleWeekHeader');dh.rowSpan=wh.rowSpan=2;head.append(dh,wh);
  g.forEach((x,j)=>{const th=h('th',x.name+(mode==='after'?' '+(x.period==='after18'?'18:00':'17:00'):''));th.colSpan=maxSlots[j];head.append(th);for(let k=0;k<maxSlots[j];k++)sub.append(h('th','老師 '+(k+1)))});
  thead.append(head,sub);table.append(thead);const tbody=h('tbody'),[y,m]=month.split('-').map(Number),n=new Date(Date.UTC(y,m,0)).getUTCDate();
  for(let d=1;d<=n;d++){const date=month+'-'+String(d).padStart(2,'0'),dayRows=rows.filter(t=>t.date===date&&t.mode===mode);
   if((half==='first'&&d>15)||(half==='second'&&d<16)||(onlyFilled&&!dayRows.length))continue;
   const tr=h('tr',undefined,dayRows.length?'':'scheduleDbEmptyDate');tr.dataset.holidayDate=date;tr.append(h('td',date.slice(5).replace('-','/'),'scheduleDateCell'),h('td','日一二三四五六'[new Date(date+'T12:00:00Z').getUTCDay()],'scheduleWeekCell'));
   g.forEach((x,j)=>{const indexes=rows.map((t,i)=>({t,i})).filter(o=>o.t.date===date&&o.t.mode===mode&&o.t.group===x.name);for(let k=0;k<maxSlots[j];k++){const td=h('td',undefined,'scheduleTeacherCell');const o=indexes[k];if(!o)td.append(h('span','—','scheduleDbCalendarEmpty'));else{const b=h('button',name(o.t.staff_id),'holidayTeacher');b.type='button';b.dataset.holidaySlot=String(o.i);if(o.t.mode==='after'){const time=h('small',o.t.end+':00','scheduleTeacherMeta');time.style.display='block';b.append(time)}if(staffById.get(o.t.staff_id)?.role==='admin_viewer'){const warning=h('small','身分待確認','scheduleTeacherMeta');warning.style.display='block';b.append(warning)}b.style.setProperty('--teacher-color',color(o.t.staff_id));b.disabled=!editable(o.t);b.draggable=!b.disabled;
   b.onclick=()=>{if(selection&&!(selection.kind==='slot'&&selection.i===o.i))applySelection(o.i);else chooseSlot(o.i)};
   b.ondragstart=e=>{if(b.disabled){e.preventDefault();return}chooseSlot(o.i);dragFrom='slot:'+o.i;e.dataTransfer.setData('text/plain',dragFrom);e.dataTransfer.effectAllowed='move'};b.ondragover=e=>{if(selection?.date===o.t.date&&!b.disabled){e.preventDefault();b.classList.add('holidayDrop')}};b.ondragleave=()=>b.classList.remove('holidayDrop');b.ondrop=e=>{e.preventDefault();b.classList.remove('holidayDrop');if(dragFrom&&e.dataTransfer.getData('text/plain')===dragFrom)applySelection(o.i);dragFrom=null};b.ondragend=()=>{dragFrom=null;root.querySelectorAll('.holidayDrop').forEach(el=>el.classList.remove('holidayDrop'))};td.append(b)}tr.append(td)}});
   tbody.append(tr)
  }table.append(tbody);frame.replaceChildren(table);if(!tbody.children.length)frame.append(h('p','這個日期範圍沒有排班，可切換整月或包含未排班日期。','scheduleSheetEmpty'));
  highlightDay();renderPool();const c=changes();diff.replaceChildren(...(c.length?c.map(x=>h('p',x.before.date+'｜'+x.before.group+'｜'+name(x.before.staff_id)+(x.before.mode==='after'?' '+x.before.end+':00':'')+' → '+name(x.after.staff_id)+(x.after.mode==='after'?' '+x.after.end+':00':''))):[h('p','目前沒有未儲存異動。')]));save.disabled=!c.length||saving||!current();undo.disabled=!c.length||saving;updateSelection()
 }
 async function saveEdits(){if(saving||!changes().length||!current())return;try{checkCoverage(rows);if(changes().some(x=>conflicts.has(x.before.date)||x.before.date<today()||!eligible(staffById.get(x.after.staff_id))))throw Error('異動包含日期衝突、已過日期或資格待確認教師，請重新讀取。');if(!confirm('確認儲存 '+changes().length+' 項寒暑假教師班表異動？幼兒名冊與平日班表不會變更。'))return;saving=true;save.disabled=true;undo.disabled=true;
 const ok=await onSave({schema:1,dates,children,shifts:clone(rows)},{month,mode,day:activeDay()});if(!ok){saveUncertain=true;message('未確認儲存成功，請重新讀取月排班再操作，避免重複保存。')}else{for(let i=0;i<rows.length;i++)original[i]=clone(rows[i]);message('已儲存寒暑假班表異動。')}
 }catch(e){if(saving)saveUncertain=true;message(vacationError(e))}finally{saving=false;if(root.isConnected)render()}}
 monthSelect.onchange=()=>{month=monthSelect.value;selection=null;half='all';render()};poolDate.onchange=()=>{selection=null;highlightDay();renderPool()};search.oninput=renderPool;root.onkeydown=e=>{if(e.key==='Escape'){selection=null;updateSelection();message('已取消選取。')}};root.open=true;root.holidayDirty=()=>!saveUncertain&&(saving||changes().length>0);root.holidaySaving=()=>saving;render();return root
}
// 展開狀態僅存於目前頁面的記憶體，不寫入 localStorage。
const holidayRosterExpanded=new Set();
const eligibleHolidayStaff=(s,context)=>s?.active===true&&['admin','class_teacher','aftercare_teacher'].includes(s.role)&&!(context.staff||[]).some(x=>x.id===s.id);
const rosterDraftEditable=e=>e?.plan?.plan?.formal_ready===false&&e.plan.plan.four_intake_contract==='per_day_v1'&&Number.isInteger(e.plan.revision)&&e.plan.revision>0&&e.plan.plan.four_intake_id;
function groupMatches(groups,mode,name,end){
 return groups.filter(g=>g.name===name&&(mode==='day'?g.period==='day':g.period==='after18'||(g.period==='after17'&&end===17))).length===1;
}
function validRosterIdentity(child,info,context){
 return !!child&&info?.active===true&&info.morning_class_id===child.original_class_id&&!(context.children||[]).some(x=>x.id===child.child_id);
}
function validRosterDays(child,dates,groups){
 if(!Array.isArray(child?.days)||child.days.length!==dates.length||new Set(child.days.map(d=>d?.date)).size!==dates.length)return false;
 return child.days.every(d=>dates.includes(d?.date)&&(d.end===null?(d.day_group==null&&d.after_group==null):([16,17,18].includes(d.end)&&groupMatches(groups,'day',d.day_group,d.end)&&(d.end===16?d.after_group==null:groupMatches(groups,'after',d.after_group,d.end)))));
}
function rosterText(d){return d?.end==null?'不參加':d.end+':00 接回｜'+d.day_group+(d.end>16?' → '+d.after_group:'')}
function rosterConflicts(plan,plans){return new Set((plan.plan.days||[]).filter(d=>plans.some(x=>x.id!==plan.id&&['winter','summer'].includes(x.plan?.kind)&&Array.isArray(x.plan?.days)&&x.plan.days.includes(d))));}
function sameRosterSource(a,b){const sort=x=>Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;return JSON.stringify(sort(a))===JSON.stringify(sort(b));}
async function readRosterIds(table,fields,ids){
 const result=[];for(let i=0;i<ids.length;i+=100){const {data,error}=await supabaseClient.from(table).select(fields).in('id',ids.slice(i,i+100));if(error)throw error;if(!Array.isArray(data))throw Error('名冊資料讀取未完成');result.push(...data)}return result;
}
// Rebuild only the selected child's selected dates from the immutable source. Never infer enrollment or change another record.
function buildHolidayRosterChange(entry,context,childInfo,staffRows,change,today,conflicts){
 if(!rosterDraftEditable(entry))throw Error('此計畫已非可編輯的行政草稿。');
 const dates=entry.payload.dates,groups=entry.plan.plan.schedule?.groups||[];
 if(entry.payload.schema!==1||!Array.isArray(entry.payload.shifts)||JSON.stringify(dates)!==JSON.stringify(entry.plan.plan.days))throw Error('原始名冊或服務日需先核對。');
 const children=entry.payload.children.filter(c=>c.child_id===change.childId);
 if(children.length!==1||!validRosterIdentity(children[0],childInfo,context)||!validRosterDays(children[0],dates,groups))throw Error('幼生學籍、營運範圍或分班資料已異動，請先至第三後台核對。');
 if(!Array.isArray(change.dates)||!change.dates.length||new Set(change.dates).size!==change.dates.length||change.dates.some(d=>!dates.includes(d)||d<today||conflicts.has(d)))throw Error('只能調整尚未過去、無重疊的已設定服務日。');
 if(![null,16,17,18].includes(change.end))throw Error('接回時間無效。');
 if(change.end!==null&&(!groupMatches(groups,'day',change.dayGroup,change.end)||(change.end>16&&!groupMatches(groups,'after',change.afterGroup,change.end))))throw Error('未選擇有效白天班或符合接回時間的課後班。');
 if(!Array.isArray(context.staff)||!Array.isArray(staffRows))throw Error('教師排班資格未能核對。');
 const staff=new Map(staffRows.map(s=>[s.id,s]));
 const next=clone(entry.payload),child=next.children.find(c=>c.child_id===change.childId),diff=[];
 for(const d of child.days){
  if(!change.dates.includes(d.date))continue;
  const before=clone(d),after={date:d.date,end:change.end,day_group:change.end===null?null:change.dayGroup,after_group:change.end!==null&&change.end>16?change.afterGroup:null};
  if(before.end===after.end&&before.day_group===after.day_group&&before.after_group===after.after_group)continue;
  if(after.end!==null){
   const covers=(mode,name,end)=>next.shifts.some(t=>t.date===d.date&&t.mode===mode&&t.group===name&&Number(t.end)>=end&&eligibleHolidayStaff(staff.get(t.staff_id),context));
   if(!covers('day',after.day_group,16))throw Error(d.date+' 白天 '+after.day_group+' 未有可核對的排班教師，請先調整班表。');
   if(after.end>16&&!covers('after',after.after_group,after.end))throw Error(d.date+' 課後 '+after.after_group+' 缺少留到 '+after.end+':00 的合資格教師，請先調整班表。');
  }
  d.end=after.end;d.day_group=after.day_group;d.after_group=after.after_group;
  diff.push({before,after});
 }
 return {payload:next,diff};
}
async function saveHolidayRosterEdit(entry,change,staffId,userId,alive){
 const planId=entry.plan.id,prior=entry.plan.revision,sourceBefore=entry.plan.plan.four_intake_id;
 if(!alive()||!rosterDraftEditable(entry))throw Error('此計畫已非可編輯的行政草稿。');
 await verifyAdmin(staffId,userId);if(!alive())throw Error('行政頁面已異動，請重新讀取。');
 const [plans,context,source,children,staffRows]=await Promise.all([
  rpc('leye_vacation_drafts'),rpc('leye_four_intake_context'),rpc('leye_four_intake_open',{p_id:sourceBefore}),
  readRosterIds('children','id,name,morning_class_id,active',[change.childId]),
  readRosterIds('staff','id,role,active',[...new Set(entry.payload.shifts.map(t=>t.staff_id))])
 ]);
 if(!alive()||entry.plan.revision!==prior||entry.plan.plan.four_intake_id!==sourceBefore)throw Error('名冊已異動，請重新讀取。');
 if(!Array.isArray(plans)||!Array.isArray(context?.children)||!Array.isArray(context?.staff)||children.length!==1)throw Error('學籍、教師排班或行政計畫未能重新核對。');
 const fresh=plans.find(p=>p.id===planId);
 if(!fresh||fresh.revision!==prior||fresh.plan.four_intake_id!==sourceBefore||!sameRosterSource(source,entry.payload))throw Error('名冊版本已異動，請重新讀取。');
 const rebuilt=buildHolidayRosterChange({plan:fresh,payload:source},context,children[0],staffRows,change,taipeiToday(),rosterConflicts(fresh,plans));
 if(!rebuilt.diff.length)throw Error('沒有需儲存的異動。');
 // Final actor and date check before invoking the existing transactional linked-draft RPC.
 await verifyAdmin(staffId,userId);if(!alive()||entry.plan.revision!==prior||entry.plan.plan.four_intake_id!==sourceBefore||change.dates.some(d=>d<taipeiToday()))throw Error('行政頁面、日期或名冊已異動，請重新讀取。');
 const intake=crypto.randomUUID(),result=await rpc('leye_four_intake_save_linked',{p_plan_id:planId,p_expected_revision:prior,p_intake_id:intake,p_payload:rebuilt.payload});
 if(!alive()||result?.id!==planId||result.revision!==prior+1||result.source_id!==intake||result.plan?.four_intake_id!==intake||result.plan?.formal_ready!==false||result.plan?.four_intake_contract!=='per_day_v1'||result.formal_operation!==false||JSON.stringify(result.plan.days)!==JSON.stringify(rebuilt.payload.dates))throw Error('未確認儲存結果，請重新讀取名冊再操作，避免重複提交。');
 entry.plan.revision=result.revision;entry.plan.plan=result.plan;entry.payload=rebuilt.payload;
 return rebuilt.diff.length;
}
function holidayRosterBoard(entry,context,initialDay,alive,verify,initialMode="day",compact=false,refresh=null,onSave=null){
 const root=h('section');root.id='leyeVacationRosterBoard';root.style.cssText='min-width:0;margin:10px 0';
 const status=h('p','正在讀取幼生姓名與原班級…');status.setAttribute('role','status');
 const feedback=h('p');feedback.setAttribute('role','status');feedback.style.color='#365c41';
 const controls=h('div',undefined,'scheduleDbControls'),date=h('select'),group=h('select'),time=h('select'),search=h('input');
 date.setAttribute('aria-label','名冊日期');group.setAttribute('aria-label','幼生班級');time.setAttribute('aria-label','接回時間');search.type='search';search.placeholder='搜尋幼生姓名';search.setAttribute('aria-label','搜尋幼生姓名');search.style.maxWidth='180px';
 const dates=entry.payload.dates,groups=entry.plan.plan.schedule?.groups||[],neverLabel='未參加'+(entry.plan.plan.kind==='summer'?'暑托':'寒托');
 options(date,dates.map(d=>[d,d+'（'+ '日一二三四五六'[new Date(d+'T12:00:00Z').getUTCDay()]+'）']),dates.includes(initialDay)?initialDay:(dates.find(d=>d>=taipeiToday())||dates.at(-1)));
 let mode=initialMode,directory=null,loading=false,request=0,saving=false,uncertain=false;
 const excluded=new Set((context.children||[]).map(c=>c.id));
 const selectedId=()=>entry.plan.plan.four_intake_id;
 const tabs=[['day','白天加托'],['after','課托'],['unscheduled','未排入當日'],['never',neverLabel]].map(([v,t])=>[v,btn(t,()=>{mode=v;render()})]);for(const [,b] of tabs)b.className='scheduleSheetFilter';
 const unassigned=btn('未排入當日',()=>{mode=mode==='unscheduled'?initialMode:'unscheduled';render()}),never=btn(neverLabel,()=>{mode=mode==='never'?initialMode:'never';render()});unassigned.className=never.className='scheduleSheetFilter';
 const reload=btn('更新名冊',()=>refresh?refresh(date.value):load());controls.append(date,...(compact?[unassigned,never]:tabs.map(x=>x[1])),group,time,search,reload);
 const cards=h('div');cards.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px;align-items:start';const total=h('p');total.style.fontWeight='700';
 const style=h('style');style.textContent='#leyeVacationRosterBoard [aria-pressed="true"]{background:#d9eafa;border-color:#587a99;color:#183d61} #leyeVacationRosterBoard select,#leyeVacationRosterBoard input{max-width:100%;min-width:0} #leyeVacationRosterBoard .v-roster-card{background:white;border:1px solid #cfdee5;padding:12px;border-radius:12px;min-width:0} #leyeVacationRosterBoard .v-roster-card>summary{cursor:pointer;font-weight:700;overflow-wrap:anywhere} #leyeVacationRosterBoard .v-roster-card>summary:focus-visible{outline:2px solid #587a99;outline-offset:3px} #leyeVacationRosterBoard .v-roster-row{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid #e6eef1;overflow-wrap:anywhere} #leyeVacationRosterBoard .v-roster-row>span{min-width:0;flex:1} #leyeVacationRosterBoard .v-roster-row small{color:#526b7b;flex-shrink:0} #leyeVacationRosterBoard .v-roster-row button{margin:0;padding:4px 8px;font-size:.82rem;flex-shrink:0} #leyeVacationRosterBoard .v-roster-edit{border:1px solid #c6d9d0;border-radius:12px;padding:14px;width:min(560px,calc(100vw - 20px));max-height:85vh;overflow:auto;box-sizing:border-box;color:#26382d;background:#fff} #leyeVacationRosterBoard .v-roster-edit::backdrop{background:#15252f88} #leyeVacationRosterBoard .v-roster-edit fieldset{border:1px solid #dbe5df;border-radius:8px;margin:8px 0;padding:8px} #leyeVacationRosterBoard .v-roster-date-list{display:flex;flex-wrap:wrap;gap:6px 12px} #leyeVacationRosterBoard .v-roster-date-list label{display:flex;align-items:center;gap:5px;min-width:0;width:auto;flex:0 1 auto} #leyeVacationRosterBoard .v-roster-date-list label span{white-space:nowrap} #leyeVacationRosterBoard .v-roster-date-list input[type=checkbox]{width:auto;min-width:16px;margin:0} #leyeVacationRosterBoard .v-roster-edit label.v-roster-field{display:grid;gap:4px;margin:8px 0} #leyeVacationRosterBoard .v-roster-edit .v-roster-changes{font-size:.88rem;max-height:170px;overflow:auto;background:#f5f8f6;padding:8px;border-radius:8px} #leyeVacationRosterBoard .v-roster-edit .v-roster-changes p{margin:3px 0} #leyeVacationRosterBoard .v-roster-edit-actions{position:sticky;bottom:0;padding:9px 0 2px;background:#fff;z-index:1;border-top:1px solid #e7eee9} #leyeVacationRosterBoard [hidden]{display:none!important}';
 const editor=h('dialog',undefined,'v-roster-edit');editor.setAttribute('aria-label','調整寒暑托名冊');editor.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
 root.append(style,status,feedback,controls,total,cards,editor);
 function current(){return alive()&&root.isConnected}
 function records(){return entry.payload.children.map(c=>({c,d:Array.isArray(c.days)?c.days.filter(x=>x?.date===date.value):[],info:directory?.children.get(c.child_id)}));}
 function valid(row){return validRosterIdentity(row.c,row.info,context)&&row.d.length===1&&validRosterDays(row.c,dates,groups);}
 function canEdit(){return current()&&!loading&&!saving&&!uncertain&&typeof onSave==='function'&&rosterDraftEditable(entry)&&Array.isArray(directory?.staff)&&date.value>=taipeiToday()&&!entry.conflicts?.has(date.value)}
 function rememberFolds(){for(const item of cards.querySelectorAll('details[data-fold-key]')){if(item.open)holidayRosterExpanded.add(item.dataset.foldKey);else holidayRosterExpanded.delete(item.dataset.foldKey)}}
 function render(){
  rememberFolds();cards.replaceChildren();total.textContent='';if(!current()||!directory)return;
  const rows=records(),clean=rows.filter(valid).map(r=>({...r,d:r.d[0]})),issues=rows.length-clean.length;
  const enrolled=clean.filter(x=>x.d.end!=null),after=enrolled.filter(x=>x.d.end>16),absent=clean.filter(x=>x.d.end===null),neverEnrolled=clean.filter(x=>x.c.days.every(d=>d.end===null));
  const n=t=>enrolled.filter(x=>x.d.end===t).length;
  total.textContent='當日加托 '+enrolled.length+' 人｜課托 '+after.length+' 人｜16:00 '+n(16)+' 人・17:00 '+n(17)+' 人・18:00 '+n(18)+' 人｜未排入 '+absent.length+' 人｜'+neverLabel+' '+neverEnrolled.length+' 人';
  status.textContent='已匯入名冊 '+rows.length+' 人｜'+date.value+'｜第 '+entry.plan.revision+' 版行政草稿（非實際出勤）'+(issues?'｜'+issues+' 筆資料待核對，不列入正常統計':'')+(!Array.isArray(directory.staff)?'｜教師身分未能核對，暫停調整':'')+(entry.conflicts?.has(date.value)?'｜服務日與其他計畫重疊，暫停調整':'')+(date.value<taipeiToday()?'｜已過日期僅供查看':'');
  for(const [v,b] of tabs)b.setAttribute('aria-pressed',String(v===mode));unassigned.textContent=mode==='unscheduled'?'返回名冊':'未排入當日';unassigned.setAttribute('aria-pressed',String(mode==='unscheduled'));never.textContent=mode==='never'?'返回名冊':neverLabel;never.setAttribute('aria-pressed',String(mode==='never'));
  const ordinaryMode=mode==='day'||mode==='after',periodGroups=groups.filter(g=>mode==='day'?g.period==='day':g.period!=='day').map(g=>g.name);
  const key=r=>mode==='day'?r.d.day_group:mode==='after'?r.d.after_group:directory.classes.get(r.c.original_class_id)?.name||'原班級待核對';
  const base=mode==='day'?enrolled:mode==='after'?after:mode==='never'?neverEnrolled:absent;
  const keys=[...new Set([...(ordinaryMode?periodGroups:[]),...base.map(r=>key(r)||'分班待核對')])];
  const oldGroup=group.value,oldTime=time.value;options(group,[['','全部班級'],...keys.map(k=>[k,k])],oldGroup);
  options(time,mode==='day'?[['','所有接回時間'],['16','16:00'],['17','17:00'],['18','18:00']]:mode==='after'?[['','所有接回時間'],['17','17:00'],['18','18:00']]:[['','所有幼生']],oldTime);time.hidden=!ordinaryMode;
  const q=search.value.trim(),filtered=base.filter(r=>(!group.value||(key(r)||'分班待核對')===group.value)&&(!time.value||Number(time.value)===r.d.end)&&(!q||r.info.name.includes(q)));
  if(mode==='never'){const tip=h('p','整個假期均未排入托育的幼生；按「調整」即可選擇日期加入。');tip.style.gridColumn='1/-1';cards.append(tip);}
  for(const k of keys){if(group.value&&group.value!==k)continue;
   const list=filtered.filter(r=>(key(r)||'分班待核對')===k).sort((a,b)=>(a.d.end??0)-(b.d.end??0)||String(a.info.name).localeCompare(String(b.info.name),'zh-Hant'));
   if(q&&!list.length)continue;
   const box=h('details',undefined,'v-roster-card');box.dataset.foldKey=JSON.stringify([entry.plan.id,initialMode,mode,k]);box.open=holidayRosterExpanded.has(box.dataset.foldKey);box.addEventListener('toggle',()=>{if(box.isConnected){if(box.open)holidayRosterExpanded.add(box.dataset.foldKey);else holidayRosterExpanded.delete(box.dataset.foldKey)}});box.append(h('summary',k+'｜'+list.length+' 人'));
   for(const r of list){const label=h('div',undefined,'v-roster-row'),left=h('span',r.info.name),original=directory.classes.get(r.c.original_class_id)?.name;if(ordinaryMode&&original&&original!==k){const orig=h('small','原 '+original);orig.style.cssText='display:block;color:#526b7b';left.append(orig)}
    const adjust=btn('調整',()=>openEditor(r.c.child_id));adjust.setAttribute('aria-label','調整 '+r.info.name);adjust.disabled=!canEdit();if(adjust.disabled)adjust.title='限可調整的行政草稿服務日';
    label.append(left,h('small',r.d.end==null?'未排入':r.d.end+':00'),adjust);box.append(label)
   }
   if(!list.length)box.append(h('p','沒有符合條件的幼生'));cards.append(box)
  }
  if(!keys.length||!filtered.length&&q)cards.append(h('p','沒有符合條件的幼生。'));
  if(issues){const warn=h('details');warn.append(h('summary','待核對 '+issues+' 筆（學籍、範圍或逐日資料異動）'));for(const r of rows.filter(x=>!valid(x))){if(excluded.has(r.c.child_id))warn.append(h('p','非營運範圍帳號'));else warn.append(h('p',(r.info?.name||'幼生資料無法對應')+'｜需至第三後台核對'))}cards.append(warn)}
 }
 function openEditor(id){
  if(!canEdit())return;const row=records().find(r=>r.c.child_id===id);if(!row||!valid(row))return;
  editor.replaceChildren();const currentDay=row.d[0];const name=h('h3','調整｜'+row.info.name),intro=h('p','只修改勾選的服務日與該幼生，其他幼生、教師班表均保持原樣。');
  const dateBox=h('fieldset'),dateList=h('div',undefined,'v-roster-date-list');dateBox.append(h('legend','調整日期（可複選）'),dateList);
  const checks=[];
  for(const day of dates){const c=h('input');c.type='checkbox';c.value=day;c.disabled=day<taipeiToday()||entry.conflicts?.has(day);c.checked=!c.disabled&&day===date.value;c.setAttribute('aria-label','調整日期 '+day);const l=h('label');l.append(c,h('span',day.slice(5).replace('-','/')+'（'+'日一二三四五六'[new Date(day+'T12:00:00Z').getUTCDay()]+'）'));dateList.append(l);checks.push(c)}
  const all=btn('勾選所有未過服務日',()=>{for(const c of checks)if(!c.disabled)c.checked=true;preview()}),none=btn('清除勾選',()=>{for(const c of checks)c.checked=false;preview()});dateBox.append(all,none);
  const pickup=h('select'),dayGroup=h('select'),afterGroup=h('select');
  const field=(title,input)=>{const l=h('label',undefined,'v-roster-field');l.append(h('span',title),input);input.setAttribute('aria-label',title);return l};
  const pickupField=field('接回時間／參加方式',pickup),dayField=field('白天班',dayGroup),afterField=field('課後班',afterGroup);
  options(pickup,[['none','不參加（取消本日托育）'],['16','16:00 接回（僅白天班）'],['17','17:00 接回'],['18','18:00 接回']],currentDay.end==null?'none':String(currentDay.end));
  options(dayGroup,[['','選擇白天班'],...[...new Set(groups.filter(g=>g.period==='day'&&groupMatches(groups,'day',g.name,16)).map(g=>g.name))].map(x=>[x,x])],currentDay.day_group||'');
  const currentText=h('p','原安排｜'+date.value+'：'+rosterText(currentDay));
  const changes=h('div',undefined,'v-roster-changes'),error=h('p');error.setAttribute('role','status');error.style.color='#9c3428';
  const save=btn('確認儲存草稿',saveChanges),close=btn('關閉',()=>{if(!saving)editor.close()});save.className='btn btnGreen';
  const notice=h('small','本操作僅儲存行政草稿，不會產生實際出勤、扣費、退費、家長通知或正式營運異動。師生比例與退費另由行政核對。');
  const makeChange=()=>({childId:id,dates:checks.filter(c=>c.checked&&!c.disabled).map(c=>c.value),end:pickup.value==='none'?null:Number(pickup.value),dayGroup:dayGroup.value,afterGroup:afterGroup.value});
  function syncGroups(first=false){
   const end=pickup.value==='none'?null:Number(pickup.value);dayField.hidden=end===null;afterField.hidden=end===null||end===16;
   const prev=first?currentDay.after_group:afterGroup.value,eligible=groups.filter(g=>g.period!=='day'&&groupMatches(groups,'after',g.name,end));
   options(afterGroup,[['','選擇課後班'],...[...new Set(eligible.map(g=>g.name))].map(x=>[x,x])],prev||'');
   preview()
  }
  function preview(){
   changes.replaceChildren();error.textContent='';save.disabled=true;if(saving||uncertain)return null;
   try{const result=buildHolidayRosterChange(entry,context,row.info,directory.staff,makeChange(),taipeiToday(),entry.conflicts||new Set());if(!result.diff.length){changes.textContent='目前沒有異動。';return null}
    changes.append(h('strong','將調整 '+result.diff.length+' 個服務日'));
    const counts=new Map(result.diff.map(x=>[x.before.date,{day:0,after:0}]));
    for(const c of entry.payload.children)if(validRosterIdentity(c,directory.children.get(c.child_id),context)&&validRosterDays(c,dates,groups))for(const d of c.days){const n=counts.get(d.date);if(n){if(d.end!==null)n.day++;if(d.end>16)n.after++}}
    for(const x of result.diff){
     const n=counts.get(x.before.date),newDay=n.day+Number(x.after.end!==null)-Number(x.before.end!==null),newAfter=n.after+Number(x.after.end>16)-Number(x.before.end>16);
     const line=h('p',x.before.date+'｜'+rosterText(x.before)+' → '+rosterText(x.after)),numbers=h('small','加托 '+n.day+' → '+newDay+' 人｜課托 '+n.after+' → '+newAfter+' 人');numbers.style.cssText='display:block;color:#526b7b';line.append(numbers);changes.append(line)
    }
    save.disabled=false;return result;
   }catch(e){error.textContent=vacationError(e).replace('月班表','名冊');return null}
  }
  async function saveChanges(){
   if(saving||!canEdit()||!preview())return;const change=makeChange();saving=true;save.disabled=true;close.disabled=true;
   for(const c of [...checks,pickup,dayGroup,afterGroup,all,none])c.disabled=true;error.style.color='#35516b';error.textContent='重新核對行政權限、學籍、最新版本及班表後，再儲存草稿…';
   try{const count=await onSave(change);if(!current())return;feedback.textContent='已儲存第 '+entry.plan.revision+' 版行政草稿｜'+row.info.name+' '+count+' 日異動（不影響正式出勤、收費及通知）。';editor.close();}
   catch(e){uncertain=true;if(current()){error.style.color='#9c3428';error.textContent=vacationError(e).replace('月班表','名冊')+' 請關閉並按「更新名冊」後再操作。';feedback.textContent='儲存結果需重新核對，已暫停調整。'}}
   finally{saving=false;close.disabled=false;if(current())render()}
  }
  pickup.onchange=()=>syncGroups();dayGroup.onchange=afterGroup.onchange=preview;for(const c of checks)c.onchange=preview;
  editor.append(name,intro,dateBox,currentText,pickupField,dayField,afterField,changes,error,notice,h('div',undefined,'scheduleDbControls v-roster-edit-actions'));editor.lastChild.append(save,close);syncGroups(true);
  editor.showModal();
 }
 async function load(){
  if(loading||!current())return;loading=true;const token=++request,source=selectedId();directory=null;rememberFolds();cards.replaceChildren();total.textContent='';status.textContent='正在核對幼生姓名與原班級…';reload.disabled=true;
  try{await verify();if(!current()||token!==request||source!==selectedId())return;
   const ids=[...new Set(entry.payload.children.filter(c=>!excluded.has(c.child_id)).map(c=>c.child_id))],classIds=[...new Set(entry.payload.children.map(c=>c.original_class_id).filter(Boolean))];
   const [children,classes,staff]=await Promise.all([readRosterIds('children','id,name,morning_class_id,active',ids),readRosterIds('classes','id,name',classIds),readRosterIds('staff','id,role,active',[...new Set((entry.payload.shifts||[]).map(t=>t.staff_id))]).catch(()=>null)]);
   if(!current()||token!==request||source!==selectedId())return;
   await verify();if(!current()||token!==request||source!==selectedId())return;
   directory={children:new Map(children.map(x=>[x.id,x])),classes:new Map(classes.map(x=>[x.id,x])),staff};loading=false;render()
  }catch(e){if(current()&&token===request)status.textContent='幼生名冊讀取未完成：'+vacationError(e).replace('月班表','名冊')}
  finally{loading=false;reload.disabled=false}
 }
 date.onchange=group.onchange=time.onchange=search.oninput=render;
 root.selectedDate=()=>date.value;root.start=()=>{if(!directory)load();else render()};root.clear=()=>{request++;directory=null;if(editor.open)editor.close();rememberFolds();cards.replaceChildren();total.textContent=''};
 return root
}
let rosterEntries=[],rosterContext=null,rosterAuth=null,rosterVersion=0,rosterPane=null,rosterPlanId=null,availabilityVersion=0;
const taipeiToday=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const gate=plan=>{
 const d=plan.plan?.days;if(!Array.isArray(d)||!d.length||!plan.plan.four_intake_id||!['winter','summer'].includes(plan.plan.kind))return false;
 const days=[...d].sort(),first=Date.parse(days[0]+'T00:00:00Z'),last=days.at(-1),start=new Date(first-30*86400000).toISOString().slice(0,10),today=taipeiToday();return today>=start&&today<=last;
};
function updateAvailability(text,enabled,kind){
 const day=document.getElementById('rosterViewVacationDay'),after=document.getElementById('rosterViewVacationAfter'),msg=document.getElementById('holidayRosterAvailability');if(!day||!after||!msg)return;
 day.disabled=after.disabled=!enabled;const label=kind==='summer'?'暑托':'寒托';
 day.textContent=label+'幼生名冊（加托）';after.textContent=label+'課後名冊';msg.textContent=text;
}
function clearRoster(){rosterVersion++;rosterPane?.clear?.();rosterPane=null;document.getElementById('holidayRosterContainer')?.replaceChildren();}
async function checkRosterAvailability(){
 const token=++availabilityVersion;if(!isAdmin())return false;const userId=currentUser.id,staffId=currentStaff.id;
 const alive=()=>token===availabilityVersion&&isAdmin()&&currentUser.id===userId&&currentStaff.id===staffId;
 updateAvailability('正在確認假期名冊…',false);rosterEntries=[];rosterContext=null;rosterAuth=null;
 try{
  let plans;try{await verifyAdmin(staffId,userId);plans=await rpc('leye_vacation_drafts')}catch(e){if(!String(e?.message||e).includes('ACTIVE_SESSION_REQUIRED')||!await recover(staffId,userId,alive))throw e;plans=await rpc('leye_vacation_drafts')}
  if(!alive())return false;if(!Array.isArray(plans))throw Error('假期計畫資料不完整');
  const available=plans.filter(gate).sort((a,b)=>a.plan.days[0].localeCompare(b.plan.days[0]));
  if(!available.length){updateAvailability('假期名冊於第三後台匯入、托育開始前30天開放。',false);return false}
  const context=await rpc('leye_four_intake_context');if(!alive())return false;if(!Array.isArray(context?.children))throw Error('名冊範圍未能核對');
  const found=await Promise.all(available.map(async plan=>{const payload=await rpc('leye_four_intake_open',{p_id:plan.plan.four_intake_id});if(payload?.schema!==1||!Array.isArray(payload.children)||!payload.children.length||JSON.stringify(payload.dates)!==JSON.stringify(plan.plan.days))return null;return {plan,payload,conflicts:rosterConflicts(plan,plans)}}));if(!alive())return false;
  rosterEntries=found.filter(Boolean);rosterContext=context;rosterAuth={staffId,userId};const chosen=rosterEntries.find(e=>e.plan.id===rosterPlanId)||rosterEntries[0];
  updateAvailability(chosen?'':'請先在第三後台完成幼生名冊匯入。',!!chosen,chosen?.plan.plan.kind);return !!chosen;
 }catch(e){if(alive())updateAvailability('假期名冊尚未開放：'+vacationError(e),false);return false}
}
async function openRoster(mode,initialDay,requestedPlanId=null){
 initialDay=initialDay||(!requestedPlanId?rosterPane?.selectedDate?.():null);clearRoster();const token=rosterVersion,host=document.getElementById('holidayRosterContainer');if(!host||!isAdmin())return false;
 const unavailable='假期名冊目前未開放或已逾開放期間。請先確認第三後台資料與服務日期。';
 const available=rosterEntries.filter(e=>gate(e.plan));
 if(!rosterAuth||!available.length){host.append(h('p',unavailable));updateAvailability(unavailable,false);return false;}
 const {staffId,userId}=rosterAuth;
 const alive=()=>token===rosterVersion&&host.isConnected&&!host.hidden&&isAdmin()&&currentStaff.id===staffId&&currentUser.id===userId;
 const requested=requestedPlanId?available.find(e=>e.plan.id===requestedPlanId):null;
 if(requestedPlanId&&!requested){host.append(h('p','指定寒暑假計畫尚未開放名冊。請確認第三後台已完成匯入，且服務開始前30天至假期結束之內。'));return false}
 const select=h('select');select.setAttribute('aria-label','寒暑托計畫');const chosen=requested||available.find(e=>e.plan.plan.days.includes(initialDay))||available.find(e=>e.plan.id===rosterPlanId)||available[0];options(select,available.map(e=>[e.plan.id,e.plan.plan.title]),chosen.plan.id);select.hidden=available.length<2;
 const sub=h('div');host.append(select,sub);
 function load(e,day){if(!alive())return;if(!e||!gate(e.plan)){rosterPane?.clear?.();rosterPane=null;sub.replaceChildren(h('p',unavailable));updateAvailability(unavailable,available.some(x=>gate(x.plan)));return;}rosterPlanId=e.plan.id;rosterPane?.clear?.();sub.replaceChildren();updateAvailability('',true,e.plan.plan.kind);
  const board=holidayRosterBoard(e,rosterContext,day,alive,()=>verifyAdmin(staffId,userId),mode,true,async day=>{clearRoster();const version=rosterVersion;host.append(h('p','正在更新名冊…'));const ok=await checkRosterAvailability();if(version!==rosterVersion||host.hidden||!isAdmin())return;if(ok)openRoster(mode,day);else setRosterView('day')},change=>saveHolidayRosterEdit(e,change,staffId,userId,()=>alive()&&rosterPane===board&&board.isConnected&&rosterPlanId===e.plan.id));rosterPane=board;sub.append(board);board.start();}
 select.onchange=()=>load(available.find(e=>e.plan.id===select.value),null);load(chosen,initialDay);return true
}
const state=new WeakMap();let requestedFocus=null;
function beforeLoad(target){const s=state.get(target);if(s?.board?.holidaySaving?.()){s.message('班表正在儲存，請稍候再換月份。');return false}if(s?.board?.holidayDirty?.()&&!confirm('班表有未儲存異動，確定放棄並重新讀取？'))return false;return true}
function isAdmin(){return currentStaff?.role==='admin'&&currentStaff?.active===true&&currentUser?.id}
async function mount(target,year,month,records,serial){
 if(!target||!isAdmin())return;
 const key=year+'-'+String(month).padStart(2,'0'),staffId=currentStaff.id,userId=currentUser.id;
 const host=h('section');host.id='unifiedHolidaySchedule';
 const headline=h('strong','假期班表'),status=h('p','正在核對這個月份的寒暑假服務日…');status.setAttribute('role','status');const header=h('div',undefined,'holidayScheduleHeader'),description=h('div',undefined,'holidayScheduleSummary'),quick=h('div',undefined,'scheduleDbControls holidayScheduleQuick');description.append(headline,status);header.append(description,quick);
 const tools=h('div',undefined,'scheduleDbControls holidayScheduleTools'),back=btn('回到整月班表',showRegular),select=h('select');select.setAttribute('aria-label','寒暑假計畫');
 const reopen=btn('重新讀取月排班',()=>loadDatabaseScheduleView(year,month));const setup=h('a','前往第三後台設定／匯入','btn btnGray');setup.href='admin-manage.html?v=unified-month-20261228#leyeVacationPanel';setup.style.textDecoration='none';
 tools.append(back,select,reopen,setup);back.hidden=true;select.hidden=true;tools.style.display='none';
 const editor=h('div');editor.style.minWidth='0';const baseStyle=h('style');baseStyle.textContent='#unifiedHolidaySchedule [hidden]{display:none!important}';host.append(baseStyle,header,tools,editor);target.prepend(host);
 const s={board:null,message:t=>status.textContent=t,entry:null};state.set(target,s);
 const alive=()=>host.isConnected&&state.get(target)===s&&serial===scheduleDbQuerySerial&&currentStaff?.id===staffId&&currentUser?.id===userId&&isAdmin();
 const regularChildren=[...target.children].filter(e=>e!==host),priorStyle=new Map(regularChildren.map(e=>[e,e.style.display]));
 const ordinaryDates=new Set(records.map(r=>r.date));let entries=[],staff=[],ctx=null,conflicts=new Set();
 function setVisible(holiday){regularChildren.forEach(e=>e.style.display=holiday?'none':priorStyle.get(e));back.hidden=!holiday;select.hidden=!holiday;tools.style.display=holiday?'flex':'none';editor.hidden=!holiday;quick.hidden=holiday}
 function allowLeave(){if(s.board?.holidaySaving?.()){status.textContent='班表正在儲存，請稍候。';return false}return !s.board?.holidayDirty?.()||confirm('尚有未儲存的班表異動，確定放棄？')}
 function showRegular(){if(!allowLeave())return;editor.replaceChildren();s.board=null;s.entry=null;setVisible(false);status.textContent=entries.length?'點選日期列的寒暑假班表即可查看與調整。':'本月沒有寒暑假托育服務日。'}
 function name(id){return staff.find(x=>x.id===id)?.display_name||'教師待核對'}
 function markRows(){
  for(const tr of target.querySelectorAll('tr[data-db-day]')){
   const date=tr.dataset.dbDay,matching=entries.filter(e=>e.plan.plan.days.includes(date));if(!matching.length)continue;const e=matching[0],plan=e.plan.plan;
   if(ordinaryDates.has(date)||matching.length>1){conflicts.add(date);const cell=tr.querySelector('.scheduleDateCell');if(cell&&!cell.querySelector('[data-holiday-conflict]')){const note=h('small','假期日期待核對');note.dataset.holidayConflict='1';note.style.color='#9e3e23';cell.append(note)}continue;}
   const cells=[...tr.children];if(cells.length<3)continue;let cols=cells.slice(2).reduce((n,x)=>n+(Number(x.colSpan)||1),0);cells.slice(2).forEach(x=>x.remove());const info=h('td');info.colSpan=cols;info.style.cssText='text-align:left;white-space:normal!important;padding:8px;background:#eff6fb;color:#25465a';
   const label=plan.kind==='summer'?'☀️ 暑假班表':'❄️ 寒假班表';
   if(e.payload){const open=btn(label,()=>openEntry(e,'after',date));open.className='scheduleSheetFilter';open.style.cssText='min-width:118px;margin:0;padding:8px 14px;font-weight:800';info.append(open);}
   else{const a=h('a',label+'（待匯入）','scheduleSheetFilter');a.href=setup.href;a.style.textDecoration='none';info.append(a)}

   tr.append(info);tr.dataset.hasAssignments=e.payload?.shifts.some(t=>t.date===date)?'1':'0';tr.classList.remove('scheduleDbEmptyDate');
  }
  const mainTitle=regularChildren.find(x=>x.classList.contains('scheduleSheetToolbar'));const title=mainTitle?.querySelector('.scheduleSheetToolbarTitle'),help=mainTitle?.querySelector('.scheduleSheetToolbarHelp');if(title)title.textContent='平日與寒暑假月排班｜'+key.replace('-','/');if(help&&!help.textContent.includes('平日統計'))help.append('（平日統計；寒暑假另列於日期列。）');if(typeof filterScheduleDbRows==='function')filterScheduleDbRows();
 }
 function openEntry(e,mode='after',date=null){
  if(!alive()||!allowLeave())return;if(!e.payload){status.textContent='此計畫尚未匯入班表，請先到第三後台匯入。';return}
  s.entry=e;setVisible(true);select.value=e.plan.id;editor.replaceChildren();const plan=e.plan;
  const writeAllowed=()=>alive()&&s.entry===e&&editor.isConnected&&plan.plan.formal_ready===false;
  const initialDay=date&&plan.plan.days.includes(date)?date:plan.plan.days.find(x=>x.startsWith(key));
  status.textContent='同一個月排班入口｜'+plan.plan.title+'｜第 '+plan.revision+' 版行政草稿'+(conflicts.size?'（有日期重疊，已鎖定相關日期）':'');
  const onSave=async(payload,view)=>{
   if(!writeAllowed())throw Error('此計畫不可透過草稿編輯');
   await verifyAdmin(staffId,userId);if(!writeAllowed())throw Error('行政登入已異動，請重新讀取。');
   const source=crypto.randomUUID(),prior=plan.revision;const result=await rpc('leye_four_intake_save_linked',{p_plan_id:plan.id,p_expected_revision:prior,p_intake_id:source,p_payload:payload});
   if(!alive()||result?.id!==plan.id||result?.revision!==prior+1||result.source_id!==source||result.plan?.four_intake_id!==source||result.formal_operation!==false)return false;
   plan.revision=result.revision;plan.plan=result.plan;e.payload=clone(payload);status.textContent=plan.plan.title+'｜第 '+plan.revision+' 版已儲存，幼兒名冊與平日班表未變。';markRows();return true
  };
  s.board=holidayMonthBoard(e.payload,plan,ctx,staff,writeAllowed,conflicts,key,mode,initialDay,onSave);
  editor.append(s.board);host.scrollIntoView({block:'nearest',behavior:'smooth'})
 }
 select.onchange=()=>{const e=entries.find(x=>x.plan.id===select.value);if(e)openEntry(e,'after');if(s.entry)select.value=s.entry.plan.id};
 try{
  let plans;try{await verifyAdmin(staffId,userId);plans=await rpc('leye_vacation_drafts')}catch(e){if(!String(e?.message||e).includes('ACTIVE_SESSION_REQUIRED')||!await recover(staffId,userId,alive))throw e;plans=await rpc('leye_vacation_drafts')}
  if(!alive())return;if(!Array.isArray(plans))throw Error('寒暑假計畫資料不完整');
  entries=plans.filter(x=>['winter','summer'].includes(x.plan?.kind)&&Array.isArray(x.plan.days)&&x.plan.days.some(d=>d.startsWith(key))).map(plan=>({plan,payload:null}));
  if(!entries.length){status.textContent='本月沒有寒暑假托育服務日。';return}
  const [context,staffResult]=await Promise.all([rpc('leye_four_intake_context'),supabaseClient.from('staff').select('id,display_name,role,active').order('display_name').range(0,999)]);
  if(!alive())return;if(staffResult.error)throw staffResult.error;if(!Array.isArray(context?.staff)||!Array.isArray(staffResult.data))throw Error('無法確認教師排班範圍');
  ctx=context;staff=staffResult.data;
  await Promise.all(entries.map(async e=>{if(!e.plan.plan.four_intake_id)return;const x=await rpc('leye_four_intake_open',{p_id:e.plan.plan.four_intake_id});if(x?.schema!==1||!Array.isArray(x.children)||!Array.isArray(x.shifts)||JSON.stringify(x.dates)!==JSON.stringify(e.plan.plan.days))throw Error('寒暑假名冊與服務日不一致，請先核對。');e.payload=x}));
  if(!alive())return;
  options(select,entries.map(e=>[e.plan.id,e.plan.plan.title]),entries[0]?.plan.id);
  markRows();const counts=new Set(entries.flatMap(e=>e.plan.plan.days.filter(d=>d.startsWith(key)))).size;
  status.replaceChildren(h('span','本月有 '+counts+' 個寒暑假服務日。'));
  if(conflicts.size)status.append(h('small',' 有 '+conflicts.size+' 日與平日或其他計畫重疊，請先核對；相關寒暑假異動已鎖定。'));
  for(const e of entries){const b=btn(e.plan.plan.kind==='summer'?'☀️ 暑假班表':'❄️ 寒假班表',()=>openEntry(e,'after'));if(!e.payload)b.disabled=true;quick.append(b)}
  const params=new URLSearchParams(location.search);if(params.get('scheduleMonth')===key&&params.get('holiday')==='1'){const e=entries.find(x=>x.payload);if(e)openEntry(e,'after')}
 }catch(e){if(!alive())return;status.textContent='寒暑假班表讀取未完成：'+vacationError(e);tools.style.display='flex';back.hidden=true;select.hidden=true}
}
window.LeyeUnifiedHolidaySchedule={beforeLoad,mount,checkRosterAvailability,openRoster,clearRoster};
})();
