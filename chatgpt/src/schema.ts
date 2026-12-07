import { z } from "zod";

export const units = { mm: 0.1, cm: 1, m: 100, in: 2.54, ft: 30.48 };
const unit = z.enum(["mm", "cm", "m", "in", "ft"]);
const measure = z.union([
  z.number().min(-2000).max(2000),
  z.strictObject({ value: z.number().min(-20000).max(20000), unit }),
]).describe("A number in centimetres, or an explicit {value, unit} measurement. Use explicit units when the user gives mm, metres, inches or feet.");

export type Measure = z.infer<typeof measure>;
export function centimetres(value: Measure): number {
  return typeof value === "number" ? value : Math.round(value.value * units[value.unit] * 1000000) / 1000000;
}

function length(min: number, max = 2000) {
  return measure.refine(value => {
    const cm = centimetres(value);
    return cm >= min && cm <= max;
  }, { message: `Enter a measurement from ${min} to ${max} cm.` });
}

const positive = length(0.01);
const allowance = length(0, 250);
const heading = z.enum(["pencil", "double-pinch", "triple-pinch", "wave", "eyelet"]);
const trackShape = z.enum(["straight", "bay", "curved"]);
const mounting = z.enum(["ceiling", "wall", "unsure"]);
const verified = z.enum(["yes", "no", "unsure"]);

export const planSchema = z.strictObject({
  geometry: z.enum(["straight", "bay"]).optional(),
  window: z.enum(["standard", "patio", "bifold", "corner", "unsure"]).optional(),
  openingWidth: positive.optional().describe("Full straight window/door opening. Distinct from the track length."),
  existingTrack: positive.optional().describe("Confirmed existing track or pole length. For a bay, the full installed run."),
  baySections: z.array(positive).min(2).max(9).optional().describe("Lengths of successive bay sections along the intended track line, in order."),
  extensions: z.enum(["standard", "better", "maximum", "custom"]).optional(),
  leftExtension: allowance.optional(),
  rightExtension: allowance.optional(),
  heading: heading.optional(),
  opening: z.enum(["pair", "single-left", "single-right"]).optional(),
  bulk: z.enum(["light", "medium", "heavy"]).optional(),
  fullness: z.number().min(1).max(5).optional(),
  measuringFrom: z.enum(["ceiling", "ceiling-track", "wall-track", "pole"]).optional(),
  measuredDrop: positive.optional().describe("Distance from selected measurement reference to floor or sill before adjusting the hem."),
  finish: z.enum(["touch-floor", "hover-10", "hover-15", "break", "sill", "below-sill", "custom"]).optional(),
  dropAdjustment: length(-50, 50).optional(),
  fabricWidth: positive.optional(),
  repeat: allowance.optional(),
  hemAllowance: allowance.optional(),
  obstruction: allowance.optional().describe("Measured protrusion into the track/curtain path."),
  wallClearance: allowance.optional(),
  extraClearance: allowance.optional(),
  mounting: mounting.optional(),
  layers: z.enum(["single", "double"]).optional(),
  rearLayer: z.enum(["voile", "light-curtain", "blackout-lining"]).optional(),
});

export type PlanInput = z.infer<typeof planSchema>;

export const typeSchema = z.strictObject({
  opening: z.enum(["standard-window", "patio-doors", "bifold-doors", "bay-window", "corner-window", "room-divider"]),
  mounting: mounting.optional(),
  heading: heading.optional(),
  load: z.enum(["light", "standard", "heavy"]).optional(),
  layers: z.enum(["single", "double", "unsure"]).optional(),
});

export const fixingSchema = z.strictObject({
  surface: z.enum(["solid-masonry", "timber", "plasterboard-stud", "plasterboard-hollow", "concrete", "unknown"]),
  mounting,
  load: z.enum(["light", "medium", "heavy", "unknown"]),
  shape: trackShape,
  supportConfirmed: z.boolean().optional().describe("Whether the structural surface at the fixing line is confirmed by the user."),
});

export const bracketSchema = z.strictObject({
  trackLength: positive,
  shape: trackShape,
  endOffset: allowance.optional(),
  maxSpacing: length(5, 200).optional(),
  joinPositions: z.array(positive).max(12).optional(),
  manufacturerLimitsChecked: z.boolean().optional().describe("True only if the user confirmed their spacing and end offset against the exact track specification."),
});

export const cutSchema = z.strictObject({
  stockLength: positive,
  cutAllowance: length(0, 5).optional(),
  pieces: z.array(z.strictObject({ length: positive, quantity: z.number().int().min(1).max(12) })).min(1).max(8),
  straightUnbent: z.boolean().optional().describe("True only for straight, unbent stock; curves, bends, mitres and end machining require fitter review."),
});

export const healthcareSchema = z.strictObject({
  layout: z.enum(["straight", "l-shape", "u-shape", "connected-cubicles", "custom"]),
  lengthA: positive.optional(),
  lengthB: positive.optional(),
  lengthC: positive.optional(),
  quantity: z.number().int().min(1).max(100).optional(),
  ceilingKnown: verified.optional(),
  supportConfirmed: verified.optional(),
  suspensionKnown: verified.optional(),
  loadKnown: verified.optional(),
  fireEvidence: verified.optional(),
  infectionControl: verified.optional(),
  drawingsAvailable: verified.optional(),
}).describe("Enter project geometry and yes/no review flags only. Do not provide patient information, identifiable photos or contact details.");

export const motorRequirementsSchema = z.strictObject({
  trackLength:positive.optional(), shape:trackShape.optional(), mounting:mounting.optional(),
  heading:heading.optional(), layers:z.enum(["single","double"]).optional(),
  power:z.enum(["mains","battery","unsure"]).optional(),
  control:z.enum(["remote","app","automation","unsure"]).optional(),
  curtainWeightKg:z.number().positive().max(400).optional(),
  bends:z.number().int().min(0).max(12).optional(),
});
