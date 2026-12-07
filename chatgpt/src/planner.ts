import type { z } from "zod";
import { calculateTrackLength, getDefaultExtension } from "../../lib/tools/track-length";
import {
  calculateBayRun, calculateBrackets, calculateCurtainDrop, calculateCurtainWidth, calculateDoubleTrack,
  calculateFabric, calculateHealthcareRun, calculateProjection, calculateStack, finishAdjustments,
} from "../../lib/tools/planning";
import { createCutPlan } from "../../lib/tools/cutting";
import { findFixing } from "../../lib/tools/fixing";
import { findTrackType } from "../../lib/tools/track-type";
import { bracketSchema, centimetres, cutSchema, fixingSchema, healthcareSchema, motorRequirementsSchema, typeSchema, type Measure, type PlanInput } from "./schema";

export const quoteUrl = "https://www.curtaintrackfitters.com/enquire";
export const motorUrl = "https://www.curtaintrackfitters.com/motorised-curtain-tracks";
export const toolsUrl = "https://www.curtaintrackfitters.com/tools";

type Row = { label: string; value: string };
type Section = { title: string; rows: Row[] };
export type Result = {
  status: "estimate" | "needs-input" | "fitter-review";
  title: string;
  sections: Section[];
  notes: string[];
  inputs?: PlanInput;
  diagram?: { kind: "straight" | "bay" | "double"; label: string; segments: string[] };
};

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const cm = (n: number) => `${number.format(n)} cm`;
const metres = (n: number) => `${number.format(n)} m`;
const count = (n: number) => number.format(n);
const row = (label: string, value: string): Row => ({ label, value });
const asCm = (value: Measure | undefined) => value === undefined ? undefined : centimetres(value);
const pleat = (heading: PlanInput["heading"]) => heading === "double-pinch" || heading === "triple-pinch" ? "pinch" : heading === "wave" ? "wave" : "pencil";
const headingName = { pencil: "pencil pleat", "double-pinch": "double pinch pleat", "triple-pinch": "triple pinch pleat", wave: "wave", eyelet: "eyelet" };
const baseNote = "Planning estimates only. Confirm the fixing line, track system and actual measurements before ordering, drilling or cutting.";

export function calculatePlan(input: PlanInput): Result {
  const sections: Section[] = [];
  const notes: string[] = [];
  const geometry = input.geometry ?? (input.baySections ? "bay" : "straight");
  const bay = input.baySections?.map(centimetres) ?? [];
  const existing = asCm(input.existingTrack);
  const opening = asCm(input.openingWidth);
  const windowType = geometry === "bay" ? "bay" : input.window ?? "standard";
  const extensionStyle = input.extensions === "custom" ? undefined : input.extensions ?? "standard";
  const defaultExtension = extensionStyle ? getDefaultExtension(windowType, extensionStyle) : undefined;
  const left = asCm(input.leftExtension) ?? defaultExtension;
  const right = asCm(input.rightExtension) ?? defaultExtension;
  const hasGeometry = geometry === "bay" ? bay.length > 0 : opening !== undefined;

  if (input.extensions && input.extensions !== "custom" && (input.leftExtension !== undefined || input.rightExtension !== undefined)) {
    notes.push("Explicit side measurements override the extension preset for those sides.");
  }
  if (geometry === "straight" && bay.length) notes.push("Bay sections are only used when the plan is set to Bay window.");
  if (geometry === "bay" && opening !== undefined) notes.push("The straight opening is separate from the bay run. The bay calculation uses the section lengths.");
  if (hasGeometry && (left === undefined || right === undefined)) notes.push("Enter both custom side extensions. Enter zero where there is no extension.");
  if (geometry === "bay" && !bay.length && existing === undefined) notes.push("Measure each bay section in order along the intended track line.");
  if (geometry === "bay") notes.push("Bay run length adds the sections and extensions. A fitter checks bend angles and the final fixing line.");
  if (meaningfulCorner(windowType)) notes.push("Confirm corner geometry with a fitter before choosing a continuous track.");

  let planned: number | undefined;
  let diagram: Result["diagram"];
  if (hasGeometry && left !== undefined && right !== undefined) {
    if (geometry === "bay") {
      const { sectionTotal, totalTrackLength } = calculateBayRun(bay, left, right);
      planned = totalTrackLength;
      sections.push({ title: "Bay run", rows: [row("Measured bay sections", cm(sectionTotal)), row("Left extension", cm(left)), row("Right extension", cm(right)), row("Estimated track run", cm(planned))] });
      diagram = { kind: "bay", label: cm(planned) + " estimated run", segments: bay.map(cm) };
    } else if (opening !== undefined) {
      planned = calculateTrackLength(opening, left, right);
      sections.push({ title: "Straight track length", rows: [row("Opening", cm(opening)), row("Left extension", cm(left)), row("Right extension", cm(right)), row("Estimated track length", cm(planned))] });
      diagram = { kind: "straight", label: cm(planned) + " estimated track", segments: [cm(left), cm(opening), cm(right)] };
    }
    if (defaultExtension !== undefined && (input.leftExtension === undefined || input.rightExtension === undefined)) {
      notes.push("Side extensions use a TrackFit planning preset where an explicit measurement was omitted.");
    }
  }
  const track = existing ?? planned;
  if (existing !== undefined) {
    sections.push({ title: "Existing track", rows: [row("Working track length", cm(existing))] });
    if (planned !== undefined) notes.push("Curtain sizing and stack-back use the existing track length you supplied.");
  }

  const openingStyle = input.opening ?? "pair";
  const arrangement = openingStyle === "pair" ? "pair" : "single";
  const heading = pleat(input.heading);
  const eyelet = input.heading === "eyelet";
  const assumptions: string[] = [];
  if (track !== undefined) {
    if (!input.opening) assumptions.push("a curtain pair");
    if (!input.heading) assumptions.push("pencil pleat");
    if (input.fullness === undefined) assumptions.push("2× fullness");
    if (eyelet) notes.push("Eyelets are normally fitted to a pole. Track stack-back and track clearance estimates are omitted.");
    else {
      if (!input.bulk) assumptions.push("medium fabric bulk");
      const s = calculateStack(track, heading, input.bulk ?? "medium", openingStyle);
      sections.push({ title: "Curtain stack-back", rows: [
        row("Left stack", cm(s.leftStack)), row("Right stack", cm(s.rightStack)),
        row("Estimated clear track", cm(s.clearOpening)), row("Range per stacked side", cm(s.low) + " to " + cm(s.high)),
      ] });
    }
    const w = calculateCurtainWidth(track, input.fullness ?? 2, arrangement);
    sections.push({ title: "Curtain width", rows: [
      row("Total planning width", cm(w.totalFinishedWidth)), row("Width per curtain", cm(w.eachCurtainWidth)),row("Fullness",`${input.fullness ?? 2}×`),
    ] });
  }

  let finishedDrop: number | undefined;
  const measuredDrop = asCm(input.measuredDrop);
  if (measuredDrop !== undefined) {
    const finish = input.finish ?? "hover-10";
    const adjustment = finish === "custom" ? asCm(input.dropAdjustment) : finishAdjustments[finish];
    if (!input.finish) assumptions.push("a 10 mm floor clearance");
    if (!input.measuringFrom) notes.push("Confirm the top measurement reference for your heading before making curtains.");
    if (adjustment === undefined) notes.push("Enter the signed custom hem adjustment, such as −1 cm above the measuring point.");
    else {
      const drop = calculateCurtainDrop(measuredDrop, adjustment);
      if (drop > 0) {
        finishedDrop = drop;
        sections.push({ title: "Curtain drop", rows: [row("Measured drop", cm(measuredDrop)), row("Finished drop estimate", cm(drop))] });
      } else notes.push("The hem adjustment leaves no positive finished drop. Check both measurements.");
    }
  }

  const fabricWidth = asCm(input.fabricWidth);
  if (fabricWidth !== undefined && track !== undefined && finishedDrop !== undefined) {
    if (input.repeat === undefined) assumptions.push("no pattern repeat");
    if (input.hemAllowance === undefined) assumptions.push("25 cm fabric allowance per cut");
    const f = calculateFabric(track, finishedDrop, fabricWidth, input.fullness ?? 2, asCm(input.hemAllowance) ?? 25, asCm(input.repeat) ?? 0, arrangement);
    sections.push({ title: "Fabric quantity", rows: [
      row("Fabric estimate", metres(f.totalFabricMetres)), row("Total fabric widths", count(f.widthsNeeded)), row("Cut drop including allowance", cm(f.adjustedCutLength)),
    ] });
    notes.push("Check usable fabric width, repeat type, seam allowances and pattern placement before buying fabric.");
  } else if (fabricWidth !== undefined) notes.push("Fabric quantity needs a usable track length and finished drop.");

  if (!eyelet && (input.obstruction !== undefined || input.wallClearance !== undefined || input.extraClearance !== undefined || input.layers === "double")) {
    const isDouble = input.layers === "double";
    const obstruction = asCm(input.obstruction) ?? 0;
    const wallClearance = asCm(input.wallClearance) ?? (isDouble ? 5 : 3);
    const extraClearance = asCm(input.extraClearance) ?? 2;
    if (input.obstruction === undefined) assumptions.push("no measured obstruction");
    if (input.wallClearance === undefined) assumptions.push(`${wallClearance} cm wall clearance`);
    if (input.extraClearance === undefined) assumptions.push("2 cm extra clearance");
    if (isDouble) {
      if (!input.rearLayer) assumptions.push("a voile rear layer");
      const d = calculateDoubleTrack(heading, input.rearLayer ?? "voile", wallClearance, obstruction, extraClearance);
      sections.push({ title: "Double-track spacing", rows: [
        row("Centre-to-centre spacing", cm(d.layerGap)), row("Rear track from wall", cm(d.rearTrackFromWall)),
        row("Front track from wall", cm(d.frontTrackFromWall)), row("Total projection", cm(d.totalProjection)),
      ] });
      if (!diagram) diagram = { kind: "double", label: cm(d.layerGap) + " between tracks", segments: [cm(d.rearTrackFromWall), cm(d.frontTrackFromWall)] };
      notes.push("Check the exact track maker’s minimum spacing and measure the dressed curtain depth before fixing.");
    } else {
      const p = calculateProjection(heading, wallClearance, obstruction, extraClearance);
      sections.push({ title: "Track projection", rows: [
        row("Recommended track line", cm(p.recommendedTrackLine)), row("Minimum planning line", cm(p.minimumTrackLine)),
        row("Front curtain edge", cm(p.frontCurtainEdge)),
      ] });
    }
  }
  if (input.heading) notes.push(`Selected heading is ${headingName[input.heading]}.`);
  if (input.heading === "wave") notes.push("Confirm wave carrier spacing and actual fabric depth with the track supplier.");
  if (assumptions.length) notes.push("Planning assumptions: " + assumptions.join(", ") + ".");
  if (!sections.length) notes.unshift("Add an opening width, an existing track length, bay sections, a measured drop or clearance details to begin.");
  notes.push(baseNote);
  return {
    status: sections.length ? geometry === "bay" || meaningfulCorner(windowType) ? "fitter-review" : "estimate" : "needs-input",
    title: "TrackFit curtain track plan", sections, notes, inputs: input, ...(diagram ? { diagram } : {}),
  };
}

function meaningfulCorner(window: string) { return window === "corner"; }

function review(title: string, notes: string[], sections: Section[] = []): Result {
  return { status: "fitter-review", title, sections, notes };
}

export function chooseType(input: z.infer<typeof typeSchema>): Result {
  if (input.heading === "eyelet") return review("Eyelet curtain setup", ["Eyelet curtains generally run on a pole. Check pole diameter and fixing requirements with the supplier."]);
  const { title, summary, reasons, cautions } = findTrackType(input.opening, input.mounting ?? "unsure", input.heading ? pleat(input.heading) : "unsure", input.load ?? "standard", input.layers ?? "unsure");
  return review(title, [summary, ...reasons.filter(reason => !reason.includes("not sure")), ...cautions, "This suggests a track family. Confirm the exact system, fittings and load with the supplier."]);
}

export function assessFixing(input: z.infer<typeof fixingSchema>): Result {
  if (input.supportConfirmed !== true || input.surface === "unknown" || input.mounting === "unsure" || input.load === "unknown") {
    return review("Confirm the fixing surface", ["Identify the structural surface, fixing line and curtain load before selecting hardware. Ask a fitter to check for concealed services and suitable support."]);
  }
  const result = findFixing(input.surface, input.mounting, input.load, input.shape);
  return review(result.title, [result.primary, result.secondary, ...(result.warning ? [result.warning] : []), "Follow the track and fixing product instructions. Verify the substrate and concealed services on site."]);
}

export function planBrackets(input: z.infer<typeof bracketSchema>): Result {
  const track = centimetres(input.trackLength);
  const offset = asCm(input.endOffset);
  const spacing = asCm(input.maxSpacing);
  const joins = input.joinPositions?.map(centimetres) ?? [];
  if (input.shape !== "straight" || joins.length) return review("Specialist bracket layout", ["A fitter should check support at bends or joins against the exact track specification. Bring the run length and marked join or bend positions."]);
  if (offset === undefined || spacing === undefined || input.manufacturerLimitsChecked !== true)
    return review("Bracket spacing needs a track specification", ["Confirm the manufacturer’s maximum support spacing and end offset for the exact track before planning bracket positions."]);
  if (offset * 2 >= track) return review("Check the end offsets", ["The end offsets must leave room between the outer supports."]);
  const b = calculateBrackets(track, offset, spacing, joins);
  return review("Draft bracket layout", ["Positions are measured from the left end. Confirm there is suitable structure at every position before drilling."], [{
    title: "Straight run", rows: [row("Bracket count", count(b.bracketCount)), row("Approximate interval", cm(b.actualSpacing)), row("Bracket positions", b.positions.map(cm).join(", "))],
  }]);
}

export function planCuts(input: z.infer<typeof cutSchema>): Result {
  if (input.straightUnbent !== true) return review("Track cutting needs a fitter", ["Confirm straight, unbent stock for this planner. Bends, mitres, joined runs and end machining need the exact track specification."]);
  if (input.cutAllowance === undefined) return review("Enter the cutting allowance", ["Use the verified material loss per cut for your tooling."]);
  const stock = centimetres(input.stockLength);
  const allowance = centimetres(input.cutAllowance);
  const pieces = input.pieces.map((piece, index) => ({ id: index + 1, label: `Piece ${index + 1}`, length: centimetres(piece.length), quantity: piece.quantity }));
  const cut = createCutPlan(pieces, stock, allowance);
  const invalid = cut.bars.some(bar => bar.cuts.reduce((length, piece) => length + piece.length, 0) + (bar.cuts.length - 1) * allowance > stock + 0.000001);
  if (invalid) return review("Check cut precision and allowance", ["This combination exceeds the stock length at full precision. Ask TrackFit to review the cut list."]);
  const rows = cut.bars.map(bar => row(`Stock bar ${bar.id}`, bar.cuts.map(piece => `${piece.label}: ${cm(piece.length)}`).join(", ")));
  if (cut.oversize.length) rows.push(row("Pieces that exceed stock length", cut.oversize.map(piece => `${piece.label}: ${cm(piece.length)}`).join(", ")));
  if (cut.bars.length) rows.push(row("Estimated unused stock", cm(cut.totalWaste)));
  return review("Draft cut list", ["Check end trim, component clearances and cutting allowance with the track supplier before cutting."], [{ title: "Stock and pieces", rows }]);
}

export function planHealthcare(input: z.infer<typeof healthcareSchema>): Result {
  const notes: string[] = [];
  const a = asCm(input.lengthA);
  const b = asCm(input.lengthB);
  const c = asCm(input.lengthC);
  if (a === undefined) notes.push("Supply section A.");
  if (input.layout !== "straight" && b === undefined) notes.push("Supply section B.");
  if (["u-shape", "custom"].includes(input.layout) && c === undefined) notes.push("Supply section C.");
  const sections: Section[] = [];
  if (!notes.length && a !== undefined) {
    const r = calculateHealthcareRun(input.layout, a / 100, (b ?? 0) / 100, (c ?? 0) / 100, input.quantity ?? 1);
    sections.push({ title: "Indicative track quantity", rows: [
      row("Rooms or cubicles", count(r.quantity)), row("Measured track run", metres(r.measuredTotal)), row("Budgeting run including 10% allowance", metres(r.planningTotal)),
    ] });
    notes.push(r.calculationDescription);
    if (input.quantity === undefined) notes.push("The estimate uses one room or cubicle. Confirm the project quantity.");
  }
  const checks = {
    ceilingKnown: "Ceiling construction", supportConfirmed: "Structural support", suspensionKnown: "Direct fixing or suspension",
    loadKnown: "Curtain weight or fabric specification", fireEvidence: "Fire-performance evidence",
    infectionControl: "Infection-control review", drawingsAvailable: "Current drawings",
  } as const;
  for (const field of Object.keys(checks) as (keyof typeof checks)[]) {
    if (input[field] !== "yes") notes.push(`Confirm ${checks[field].toLowerCase()} with the project team.`);
  }
  notes.push("Use this as a non-identifying project brief for specialist review. Technical and compliance sign-off remains with the project team.");
  return review("Healthcare track planning brief", notes, sections);
}

export function summary(result: Result) {
  return [result.title, ...result.sections.flatMap(section => [section.title, ...section.rows.map(({ label, value }) => `${label}: ${value}`)]),
    ...result.notes, `TrackFit fitting review: ${quoteUrl}`].join("\n");
}

export function captureMotorRequirements(input:z.infer<typeof motorRequirementsSchema>):Result {
  const measurements = [
    ...(input.trackLength !== undefined ? [row("Requested track run",cm(centimetres(input.trackLength)))] : []),
    ...(input.curtainWeightKg !== undefined ? [row("Customer-stated moving curtain weight",`${input.curtainWeightKg} kg`)] : []),
    ...(input.bends !== undefined ? [row("Bend count",count(input.bends))] : []),
    ...Object.entries(input).filter(([key]) => ["shape","mounting","power","control","heading","layers"].includes(key)).map(([key,value])=>row(key,String(value))),
  ];
  return review("Motorised track requirements",[
    "The installer or manufacturer should check the exact system, run length, all bends, fixing, moving load and power requirements.",
    "Share this brief for a specification or supply enquiry. Motor and control compatibility depends on the exact manufacturer and product.",
  ], measurements.length ? [{title:"Recorded project requirements",rows:measurements}] : []);
}
