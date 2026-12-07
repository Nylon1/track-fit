export type Pleat = "pencil" | "pinch" | "wave";
export type Bulk = "light" | "medium" | "heavy";
export type Opening = "pair" | "single-left" | "single-right";
export type Finish = keyof typeof finishAdjustments | "custom";
export type RearLayer = keyof typeof rearDepth;
export type HealthcareLayout = "straight" | "l-shape" | "u-shape" | "connected-cubicles" | "custom";

export const fullnessPresets = { minimal: 1.5, standard: 2, luxury: 2.5 };
export const finishAdjustments = { "touch-floor": 0, "hover-10": -1, "hover-15": -1.5, break: 3, sill: -1, "below-sill": 15 };
export const headingDepth = { pencil: 7, pinch: 9, wave: 11 };
export const rearDepth = { voile: 4, "light-curtain": 6, "blackout-lining": 8 };
export const obstructionDefaults = { none: 0, handle: 5, sill: 10, radiator: 15 };

const headingFactors = { pencil: 0.2, pinch: 0.23, wave: 0.26 };
const fabricAdjustments = { light: -0.02, medium: 0, heavy: 0.04 };
const roundFive = (value: number) => Math.max(5, Math.round(value / 5) * 5);
const roundHalf = (value: number) => Math.round(value * 2) / 2;
const roundOne = (value: number) => Math.round(value * 10) / 10;

export function calculateBayRun(sections: number[], leftExtension: number, rightExtension: number) {
  const sectionTotal = sections.reduce((total, section) => total + section, 0);
  return { sectionTotal, totalTrackLength: sectionTotal + leftExtension + rightExtension };
}

export function calculateStack(trackLength: number, heading: Pleat, fabricBulk: Bulk, opening: Opening) {
  const total = roundFive(trackLength * (headingFactors[heading] + fabricAdjustments[fabricBulk]));
  const allowance = fabricBulk === "heavy" ? 10 : 5;
  const stack = opening === "pair" ? roundFive(total / 2) : total;
  const leftStack = opening !== "single-right" ? stack : 0;
  const rightStack = opening !== "single-left" ? stack : 0;
  const totalStack = leftStack + rightStack;
  return {
    totalStack, leftStack, rightStack,
    low: Math.max(5, stack - allowance), high: stack + allowance,
    clearOpening: Math.max(0, trackLength - totalStack),
  };
}

export function calculateCurtainWidth(trackWidth: number, fullness: number, arrangement: "pair" | "single") {
  const totalFinishedWidth = roundFive(trackWidth * fullness);
  return {
    totalFinishedWidth,
    eachCurtainWidth: arrangement === "pair" ? roundFive(totalFinishedWidth / 2) : totalFinishedWidth,
  };
}

export function calculateCurtainDrop(measuredDrop: number, adjustment: number) {
  return Math.max(0, roundHalf(measuredDrop + adjustment));
}

export function calculateFabric(
  trackWidth: number, finishedDrop: number, fabricWidth: number, fullness: number,
  hemAllowance: number, patternRepeat: number, arrangement: "pair" | "single",
) {
  const totalFinishedWidth = trackWidth * fullness;
  const widthsNeeded = Math.max(1, Math.ceil(totalFinishedWidth / fabricWidth));
  const dropWithAllowances = finishedDrop + hemAllowance;
  const adjustedCutLength = patternRepeat > 0
    ? Math.ceil(dropWithAllowances / patternRepeat) * patternRepeat
    : dropWithAllowances;
  return {
    totalFinishedWidth, widthsNeeded, adjustedCutLength,
    widthsPerCurtain: arrangement === "pair" ? Math.ceil(widthsNeeded / 2) : widthsNeeded,
    totalFabricMetres: Math.ceil((widthsNeeded * adjustedCutLength / 100) * 10) / 10,
  };
}

export function calculateProjection(heading: Pleat, wallClearance: number, obstructionDepth: number, extraClearance: number) {
  const line = wallClearance + obstructionDepth + headingDepth[heading];
  const recommendedTrackLine = roundHalf(line + extraClearance);
  return {
    recommendedTrackLine, minimumTrackLine: roundHalf(line),
    frontCurtainEdge: roundHalf(recommendedTrackLine + headingDepth[heading] / 2),
  };
}

export function calculateDoubleTrack(heading: Pleat, rearLayer: RearLayer, wallClearance: number, obstructionDepth: number, extraClearance: number) {
  const layerGap = roundHalf(headingDepth[heading] + rearDepth[rearLayer] + Math.max(0, extraClearance));
  const rearTrackFromWall = roundHalf(Math.max(0, wallClearance) + Math.max(0, obstructionDepth));
  const frontTrackFromWall = roundHalf(rearTrackFromWall + layerGap);
  return {
    layerGap, rearTrackFromWall, frontTrackFromWall,
    totalProjection: roundHalf(frontTrackFromWall + headingDepth[heading] / 2),
  };
}

export function calculateBrackets(trackLength: number, endAllowance: number, maxSpacing: number, joinPositions: number[]) {
  const safeLength = Math.max(0, trackLength);
  const left = Math.min(endAllowance, safeLength / 2);
  const right = Math.max(left, safeLength - endAllowance);
  const usableSpan = Math.max(0, right - left);
  const intervalCount = Math.max(1, Math.ceil(usableSpan / Math.max(1, maxSpacing)));
  const actualSpacing = usableSpan / intervalCount;
  const positions = Array.from({ length: intervalCount + 1 }, (_, index) => roundOne(left + actualSpacing * index));
  const joinSupports = joinPositions.flatMap(join => [
    Math.max(left, roundOne(join - 8)),
    Math.min(right, roundOne(join + 8)),
  ]);
  const merged = [...positions, ...joinSupports]
    .filter(position => position >= 0 && position <= safeLength)
    .sort((a, b) => a - b)
    .filter((position, index, values) => index === 0 || Math.abs(position - values[index - 1]) >= 2);
  return { positions: merged, bracketCount: merged.length, actualSpacing: roundOne(actualSpacing), usableSpan: roundOne(usableSpan) };
}

export function calculateHealthcareRun(layout: HealthcareLayout, a: number, b: number, c: number, quantity: number) {
  let perUnit = a;
  let measuredTotal = a * quantity;
  let calculationDescription = "One straight track length per room or area.";
  if (layout === "l-shape") {
    perUnit = a + b;
    measuredTotal = perUnit * quantity;
    calculationDescription = "Section A plus Section B for each room or area.";
  }
  if (layout === "u-shape" || layout === "custom") {
    perUnit = a + b + c;
    measuredTotal = perUnit * quantity;
    calculationDescription = "All three track sections are counted for each standalone room or bay.";
  }
  if (layout === "connected-cubicles") {
    perUnit = a + b;
    measuredTotal = a * quantity + b * (quantity + 1);
    calculationDescription = "One back section per cubicle, with shared internal divider tracks and one outer divider at each end.";
  }
  const allowance = measuredTotal * 0.1;
  return { perUnit, quantity, measuredTotal, allowance, planningTotal: measuredTotal + allowance, calculationDescription };
}
