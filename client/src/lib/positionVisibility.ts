/** Hide dust only when its USD value can be determined from a valid price. */
export function showPositionByValue(position: {
  positionValue?: string | number | null;
  markPrice?: string | number | null;
}): boolean {
  const rawValue = position.positionValue;
  const rawPrice = position.markPrice;
  if (rawValue == null || rawValue === "" || rawPrice == null || rawPrice === "") return true;
  const value = Number(rawValue);
  const price = Number(rawPrice);
  if (!Number.isFinite(value) || !Number.isFinite(price) || price <= 0 || value === 0) return true;
  return Math.abs(value) >= 1;
}
