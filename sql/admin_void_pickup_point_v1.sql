-- Draft: revoke one child's entire day of points, retaining pickup and fee records.
-- The caller must explicitly confirm the exact sources shown in the admin UI.
create or replace function public.admin_void_pickup_point_v1(
  p_child_id uuid, p_date date, p_expected_auto uuid[], p_expected_manual uuid[], p_reason text
) returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  s uuid; cleaned text;
  auto_ids uuid[]; manual_ids uuid[];
  oldr public.pickup_records%rowtype; newr public.pickup_records%rowtype;
  oldm public.pickup_manual_unexcused_points%rowtype; newm public.pickup_manual_unexcused_points%rowtype;
begin
  s:=public.current_staff_id();
  if auth.uid() is null or s is null or not exists(select 1 from public.staff st where st.id=s and st.active and st.role='admin') then
    raise exception '僅行政管理員可撤銷記點' using errcode='42501';
  end if;
  cleaned:=btrim(coalesce(p_reason,''));
  if char_length(cleaned)<3 or char_length(cleaned)>500 then raise exception '請輸入3至500字的撤銷原因'; end if;
  if p_child_id is null or p_date is null or p_date>(now() at time zone 'Asia/Taipei')::date then raise exception '日期或幼兒不正確'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_child_id::text||p_date::text,0));
  select coalesce(array_agg(id order by id),'{}'::uuid[]) into auto_ids
  from (select id from public.pickup_records where child_id=p_child_id and pickup_date=p_date and unexcused_late is true for update) locked;
  select coalesce(array_agg(id order by id),'{}'::uuid[]) into manual_ids
  from (select id from public.pickup_manual_unexcused_points where child_id=p_child_id and violation_date=p_date and status='active' and points>0 for update) locked;
  if auto_ids is distinct from array(select x from unnest(coalesce(p_expected_auto,'{}'::uuid[])) x order by x)
    or manual_ids is distinct from array(select x from unnest(coalesce(p_expected_manual,'{}'::uuid[])) x order by x) then
    raise exception '記點已變更，請重新整理後再確認';
  end if;
  if cardinality(auto_ids)+cardinality(manual_ids)=0 then raise exception '此筆記點已不存在或已撤銷'; end if;
  for oldm in select * from public.pickup_manual_unexcused_points where id=any(manual_ids) loop
    update public.pickup_manual_unexcused_points set status='void',updated_at=now() where id=oldm.id returning * into newm;
    insert into public.audit_logs(actor_staff_id,action,table_name,record_id,old_data,new_data,note)
      values(s,'admin_void_pickup_point','pickup_manual_unexcused_points',oldm.id::text,
      jsonb_build_object('status',oldm.status),jsonb_build_object('status',newm.status),cleaned);
  end loop;
  for oldr in select * from public.pickup_records where id=any(auto_ids) loop
    update public.pickup_records set unexcused_late=false,updated_at=now() where id=oldr.id returning * into newr;
    -- A fee exemption or other existing trigger must never silently alter any non-point fields.
    if (to_jsonb(newr)-array['unexcused_late','updated_at']) is distinct from (to_jsonb(oldr)-array['unexcused_late','updated_at']) then
      raise exception '接送或費用資料可能受影響，本次撤銷已取消，請行政核對';
    end if;
    insert into public.audit_logs(actor_staff_id,action,table_name,record_id,old_data,new_data,note)
      values(s,'admin_void_pickup_point','pickup_records',oldr.id::text,
      jsonb_build_object('unexcused_late',oldr.unexcused_late),jsonb_build_object('unexcused_late',newr.unexcused_late),cleaned);
  end loop;
  return jsonb_build_object('ok',true,'auto_count',cardinality(auto_ids),'manual_count',cardinality(manual_ids));
end $$;
revoke all on function public.admin_void_pickup_point_v1(uuid,date,uuid[],uuid[],text) from public,anon;
grant execute on function public.admin_void_pickup_point_v1(uuid,date,uuid[],uuid[],text) to authenticated;
