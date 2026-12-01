export const FEE_CURRENCY = "LKR";

export function formatFee(fee: number | null | undefined): string {
  if (fee == null) return "—";
  return `${FEE_CURRENCY} ${fee.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatFeeShort(fee: number): string {
  return `${FEE_CURRENCY} ${fee.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}
