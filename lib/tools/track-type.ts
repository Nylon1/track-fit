export type Opening =
  | "standard-window"
  | "patio-doors"
  | "bifold-doors"
  | "bay-window"
  | "corner-window"
  | "room-divider";

export type Mounting = "ceiling" | "wall" | "unsure";
export type Heading = "pencil" | "pinch" | "wave" | "unsure";
export type CurtainLoad = "light" | "standard" | "heavy";
export type TrackNeed = "single" | "double" | "unsure";

export type Recommendation = {
  title: string;
  summary: string;
  reasons: string[];
  cautions: string[];
};

const headingLabels: Record<Heading, string> = {
  pencil: "Pencil pleat",
  pinch: "Pinch pleat",
  wave: "Wave",
  unsure: "Not sure",
};

export function findTrackType(
  opening: Opening,
  mounting: Mounting,
  heading: Heading,
  curtainLoad: CurtainLoad,
  trackNeed: TrackNeed,
): Recommendation {
  if (opening === "bay-window") {
    return {
      title:
        heading === "wave"
          ? "Flexible bay track with compatible wave system"
          : "Flexible or custom-bent bay window track",
      summary:
        mounting === "wall"
          ? "A wall-mounted bay system may work where ceiling fixing is unsuitable, but bracket projection and returns need careful planning."
          : "A ceiling-mounted bay track usually follows the bay cleanly and keeps the curtain line close to the ceiling.",
      reasons: [
        "Designed to follow multiple bay sections",
        "Can be planned as a single continuous run or joined sections",
        trackNeed === "double"
          ? "A double-track version can carry a voile and main curtain"
          : "A single-track version suits one curtain layer",
      ],
      cautions: [
        "Final bend shape should be checked at the exact fixing line",
        "Support is especially important near bends and joins",
      ],
    };
  }

  if (opening === "corner-window") {
    return {
      title: "Corner-capable track or two linked straight runs",
      summary:
        mounting === "ceiling"
          ? "Ceiling mounting usually gives the cleanest route through a corner."
          : "Wall mounting is possible where bracket projection can clear the corner.",
      reasons: [
        "Allows the curtain to travel around or meet at the corner",
        heading === "wave"
          ? "A compatible wave carrier system can keep the folds regular"
          : "Suitable for conventional curtain headings",
        curtainLoad === "heavy"
          ? "Use a robust aluminium track with closer support"
          : "A standard aluminium track may be sufficient",
      ],
      cautions: [
        "Check whether the curtain must travel continuously around the corner",
        "Corner geometry and fixing strength should be confirmed before ordering",
      ],
    };
  }

  if (opening === "room-divider") {
    return {
      title:
        curtainLoad === "heavy"
          ? "Heavy-duty ceiling-mounted aluminium track"
          : "Ceiling-mounted room-divider track",
      summary:
        "A ceiling-mounted track is normally the cleanest option for dividing a room because it does not rely on a wall above the opening.",
      reasons: [
        "Creates a continuous curtain line across the room",
        "Can be arranged as a single or double layer",
        curtainLoad === "heavy"
          ? "A heavier-duty profile gives better support over long spans"
          : "A standard aluminium profile may suit lighter curtains",
      ],
      cautions: [
        "The ceiling structure must be suitable for repeated curtain movement",
        "Long spans may require more brackets or structural backing",
      ],
    };
  }

  if (
    opening === "patio-doors" ||
    opening === "bifold-doors"
  ) {
    return {
      title:
        heading === "wave"
          ? "Wide-span aluminium wave track"
          : "Wide-span aluminium curtain track",
      summary:
        mounting === "ceiling"
          ? "A ceiling-mounted aluminium track keeps the system neat and helps maximise clearance around doors."
          : "A wall-mounted aluminium track can work where there is enough projection above the doors.",
      reasons: [
        "Suitable for wide openings",
        curtainLoad === "heavy"
          ? "A stronger profile is advisable for wide, heavy curtains"
          : "Aluminium gives a reliable, smooth-running system",
        trackNeed === "double"
          ? "A double-track arrangement can carry voile and blackout layers"
          : "A single track keeps the installation simple",
      ],
      cautions: [
        "Check door handles and opening movement",
        "Allow enough side extension for curtain stack-back",
      ],
    };
  }

  return {
    title:
      heading === "wave"
        ? "Straight aluminium wave curtain track"
        : trackNeed === "double"
          ? "Straight double aluminium curtain track"
          : "Straight aluminium curtain track",
    summary:
      mounting === "wall"
        ? "A wall-mounted aluminium track is a practical choice where the wall above the window provides a secure fixing position."
        : mounting === "ceiling"
          ? "A ceiling-mounted aluminium track gives a clean appearance and can help the room feel taller."
          : "Either ceiling or wall mounting may work, depending on the fixing surface and available clearance.",
    reasons: [
      "Suitable for most standard domestic windows",
      heading === "wave"
        ? "Compatible with a dedicated wave carrier system"
        : `Works well with ${headingLabels[heading].toLowerCase()} curtains`,
      curtainLoad === "heavy"
        ? "Choose a stronger profile and closer bracket spacing"
        : "A standard-quality aluminium profile should be suitable",
    ],
    cautions: [
      "Check the fixing surface before choosing brackets",
      "Confirm the curtain stack and side extension",
    ],
  };
}
