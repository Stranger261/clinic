-- Corrections to completed visits, the doctor's patient record, and an audit log.
-- Clinic time zone 'Asia/Manila' must match lib/clinic.ts.
-- Medical records are never silently edited: a correction keeps the original, with who changed it, when, and why.

-- ---------- Audit log: who looked at or changed clinical records ----------
-- No foreign keys on purpose: the log must survive even if an account is removed.
create table access_log (
  id         bigint generated always as identity primary key,
  logged_at  timestamptz not null default now(),
  actor_id   uuid not null,
  patient_id uuid,
  action     text not null check (action in ('viewed_record', 'amended_notes', 'finished_prescription', 'added_correction')),
  visit_id   bigint,
  detail     text check (char_length(detail) <= 300)
);
create index access_log_logged_idx on access_log (logged_at desc);
alter table access_log enable row level security;   -- deny by default; admins read it through audit_log()

create function public.log_access(p_patient uuid, p_action text, p_visit bigint, p_detail text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.access_log (actor_id, patient_id, action, visit_id, detail)
  values ((select auth.uid()), p_patient, p_action, p_visit, left(p_detail, 300));
$$;
revoke execute on function public.log_access(uuid, text, bigint, text) from public, anon, authenticated;

-- ---------- Notes: amend with history ----------
alter table visit_notes
  add column amended_at      timestamptz,
  add column amended_by      uuid references profiles (id),
  add column amendment_count integer not null default 0;

-- Every earlier version is kept here, with who replaced it, when, and why. Nothing edits or deletes these rows.
create table visit_notes_history (
  id              bigint generated always as identity primary key,
  visit_id        bigint not null references visits (id) on delete cascade,
  version         integer not null,
  chief_complaint text not null,
  findings        text not null,
  diagnosis       text not null,
  plan            text not null,
  replaced_at     timestamptz not null default now(),
  replaced_by     uuid not null references profiles (id),
  reason          text not null check (char_length(reason) between 5 and 300),
  unique (visit_id, version)
);
alter table visit_notes_history enable row level security;

create function public.amend_visit_notes(
  p_visit_id        bigint,
  p_chief_complaint text,
  p_findings        text,
  p_diagnosis       text,
  p_plan            text,
  p_reason          text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stage   public.visit_stage;
  v_patient uuid;
  v_old     public.visit_notes%rowtype;
  v_cc      text := btrim(coalesce(p_chief_complaint, ''));
  v_find    text := btrim(coalesce(p_findings, ''));
  v_diag    text := btrim(coalesce(p_diagnosis, ''));
  v_plan    text := btrim(coalesce(p_plan, ''));
  v_reason  text := btrim(coalesce(p_reason, ''));
begin
  perform public.require_mfa();
  if not public.doctor_owns_visit(p_visit_id) then
    raise exception 'That visit was not found or is not yours.';
  end if;

  select v.stage, a.patient_id into v_stage, v_patient
  from public.visits v join public.appointments a on a.id = v.appointment_id
  where v.id = p_visit_id;
  if v_stage <> 'completed' then
    raise exception 'Only a completed visit is amended. Use Save notes during the consultation.';
  end if;

  if char_length(v_reason) not between 5 and 300 then raise exception 'Please give the reason for the correction (5 to 300 characters).'; end if;
  if v_diag = '' then raise exception 'The diagnosis cannot be empty.'; end if;
  if char_length(v_cc) > 500 then raise exception 'Please keep the complaint under 500 characters.'; end if;
  if char_length(v_find) > 2000 then raise exception 'Please keep the findings under 2000 characters.'; end if;
  if char_length(v_diag) > 500 then raise exception 'Please keep the diagnosis under 500 characters.'; end if;
  if char_length(v_plan) > 2000 then raise exception 'Please keep the plan under 2000 characters.'; end if;

  select * into v_old from public.visit_notes where visit_id = p_visit_id for update;
  if not found then
    raise exception 'This visit has no notes to amend.';
  end if;
  if v_old.chief_complaint = v_cc and v_old.findings = v_find and v_old.diagnosis = v_diag and v_old.plan = v_plan then
    raise exception 'Nothing was changed.';
  end if;

  insert into public.visit_notes_history
    (visit_id, version, chief_complaint, findings, diagnosis, plan, replaced_by, reason)
  values
    (p_visit_id, v_old.amendment_count + 1, v_old.chief_complaint, v_old.findings, v_old.diagnosis, v_old.plan,
     (select auth.uid()), v_reason);

  update public.visit_notes set
    chief_complaint = v_cc, findings = v_find, diagnosis = v_diag, plan = v_plan,
    amended_at = now(), amended_by = (select auth.uid()), amendment_count = v_old.amendment_count + 1,
    updated_by = (select auth.uid()), updated_at = now()
  where visit_id = p_visit_id;

  perform public.log_access(v_patient, 'amended_notes', p_visit_id, v_reason);
end;
$$;

-- ---------- Prescriptions: correction notes, and finishing with a reason ----------
alter table prescriptions
  add column correction_reason text check (char_length(correction_reason) between 5 and 300),
  add column finish_reason     text check (char_length(finish_reason) between 5 and 300);

drop function public.add_prescription(bigint, text, text, text, integer, text, text, date, boolean);
create function public.add_prescription(
  p_visit_id          bigint,
  p_medicine          text,
  p_dose              text,
  p_frequency         text,
  p_duration_days     integer,
  p_quantity          text,
  p_instructions      text,
  p_start_date        date,
  p_allergy_confirmed boolean default false,
  p_correction_reason text default null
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
  v_reason    text := nullif(btrim(coalesce(p_correction_reason, '')), '');
  v_patient   uuid;
begin
  perform public.require_mfa();
  if not public.doctor_owns_visit(p_visit_id) then
    raise exception 'That visit was not found or is not yours.';
  end if;

  select stage into v_stage from public.visits where id = p_visit_id;
  -- After the visit is completed a prescription can still be added, but only as a documented correction.
  if v_stage = 'completed' then
    if coalesce(char_length(v_reason), 0) not between 5 and 300 then
      raise exception 'To add a prescription after the visit, give the reason (5 to 300 characters).';
    end if;
  elsif v_stage <> 'in_consultation' then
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
    (visit_id, prescribed_by, medicine, dose, frequency, duration_days, quantity, instructions, start_date, correction_reason)
  values
    (p_visit_id, (select auth.uid()), v_medicine, v_dose, v_frequency, p_duration_days, v_quantity, v_instr, p_start_date,
     case when v_stage = 'completed' then v_reason end);

  if v_stage = 'completed' then
    select a.patient_id into v_patient
    from public.visits v join public.appointments a on a.id = v.appointment_id
    where v.id = p_visit_id;
    perform public.log_access(v_patient, 'added_correction', p_visit_id, left('Added ' || v_medicine || ': ' || v_reason, 300));
  end if;
end;
$$;

drop function public.finish_prescription(bigint);
create function public.finish_prescription(p_prescription_id bigint, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit   bigint;
  v_stage   public.visit_stage;
  v_patient uuid;
  v_reason  text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.require_mfa();
  select visit_id into v_visit from public.prescriptions where id = p_prescription_id;
  if not found or not public.doctor_owns_visit(v_visit) then
    raise exception 'That prescription was not found or is not yours.';
  end if;

  select v.stage, a.patient_id into v_stage, v_patient
  from public.visits v join public.appointments a on a.id = v.appointment_id
  where v.id = v_visit;

  -- After the visit, stopping a medicine needs a reason, so the record explains itself.
  if v_stage = 'completed' and coalesce(char_length(v_reason), 0) not between 5 and 300 then
    raise exception 'Please give a reason (5 to 300 characters).';
  end if;
  if char_length(coalesce(v_reason, '')) > 300 then
    raise exception 'Please keep the reason under 300 characters.';
  end if;

  update public.prescriptions set status = 'finished', finished_at = now(), finish_reason = v_reason
  where id = p_prescription_id and status = 'active';
  if not found then
    raise exception 'That prescription is already finished.';
  end if;

  perform public.log_access(v_patient, 'finished_prescription', v_visit, coalesce(v_reason, 'Finished during the consultation'));
end;
$$;

-- ---------- Doctor: my patients, and one patient's record ----------
create function public.my_patients()
returns table (
  patient_id uuid,
  patient_name text,
  patient_no bigint,
  last_visit timestamptz,
  visits_count integer,
  active_visit boolean
)
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_doctor bigint := public.my_doctor_id();
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can view this.';
  end if;

  return query
  select a.patient_id, pr.full_name, pp.patient_no, max(s.starts_at), count(*)::integer,
         bool_or(v.stage in ('checked_in', 'ready', 'in_consultation'))
  from public.visits v
  join public.appointments a on a.id = v.appointment_id
  join public.slots s on s.id = a.slot_id
  join public.profiles pr on pr.id = a.patient_id
  left join public.patient_profiles pp on pp.profile_id = a.patient_id
  where s.doctor_id = v_doctor
  group by a.patient_id, pr.full_name, pp.patient_no
  order by max(s.starts_at) desc;
end;
$$;

-- A doctor opens a patient's record only if they have a visit with that patient. While the patient has a visit
-- in progress with them, the record includes the patient's earlier visits with every doctor (continuity of care).
-- Otherwise it shows only the doctor's own visits. Every look is written to the audit log.
create function public.patient_record(p_patient_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doctor bigint := public.my_doctor_id();
  v_active boolean;
  v_any    boolean;
  v_result jsonb;
begin
  perform public.require_mfa();
  if v_doctor is null then
    raise exception 'Only doctors can view patient records.';
  end if;

  select coalesce(bool_or(v.stage in ('checked_in', 'ready', 'in_consultation')), false), count(*) > 0
  into v_active, v_any
  from public.visits v
  join public.appointments a on a.id = v.appointment_id
  join public.slots s on s.id = a.slot_id
  where a.patient_id = p_patient_id and s.doctor_id = v_doctor;
  if not v_any then
    raise exception 'You have no visit with this patient.';
  end if;

  select jsonb_build_object(
    'patient', (
      select jsonb_build_object(
        'name', pr.full_name, 'patient_no', pp.patient_no, 'sex', pp.sex, 'phone', pp.phone, 'allergies', pp.allergies,
        'age', case when pp.profile_id is null then null
                    else date_part('year', age((now() at time zone 'Asia/Manila')::date, pp.date_of_birth))::integer end)
      from public.profiles pr left join public.patient_profiles pp on pp.profile_id = pr.id
      where pr.id = p_patient_id
    ),
    'active', v_active,
    'visits', coalesce((
      select jsonb_agg(t.visit_json order by t.slot_start desc)
      from (
        select s.starts_at as slot_start,
          jsonb_build_object(
            'visit_id', v.id, 'slot_start', s.starts_at, 'doctor_name', dr.full_name, 'department_name', dep.name,
            'visit_reason', a.visit_reason, 'mine', (s.doctor_id = v_doctor), 'skipped_reason', v.vitals_skipped_reason,
            'notes', (
              select jsonb_build_object('chief_complaint', n.chief_complaint, 'findings', n.findings, 'diagnosis', n.diagnosis,
                                        'plan', n.plan, 'amended_at', n.amended_at, 'amendment_count', n.amendment_count)
              from public.visit_notes n where n.visit_id = v.id
            ),
            'versions', coalesce((
              select jsonb_agg(jsonb_build_object('version', h.version, 'chief_complaint', h.chief_complaint, 'findings', h.findings,
                                                  'diagnosis', h.diagnosis, 'plan', h.plan, 'replaced_at', h.replaced_at,
                                                  'replaced_by', hp.full_name, 'reason', h.reason) order by h.version)
              from public.visit_notes_history h join public.profiles hp on hp.id = h.replaced_by
              where h.visit_id = v.id
            ), '[]'::jsonb),
            'vitals', (
              select jsonb_build_object('systolic', vv.systolic, 'diastolic', vv.diastolic, 'pulse', vv.pulse,
                                        'temperature_c', vv.temperature_c, 'resp_rate', vv.resp_rate, 'spo2', vv.spo2,
                                        'weight_kg', vv.weight_kg, 'height_cm', vv.height_cm,
                                        'bmi', round(vv.weight_kg / ((vv.height_cm / 100.0) ^ 2), 1), 'pain_score', vv.pain_score)
              from public.visit_vitals vv where vv.visit_id = v.id order by vv.recorded_at desc, vv.id desc limit 1
            ),
            'prescriptions', coalesce((
              select jsonb_agg(jsonb_build_object('id', p.id, 'medicine', p.medicine, 'dose', p.dose, 'frequency', p.frequency,
                                                  'duration_days', p.duration_days, 'quantity', p.quantity, 'instructions', p.instructions,
                                                  'start_date', p.start_date, 'end_date', p.end_date,
                                                  'status', public.rx_status(p.status, p.end_date),
                                                  'correction_reason', p.correction_reason, 'finish_reason', p.finish_reason,
                                                  'prescribed_by', pb.full_name) order by p.id)
              from public.prescriptions p join public.profiles pb on pb.id = p.prescribed_by
              where p.visit_id = v.id
            ), '[]'::jsonb)
          ) as visit_json
        from public.visits v
        join public.appointments a on a.id = v.appointment_id
        join public.slots s on s.id = a.slot_id
        join public.doctors d on d.id = s.doctor_id
        join public.profiles dr on dr.id = d.profile_id
        join public.departments dep on dep.id = d.department_id
        where a.patient_id = p_patient_id and v.stage = 'completed' and (v_active or s.doctor_id = v_doctor)
      ) t
    ), '[]'::jsonb)
  ) into v_result;

  perform public.log_access(p_patient_id, 'viewed_record', null, jsonb_array_length(v_result -> 'visits')::text || ' visits shown');
  return v_result;
end;
$$;

-- doctor_queue also returns the patient id, so the list can link to the record.
drop function public.doctor_queue();
create function public.doctor_queue()
returns table (
  visit_id bigint,
  appointment_id bigint,
  slot_start timestamptz,
  slot_end timestamptz,
  stage public.visit_stage,
  patient_name text,
  patient_no bigint,
  patient_age integer,
  patient_sex public.patient_sex,
  patient_phone text,
  allergies text,
  visit_reason public.visit_reason,
  visit_note text,
  checked_in_at timestamptz,
  skipped_reason text,
  vitals_recorded_at timestamptz,
  systolic integer,
  diastolic integer,
  pulse integer,
  temperature_c numeric,
  resp_rate integer,
  spo2 integer,
  weight_kg numeric,
  height_cm numeric,
  bmi numeric,
  pain_score integer,
  patient_id uuid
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
    raise exception 'Only doctors can view this.';
  end if;

  return query
  select v.id, a.id, s.starts_at, s.ends_at, v.stage,
         pr.full_name, pp.patient_no,
         case when pp.profile_id is null then null
              else date_part('year', age((now() at time zone 'Asia/Manila')::date, pp.date_of_birth))::integer end,
         pp.sex, pp.phone, pp.allergies, a.visit_reason, a.visit_note, v.checked_in_at,
         v.vitals_skipped_reason, lv.recorded_at,
         lv.systolic, lv.diastolic, lv.pulse, lv.temperature_c, lv.resp_rate, lv.spo2, lv.weight_kg, lv.height_cm,
         case when lv.height_cm is null then null
              else round(lv.weight_kg / ((lv.height_cm / 100.0) ^ 2), 1) end,
         lv.pain_score, a.patient_id
  from public.visits v
  join public.appointments a on a.id = v.appointment_id
  join public.slots s on s.id = a.slot_id
  join public.profiles pr on pr.id = a.patient_id
  left join public.patient_profiles pp on pp.profile_id = a.patient_id
  left join lateral (
    select * from public.visit_vitals vv
    where vv.visit_id = v.id order by vv.recorded_at desc, vv.id desc limit 1
  ) lv on true
  where s.doctor_id = v_doctor
    and v.stage in ('checked_in', 'ready', 'in_consultation')
    and a.status = 'confirmed'
    and a.outcome is null
  order by (v.stage = 'in_consultation') desc, (v.stage = 'ready') desc, v.checked_in_at;
end;
$$;

-- ---------- Patient: history and prescriptions now also show corrections ----------
drop function public.my_medical_history();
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
  pain_score integer,
  amended_at timestamptz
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
         lv.pain_score, n.amended_at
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

drop function public.my_prescriptions();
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
  prescribed_on timestamptz,
  correction_reason text,
  finish_reason text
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
         p.start_date, p.end_date, public.rx_status(p.status, p.end_date), dr.full_name, s.starts_at,
         p.correction_reason, p.finish_reason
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

-- ---------- Admin: the audit log ----------
create function public.audit_log(p_limit integer default 100)
returns table (logged_at timestamptz, actor_name text, actor_role text, patient_name text, action text, detail text)
language plpgsql
security definer
stable
set search_path = ''
as $$
begin
  perform public.require_mfa();
  if not public.is_admin() then
    raise exception 'Only admins can view the audit log.';
  end if;
  return query
  select l.logged_at, ap.full_name, ap.role::text, pp.full_name, l.action, l.detail
  from public.access_log l
  left join public.profiles ap on ap.id = l.actor_id
  left join public.profiles pp on pp.id = l.patient_id
  order by l.logged_at desc, l.id desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

revoke execute on function public.amend_visit_notes(bigint, text, text, text, text, text) from public, anon;
revoke execute on function public.add_prescription(bigint, text, text, text, integer, text, text, date, boolean, text) from public, anon;
revoke execute on function public.finish_prescription(bigint, text) from public, anon;
revoke execute on function public.my_patients() from public, anon;
revoke execute on function public.patient_record(uuid) from public, anon;
revoke execute on function public.doctor_queue() from public, anon;
revoke execute on function public.my_medical_history() from public, anon;
revoke execute on function public.my_prescriptions() from public, anon;
revoke execute on function public.audit_log(integer) from public, anon;
grant execute on function public.amend_visit_notes(bigint, text, text, text, text, text) to authenticated;
grant execute on function public.add_prescription(bigint, text, text, text, integer, text, text, date, boolean, text) to authenticated;
grant execute on function public.finish_prescription(bigint, text) to authenticated;
grant execute on function public.my_patients() to authenticated;
grant execute on function public.patient_record(uuid) to authenticated;
grant execute on function public.doctor_queue() to authenticated;
grant execute on function public.my_medical_history() to authenticated;
grant execute on function public.my_prescriptions() to authenticated;
grant execute on function public.audit_log(integer) to authenticated;
