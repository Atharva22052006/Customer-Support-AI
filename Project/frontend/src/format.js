export function formatPaise(paise) {
  return `₹${(paise / 100).toFixed(2)}`;
}
