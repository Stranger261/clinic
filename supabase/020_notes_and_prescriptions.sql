-- Consultation notes and prescriptions (written by the doctor), and the patient's medical history.
-- Clinic time zone 'Asia/Manila' must match lib/clinic.ts.
-- Clinical data is reachable only through these functions, and each honours two-step verification.

-- ---------- Tables ----------
-- One set of notes per visit. They can be edited while the consultation is in progress, then they are locked.
create table visit_notes (
  visit_id        bigint primary key references visits (id) on delete cascade,
  chief_complaint text not null default '' check (char_length(chief_complaint) <= 500),
  findings        text not null default '' check (char_length(findings) <= 2000),
  diagnosis       text not null default '' check (char_length(diagnosis) <= 500),
  plan            text not null default '' check (char_length(plan) <= 2000),
  updated_by      uuid not null references profiles (id),
  updated_at      timestamptz not null default now()
);
alter table visit_notes enable row level security;

create type prescription_status as enum ('active', 'finished');

create table prescriptions (
  id            bigint generated always as identity primary key,
  visit_id      bigint not null references visits (id) on delete cascade,
  prescribed_by uuid not null references profiles (id),
  medicine      text not null check (char_length(medicine) between 2 and 100),
  dose          text not null check (char_length(dose) between 1 and 60),
  frequency     text not null check (char_length(frequency) between 2 and 60),
  duration_days integer not null check (duration_days between 1 and 365),
  quantity      text not null check (char_length(quantity) between 1 and 40),
  instructions  text check (char_length(instructions) <= 300),
  start_date    date not null,
  end_date      date generated always as (start_date + (duration_days - 1)) stored,
  status        prescription_status not null default 'active',
  finished_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index prescriptions_visit_idx on prescriptions (visit_id);
alter table prescriptions enable row level security;

-- ---------- Helpers (used only by other functions) ----------
-- Is this one of the signed-in doctor's own visits?
create function public.doctor_owns_visit(p_visit_id bigint)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.visits v
    join public.appointments a on a.id = v.appointment_id
    join public.slots s on s.id = a.slot_id
    where v.id = p_visit_id and s.doctor_id = public.my_doctor_id()
  );
$$;
revoke execute on function public.doctor_owns_visit(bigint) from public, anon, authenticated;

-- A prescription is Active until it is marked finished, or its last day has passed.
create function public.rx_status(p_status public.prescription_status, p_end date)
returns text
language sql
stable
set search_path = ''
as $$
  select case when p_status = 'finished' or (now() at time zone 'Asia/Manila')::date > p_end then 'finished' else 'active' end;
$$;
revoke execute on function public.rx_status(public.prescription_status, date) from public, anon, authenticated;

-- ---------- Doctor: notes ----------
create function public.save_visit_notes(
  p_visit_id bigint,
  p_chief_complaint text,
  p_findings text,
  p_diagnosis text,
  p_plan text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stage public.visit_stage;
  v_cc    text := btrim(coalesce(p_chief_complaint, ''));
  v_find  text := btrim(coalesce(p_findings, ''));
  v_diag  text := btrim(coalesce(p_diagnosis, ''));
  v_plan  text := btrim(coalesce(p_plan, ''));
begin
  perform public.require_mfa();
  if not public.doctor_owns_visit(p_visit_id) then
    raise exception 'That visit was not found or is not yours.';
  end if;

  select stage into v_stage from public.visits where id = p_visit_id;
  if v_stage <> 'in_consultation' then
    raise exception 'Notes can be written while the consultation is in progress.';
  end if;

  if char_length(v_cc) > 500 then raise exception 'Please keep the complaint under 500 characters.'; end if;
  if char_length(v_find) > 2000 then raise exception 'Please keep the findings under 2000 characters.'; end if;
  if char_length(v_diag) > 500 then raise exception 'Please keep the diagnosis under 500 characters.'; end if;
  if char_length(v_plan) > 2000 then raise exception 'Please keep the plan under 2000 characters.'; end if;

  insert into public.visit_notes (visit_id, chief_complaint, findings, diagnosis, plan, updated_by)
  values (p_visit_id, v_cc, v_find, v_diag, v_plan, (select auth.uid()))
  on conflict (visit_id) do update set
    chief_complaint = excluded.chief_complaint,
    findings        = excluded.findings,
    diagnosis       = excluded.diagnosis,
    plan            = excluded.plan,
    updated_by      = excluded.updated_by,
    updated_at      = now();
end;
$$;

-- ---------- Doctor: prescriptions ----------
create function public.add_prescription(
  p_visit_id          bigint,
  p_medicine          text,
  p_dose              text,
  p_frequency         text,
  p_duration_days     integer,
  p_quantity          text,
  p_instructions      text,
  p_start_date        date,
  p_allergy_confirmed boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stage     public.visit_stage;
  v_today     date := (now() at time zone 'Asia/Manila')::date;
  v_medicine  text := btrim(coalesce(p_medicine, ''));
  v_dose      text := btrim(coalesce(p_dose, ''));
  v_frequency text := btrim(coalesce(p_frequency, ''));
  v_quantity  text := btrim(coalesce(p_quantity, ''));
  v_instr     text := nullif(btrim(coalesce(p_instructions, '')), '');
  v_allergies text;
begin
  perform public.require_mfa();
  if not public.doctor_owns_visit(p_visit_id) then
    raise exception 'That visit was not found or is not yours.';
  end if;

  select stage into v_stage from public.visits where id = p_visit_id;
  if v_stage <> 'in_consultation' then
    raise exception 'Prescriptions can be added while the consultation is in progress.';
  end if;

  if char_length(v_medicine) not between 2 and 100 then raise exception 'Please enter the medicine name.'; end if;
  if char_length(v_dose) not between 1 and 60 then raise exception 'Please enter the dose, for example 500 mg.'; end if;
  if char_length(v_frequency) not between 2 and 60 then raise exception 'Please enter how often, for example 3 times a day.'; end if;
  if p_duration_days is null or p_duration_days not between 1 and 365 then raise exception 'Please enter the number of days (1 to 365).'; end if;
  if char_length(v_quantity) not between 1 and 40 then raise exception 'Please enter the quantity, for example 21 tablets.'; end if;
  if char_length(coalesce(v_instr, '')) > 300 then raise exception 'Please keep the instructions under 300 characters.'; end if;
  if p_start_date is null or p_start_date < v_today or p_start_date > v_today + 14 then
    raise exception 'Choose a start date from today to 14 days ahead.';
  end if;

  -- A simple text check against the allergies on file. It is a safety prompt, not clinical decision support.
  select pp.allergies into v_allergies
  from public.visits v
  join public.appointments a on a.id = v.appointment_id
  left join public.patient_profiles pp on pp.profile_id = a.patient_id
  where v.id = p_visit_id;

  if not coalesce(p_allergy_confirmed, false)
     and v_allergies is not null
     and v_allergies !~* '^\s*(none|nil|n/a|no known)'
     and (
       position(lower(v_medicine) in lower(v_allergies)) > 0
       or exists (
         select 1 from regexp_split_to_table(lower(v_allergies), '[^a-z0-9]+') w
         where char_length(w) >= 4
           and w not in ('none', 'known', 'allergy', 'allergies', 'drug', 'drugs', 'food', 'foods', 'reaction', 'reactions')
           and position(w in lower(v_medicine)) > 0
       )
     )
  then
    raise exception 'Allergy warning: this patient has "%" on record. Check before prescribing.', v_allergies
      using errcode = 'PR004';
  end if;

  insert into public.prescriptions
    (visit_id, prescribed_by, medicine, dose, frequency, duration_days, quantity, instructions, start_date)
  values
    (p_visit_id, (select auth.uid()), v_medicine, v_dose, v_frequency, p_duration_days, v_quantity, v_instr, p_start_date);
end;
$$;

-- Mark a prescription as finished (stopped early, or the course is done).
create function public.finish_prescription(p_prescription_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit bigint;
begin
  perform public.require_mfa();
  select visit_id into v_visit from public.prescriptions where id = p_prescription_id;
  if not found or not public.doctor_owns_visit(v_visit) then
    raise exception 'That prescription was not found or is not yours.';
  end if;
  update public.prescriptions set status = 'finished', finished_at = now()
  where id = p_prescription_id and status = 'active';
  if not found then
    raise exception 'That prescription is already finished.';
  end if;
end;
$$;

-- The doctor's view of one visit's notes and prescriptions.
create function public.visit_clinical(p_visit_id bigint)
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  perform public.require_mfa();
  if not public.doctor_owns_visit(p_visit_id) then
    raise exception 'That visit was not found or is not yours.';
  end if;
  return jsonb_build_object(
    'notes', (
      select jsonb_build_object('chief_complaint', n.chief_complaint, 'findings', n.findings, 'diagnosis', n.diagnosis, 'plan', n.plan)
      from public.visit_notes n where n.visit_id = p_visit_id
    ),
    'prescriptions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'medicine', p.medicine, 'dose', p.dose, 'frequency', p.frequency, 'duration_days', p.duration_days,
        'quantity', p.quantity, 'instructions', p.instructions, 'start_date', p.start_date, 'end_date', p.end_date,
        'status', public.rx_status(p.status, p.end_date)
      ) order by p.id)
      from public.prescriptions p where p.visit_id = p_visit_id
    ), '[]'::jsonb)
  );
end;
$$;

-- A visit now also needs a diagnosis before it can be completed.
-- (Same name and inputs as in 019, so create or replace is enough.)
create or replace function public.complete_visit(p_visit_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doctor bigint := public.my_doctor_id();
  v_visit  public.visits%rowtype;
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can do this.';
  end if;

  select v.* into v_visit
  from public.visits v
  join public.appointments a on a.id = v.appointment_id
  join public.slots s on s.id = a.slot_id
  where v.id = p_visit_id and s.doctor_id = v_doctor
  for update of v;
  if not found then
    raise exception 'That visit was not found or is not yours.';
  end if;

  if v_visit.stage <> 'in_consultation' then
    raise exception 'A visit can be completed once the consultation has started.';
  end if;
  if v_visit.vitals_skipped_reason is null
     and not exists (select 1 from public.visit_vitals vv where vv.visit_id = v_visit.id) then
    raise exception 'A visit can only be completed with vitals or a reason for going without them.';
  end if;
  if not exists (select 1 from public.visit_notes n where n.visit_id = v_visit.id and btrim(n.diagnosis) <> '') then
    raise exception 'Please record a diagnosis in the notes before completing the visit.';
  end if;

  update public.visits set stage = 'completed', completed_at = now() where id = v_visit.id;
  update public.appointments set outcome = 'completed', outcome_at = now() where id = v_visit.appointment_id;
end;
$$;

-- ---------- Patient: their own medical history and prescriptions (completed visits only) ----------
create function public.my_medical_history()
returns table (
  visit_id bigint,
  slot_start timestamptz,
  doctor_name text,
  department_name text,
  visit_reason public.visit_reason,
  chief_complaint text,
  findings text,
  diagnosis text,
  plan text,
  systolic integer,
  diastolic integer,
  pulse integer,
  temperature_c numeric,
  resp_rate integer,
  spo2 integer,
  weight_kg numeric,
  height_cm numeric,
  bmi numeric,
  pain_score integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_mfa();
  return query
  select v.id, s.starts_at, dr.full_name, dep.name, a.visit_reason,
         n.chief_complaint, n.findings, n.diagnosis, n.plan,
         lv.systolic, lv.diastolic, lv.pulse, lv.temperature_c, lv.resp_rate, lv.spo2, lv.weight_kg, lv.height_cm,
         case when lv.height_cm is null then null
              else round(lv.weight_kg / ((lv.height_cm / 100.0) ^ 2), 1) end,
         lv.pain_score
  from public.visits v
  join public.appointments a on a.id = v.appointment_id
  join public.slots s on s.id = a.slot_id
  join public.doctors d on d.id = s.doctor_id
  join public.profiles dr on dr.id = d.profile_id
  join public.departments dep on dep.id = d.department_id
  left join public.visit_notes n on n.visit_id = v.id
  left join lateral (
    select * from public.visit_vitals vv where vv.visit_id = v.id order by vv.recorded_at desc, vv.id desc limit 1
  ) lv on true
  where a.patient_id = (select auth.uid())
    and v.stage = 'completed'
  order by s.starts_at desc;
end;
$$;

create function public.my_prescriptions()
returns table (
  id bigint,
  visit_id bigint,
  medicine text,
  dose text,
  frequency text,
  duration_days integer,
  quantity text,
  instructions text,
  start_date date,
  end_date date,
  status text,
  prescribed_by text,
  prescribed_on timestamptz
)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  perform public.require_mfa();
  return query
  select p.id, p.visit_id, p.medicine, p.dose, p.frequency, p.duration_days, p.quantity, p.instructions,
         p.start_date, p.end_date, public.rx_status(p.status, p.end_date), dr.full_name, s.starts_at
  from public.prescriptions p
  join public.visits v on v.id = p.visit_id
  join public.appointments a on a.id = v.appointment_id
  join public.slots s on s.id = a.slot_id
  join public.profiles dr on dr.id = p.prescribed_by
  where a.patient_id = (select auth.uid())
    and v.stage = 'completed'
  order by (public.rx_status(p.status, p.end_date) = 'active') desc, p.start_date desc, p.id desc;
end;
$$;

revoke execute on function public.save_visit_notes(bigint, text, text, text, text) from public, anon;
revoke execute on function public.add_prescription(bigint, text, text, text, integer, text, text, date, boolean) from public, anon;
revoke execute on function public.finish_prescription(bigint) from public, anon;
revoke execute on function public.visit_clinical(bigint) from public, anon;
revoke execute on function public.my_medical_history() from public, anon;
revoke execute on function public.my_prescriptions() from public, anon;
grant execute on function public.save_visit_notes(bigint, text, text, text, text) to authenticated;
grant execute on function public.add_prescription(bigint, text, text, text, integer, text, text, date, boolean) to authenticated;
grant execute on function public.finish_prescription(bigint) to authenticated;
grant execute on function public.visit_clinical(bigint) to authenticated;
grant execute on function public.my_medical_history() to authenticated;
grant execute on function public.my_prescriptions() to authenticated;
