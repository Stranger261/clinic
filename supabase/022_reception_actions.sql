-- Reception: cancel, move, mark a no-show, and cancel a doctor's whole day.
-- Clinic time zone 'Asia/Manila' must match lib/clinic.ts.
-- Staff are not held to the patient's 24-hour rule, but a reason is always kept and every action goes in the audit log.
-- Once a patient has arrived, the visit belongs to the doctor and reception cannot cancel or move it.

-- The audit log learns the new actions.
alter table access_log drop constraint access_log_action_check;
alter table access_log add constraint access_log_action_check check (action in (
  'viewed_record', 'amended_notes', 'finished_prescription', 'added_correction',
  'reception_cancelled', 'reception_moved', 'reception_no_show', 'doctor_day_cancelled'));

-- What the patient needs to see when the clinic changed their appointment.
alter table appointments
  add column cancelled_at       timestamptz,
  add column cancelled_by       uuid references profiles (id),
  add column cancel_reason      text check (char_length(cancel_reason) between 5 and 300),
  add column cancelled_by_clinic boolean not null default false,
  add column moved_at           timestamptz,
  add column moved_by           uuid references profiles (id),
  add column moved_reason       text check (char_length(moved_reason) between 5 and 300),
  add column moved_from_start   timestamptz;

-- Used by the functions below: a pending reschedule request for this appointment is withdrawn
-- and the slot it was holding goes back to open.
create function public.release_pending_requests(p_appointment_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  with withdrawn as (
    update public.reschedule_requests set status = 'withdrawn', decided_at = now()
    where appointment_id = p_appointment_id and status = 'pending'
    returning new_slot_id
  )
  update public.slots s set status = 'open'
  from withdrawn w
  where s.id = w.new_slot_id and s.status = 'held';
$$;
revoke execute on function public.release_pending_requests(bigint) from public, anon, authenticated;

-- ---------- Lists the reception screens need ----------
create function public.reception_doctors()
returns table (doctor_id bigint, doctor_name text, department_name text)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can view this.';
  end if;
  return query
  select d.id, p.full_name, dep.name
  from public.doctors d
  join public.profiles p on p.id = d.profile_id
  join public.departments dep on dep.id = d.department_id
  order by p.full_name;
end;
$$;

-- Free times with the same doctor, for moving an appointment.
create function public.reception_open_slots(p_appointment_id bigint)
returns table (slot_id bigint, starts_at timestamptz, ends_at timestamptz)
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_doctor bigint;
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can view this.';
  end if;

  select s.doctor_id into v_doctor
  from public.appointments a join public.slots s on s.id = a.slot_id
  where a.id = p_appointment_id and a.status = 'confirmed';
  if not found then
    raise exception 'That appointment was not found or is not active.';
  end if;

  return query
  select s.id, s.starts_at, s.ends_at
  from public.slots s
  where s.doctor_id = v_doctor and s.status = 'open'
    and s.starts_at > now() and s.starts_at < now() + interval '30 days'
  order by s.starts_at
  limit 60;
end;
$$;

-- ---------- Cancel one appointment (the patient phoned) ----------
create function public.reception_cancel_appointment(p_appointment_id bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt   public.appointments%rowtype;
  v_slot   public.slots%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can do this.';
  end if;
  if char_length(v_reason) not between 5 and 300 then
    raise exception 'Please give the reason (5 to 300 characters).';
  end if;

  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found or v_appt.status <> 'confirmed' then
    raise exception 'That appointment was not found or is not active.';
  end if;
  if v_appt.outcome is not null or exists (select 1 from public.visits where appointment_id = v_appt.id) then
    raise exception 'This patient has already arrived, so the visit cannot be cancelled.';
  end if;

  select * into v_slot from public.slots where id = v_appt.slot_id;
  if v_slot.starts_at <= now() then
    raise exception 'This appointment has already started. If the patient did not come, mark a no-show.';
  end if;

  perform public.release_pending_requests(v_appt.id);
  update public.appointments
  set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid()),
      cancel_reason = v_reason, cancelled_by_clinic = true
  where id = v_appt.id;
  update public.slots set status = 'open' where id = v_appt.slot_id and status = 'booked';

  perform public.log_access(v_appt.patient_id, 'reception_cancelled', null, v_reason);
end;
$$;

-- ---------- Move one appointment to another time with the same doctor ----------
create function public.reception_move_appointment(p_appointment_id bigint, p_new_slot_id bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt   public.appointments%rowtype;
  v_old    public.slots%rowtype;
  v_new    public.slots%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can do this.';
  end if;
  if char_length(v_reason) not between 5 and 300 then
    raise exception 'Please give the reason (5 to 300 characters).';
  end if;

  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found or v_appt.status <> 'confirmed' then
    raise exception 'That appointment was not found or is not active.';
  end if;
  if v_appt.outcome is not null or exists (select 1 from public.visits where appointment_id = v_appt.id) then
    raise exception 'This patient has already arrived, so the visit cannot be moved.';
  end if;

  select * into v_old from public.slots where id = v_appt.slot_id;
  if v_old.starts_at <= now() then
    raise exception 'This appointment has already started and cannot be moved.';
  end if;

  select * into v_new from public.slots where id = p_new_slot_id for update;
  if not found or v_new.doctor_id <> v_old.doctor_id then
    raise exception 'Choose a time with the same doctor.';
  end if;
  if v_new.id = v_old.id then
    raise exception 'That is the current time.';
  end if;
  if v_new.status <> 'open' then
    raise exception 'That time is no longer available.';
  end if;
  if v_new.starts_at <= now() then
    raise exception 'Choose a time in the future.';
  end if;

  perform public.release_pending_requests(v_appt.id);
  update public.appointments
  set slot_id = v_new.id, moved_at = now(), moved_by = (select auth.uid()),
      moved_reason = v_reason, moved_from_start = v_old.starts_at
  where id = v_appt.id;
  update public.slots set status = 'booked' where id = v_new.id;
  update public.slots set status = 'open' where id = v_old.id and status = 'booked';

  perform public.log_access(v_appt.patient_id, 'reception_moved', null, v_reason);
end;
$$;

-- ---------- Mark a patient who did not arrive as a no-show ----------
create function public.reception_mark_no_show(p_appointment_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt public.appointments%rowtype;
  v_slot public.slots%rowtype;
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can do this.';
  end if;

  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found or v_appt.status <> 'confirmed' then
    raise exception 'That appointment was not found or is not active.';
  end if;
  if v_appt.outcome is not null or exists (select 1 from public.visits where appointment_id = v_appt.id) then
    raise exception 'This patient has already arrived or the visit is already closed.';
  end if;

  select * into v_slot from public.slots where id = v_appt.slot_id;
  if v_slot.starts_at > now() then
    raise exception 'You can mark a no-show once the appointment time has started.';
  end if;

  perform public.release_pending_requests(v_appt.id);
  update public.appointments set outcome = 'no_show', outcome_at = now() where id = v_appt.id;

  perform public.log_access(v_appt.patient_id, 'reception_no_show', null, 'Did not arrive');
end;
$$;

-- ---------- Cancel a doctor's whole day (the doctor is unavailable) ----------
-- Cancels every appointment that day that has not started or arrived, and blocks the day's remaining times so nobody
-- books them. Patients who have already arrived are left alone. Blocked times are kept, not deleted; the doctor can
-- delete them or add new times later.
create function public.reception_cancel_doctor_day(p_doctor_id bigint, p_day date, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_tz       constant text := 'Asia/Manila';
  v_start    timestamptz;
  v_end      timestamptz;
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_name     text;
  v_cancelled integer := 0;
  v_arrived  integer;
  v_blocked  integer;
  r          record;
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can do this.';
  end if;
  if char_length(v_reason) not between 5 and 270 then
    raise exception 'Please give the reason (5 to 270 characters).';
  end if;
  if p_day is null or p_day < (now() at time zone c_tz)::date then
    raise exception 'Choose today or a later day.';
  end if;

  select p.full_name into v_name
  from public.doctors d join public.profiles p on p.id = d.profile_id
  where d.id = p_doctor_id;
  if not found then
    raise exception 'That doctor was not found.';
  end if;

  v_start := (p_day::timestamp at time zone c_tz);
  v_end   := ((p_day + 1)::timestamp at time zone c_tz);

  for r in
    select a.id, a.patient_id
    from public.appointments a
    join public.slots s on s.id = a.slot_id
    where s.doctor_id = p_doctor_id and a.status = 'confirmed' and a.outcome is null
      and s.starts_at >= v_start and s.starts_at < v_end and s.ends_at > now()
      and not exists (select 1 from public.visits v where v.appointment_id = a.id)
    order by s.starts_at
    for update of a
  loop
    perform public.release_pending_requests(r.id);
    update public.appointments
    set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid()),
        cancel_reason = 'Doctor unavailable: ' || v_reason, cancelled_by_clinic = true
    where id = r.id;
    perform public.log_access(r.patient_id, 'reception_cancelled', null, 'Doctor unavailable: ' || v_reason);
    v_cancelled := v_cancelled + 1;
  end loop;

  select count(*)::integer into v_arrived
  from public.appointments a
  join public.slots s on s.id = a.slot_id
  where s.doctor_id = p_doctor_id and a.status = 'confirmed' and a.outcome is null
    and s.starts_at >= v_start and s.starts_at < v_end
    and exists (select 1 from public.visits v where v.appointment_id = a.id);

  -- Requests from other patients to move onto one of this doctor's times that day cannot be honoured.
  update public.reschedule_requests rr set status = 'withdrawn', decided_at = now()
  from public.slots s
  where rr.new_slot_id = s.id and rr.status = 'pending'
    and s.doctor_id = p_doctor_id and s.starts_at >= v_start and s.starts_at < v_end;

  update public.slots s set status = 'blocked'
  where s.doctor_id = p_doctor_id and s.starts_at >= v_start and s.starts_at < v_end and s.ends_at > now()
    and s.status in ('open', 'booked', 'held')
    and not exists (select 1 from public.appointments a where a.slot_id = s.id and a.status = 'confirmed');
  get diagnostics v_blocked = row_count;

  perform public.log_access(null, 'doctor_day_cancelled', null,
    format('%s, %s: %s cancelled, %s times blocked. %s', v_name, p_day, v_cancelled, v_blocked, v_reason));

  return jsonb_build_object('cancelled', v_cancelled, 'blocked', v_blocked, 'arrived', v_arrived);
end;
$$;

-- ---------- The patient sees what the clinic changed ----------
drop function public.my_appointments();
create function public.my_appointments()
returns table (
  appointment_id bigint,
  status public.appointment_status,
  slot_start timestamptz,
  slot_end timestamptz,
  doctor_name text,
  department_name text,
  request_id bigint,
  request_status public.request_status,
  request_new_start timestamptz,
  request_note text,
  visit_reason public.visit_reason,
  visit_note text,
  outcome public.visit_outcome,
  cancelled_by_clinic boolean,
  cancel_reason text,
  moved_at timestamptz,
  moved_reason text,
  moved_from_start timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_mfa();
  perform public.expire_stale_requests();
  return query
  select a.id, a.status, s.starts_at, s.ends_at, p.full_name, dep.name,
         r.id, r.status, ns.starts_at, r.decision_note,
         a.visit_reason, a.visit_note, a.outcome,
         a.cancelled_by_clinic, a.cancel_reason, a.moved_at, a.moved_reason, a.moved_from_start
  from public.appointments a
  join public.slots s on s.id = a.slot_id
  join public.doctors d on d.id = s.doctor_id
  join public.profiles p on p.id = d.profile_id
  join public.departments dep on dep.id = d.department_id
  left join lateral (
    select * from public.reschedule_requests rr
    where rr.appointment_id = a.id
    order by rr.created_at desc, rr.id desc
    limit 1
  ) r on true
  left join public.slots ns on ns.id = r.new_slot_id
  where a.patient_id = (select auth.uid())
  order by s.starts_at desc;
end;
$$;

revoke execute on function public.reception_doctors() from public, anon;
revoke execute on function public.reception_open_slots(bigint) from public, anon;
revoke execute on function public.reception_cancel_appointment(bigint, text) from public, anon;
revoke execute on function public.reception_move_appointment(bigint, bigint, text) from public, anon;
revoke execute on function public.reception_mark_no_show(bigint) from public, anon;
revoke execute on function public.reception_cancel_doctor_day(bigint, date, text) from public, anon;
revoke execute on function public.my_appointments() from public, anon;
grant execute on function public.reception_doctors() to authenticated;
grant execute on function public.reception_open_slots(bigint) to authenticated;
grant execute on function public.reception_cancel_appointment(bigint, text) to authenticated;
grant execute on function public.reception_move_appointment(bigint, bigint, text) to authenticated;
grant execute on function public.reception_mark_no_show(bigint) to authenticated;
grant execute on function public.reception_cancel_doctor_day(bigint, date, text) to authenticated;
grant execute on function public.my_appointments() to authenticated;
