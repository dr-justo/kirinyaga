const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/** 4985 -> "4,985" */
export const metres = (value: number) => whole.format(Math.round(value));

/** 24.544 -> "24.5" */
export const kilometres = (value: number) => value.toFixed(1);

/** -0.1527 -> "0°09′S" */
export function degreesMinutes(value: number, positive: string, negative: string): string {
  const total = Math.round(Math.abs(value) * 60);
  const degrees = Math.floor(total / 60);
  const minutes = String(total % 60).padStart(2, "0");
  return `${degrees}°${minutes}′${value < 0 ? negative : positive}`;
}
