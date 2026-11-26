import z from "zod";
import { addDays } from "./calendar";
import { dayKey, nowIso } from "./clinic";

export const NOTE_FIELDS = [
  "visitId",
  "chiefComplaint",
  "findings",
  "diagnosis",
  "plan",
] as const;

export const notesSchema = z.object({
  visitId: z.coerce.number().int().positive(),
  chiefComplaint: z
    .string()
    .trim()
    .max(500, "Please keep the complaint under 500 characters."),
  findings: z
    .string()
    .trim()
    .max(2000, "Please keep the findings under 2000 characters."),
  diagnosis: z
    .string()
    .trim()
    .max(500, "Please keep the diagnosis under 500 characters."),
  plan: z
    .string()
    .trim()
    .max(2000, "Please keep the plan under 2000 characters."),
});

export const RX_FIELDS = [
  "visitId",
  "medicine",
  "dose",
  "frequency",
  "durationDays",
  "quantity",
  "instructions",
  "startDate",
  "allergyConfirmed",
] as const;

const DAYS_MESSAGE = "Please enter the number of days (1 to 365).";

export const prescriptionSchema = z
  .object({
    visitId: z.coerce.number().int().positive(),
    medicine: z
      .string()
      .trim()
      .min(2, "Please enter the medicine name.")
      .max(100, "Please keep the medicine name under 100 characters."),
    dose: z
      .string()
      .trim()
      .min(1, "Please enter the dose, for example 500 mg.")
      .max(60, "Please keep the dose under 60 characters."),
    frequency: z
      .string()
      .trim()
      .min(2, "Please enter how often, for example 3 times a day.")
      .max(60, "Please keep this under 60 characters."),
    durationDays: z
      .string()
      .trim()
      .min(1, DAYS_MESSAGE)
      .transform((v) => Number(v))
      .pipe(
        z
          .number({ message: DAYS_MESSAGE })
          .int(DAYS_MESSAGE)
          .min(1, DAYS_MESSAGE)
          .max(365, DAYS_MESSAGE),
      ),
    quantity: z
      .string()
      .trim()
      .min(1, "Please enter the quantity, for example 21 tablets.")
      .max(40, "Please keep the quantity under 40 characters."),
    instructions: z
      .string()
      .trim()
      .max(300, "Please keep the instructions under 300 characters."),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a start date."),
    allergyConfirmed: z.string(), // a checkbox: "on" when ticked, otherwise empty
  })
  .superRefine((v, ctx) => {
    const today = dayKey(nowIso());
    if (v.startDate < today || v.startDate > addDays(today, 14)) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message: "Choose a start date from today to 14 days ahead.",
      });
    }
  });

export const AMEND_FIELDS = [
  "visitId",
  "patientId",
  "chiefComplaint",
  "findings",
  "diagnosis",
  "plan",
  "reason",
] as const;

const REASON_MESSAGE =
  "Please give the reason for the correction (5 to 300 characters).";

export const amendSchema = z.object({
  visitId: z.coerce.number().int().positive(),
  patientId: z.string().uuid(),
  chiefComplaint: z
    .string()
    .trim()
    .max(500, "Please keep the complaint under 500 characters."),
  findings: z
    .string()
    .trim()
    .max(2000, "Please keep the findings under 2000 characters."),
  diagnosis: z
    .string()
    .trim()
    .min(1, "The diagnosis cannot be empty.")
    .max(500, "Please keep the diagnosis under 500 characters."),
  plan: z
    .string()
    .trim()
    .max(2000, "Please keep the plan under 2000 characters."),
  reason: z.string().trim().min(5, REASON_MESSAGE).max(300, REASON_MESSAGE),
});
