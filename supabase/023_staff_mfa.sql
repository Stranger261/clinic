-- Two-step verification is required for staff (doctor, nurse, receptionist, admin).
-- A staff member who has not set it up is refused by the database, and the app sends them to set it up first.
-- The demo accounts are exempt, because everyone shares them. Their addresses end in @clinic.example, a reserved
-- name that no real person can own, and the demo project has new sign-ups turned off.
-- Patients are not affected: they can still choose whether to turn it on.

-- True for a signed-in staff member who has no verified authenticator.
create function public.staff_needs_mfa_setup()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
           select 1 from public.profiles p
           where p.id = (select auth.uid())
             and p.role in ('admin', 'doctor', 'nurse', 'receptionist')
             and lower(coalesce(p.email, '')) not like 'demo-%@clinic.example'
         )
     and not exists (
           select 1 from auth.mfa_factors f
           where f.user_id = (select auth.uid()) and f.status = 'verified'
         );
$$;
revoke execute on function public.staff_needs_mfa_setup() from public, anon, authenticated;

-- What the app needs to know: set it up ('setup'), enter a code ('verify'), or carry on ('ok').
create function public.mfa_status()
returns text
language sql
security definer
stable
set search_path = ''
as $$
  select case
    when public.staff_needs_mfa_setup() then 'setup'
    when not public.mfa_satisfied() then 'verify'
    else 'ok'
  end;
$$;
revoke execute on function public.mfa_status() from public, anon;
grant execute on function public.mfa_status() to authenticated;

-- Every function that calls require_mfa() now also refuses staff who have not set it up (error code PR003).
create or replace function public.require_mfa()
returns void
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  if public.staff_needs_mfa_setup() then
    raise exception 'Two-step verification must be set up for staff accounts. Open Settings to set it up.' using errcode = 'PR003';
  end if;
  if not public.mfa_satisfied() then
    raise exception 'Two-step verification is required.' using errcode = 'PR002';
  end if;
end;
$$;

-- These older functions never called require_mfa(). Now they do, the same way as the rest.
create or replace function public.add_slot(p_local_start timestamp)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_tz     constant text := 'Asia/Manila';
  c_length constant interval := interval '30 minutes';
  c_break  constant interval := interval '5 minutes';
  v_doctor bigint := public.my_doctor_id();
  v_start  timestamptz;
  v_end    timestamptz;
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can add slots.';
  end if;

  v_start := p_local_start at time zone c_tz;
  v_end := v_start + c_length;

  if v_start < now() then
    raise exception 'Slots must start in the future.';
  end if;

  -- Soft rule: keep a break between slots. (The hard no-overlap rule is the
  -- slots_no_overlap constraint, which still applies underneath.)
  if exists (
    select 1 from public.slots
    where doctor_id = v_doctor
      and starts_at < v_end + c_break
      and ends_at + c_break > v_start
  ) then
    raise exception 'That time is too close to another slot. Keep a 5-minute break between slots.';
  end if;

  insert into public.slots (doctor_id, starts_at, ends_at)
  values (v_doctor, v_start, v_end);
end;
$$;

create or replace function public.extend_slot(p_slot_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_break  constant interval := interval '5 minutes';
  v_doctor bigint := public.my_doctor_id();
  v_slot   public.slots%rowtype;
  v_next   bigint;
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can do this.';
  end if;

  select * into v_slot from public.slots where id = p_slot_id and doctor_id = v_doctor;
  if not found then
    raise exception 'Slot not found.';
  end if;

  if v_slot.status <> 'booked' then
    raise exception 'Only a booked visit can be extended.';
  end if;

  -- The slot that starts right after this one (within the break).
  select id into v_next from public.slots
  where doctor_id = v_doctor
    and starts_at >= v_slot.ends_at
    and starts_at <= v_slot.ends_at + c_break
  order by starts_at
  limit 1;

  if v_next is null then
    raise exception 'The time after this visit is already free. No slot needs to be taken over.';
  end if;

  -- Check and change in ONE statement. If a patient books that slot at the same
  -- moment, only one of the two wins, and nobody is double-booked.
  update public.slots set status = 'blocked'
  where id = v_next and status = 'open';

  if not found then
    raise exception 'The next slot is already booked or blocked, so this visit cannot be extended.';
  end if;
end;
$$;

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

create or replace function public.deny_reschedule(p_request_id bigint, p_note text default null)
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

  update public.reschedule_requests
  set status = 'denied',
      decided_by = (select auth.uid()),
      decided_at = now(),
      decision_note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
  where id = v_req.id;

  update public.slots set status = 'open' where id = v_req.new_slot_id and status = 'held';
end;
$$;

create or replace function public.pending_reschedule_requests()
returns table (
  request_id bigint,
  patient_name text,
  doctor_name text,
  old_start timestamptz,
  old_end timestamptz,
  new_start timestamptz,
  new_end timestamptz,
  reason_text text,
  requested_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_mfa();
  perform public.expire_stale_requests();
  return query
  select r.id, pp.full_name, dp.full_name, os.starts_at, os.ends_at,
         ns.starts_at, ns.ends_at, r.reason, r.created_at
  from public.reschedule_requests r
  join public.appointments a on a.id = r.appointment_id
  join public.profiles pp on pp.id = a.patient_id
  join public.slots os on os.id = r.old_slot_id
  join public.slots ns on ns.id = r.new_slot_id
  join public.doctors d on d.id = os.doctor_id
  join public.profiles dp on dp.id = d.profile_id
  where r.status = 'pending' and public.can_decide(r.old_slot_id)
  order by os.starts_at;
end;
$$;

create or replace function public.my_schedule()
returns table (
  slot_id bigint,
  slot_start timestamptz,
  slot_end timestamptz,
  slot_status public.slot_status,
  patient_name text,
  reschedule_pending boolean,
  visit_reason public.visit_reason,
  visit_note text,
  outcome public.visit_outcome,
  patient_age integer,
  patient_sex public.patient_sex,
  patient_phone text,
  emergency_name text,
  emergency_phone text,
  allergies text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doctor bigint := public.my_doctor_id();
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can view a schedule.';
  end if;

  perform public.expire_stale_requests();

  return query
  select
    s.id,
    s.starts_at,
    s.ends_at,
    s.status,
    coalesce(bp.full_name, hp.full_name),
    exists (
      select 1
      from public.reschedule_requests rr
      join public.appointments ra on ra.id = rr.appointment_id
      where rr.status = 'pending' and ra.slot_id = s.id
    ),
    coalesce(ba.visit_reason, ha.visit_reason),
    coalesce(ba.visit_note, ha.visit_note),
    ba.outcome,
    case when pp.profile_id is null then null
         else date_part('year', age((now() at time zone 'Asia/Manila')::date, pp.date_of_birth))::integer end,
    pp.sex,
    pp.phone,
    pp.emergency_name,
    pp.emergency_phone,
    pp.allergies
  from public.slots s
  left join public.appointments ba on ba.slot_id = s.id and ba.status = 'confirmed'
  left join public.profiles bp on bp.id = ba.patient_id
  left join public.patient_profiles pp on pp.profile_id = ba.patient_id
  left join public.reschedule_requests hr on hr.new_slot_id = s.id and hr.status = 'pending'
  left join public.appointments ha on ha.id = hr.appointment_id
  left join public.profiles hp on hp.id = ha.patient_id
  where s.doctor_id = v_doctor
    and s.starts_at >= now() - interval '30 days'
  order by s.starts_at;
end;
$$;

create or replace function public.set_visit_outcome(p_slot_id bigint, p_outcome public.visit_outcome)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doctor bigint := public.my_doctor_id();
  v_slot   public.slots%rowtype;
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can do this.';
  end if;
  if p_outcome is null then
    raise exception 'Please choose an outcome.';
  end if;

  select * into v_slot from public.slots where id = p_slot_id and doctor_id = v_doctor;
  if not found then
    raise exception 'Slot not found.';
  end if;

  if v_slot.starts_at > now() then
    raise exception 'You can record the outcome once the visit has started.';
  end if;

  if p_outcome = 'completed' then
    raise exception 'A visit is completed from Patients today: start the consultation, then complete the visit.';
  end if;

  if exists (
    select 1 from public.visits v join public.appointments a on a.id = v.appointment_id
    where a.slot_id = p_slot_id and a.status = 'confirmed'
  ) then
    raise exception 'This patient has arrived, so the visit cannot be marked as a no-show.';
  end if;

  update public.appointments
  set outcome = p_outcome, outcome_at = now()
  where slot_id = p_slot_id and status = 'confirmed';
  if not found then
    raise exception 'There is no booked visit on this slot.';
  end if;
end;
$$;

create or replace function public.assign_doctor(p_profile_id uuid, p_department_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_mfa();
  if not public.is_admin() then
    raise exception 'Only admins can do this.';
  end if;

  update public.profiles set role = 'doctor'
  where id = p_profile_id and role = 'patient';
  if not found then
    raise exception 'That user was not found or is not a patient.';
  end if;

  insert into public.doctors (profile_id, department_id)
  values (p_profile_id, p_department_id);
end;
$$;

create or replace function public.remove_doctor(p_doctor_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
begin
  perform public.require_mfa();
  if not public.is_admin() then
    raise exception 'Only admins can do this.';
  end if;

  if exists (select 1 from public.slots where doctor_id = p_doctor_id and status = 'booked') then
    raise exception 'This doctor has booked slots. Cancel them first.';
  end if;

  delete from public.doctors where id = p_doctor_id returning profile_id into v_profile;
  if v_profile is null then
    raise exception 'Doctor not found.';
  end if;

  update public.profiles set role = 'patient' where id = v_profile;
end;
$$;

create or replace function public.open_slot_details(p_slot_id bigint)
returns table (slot_start timestamptz, slot_end timestamptz, doctor_name text, department_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_mfa();
  perform public.expire_stale_requests();
  return query
  select s.starts_at, s.ends_at, p.full_name, dep.name
  from public.slots s
  join public.doctors d on d.id = s.doctor_id
  join public.profiles p on p.id = d.profile_id
  join public.departments dep on dep.id = d.department_id
  where s.id = p_slot_id and s.status = 'open' and s.starts_at > now();
end;
$$;
