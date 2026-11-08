import { catalog } from "./catalog.mjs";
import { ListingRepository, MAX_PHOTOS } from "./listing-store.mjs";

const categoryNames = { figure:"Figure", merch:"Merchandise", cosplay:"Cosplay" };
const money = new Intl.NumberFormat("vi-VN", { style:"currency", currency:"VND" });
const favoriteKey = "animarket:favorites:v1";
const $ = selector => document.querySelector(selector);
const grid = $("#product-grid");
const searchInput = $("#search");
const sortInput = $("#sort");
const savedOnly = $("#saved-only");
const mineOnly = $("#mine-only");
const detailDialog = $("#product-dialog");
const listingDialog = $("#listing-dialog");
const listingForm = $("#listing-form");
const photoInput = $("#listing-photos");
const submitButton = $("#submit-listing");

// Trạng thái: giao diện sẽ được vẽ lại từ dữ liệu này sau mỗi thao tác.
let category = "all";
let myListings = [];
let savedIds = new Set();
let currentProduct = null;
let pendingPhotos = [];
let readingPhotos = false;
let storageError = "";
let repository;
let toastTimer;

try {
  repository = new ListingRepository(window.localStorage);
  myListings = repository.read();
} catch (error) { storageError = error.message; }
try {
  const saved = JSON.parse(localStorage.getItem(favoriteKey) || "[]");
  if (Array.isArray(saved)) savedIds = new Set(saved.filter(id => Number.isSafeInteger(id)));
} catch { /* Yêu thích vẫn hoạt động trong phiên nếu không lưu được trên thiết bị. */ }

function allProducts() {
  return [...myListings.map(product => ({ ...product, owned:true })), ...catalog];
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[character]));
}
function normalizeText(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}
function photoMarkup(product, index = 0, lazy = true) {
  return `<img src="${escapeHtml(product.photos[index])}" alt="${escapeHtml(product.name)}${index ? ` — ảnh ${index + 1}` : ""}" width="600" height="600" ${lazy ? 'loading="lazy"' : ""} decoding="async">`;
}
function notify(message) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  toastTimer = setTimeout(() => { $("#toast").hidden = true; }, 4500);
}
function saveFavorites() {
  try { localStorage.setItem(favoriteKey, JSON.stringify([...savedIds])); }
  catch { notify("Đã cập nhật yêu thích cho phiên này. Trình duyệt chưa lưu được thay đổi."); }
}
function setCategory(value) {
  category = value;
  document.querySelectorAll("[data-category]").forEach(button => {
    const active = button.dataset.category === value;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}
function resetFilters() {
  searchInput.value = "";
  sortInput.value = "newest";
  savedOnly.checked = false;
  mineOnly.checked = false;
  setCategory("all");
}
function scrollToMarket() { $("#market").scrollIntoView({ behavior:"smooth" }); }

// Lọc → sắp xếp → tạo các thẻ sản phẩm. Bộ đếm luôn tính từ dữ liệu hiện có.
function renderProducts() {
  const products = allProducts();
  const query = normalizeText(searchInput.value.trim());
  const filtered = products.filter(product => {
    return (category === "all" || product.category === category)
      && (!savedOnly.checked || savedIds.has(product.id))
      && (!mineOnly.checked || product.owned)
      && normalizeText(`${product.name} ${product.character} ${product.anime} ${categoryNames[product.category]}`).includes(query);
  });
  filtered.sort((a, b) => sortInput.value === "price-asc" ? a.price - b.price : sortInput.value === "price-desc" ? b.price - a.price : b.id - a.id);
  document.querySelectorAll("[data-category]").forEach(button => {
    const value = button.dataset.category;
    button.querySelector("span").textContent = value === "all" ? products.length : products.filter(product => product.category === value).length;
  });
  grid.innerHTML = filtered.map(product => {
    const saved = savedIds.has(product.id);
    return `<article class="product-card">
      <div class="product-visual">
        <button class="art-button" type="button" data-detail="${product.id}" aria-label="Xem ${escapeHtml(product.name)}">${photoMarkup(product)}</button>
        <button type="button" class="favorite-button" data-favorite="${product.id}" aria-label="${saved ? "Bỏ lưu" : "Lưu"} ${escapeHtml(product.name)}" aria-pressed="${saved}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/></svg></button>
        <span class="condition">${escapeHtml(product.condition)}</span>${product.owned ? '<span class="own-badge">Tin của bạn</span>' : ""}
      </div>
      <p class="product-category">${categoryNames[product.category]} <span>·</span> One Piece</p>
      <h3 class="product-title"><button type="button" class="title-button" data-detail="${product.id}">${escapeHtml(product.name)}</button></h3>
      <p class="product-price">${money.format(product.price)}</p>
      <div class="product-meta"><span>${escapeHtml(product.location)}</span><span>${escapeHtml(product.seller)}</span></div>
    </article>`;
  }).join("");
  $("#result-count").textContent = `${filtered.length} tin đăng${mineOnly.checked ? " của bạn" : ""}${category === "all" ? "" : ` · ${categoryNames[category]}`}`;
  $("#empty-state").hidden = filtered.length > 0;
  $("#empty-title").textContent = mineOnly.checked ? "Chưa có tin phù hợp của bạn" : "Chưa tìm thấy món phù hợp";
  $("#empty-description").textContent = mineOnly.checked ? "Đăng món đồ đầu tiên hoặc thử thay đổi bộ lọc." : "Thử từ khóa khác hoặc xem thêm các danh mục nhé.";
}

function attributeMarkup(product) {
  const labels = { brand:"Hãng sản xuất", scale:"Kích thước / tỉ lệ", included:"Các món đi kèm", type:"Loại món đồ", size:"Kích cỡ", measurements:"Số đo / ghi chú", dimensions:"Kích thước / số lượng" };
  return Object.entries(product.details || {}).filter(([key, value]) => labels[key] && value)
    .map(([key, value]) => `<div><dt>${labels[key]}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
}
function showDetails(id) {
  const product = allProducts().find(item => item.id === id);
  if (!product) return;
  currentProduct = product;
  $("#dialog-content").innerHTML = `<div class="detail-layout">
    <div class="detail-gallery"><div class="detail-art" id="detail-photo">${photoMarkup(product, 0, false)}</div>
      ${product.photos.length > 1 ? `<div class="gallery-thumbs">${product.photos.map((photo, index) => `<button type="button" data-photo="${index}" aria-label="Xem ảnh ${index + 1}" aria-pressed="${index === 0}">${photoMarkup(product, index)}</button>`).join("")}</div>` : ""}
    </div>
    <div class="detail-info"><p class="product-category">${categoryNames[product.category]} · One Piece</p><h2 id="dialog-title">${escapeHtml(product.name)}</h2><p class="product-price">${money.format(product.price)}</p>
      <span class="detail-condition">${escapeHtml(product.condition)}</span><p class="detail-description">${escapeHtml(product.description)}</p>
      <dl class="attributes"><div><dt>Nhân vật</dt><dd>${escapeHtml(product.character)}</dd></div>${attributeMarkup(product)}</dl>
      <div class="seller-box"><span class="seller-avatar" aria-hidden="true">${escapeHtml(product.seller.slice(0, 1).toUpperCase())}</span><div><strong>${escapeHtml(product.seller)}</strong><span>${escapeHtml(product.location)}</span></div></div>
      ${product.contact ? `<a class="button button-primary contact-button" href="tel:${escapeHtml(product.contact.replace(/[^+0-9]/g, ""))}">Liên hệ: ${escapeHtml(product.contact)}</a>` : '<p class="contact-note">Người bán chưa cung cấp số điện thoại liên hệ.</p>'}
      <button type="button" class="button button-outline detail-save" data-save-detail="${product.id}" aria-pressed="${savedIds.has(product.id)}">${savedIds.has(product.id) ? "♥ Đã lưu yêu thích" : "♡ Lưu vào yêu thích"}</button>
      ${product.owned ? `<button type="button" class="delete-listing" data-delete="${product.id}">Xóa tin của tôi</button>` : ""}
    </div></div>`;
  if (!detailDialog.open) detailDialog.showModal();
}
function toggleFavorite(id) {
  savedIds.has(id) ? savedIds.delete(id) : savedIds.add(id);
  saveFavorites();
  renderProducts();
}

// Ảnh được thu nhỏ ngay trên thiết bị; không tải lên dịch vụ bên ngoài.
async function compressPhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Mỗi ảnh tối đa 5 MB. Vui lòng chọn ảnh nhỏ hơn.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    try { await image.decode(); } catch { throw new Error("Không đọc được ảnh. Hãy thử ảnh khác."); }
    if (!image.naturalWidth || image.naturalWidth * image.naturalHeight > 40000000) throw new Error("Kích thước ảnh quá lớn. Hãy chọn ảnh dưới 40 megapixel.");
    const scale = Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Trình duyệt chưa hỗ trợ xử lý ảnh.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let photo = canvas.toDataURL("image/jpeg", 0.74);
    if (photo.length > 400000) photo = canvas.toDataURL("image/jpeg", 0.45);
    if (photo.length > 400000) throw new Error("Ảnh có quá nhiều chi tiết để lưu. Hãy chọn ảnh nhỏ hơn.");
    return photo;
  } finally { URL.revokeObjectURL(objectUrl); }
}
function renderPhotoPreviews() {
  $("#photo-previews").innerHTML = pendingPhotos.map((photo, index) => `<div class="photo-preview"><img src="${photo}" alt="Ảnh sản phẩm ${index + 1}" width="130" height="130"><span>${index === 0 ? "Ảnh bìa" : `Ảnh ${index + 1}`}</span><button type="button" data-remove-photo="${index}" aria-label="Xóa ảnh ${index + 1}">×</button></div>`).join("");
  $("#photo-status").textContent = `${pendingPhotos.length}/${MAX_PHOTOS} ảnh đã chọn`;
}
function setPhotoBusy(busy) {
  readingPhotos = busy;
  photoInput.disabled = busy;
  submitButton.disabled = busy;
  $("#photo-previews").querySelectorAll("button").forEach(button => { button.disabled = busy; });
  if (busy) $("#photo-status").textContent = "Đang xử lý ảnh…";
}
function showFormError(message) {
  $("#form-error").textContent = message;
  $("#form-error").hidden = false;
  $("#form-error").focus();
}
function updateCategoryFields() {
  const value = $("#listing-category").value;
  for (const name of ["figure", "merch", "cosplay"]) {
    $(`#fields-${name}`).hidden = name !== value;
    $(`#fields-${name}`).disabled = name !== value;
  }
}
function openListingForm() {
  $("#form-error").hidden = !storageError;
  if (storageError) $("#form-error").textContent = storageError;
  if (!listingDialog.open) listingDialog.showModal();
}

$("#search-form").addEventListener("submit", event => event.preventDefault());
searchInput.addEventListener("input", renderProducts);
sortInput.addEventListener("change", renderProducts);
savedOnly.addEventListener("change", renderProducts);
mineOnly.addEventListener("change", renderProducts);
document.querySelectorAll("[data-category]").forEach(button => button.addEventListener("click", () => { setCategory(button.dataset.category); renderProducts(); }));
document.querySelectorAll("[data-jump-category]").forEach(button => button.addEventListener("click", () => {
  resetFilters(); setCategory(button.dataset.jumpCategory); renderProducts(); scrollToMarket();
}));
document.querySelectorAll("[data-open-product]").forEach(button => button.addEventListener("click", () => showDetails(Number(button.dataset.openProduct))));
$("#view-saved").addEventListener("click", () => { resetFilters(); savedOnly.checked = true; renderProducts(); scrollToMarket(); });
$("#view-mine").addEventListener("click", () => { resetFilters(); mineOnly.checked = true; renderProducts(); scrollToMarket(); });
$("#reset-filters").addEventListener("click", () => { resetFilters(); renderProducts(); searchInput.focus(); });
grid.addEventListener("click", event => {
  const favorite = event.target.closest("[data-favorite]");
  if (favorite) {
    const id = Number(favorite.dataset.favorite);
    toggleFavorite(id);
    grid.querySelector(`[data-favorite="${id}"]`)?.focus({ preventScroll:true });
    return;
  }
  const detail = event.target.closest("[data-detail]");
  if (detail) showDetails(Number(detail.dataset.detail));
});
$("#close-dialog").addEventListener("click", () => detailDialog.close());
detailDialog.addEventListener("click", event => {
  const photo = event.target.closest("[data-photo]");
  if (photo && currentProduct) {
    $("#detail-photo").innerHTML = photoMarkup(currentProduct, Number(photo.dataset.photo), false);
    detailDialog.querySelectorAll("[data-photo]").forEach(button => button.setAttribute("aria-pressed", String(button === photo)));
  }
  const save = event.target.closest("[data-save-detail]");
  if (save) {
    toggleFavorite(Number(save.dataset.saveDetail));
    const saved = savedIds.has(Number(save.dataset.saveDetail));
    save.textContent = saved ? "♥ Đã lưu yêu thích" : "♡ Lưu vào yêu thích";
    save.setAttribute("aria-pressed", String(saved));
  }
  const remove = event.target.closest("[data-delete]");
  if (remove && window.confirm("Xóa tin này khỏi danh sách của bạn?")) {
    try {
      const id = Number(remove.dataset.delete);
      myListings = repository.remove(id);
      savedIds.delete(id);
      saveFavorites();
      detailDialog.close();
      renderProducts();
      notify("Đã xóa tin của bạn.");
    } catch (error) { notify(error.message); }
  }
});
$("#open-listing").addEventListener("click", openListingForm);
document.querySelectorAll("[data-open-listing]").forEach(button => button.addEventListener("click", openListingForm));
$("#close-listing").addEventListener("click", () => listingDialog.close());
$("#cancel-listing").addEventListener("click", () => listingDialog.close());
$("#listing-category").addEventListener("change", updateCategoryFields);
$("#photo-previews").addEventListener("click", event => {
  const remove = event.target.closest("[data-remove-photo]");
  if (remove && !readingPhotos) { pendingPhotos.splice(Number(remove.dataset.removePhoto), 1); renderPhotoPreviews(); }
});
photoInput.addEventListener("change", async () => {
  const files = [...photoInput.files];
  if (!files.length) return;
  $("#form-error").hidden = true;
  if (pendingPhotos.length + files.length > MAX_PHOTOS) {
    showFormError("Mỗi tin tối đa 3 ảnh. Hãy bỏ bớt ảnh trước khi thêm."); photoInput.value = ""; return;
  }
  setPhotoBusy(true);
  try {
    const photos = [];
    for (const file of files) photos.push(await compressPhoto(file));
    pendingPhotos.push(...photos);
  } catch (error) { showFormError(error.message); }
  finally { photoInput.value = ""; setPhotoBusy(false); renderPhotoPreviews(); }
});
listingForm.addEventListener("submit", event => {
  event.preventDefault();
  if (readingPhotos) return;
  $("#form-error").hidden = true;
  const data = new FormData(listingForm);
  const value = name => String(data.get(name) || "");
  const selected = value("category");
  const details = selected === "cosplay"
    ? { type:value("cosplay-type"), size:value("size"), measurements:value("measurements"), included:value("cosplay-included") }
    : selected === "figure"
      ? { brand:value("brand"), scale:value("scale"), included:value("figure-included") }
      : { type:value("merch-type"), dimensions:value("dimensions") };
  try {
    if (storageError) throw new Error(storageError);
    myListings = repository.add({ name:value("name"), character:value("character"), category:selected, price:value("price"), condition:value("condition"), location:value("location"), seller:value("seller"), contact:value("contact"), description:value("description"), photos:pendingPhotos, details });
    listingForm.reset(); pendingPhotos = []; renderPhotoPreviews(); updateCategoryFields();
    listingDialog.close(); resetFilters(); mineOnly.checked = true; renderProducts(); scrollToMarket();
    notify("Đã đăng tin. Bạn có thể xem trong Tin của tôi.");
  } catch (error) { showFormError(error.message); }
});

// Cập nhật tin khi cùng trang được mở ở một tab khác.
window.addEventListener("storage", () => {
  try { myListings = repository.read(); storageError = ""; renderProducts(); }
  catch (error) { storageError = error.message; }
});
document.addEventListener("error", event => {
  if (event.target instanceof HTMLImageElement) event.target.classList.add("image-unavailable");
}, true);
renderPhotoPreviews();
updateCategoryFields();
renderProducts();
