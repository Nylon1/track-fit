export type RequiredPiece = {
  id: number;
  label: string;
  length: number;
  quantity: number;
};

type CutPiece = {
  id: string;
  label: string;
  length: number;
};

type StockBar = {
  id: number;
  cuts: CutPiece[];
  used: number;
  waste: number;
};

export function roundToOne(value: number) {
  return Math.round(value * 10) / 10;
}

export function createCutPlan(
  pieces: RequiredPiece[],
  stockLength: number,
  cutAllowance: number,
) {
  const expanded: CutPiece[] = pieces
    .flatMap((piece) =>
      Array.from({ length: Math.max(0, piece.quantity) }, (_, index) => ({
        id: `${piece.id}-${index}`,
        label:
          piece.quantity > 1
            ? `${piece.label} ${index + 1}`
            : piece.label,
        length: piece.length,
      })),
    )
    .filter((piece) => piece.length > 0)
    .sort((a, b) => b.length - a.length);

  const oversize = expanded.filter(
    (piece) => piece.length > stockLength,
  );

  const validPieces = expanded.filter(
    (piece) => piece.length <= stockLength,
  );

  const bars: StockBar[] = [];

  validPieces.forEach((piece) => {
    let bestBarIndex = -1;
    let smallestRemaining = Number.POSITIVE_INFINITY;

    bars.forEach((bar, index) => {
      const allowance =
        bar.cuts.length > 0 ? cutAllowance : 0;
      const projectedUsed =
        bar.used + allowance + piece.length;
      const remaining = stockLength - projectedUsed;

      if (
        remaining >= 0 &&
        remaining < smallestRemaining
      ) {
        bestBarIndex = index;
        smallestRemaining = remaining;
      }
    });

    if (bestBarIndex === -1) {
      bars.push({
        id: bars.length + 1,
        cuts: [piece],
        used: piece.length,
        waste: roundToOne(stockLength - piece.length),
      });
      return;
    }

    const bar = bars[bestBarIndex];
    bar.cuts.push(piece);
    bar.used = roundToOne(
      bar.used + cutAllowance + piece.length,
    );
    bar.waste = roundToOne(stockLength - bar.used);
  });

  const totalRequired = validPieces.reduce(
    (total, piece) => total + piece.length,
    0,
  );

  const totalStock = bars.length * stockLength;

  const totalCutAllowance = bars.reduce(
    (total, bar) =>
      total +
      Math.max(0, bar.cuts.length - 1) *
        cutAllowance,
    0,
  );

  const totalWaste = roundToOne(
    totalStock -
      totalRequired -
      totalCutAllowance,
  );

  return {
    bars,
    oversize,
    totalRequired: roundToOne(totalRequired),
    totalStock: roundToOne(totalStock),
    totalCutAllowance: roundToOne(totalCutAllowance),
    totalWaste,
    efficiency:
      totalStock > 0
        ? roundToOne(
            ((totalRequired + totalCutAllowance) /
              totalStock) *
              100,
          )
        : 0,
  };
}
