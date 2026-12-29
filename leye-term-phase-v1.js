(function(root){
'use strict';
function message(value){
 if(!value||typeof value.title!=='string'||!/^\d{3}學年度第二學期$/.test(value.title)||!/^\d{4}-\d{2}-\d{2}$/.test(value.course_start||'')||!['preparation','teaching'].includes(value.phase))return '';
 return value.phase==='preparation'?'🌱 '+value.title+' 準備中｜'+value.course_start+' 正式上課':'🌱 '+value.title+'｜上課期間';
}
function mount(client,host){
 if(!client?.rpc||!host)return;
 let busy=false;
 async function refresh(){if(busy||document.hidden)return;busy=true;try{const {data,error}=await client.rpc('leye_term_current_phase_v1');if(error)throw Error('read');const text=message(data);host.textContent=text;host.hidden=!text}catch(e){host.hidden=true;host.textContent=''}finally{busy=false}}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()});setInterval(()=>{if(!document.hidden)void refresh()},300000);void refresh();
}
const api={message,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.LeyeTermPhase=api;
})(globalThis);
