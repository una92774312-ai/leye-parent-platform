(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeNextTermCare=api})(globalThis,function(){
'use strict';
const norm=x=>String(x??'').normalize('NFKC').trim(),clone=x=>JSON.parse(JSON.stringify(x)),own=(o,k)=>Object.hasOwn(o||{},k),fail=x=>{throw Error(x)};
const time=x=>{if(typeof x==='number'&&x>0&&x<1){const h=x*24;if(Math.abs(h-Math.round(h))>1e-6)return '';x=Math.round(h)}const t=norm(x);if(/^(不參加|無課後|一般放學)$/.test(t))return '16:00';const m=t.match(/^(16|17|18)(?::00(?::00)?|點|時)?$/);return m?m[1]+':00':''};
function classMaps(ref,bundle){
 const morning=new Map(ref.classes.map(x=>[x.id,{...x}])),care=new Map(ref.care.map(x=>[x.id,{...x}]));
 for(const c of bundle.registry.classes||[]){const map=c.kind==='morning'?morning:c.kind==='aftercare'?care:null;if(!map)continue;const old=map.get(c.id);if(['retire','merge'].includes(c.action))map.set(c.id,{...old,...c,active:false});else if(['add','edit'].includes(c.action))map.set(c.id,{...old,...c,active:true});}
 return {morning,care};
}
function validateCare(maps,morningId,careId,pickup){
 const morning=maps.morning.get(morningId);if(!morning?.active)fail('原班尚未確認或已停用');
 if(pickup==='16:00'){if(careId)fail('16:00 不參加課後，不可分配課後班');return}
 if(!['17:00','18:00'].includes(pickup))fail('請選擇 16:00、17:00 或 18:00');
 const a=maps.care.get(careId);if(!a?.active)fail('課後班不存在、尚未確認或已停開');
 const group=morning.type==='幼幼'?'toddler':morning.type==='混齡'?'mixed':'';
 if(!group||a.type!==group)fail('白天班與課後班的年齡組不相符');
 if(group==='mixed'&&(!a.endTime||String(a.endTime).slice(0,5)!==pickup))fail('混齡班接回時間與課後班時段不相符');
}
function projection(ref,bundle,flags){
 if(!Array.isArray(flags)||flags.some(x=>typeof x.is_test_account!=='boolean'))fail('測試帳號分類未能核對');
 const fm=new Map(flags.map(x=>[x.id,x.is_test_account])),maps=classMaps(ref,bundle),rows=[],test=[],uncertain=[];
 for(const c of ref.children.filter(x=>x.active)){if(!fm.has(c.id))fail('目前幼生名冊來源不一致，請重新讀取');const change=bundle.term.children[c.id],x={id:c.id,name:c.name,code:c.school_code,seat:change?.seat??c.seat_no,classId:change?.classId??c.morning_class_id,isTest:fm.get(c.id),referenceCareName:maps.care.get(c.careId)?.name||'',referencePickup:time(c.pickup)||(!c.careId?'16:00':'')};
 if(x.isTest){test.push(x);continue}if(['exit','graduate'].includes(change?.action))continue;
 if(bundle.transition?.exceptions?.[c.id]&&['pending','approved_pending_placement'].includes(bundle.transition.exceptions[c.id])){uncertain.push({...x,reason:'留園待確認'});continue}
 if(change&&['keep','transfer'].includes(change.action)&&(own(change,'careId')||own(change,'pickup'))){x.pickup=time(change.pickup)||(!change.careId?'16:00':'');x.careId=change.careId||'';x.explicit=true;}
 else{x.pickup='';x.careId='';x.explicit=false}
 rows.push(x);}
 for(const c of bundle.term.newChildren||[]){rows.push({id:c.draftId,name:c.name,code:c.code,seat:c.seat,classId:c.classId,pickup:time(c.pickup)||(!c.careId&&own(c,'pickup')?'16:00':''),careId:c.careId||'',explicit:own(c,'pickup')||own(c,'careId'),new:true})}
 for(const x of rows){x.morningName=maps.morning.get(x.classId)?.name||'待核對';x.careName=maps.care.get(x.careId)?.name||'';if(!x.explicit){x.status='pending';continue}try{validateCare(maps,x.classId,x.careId,x.pickup);x.status=x.pickup==='16:00'?'none':'assigned'}catch(e){x.status='invalid';x.reason=e.message}}
 return {rows,test,uncertain,maps,counts:{total:rows.length,assigned:rows.filter(x=>x.status==='assigned').length,none:rows.filter(x=>x.status==='none').length,pending:rows.filter(x=>x.status==='pending'||x.status==='invalid').length,uncertain:uncertain.length,test:test.length}};
}
function parse(matrix,project){
 if(!Array.isArray(matrix)||!matrix.length||matrix.length>2001)fail('Excel 無資料或超過 2000 列');
 const hdr=matrix[0].map(norm),find=xs=>hdr.findIndex(x=>xs.includes(x)),i={name:find(['幼兒姓名','幼生姓名','姓名','學生姓名']),code:find(['校內識別碼','學號','幼兒編號','幼生編號']),care:find(['課後班級','課後班','照顧班']),pickup:find(['接回時間','接送時間','時段','梯次'])};
 if(Object.values(i).some(x=>x<0)||new Set(hdr.filter(Boolean)).size!==hdr.filter(Boolean).length)fail('請使用包含幼兒姓名、校內識別碼、課後班級、接回時間的名冊');
 const seen=new Set(),out=[];
 for(const [j,r] of matrix.slice(1).entries()){if(!r.some(x=>norm(x)))continue;const name=norm(r[i.name]),code=norm(r[i.code]),p=time(r[i.pickup]),cn=norm(r[i.care]),where='第 '+(j+2)+' 列：';const matches=project.rows.filter(x=>norm(x.code)===code&&norm(x.name)===name);
 if(!code||!name||matches.length!==1)fail(where+'無法唯一比對姓名與校內識別碼（含測試、已退出或留園待確認者不可匯入）');
 const child=matches[0];if(seen.has(child.id))fail(where+'幼兒重複');seen.add(child.id);
 let careId='';if(!p&&!cn&&!norm(r[i.pickup]))continue;if(!p)fail(where+'接回時間未辨識');if(p==='16:00'){if(cn&&!['不參加','無','無課後'].includes(cn))fail(where+'16:00 不可選課後班');}else{const choices=[...project.maps.care.values()].filter(x=>x.active&&norm(x.name)===cn);const valid=choices.filter(x=>{try{validateCare(project.maps,child.classId,x.id,p);return true}catch{return false}});if(valid.length!==1)fail(where+'課後班名稱、年齡組或時段無法唯一核對');careId=valid[0].id}
 try{validateCare(project.maps,child.classId,careId,p)}catch(e){fail(where+e.message)}out.push({id:child.id,pickup:p,careId})
 }
 if(!out.length)fail('Excel 沒有可匯入的名冊');return out
}
function apply(b,ref,flags,rows){
 if(!b.transition||b.transition.decision!=='change'||!own(b.transition.items,'careRoster'))fail('請先選擇需要異動及課後名單');
 const view=projection(ref,b,flags),by=new Map(view.rows.map(x=>[x.id,x])),seen=new Set();
 for(const item of rows){if(seen.has(item.id)||!by.has(item.id))fail('匯入名冊與目前草稿不一致');seen.add(item.id);const x=by.get(item.id);validateCare(view.maps,x.classId,item.careId,item.pickup)}
 for(const item of rows){const x=by.get(item.id),data={careId:item.careId,pickup:item.pickup==='16:00'?'':item.pickup};if(x.new){const c=b.term.newChildren.find(z=>z.draftId===x.id);Object.assign(c,data)}else{const old=b.term.children[x.id];b.term.children[x.id]={action:old?.action||'keep',classId:x.classId,seat:x.seat??null,...old,...data}}}
}
async function loadFlags(client,date){
 const {data,error}=await client.rpc('admin_fixed_aftercare_roster',{p_date:date});if(error||!Array.isArray(data?.children))fail('無法核對測試帳號分類或幼生名冊');return data.children.map(x=>({id:x.id,is_test_account:x.is_test_account}))
}
function render(host,view){
 const doc=host.ownerDocument,h=(tag,txt)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;return n};
 host.replaceChildren();const c=view.counts;host.append(h('p','課後已編班 '+c.assigned+' 人｜不參加 '+c.none+' 人｜待確認 '+c.pending+' 人｜留園例外 '+c.uncertain+' 人｜測試帳號 '+c.test+'（不計入）'));
 const groups=new Map();for(const row of view.rows){const label=row.status==='assigned'?row.careName+'｜'+row.pickup:row.status==='none'?'不參加｜16:00':row.status==='invalid'?'需修正':'尚未編班';if(!groups.has(label))groups.set(label,[]);groups.get(label).push(row)}
 for(const [label,rows] of groups){const detail=h('details'),sum=h('summary',label+'｜'+rows.length+' 人');detail.append(sum);for(const row of rows)detail.append(h('p',row.name+'｜'+row.morningName+(row.reason?'｜'+row.reason:'')));host.append(detail)}
 if(view.test.length){const detail=h('details');detail.style.background='#f1f1f1';detail.append(h('summary','測試帳號（不計入）'),...view.test.map(x=>h('p',x.name)));host.append(detail)}
 if(view.uncertain.length){const detail=h('details');detail.append(h('summary','留園待確認'),...view.uncertain.map(x=>h('p',x.name)));host.append(detail)}
}
async function mountSecond(client,host,requested){
 const doc=host.ownerDocument,h=(t,x)=>{const n=doc.createElement(t);if(x!==undefined)n.textContent=x;return n};
 host.replaceChildren();const title=h('h3','下學期課後編班（草稿）'),status=h('p','正在讀取已儲存草稿…'),select=h('select'),view=h('div'),reload=h('button','更新名冊');reload.type='button';select.setAttribute('aria-label','選擇新學期草稿');host.append(title,status,select,reload,view);
 let epoch=0;
 async function open(id){
  const ticket=++epoch;view.replaceChildren();status.textContent='正在讀取新學期名冊…';reload.disabled=true;
  try{
   const {data:d,error}=await client.rpc('leye_handover_draft_get',{p_id:id});if(error||d?.id!==id||d.status!=='draft'||d.canPublish!==false)fail('草稿已異動或無法讀取，請更新清單');
   const t=d.bundle.term;const {data:r,error:re}=await client.rpc('leye_handover_draft_reference',{p_start:t.start,p_end:t.end});if(re||r?.start!==t.start||r?.end!==t.end||r.canPublish!==false)fail('參考名冊無法核對');
   const flags=await loadFlags(client,t.start);
   if(ticket!==epoch||!host.isConnected||host.hidden)return;
   // Validate the exact saved revision again; do not mix old draft with a newly edited one.
   const {data:again,error:ae}=await client.rpc('leye_handover_draft_get',{p_id:id});if(ticket!==epoch||host.hidden)return;
   if(ae||again?.revision!==d.revision||again?.status!=='draft')fail('草稿已更新，請重新讀取');
   const result=projection(r,d.bundle,flags);
   status.textContent=t.title+'｜第 '+d.revision+' 版｜行政草稿，不是正式名冊。未編班不視為不參加。';
   render(view,result);
   const link=h('a','返回第三後台調整草稿');link.href='admin-manage.html?v=next-term-care-v1&termDraft='+encodeURIComponent(d.id)+'&termStart='+encodeURIComponent(t.start)+'&termEnd='+encodeURIComponent(t.end)+'#leyeHandoverPanel';view.prepend(link);
  }catch(e){if(ticket===epoch){status.textContent=/[㐀-鿿]/.test(String(e.message))?e.message:'下學期名冊讀取失敗，請重新更新。';view.replaceChildren()}}
  finally{if(ticket===epoch)reload.disabled=false}
 }
 async function list(){
  const ticket=++epoch;reload.disabled=true;status.textContent='正在更新草稿清單…';view.replaceChildren();
  try{const {data,error}=await client.rpc('leye_handover_draft_list');if(error||!Array.isArray(data))fail('草稿清單暫時無法讀取');if(ticket!==epoch||host.hidden)return;const rows=data.filter(x=>x.status==='draft');
   const old=select.value;select.replaceChildren(h('option','請選擇學期草稿'));select.options[0].value='';
   for(const x of rows){const o=h('option',x.title+'｜第 '+x.revision+' 版');o.value=x.id;select.append(o)}
   const choose=requested||old||rows[0]?.id;requested=null;
   if(choose&&rows.some(x=>x.id===choose)){select.value=choose;await open(choose)}else status.textContent='尚無該學期草稿，請先在第三後台建立。';
  }catch(e){if(ticket===epoch)status.textContent='草稿清單讀取失敗，請重新更新。'}
  finally{if(ticket===epoch)reload.disabled=false}
 }
 select.onchange=()=>{if(select.value)void open(select.value);else{epoch++;view.replaceChildren();status.textContent='請選擇要查看的草稿';reload.disabled=false}};
 reload.onclick=list;await list()
}
return {projection,parse,apply,loadFlags,render,time,mountSecond}
});
