// Nhận số tiền đầy đủ hoặc cách viết quen thuộc: 350k, 3tr, 3,5tr.
export function parsePrice(value) {
  if (typeof value === "number") return Number.isSafeInteger(value) ? value : NaN;
  if (typeof value !== "string") return NaN;
  const input = value.trim().toLowerCase().replace(/\s+/g, "").replace(/(?:vnđ|vnd|đ|₫)$/u, "");
  if (!input) return NaN;
  const short = /^(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu)$/.exec(input);
  let amount;
  if (short) amount = Math.round(Number(short[1].replace(",", ".")) * (["k", "nghìn", "ngàn"].includes(short[2]) ? 1000 : 1000000) * 1000) / 1000;
  else if (/^\d+$/.test(input)) amount = Number(input);
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(input) || /^\d{1,3}(?:,\d{3})+$/.test(input)) amount = Number(input.replace(/[.,]/g, ""));
  return Number.isSafeInteger(amount) ? amount : NaN;
}
export function shortPrice(amount) {
  return amount >= 1000000 ? `${new Intl.NumberFormat("vi-VN", {maximumFractionDigits:6}).format(amount / 1000000)}tr`
    : amount >= 1000 ? `${new Intl.NumberFormat("vi-VN", {maximumFractionDigits:3}).format(amount / 1000)}k` : String(amount);
}
