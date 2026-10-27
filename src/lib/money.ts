export const toNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const toMoney = (value: unknown): number => Math.trunc(toNumber(value));

export const toDecimal = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Number(parsed.toFixed(2)) : 0;
};

export const bandwidthForPages = (pages: number): number =>
  Number((pages * 0.4).toFixed(2));
