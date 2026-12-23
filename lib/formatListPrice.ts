/** A lab's list price per 1M tokens, never rounded: "$4.00", "$0.105". */
export function formatListPrice(usd: number): string {
  return `$${usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
}
