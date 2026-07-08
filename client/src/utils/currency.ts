/**
 * Formats a numeric amount using the specified currency symbol.
 */
export function formatAmount(
  amount: number | string,
  symbol: string,
  options?: { noDecimals?: boolean }
): string {
  const num = Number(amount);
  if (isNaN(num)) {
    return `${symbol}0.00`;
  }
  
  if (options?.noDecimals) {
    return `${symbol}${Math.round(num).toLocaleString()}`;
  }
  
  return `${symbol}${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
