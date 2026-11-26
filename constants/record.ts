export type Notes = {
  chief_complaint: string;
  findings: string;
  diagnosis: string;
  plan: string;
  amended_at: string | null;
  amendment_count: number;
};
export type Version = {
  version: number;
  chief_complaint: string;
  findings: string;
  diagnosis: string;
  plan: string;
  replaced_at: string;
  replaced_by: string;
  reason: string;
};
export type Rx = {
  id: number;
  medicine: string;
  dose: string;
  frequency: string;
  duration_days: number;
  quantity: string;
  instructions: string | null;
  start_date: string;
  end_date: string;
  status: "active" | "finished";
  correction_reason: string | null;
  finish_reason: string | null;
  prescribed_by: string;
};
export type Vitals = {
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  temperature_c: number | null;
  resp_rate: number | null;
  spo2: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  pain_score: number | null;
};
export type Visit = {
  visit_id: number;
  slot_start: string;
  doctor_name: string;
  department_name: string;
  visit_reason: string | null;
  mine: boolean;
  skipped_reason: string | null;
  notes: Notes | null;
  versions: Version[];
  vitals: Vitals | null;
  prescriptions: Rx[];
};
export type PatientRecord = {
  patient: {
    name: string;
    patient_no: number | null;
    sex: string | null;
    phone: string | null;
    allergies: string | null;
    age: number | null;
  };
  active: boolean;
  visits: Visit[];
};
