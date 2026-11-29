-- Check-in safety: a patient who has arrived can no longer move or cancel online, and reception can undo a check-in
-- made by mistake (until the nurse or doctor has started the visit).

-- One-off tidy-up: a reschedule request still pending for a patient who has already arrived is withdrawn,
-- and the time it was holding is released.
with stale as (
  update public.reschedule_requests r set status = 'withdrawn', decided_at = now()
  where r.status = 'pending'
    and (exists (select 1 from public.visits v where v.appointment_id = r.appointment_id)
         or exists (select 1 from public.appointments a where a.id = r.appointment_id and a.outcome is not null))
  returning r.new_slot_id
)
update public.slots s set status = 'open' from stale where s.id = stale.new_slot_id and s.status = 'held';

alter table access_log drop constraint access_log_action_check;
alter table access_log add constraint access_log_action_check check (action in (
  'viewed_record', 'amended_notes', 'finished_prescription', 'added_correction',
  'reception_cancelled', 'reception_moved', 'reception_no_show', 'doctor_day_cancelled', 'reception_undid_check_in'));

-- The patient's own requests: refused once they have checked in.
create or replace function public.request_reschedule(p_appointment_id bigint, p_new_slot_id bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_window  constant interval := interval '24 hours';
  v_patient uuid := (select auth.uid());
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_appt    public.appointments%rowtype;
  v_old     public.slots%rowtype;
  v_new     public.slots%rowtype;
begin
  perform public.require_mfa();
  if v_patient is null then
    raise exception 'Please sign in.';
  end if;
  if char_length(v_reason) < 10 then
    raise exception 'Please describe the emergency in at least 10 characters.';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Please keep the reason under 500 characters.';
  end if;

  perform public.expire_stale_requests();

  select * into v_appt
  from public.appointments
  where id = p_appointment_id and patient_id = v_patient
  for update;
  if not found then
    raise exception 'Appointment not found.';
  end if;
  if v_appt.status <> 'confirmed' then
    raise exception 'This appointment is not active.';
  end if;
  if v_appt.outcome is not null or exists (select 1 from public.visits where appointment_id = v_appt.id) then
    raise exception 'You have already checked in, so this visit can no longer be moved online. Please ask the reception desk.';
  end if;

  if exists (select 1 from public.reschedule_requests where appointment_id = v_appt.id and status = 'pending') then
    raise exception 'You already have a pending request for this appointment.';
  end if;

  select * into v_old from public.slots where id = v_appt.slot_id;
  if v_old.starts_at <= now() then
    raise exception 'This appointment has already started.';
  end if;
  if v_old.starts_at - now() >= c_window then
    raise exception 'You can still cancel this appointment, so no emergency request is needed.';
  end if;

  select * into v_new from public.slots where id = p_new_slot_id;
  if not found or v_new.doctor_id <> v_old.doctor_id then
    raise exception 'Please choose a slot with the same doctor.';
  end if;
  if v_new.id = v_old.id then
    raise exception 'Please choose a different slot.';
  end if;

  -- The patient cannot be in two places at once (ignoring the visit being moved).
  if exists (
    select 1
    from public.appointments a
    join public.slots s on s.id = a.slot_id
    where a.patient_id = v_patient and a.status = 'confirmed' and a.id <> v_appt.id
      and s.starts_at < v_new.ends_at and s.ends_at > v_new.starts_at
  ) then
    raise exception 'You already have an appointment at that time.';
  end if;

  -- Hold the new slot: check and claim in one statement.
  update public.slots set status = 'held'
  where id = p_new_slot_id and status = 'open' and starts_at > now();
  if not found then
    raise exception 'Sorry, that slot is no longer available.';
  end if;

  insert into public.reschedule_requests (appointment_id, old_slot_id, new_slot_id, reason)
  values (v_appt.id, v_old.id, v_new.id, v_reason);
end;
$$;

create or replace function public.cancel_appointment(p_appointment_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_notice  constant interval := interval '24 hours';
  v_patient uuid := (select auth.uid());
  v_appt    public.appointments%rowtype;
  v_start   timestamptz;
begin
  perform public.require_mfa();
  if v_patient is null then
    raise exception 'Please sign in.';
  end if;

  -- "for update" locks this row, so two cancel clicks at the same moment
  -- run one after the other instead of both passing the checks below.
  select * into v_appt
  from public.appointments
  where id = p_appointment_id and patient_id = v_patient
  for update;

  if not found then
    raise exception 'Appointment not found.';
  end if;

  if v_appt.status <> 'confirmed' then
    raise exception 'This appointment is already cancelled.';
  end if;
  if v_appt.outcome is not null or exists (select 1 from public.visits where appointment_id = v_appt.id) then
    raise exception 'You have already checked in, so this visit can no longer be cancelled online. Please ask the reception desk.';
  end if;

  select starts_at into v_start from public.slots where id = v_appt.slot_id;

  if v_start - now() < c_notice then
    raise exception 'Appointments can only be cancelled at least 24 hours before they start.';
  end if;

  -- Both changes happen together: cancel it AND give the slot back.
  update public.appointments set status = 'cancelled' where id = v_appt.id;
  update public.slots set status = 'open' where id = v_appt.slot_id and status = 'booked';
end;
$$;

-- A doctor or admin cannot approve a request for a patient who has already arrived.
create or replace function public.approve_reschedule(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.reschedule_requests%rowtype;
begin
  perform public.require_mfa();
  perform public.expire_stale_requests();

  select * into v_req from public.reschedule_requests where id = p_request_id for update;
  if not found or not public.can_decide(v_req.old_slot_id) then
    raise exception 'Request not found.';
  end if;
  if v_req.status = 'expired' then
    raise exception 'This request expired because the appointment already started.';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'This request was already decided.';
  end if;

  if exists (select 1 from public.visits where appointment_id = v_req.appointment_id)
     or exists (select 1 from public.appointments where id = v_req.appointment_id and outcome is not null) then
    raise exception 'The patient has already arrived, so this request can no longer be approved.';
  end if;

  -- Move the appointment onto the held slot, then release the old one.
  update public.appointments set slot_id = v_req.new_slot_id
  where id = v_req.appointment_id and status = 'confirmed';
  if not found then
    raise exception 'The appointment is no longer active.';
  end if;

  update public.slots set status = 'booked' where id = v_req.new_slot_id and status = 'held';
  if not found then
    raise exception 'The held slot is no longer available.';
  end if;

  update public.slots set status = 'open' where id = v_req.old_slot_id and status = 'booked';

  update public.reschedule_requests
  set status = 'approved', decided_by = (select auth.uid()), decided_at = now()
  where id = v_req.id;
end;
$$;

-- Checking in also withdraws any request still waiting.
create or replace function public.check_in(p_appointment_id bigint)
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
    raise exception 'Only reception staff can check patients in.';
  end if;

  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found or v_appt.status <> 'confirmed' then
    raise exception 'That appointment was not found or is not active.';
  end if;
  if v_appt.outcome is not null then
    raise exception 'This visit is already closed.';
  end if;

  select * into v_slot from public.slots where id = v_appt.slot_id;
  if now() < v_slot.starts_at - interval '2 hours' then
    raise exception 'Too early to check in. Check-in opens 2 hours before the visit.';
  end if;
  if now() > v_slot.ends_at + interval '60 minutes' then
    raise exception 'This appointment time has passed.';
  end if;
  if exists (select 1 from public.visits where appointment_id = v_appt.id) then
    raise exception 'This patient is already checked in.';
  end if;

  -- Arriving settles it: a reschedule request still waiting is withdrawn, and the time it held goes back to open.
  perform public.release_pending_requests(v_appt.id);
  insert into public.visits (appointment_id, checked_in_by) values (v_appt.id, (select auth.uid()));
end;
$$;

-- Undo a check-in made by mistake. Only while nothing clinical has happened: no vitals, and the nurse and doctor have not started.
create function public.undo_check_in(p_appointment_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt  public.appointments%rowtype;
  v_visit public.visits%rowtype;
begin
  perform public.require_mfa();
  if not public.has_role('receptionist') then
    raise exception 'Only reception staff can undo a check-in.';
  end if;

  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found or v_appt.status <> 'confirmed' then
    raise exception 'That appointment was not found or is not active.';
  end if;

  select * into v_visit from public.visits where appointment_id = v_appt.id for update;
  if not found then
    raise exception 'This patient is not checked in.';
  end if;
  if v_visit.stage <> 'checked_in'
     or v_visit.vitals_skipped_reason is not null
     or exists (select 1 from public.visit_vitals where visit_id = v_visit.id) then
    raise exception 'The nurse or doctor has already started this visit, so the check-in cannot be undone.';
  end if;

  delete from public.visits where id = v_visit.id;
  perform public.log_access(v_appt.patient_id, 'reception_undid_check_in', null, 'Check-in undone by reception');
end;
$$;

-- The patient sees whether they are checked in, and how far the visit has got.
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
  moved_from_start timestamptz,
  visit_stage public.visit_stage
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
         a.cancelled_by_clinic, a.cancel_reason, a.moved_at, a.moved_reason, a.moved_from_start,
         (select v.stage from public.visits v where v.appointment_id = a.id)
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

revoke execute on function public.undo_check_in(bigint) from public, anon;
revoke execute on function public.my_appointments() from public, anon;
grant execute on function public.undo_check_in(bigint) to authenticated;
grant execute on function public.my_appointments() to authenticated;
