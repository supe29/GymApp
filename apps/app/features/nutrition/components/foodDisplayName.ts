const GENERIC_QUALIFIER =
  /\b(raw|cooked|boiled|mature|fluid|all types|broilers|fryers|commercially|prepared|frozen|year round|with|without|regular|enriched|dry)\b/i;

/**
 * A short name for long USDA food names in compact lists:
 * "Chicken, broilers or fryers, breast, …" → "Chicken";
 * "Bread, chapati or roti, plain, …" → "Bread, chapati or roti".
 * The full name is still shown where there is room.
 */
export function shortFoodName(name: string): string {
  const parts = name
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return name;
  const [first, second] = parts;
  if (second && second.split(/\s+/).length <= 4 && !GENERIC_QUALIFIER.test(second)) {
    return `${first}, ${second}`;
  }
  return first;
}
