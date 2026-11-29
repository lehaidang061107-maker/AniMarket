import { parsePrice } from "./price.mjs";
// Quy tắc của một tin đăng được tách riêng để dễ học và kiểm tra.
export const LISTINGS_KEY = "animarket:listings:v1";
export const MAX_PHOTOS = 3;
export const MAX_LISTINGS = 20;
export const CONDITIONS = ["Nguyên seal", "Còn mới", "Đã sử dụng", "Có lỗi / thiếu phụ kiện"];
export const COSPLAY_TYPES = ["Bộ trang phục", "Tóc giả", "Giày", "Đạo cụ", "Phụ kiện"];
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "Freesize", "Theo số đo", "Không áp dụng"];

function text(value, label, min, max) {
  if (typeof value !== "string") throw new Error(`Vui lòng nhập ${label}.`);
  const result = value.trim();
  if (result.length < min || result.length > max) {
    throw new Error(`${label} cần có từ ${min} đến ${max} ký tự.`);
  }
  return result;
}

export function validateListing(input) {
  if (!input || typeof input !== "object") throw new Error("Thông tin tin đăng không hợp lệ.");
  if (!["figure", "merch", "cosplay"].includes(input.category)) throw new Error("Vui lòng chọn danh mục.");
  if (input.status !== undefined && !["active", "sold"].includes(input.status)) throw new Error("Trạng thái tin không hợp lệ.");
  const price = parsePrice(input.price);
  if (!Number.isSafeInteger(price) || price < 1000 || price > 100000000) {
    throw new Error("Giá bán phải là số nguyên từ 1.000đ đến 100.000.000đ.");
  }
  if (!CONDITIONS.includes(input.condition)) throw new Error("Vui lòng chọn tình trạng sản phẩm.");
  if (!Array.isArray(input.photos) || input.photos.length < 1 || input.photos.length > MAX_PHOTOS) {
    throw new Error("Vui lòng thêm từ 1 đến 3 ảnh sản phẩm.");
  }
  for (const photo of input.photos) {
    if (typeof photo !== "string" || photo.length > 450000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)) {
      throw new Error("Ảnh không hợp lệ hoặc quá lớn. Vui lòng chọn ảnh khác.");
    }
  }
  if (input.photos.reduce((sum, photo) => sum + photo.length, 0) > 1200000) {
    throw new Error("Tổng dung lượng ảnh quá lớn. Hãy giảm số ảnh.");
  }
  const contact = text(input.contact, "số điện thoại liên hệ", 9, 20);
  if (!/^\+?[0-9 ()-]{9,20}$/.test(contact) || contact.replace(/\D/g, "").length < 9) {
    throw new Error("Số điện thoại liên hệ không hợp lệ.");
  }
  const details = input.details || {};
  let attributes;
  if (input.category === "cosplay") {
    if (!COSPLAY_TYPES.includes(details.type) || !SIZES.includes(details.size)) {
      throw new Error("Vui lòng chọn loại đồ cosplay và kích cỡ.");
    }
    attributes = {
      type: details.type,
      size: details.size,
      measurements: text(details.measurements || "", "số đo", 0, 200),
      included: text(details.included || "", "các món đi kèm", 0, 200),
    };
  } else if (input.category === "figure") {
    attributes = {
      brand: text(details.brand || "", "hãng sản xuất", 0, 60),
      scale: text(details.scale || "", "kích thước / tỉ lệ", 0, 40),
      included: text(details.included || "", "hộp và phụ kiện", 0, 200),
    };
  } else {
    attributes = {
      type: text(details.type || "", "loại merchandise", 0, 60),
      dimensions: text(details.dimensions || "", "kích thước", 0, 80),
    };
  }
  return {
    status: input.status === undefined ? "active" : input.status,
    name: text(input.name, "tiêu đề", 5, 90),
    anime: input.anime === undefined ? "One Piece" : text(input.anime, "bộ anime", 2, 80),
    character: text(input.character, "nhân vật", 2, 60),
    category: input.category,
    price,
    condition: input.condition,
    location: text(input.location, "khu vực", 2, 80),
    seller: text(input.seller, "tên người bán", 2, 50),
    contact,
    description: text(input.description, "mô tả", 20, 1500),
    photos: [...input.photos],
    details: attributes,
  };
}

export class ListingRepository {
  constructor(storage) { this.storage = storage; }

  read() {
    let value;
    try { value = this.storage.getItem(LISTINGS_KEY); }
    catch { throw new Error("Trình duyệt chưa cho phép lưu tin. Hãy kiểm tra quyền lưu trữ."); }
    if (value === null) return [];
    try {
      const records = JSON.parse(value);
      if (!Array.isArray(records) || records.length > MAX_LISTINGS) throw new Error();
      const ids = new Set();
      return records.map(record => {
        if (!Number.isSafeInteger(record.id) || record.id < 1000 || ids.has(record.id)) throw new Error();
        ids.add(record.id);
        return { ...validateListing(record), id: record.id };
      });
    } catch {
      throw new Error("Không đọc được tin đã lưu. Dữ liệu cũ được giữ nguyên; vui lòng sao lưu trước khi đặt lại bộ nhớ trình duyệt.");
    }
  }

  write(records) {
    try { this.storage.setItem(LISTINGS_KEY, JSON.stringify(records)); }
    catch { throw new Error("Chưa lưu được tin. Bộ nhớ trình duyệt có thể đã đầy hoặc bị chặn. Hãy dùng ít ảnh hơn hoặc xóa tin không cần nữa."); }
    return records;
  }

  add(input) {
    const draft = validateListing(input);
    const records = this.read();
    if (records.length >= MAX_LISTINGS) throw new Error("Bạn đã có 20 tin. Hãy xóa tin không cần nữa trước khi đăng thêm.");
    const id = Math.max(Date.now(), ...records.map(record => record.id + 1));
    return this.write([{ ...draft, id }, ...records]);
  }

  update(id, input) {
    const records = this.read();
    const existing = records.find(record => record.id === id);
    if (!existing) throw new Error("Tin này không còn tồn tại.");
    const draft = validateListing({ ...input, status: existing.status });
    return this.write(records.map(record => record.id === id ? { ...draft, id } : record));
  }

  setStatus(id, status) {
    const records = this.read();
    const existing = records.find(record => record.id === id);
    if (!existing) throw new Error("Tin này không còn tồn tại.");
    const draft = validateListing({ ...existing, status });
    return this.write(records.map(record => record.id === id ? { ...draft, id } : record));
  }

  remove(id) {
    const records = this.read();
    if (!records.some(record => record.id === id)) throw new Error("Tin này không còn tồn tại.");
    return this.write(records.filter(record => record.id !== id));
  }
}
