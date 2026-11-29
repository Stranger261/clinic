-- More demo doctors, so every department on the landing page has doctors to book.
-- This replaces reset_demo_data() with a version that also looks after seven extra doctors (with Dr. Demo, two per department).
-- Run it once. Then run seed_demo_doctors.sql once to create their accounts, and  select public.reset_demo_data();
-- The extra doctors are optional: if their accounts do not exist, the reset skips them and the demo works as before.

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_tz        constant text := 'Asia/Manila';
  v_admin     uuid;
  v_doctor    uuid;
  v_patient   uuid;
  v_dept      bigint;
  v_doctor_id bigint;
  v_soon      bigint;
  v_later     bigint;
  v_started   bigint;
  v_nurse     uuid;
  v_reception uuid;
  r           record;
  v_extra     uuid;
begin
  select id into v_admin   from public.profiles where email = 'demo-admin@clinic.example';
  select id into v_doctor  from public.profiles where email = 'demo-doctor@clinic.example';
  select id into v_patient from public.profiles where email = 'demo-patient@clinic.example';

  if v_admin is null or v_doctor is null or v_patient is null then
    raise exception 'Create the three demo users in Supabase Authentication first.';
  end if;

  -- Visitors will try to break things. Repair what they could have changed.
  delete from public.appointments where patient_id = v_patient;
  delete from public.doctors where profile_id = v_patient;

  update public.profiles set full_name = 'Demo Admin',   role = 'admin'   where id = v_admin;
  update public.profiles set full_name = 'Dr. Demo',     role = 'doctor'  where id = v_doctor;
  update public.profiles set full_name = 'Demo Patient', role = 'patient' where id = v_patient;

  -- The nurse and receptionist demo users are optional, so older demo setups keep working.
  select id into v_nurse     from public.profiles where email = 'demo-nurse@clinic.example';
  select id into v_reception from public.profiles where email = 'demo-receptionist@clinic.example';
  if v_nurse is not null then
    update public.profiles set full_name = 'Demo Nurse', role = 'nurse' where id = v_nurse;
  end if;
  if v_reception is not null then
    update public.profiles set full_name = 'Demo Receptionist', role = 'receptionist' where id = v_reception;
  end if;

  insert into public.patient_profiles
    (profile_id, date_of_birth, sex, phone, address, emergency_name, emergency_phone, allergies, updated_at)
  values
    (v_patient, date '1990-05-14', 'prefer_not_to_say', '0900 000 0001', '12 Sample Street, Demo City',
     'Sample Contact', '0900 000 0002', 'None known', now())
  on conflict (profile_id) do update set
    date_of_birth   = excluded.date_of_birth,
    sex             = excluded.sex,
    phone           = excluded.phone,
    address         = excluded.address,
    emergency_name  = excluded.emergency_name,
    emergency_phone = excluded.emergency_phone,
    allergies       = excluded.allergies,
    updated_at      = now();

  insert into public.departments (name) values ('General Medicine') on conflict (name) do nothing;
  select id into v_dept from public.departments where name = 'General Medicine';

  insert into public.doctors (profile_id, department_id) values (v_doctor, v_dept)
  on conflict (profile_id) do update set department_id = excluded.department_id;
  select id into v_doctor_id from public.doctors where profile_id = v_doctor;

  delete from public.slots where doctor_id = v_doctor_id;

  insert into public.slots (doctor_id, starts_at, ends_at)
  select v_doctor_id, s.t, s.t + interval '30 minutes'
  from (
    select ((d.day + time '09:00' + (k.k * interval '35 minutes')) at time zone c_tz) as t
    from (select (now() at time zone c_tz)::date + n.n as day from generate_series(0, 5) as n(n)) d
    cross join generate_series(0, 5) as k(k)
  ) s
  where s.t > now();

  -- A visit that started 40 minutes ago: the doctor can record its outcome straight away.
  insert into public.slots (doctor_id, starts_at, ends_at, status)
  values (v_doctor_id, now() - interval '40 minutes', now() - interval '10 minutes', 'booked')
  returning id into v_started;
  insert into public.appointments (slot_id, patient_id, visit_reason, visit_note)
  values (v_started, v_patient, 'checkup', 'Demo data: visit in progress');

  select id into v_soon from public.slots
  where doctor_id = v_doctor_id
    and status = 'open'
    and starts_at > now() + interval '1 hour'
    and starts_at < now() + interval '24 hours'
  order by starts_at
  limit 1;

  if v_soon is not null then
    update public.slots set status = 'booked' where id = v_soon;
    insert into public.appointments (slot_id, patient_id, visit_reason, visit_note)
    values (v_soon, v_patient, 'follow_up', 'Demo data');
  end if;

  select id into v_later from public.slots
  where doctor_id = v_doctor_id
    and status = 'open'
    and starts_at > now() + interval '30 hours'
  order by starts_at
  limit 1;

  if v_later is not null then
    update public.slots set status = 'booked' where id = v_later;
    insert into public.appointments (slot_id, patient_id, visit_reason, visit_note)
    values (v_later, v_patient, 'checkup', 'Demo data');
  end if;

  -- The rest of the team, so every department on the landing page has doctors to book. They are optional: they exist once
  -- seed_demo_doctors.sql has been run, and the demo works without them. Their names and departments are put right here, so
  -- anything a visitor changed is repaired, and each gets a fresh week of times (the start varies a little from doctor to doctor).
  for r in
    select * from (values
      ('demo-doctor-reyes@clinic.example',     'Dr. Elena Reyes',       'General Medicine', 1),
      ('demo-doctor-delacruz@clinic.example',  'Dr. Marco Dela Cruz',   'Pediatrics',       2),
      ('demo-doctor-mendoza@clinic.example',   'Dr. Lara Mendoza',      'Pediatrics',       3),
      ('demo-doctor-navarro@clinic.example',   'Dr. Sofia Navarro',     'Women''s Health',  4),
      ('demo-doctor-ramos@clinic.example',     'Dr. Isabel Ramos',      'Women''s Health',  5),
      ('demo-doctor-villanueva@clinic.example','Dr. Paolo Villanueva',  'Family Care',      6),
      ('demo-doctor-bautista@clinic.example',  'Dr. Camille Bautista',  'Family Care',      7)
    ) as t(email, name, dept, idx)
  loop
    select id into v_extra from public.profiles where email = r.email;
    continue when v_extra is null;

    update public.profiles set full_name = r.name, role = 'doctor' where id = v_extra;
    insert into public.departments (name) values (r.dept) on conflict (name) do nothing;
    select id into v_dept from public.departments where name = r.dept;
    insert into public.doctors (profile_id, department_id) values (v_extra, v_dept)
    on conflict (profile_id) do update set department_id = excluded.department_id;
    select id into v_doctor_id from public.doctors where profile_id = v_extra;

    delete from public.slots where doctor_id = v_doctor_id;
    insert into public.slots (doctor_id, starts_at, ends_at)
    select v_doctor_id, s.t, s.t + interval '30 minutes'
    from (
      select ((d.day + time '08:00' + (r.idx * interval '25 minutes') + (k.k * interval '35 minutes')) at time zone c_tz) as t
      from (select (now() at time zone c_tz)::date + n.n as day from generate_series(0, 5) as n(n)) d
      cross join generate_series(0, 4 + (r.idx % 3)) as k(k)
    ) s
    where s.t > now();
  end loop;
end;
$$;
