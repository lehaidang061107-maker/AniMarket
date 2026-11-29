import { parsePrice } from "./price.mjs";
export function normalizeText(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}

export function priceRangeError(min, max) {
  const valid = value => value === "" || (Number.isSafeInteger(parsePrice(value)) && parsePrice(value) >= 0 && parsePrice(value) <= 100000000);
  if (!valid(min) || !valid(max)) return "Giá lọc phải là số nguyên từ 0 đến 100.000.000đ.";
  if (min !== "" && max !== "" && parsePrice(min) > parsePrice(max)) return "Giá từ không được lớn hơn giá đến.";
  return "";
}

export function filterProducts(products, filters, savedIds = new Set()) {
  const { query = "", anime = "", category = "all", savedOnly = false, mineOnly = false,
    minPrice = "", maxPrice = "", condition = "", location = "", status = "", sort = "newest" } = filters;
  if (priceRangeError(minPrice, maxPrice)) return [];
  const names = { figure:"Figure", merch:"Merchandise", cosplay:"Cosplay" };
  return products.filter(product =>
    (category === "all" || product.category === category)
    && (!anime || product.anime === anime)
    && (!savedOnly || savedIds.has(product.id))
    && (!mineOnly || product.owned)
    && (minPrice === "" || product.price >= parsePrice(minPrice))
    && (maxPrice === "" || product.price <= parsePrice(maxPrice))
    && (!condition || product.condition === condition)
    && (!status || (product.status || "active") === status)
    && normalizeText(product.location).includes(normalizeText(location.trim()))
    && normalizeText(`${product.name} ${product.character} ${product.anime || "One Piece"} ${names[product.category]}`).includes(normalizeText(query.trim()))
  ).sort((a, b) => sort === "price-asc" ? a.price - b.price : sort === "price-desc" ? b.price - a.price : b.id - a.id);
}
