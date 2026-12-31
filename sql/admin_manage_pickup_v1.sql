-- Unified pickup management. One transaction per child/date; existing fee rules preserved.
create or replace function public.admin_manage_pickup_v1(
 p_child_id uuid,p_date date,p_expected_record uuid,p_expected_record_updated timestamptz,
 p_expected_manual uuid,p_expected_manual_updated timestamptz,
 p_apply_record boolean,p_scheduled time,p_actual time,p_is_late boolean,p_fee integer,
 p_point boolean,p_manual_reason text,p_reason text
) returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
 s uuid; cleaned text; r public.pickup_records%rowtype; next_r public.pickup_records%rowtype;
 m public.pickup_manual_unexcused_points%rowtype; auto_ids uuid[]:='{}'; manual_ids uuid[]:='{}';
 result jsonb:='{"ok":true}'::jsonb; changed_point boolean:=false; want_auto boolean:=false;
begin
 s:=public.current_staff_id();
 if auth.uid() is null or s is null or not exists(select 1 from public.staff st where st.id=s and st.active and st.role='admin') then
  raise exception '僅行政管理員可管理接送紀錄' using errcode='42501';
 end if;
 cleaned:=btrim(coalesce(p_reason,''));
 if char_length(cleaned)<3 or char_length(cleaned)>500 then raise exception '請輸入3至500字的修改原因'; end if;
 if p_child_id is null or p_date is null or p_date>(now() at time zone 'Asia/Taipei')::date or p_point is null or p_apply_record is null then raise exception '幼兒、日期或處理項目不正確';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_child_id::text||p_date::text,0));
 select * into r from public.pickup_records where child_id=p_child_id and pickup_date=p_date for update;
 select * into m from public.pickup_manual_unexcused_points where child_id=p_child_id and violation_date=p_date and status='active' and points>0 for update;
 if r.id is distinct from p_expected_record or r.updated_at is distinct from p_expected_record_updated or m.id is distinct from p_expected_manual or m.updated_at is distinct from p_expected_manual_updated then raise exception '紀錄已由其他人更新，請重新載入再確認';end if;
 if r.unexcused_late then auto_ids:=array[r.id];end if;
 if m.id is not null then manual_ids:=array[m.id];end if;
 if not p_point and cardinality(auto_ids)+cardinality(manual_ids)>0 then
   perform public.admin_void_pickup_point_v1(p_child_id,p_date,auto_ids,manual_ids,cleaned);
   changed_point:=true;
 end if;
 if p_apply_record then
   -- When an independent manual point already exists, keep its source; never invent a duplicate.
   want_auto:=p_point and (m.id is null or (coalesce(r.unexcused_late,false) and p_is_late));
   result:=public.admin_save_late_pickup(p_child_id,p_date,p_scheduled,p_actual,p_is_late,want_auto,p_fee,cleaned);
   if not coalesce((result->>'ok')::boolean,false) then raise exception '接送更正未儲存';end if;
 elsif p_point and m.id is null and not coalesce(r.unexcused_late,false) then
   if r.id is null or r.actual_pickup_at is null or r.pickup_status not in ('late_pickup','delayed_pickup') then
     raise exception '新增記點前須先確認逾時接送時間';
   end if;
   update public.pickup_records set unexcused_late=true,updated_at=now() where id=r.id returning * into next_r;
   if (to_jsonb(next_r)-array['unexcused_late','updated_at']) is distinct from (to_jsonb(r)-array['unexcused_late','updated_at']) then raise exception '接送或費用資料可能受影響，本次修改取消';end if;
   insert into public.audit_logs(actor_staff_id,action,table_name,record_id,old_data,new_data,note)
   values(s,'admin_manage_pickup_point','pickup_records',r.id::text,jsonb_build_object('unexcused_late',false),jsonb_build_object('unexcused_late',true),cleaned);
   changed_point:=true;
 end if;
 if p_point and m.id is not null and p_manual_reason is distinct from m.reason then
   perform public.admin_update_pickup_point_reason_v1(m.id,m.reason,p_manual_reason);
   changed_point:=true;
 end if;
 return result||jsonb_build_object('ok',true,'point',p_point,'changed_point',changed_point);
end $$;
revoke all on function public.admin_manage_pickup_v1(uuid,date,uuid,timestamptz,uuid,timestamptz,boolean,time,time,boolean,integer,boolean,text,text) from public,anon;
grant execute on function public.admin_manage_pickup_v1(uuid,date,uuid,timestamptz,uuid,timestamptz,boolean,time,time,boolean,integer,boolean,text,text) to authenticated;