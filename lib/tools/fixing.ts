export type Mounting = "ceiling" | "wall";
export type Surface =
  | "solid-masonry"
  | "timber"
  | "plasterboard-stud"
  | "plasterboard-hollow"
  | "concrete"
  | "unknown";

export type Load = "light" | "medium" | "heavy";
export type TrackShape = "straight" | "bay" | "curved";

export type Recommendation = {
  title: string;
  primary: string;
  secondary: string;
  warning?: string;
};

export function findFixing(
  surface: Surface,
  mounting: Mounting,
  load: Load,
  trackShape: TrackShape,
): Recommendation {
  if (surface === "timber") {
    return {
      title: "Fix directly into sound timber",
      primary:
        "Use a suitable wood screw long enough to achieve a secure bite into structural timber.",
      secondary:
        "Pre-drill where needed and avoid relying only on decorative trim or thin boarding.",
    };
  }

  if (surface === "plasterboard-stud") {
    return {
      title: "Locate and fix into the timber support",
      primary:
        "Fix through the plasterboard and into the timber stud, joist or noggin behind it.",
      secondary:
        "The screw must reach the timber securely after passing through the board and bracket.",
    };
  }

  if (surface === "solid-masonry") {
    return {
      title: "Masonry plug and screw fixing",
      primary:
        "Use a correctly sized masonry drill, suitable wall plug and matching screw for the bracket.",
      secondary:
        "Avoid drilling into loose mortar where a secure brick or block fixing is available.",
    };
  }

  if (surface === "concrete") {
    return {
      title: "Concrete-rated fixing",
      primary:
        "Use a concrete-rated plug or anchor with the correct drill diameter and embedment.",
      secondary:
        "Check for reinforcement, services and hollow areas before drilling.",
    };
  }

  if (surface === "plasterboard-hollow") {
    if (load === "heavy" || trackShape !== "straight") {
      return {
        title: "Additional structural support recommended",
        primary:
          "Do not rely on hollow plasterboard alone for this installation.",
        secondary:
          "Locate timber or masonry, add suitable backing, or use a properly designed support system.",
        warning:
          "Heavy curtains, bends and bay tracks create extra pull and leverage.",
      };
    }

    return {
      title: "Use a tested hollow-wall fixing cautiously",
      primary:
        "Use a fixing rated for the board thickness and expected load, installed exactly to its instructions.",
      secondary:
        "Spread the load across enough brackets and avoid damaged or weak plasterboard.",
      warning:
        "Published fixing ratings may not reflect the condition of the actual board or repeated curtain movement.",
    };
  }

  return {
    title: "Identify the structure before drilling",
    primary:
      "Do not choose a fixing until you know what is behind the finished surface.",
    secondary:
      "Use a suitable detector, inspect nearby fittings or arrange a professional assessment.",
    warning:
      "Electrical cables, pipes and hidden voids may be present.",
  };
}
