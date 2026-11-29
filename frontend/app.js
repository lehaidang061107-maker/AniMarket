import { setupSocial } from "./social-ui.mjs";
import { setupLegacyOrders } from "./commerce-ui.mjs";
import { setupMarketplace } from "./marketplace-ui.mjs";
import { api, uploadPhoto } from "./api-client.mjs";
import { parsePrice, shortPrice } from "../shared/price.mjs";
import { catalog } from "../shared/catalog.mjs";
import { ListingRepository, LISTINGS_KEY, MAX_PHOTOS } from "../shared/listing-store.mjs";
import { filterProducts, priceRangeError } from "../shared/market-filters.mjs";

// Chỉ dùng demo cục bộ khi server xác nhận chưa cấu hình backend.
let backendMode = true;
try { await api('/api/health'); }
catch (error) {
  if (error.code === 'BACKEND_NOT_CONFIGURED') backendMode = false;
}
let account = null, remoteProducts = [], remoteTotal = 0, remotePage = 1;
let metadata = {anime:[],categories:[]};
let remoteTimer, remoteRequest = 0, remoteController;
const uploadedPhotos = new Map();
let accountSyncError = "", connecting = false;
let mutationBusy = false;
const featureDialogs = [];
let legacyOrders, marketplace, social;
const sellerRoute = /^\/nguoi-ban\/([0-9a-f-]{36})$/.exec(location.pathname);
let sellerPageId = sellerRoute?.[1] || null;
let linkedListing = false;
let routeError = "";
const productId = value => backendMode ? value : Number(value);

const categoryNames = { figure:"Figure", merch:"Merchandise", cosplay:"Cosplay" };
const money = new Intl.NumberFormat("vi-VN", { style:"currency", currency:"VND" });
const favoriteKey = "animarket:favorites:v1";
const $ = selector => document.querySelector(selector);
const grid = $("#product-grid");
const searchInput = $("#search");
const sortInput = $("#sort");
const savedOnly = $("#saved-only");
const mineOnly = $("#mine-only");
const minPrice = $("#min-price");
const maxPrice = $("#max-price");
const conditionFilter = $("#filter-condition");
const locationFilter = $("#filter-location");
const animeFilter = $("#filter-anime");
const statusFilter = $("#filter-status");
const detailDialog = $("#product-dialog");
const listingDialog = $("#listing-dialog");
const accountDialog = $("#account-dialog");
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
let favoritesError = "";
let repository;
let toastTimer;
let detailOpener = null;

function readListings() {
  try {
    repository = new ListingRepository(window.localStorage);
    myListings = repository.read();
    storageError = "";
  } catch (error) {
    storageError = error.message;
    // Không tiếp tục hiển thị các tin cũ như thể dữ liệu vẫn đọc được.
    myListings = [];
  }
}
function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoriteKey) || "[]");
    if (!Array.isArray(saved) || !saved.every(id => Number.isSafeInteger(id))) throw new Error();
    savedIds = new Set(saved);
    favoritesError = "";
  } catch {
    favoritesError = "Không đọc được yêu thích đã lưu. Thay đổi yêu thích chỉ dùng trong phiên này cho đến khi dữ liệu được khôi phục.";
  }
}
function renderStorageWarning() {
  $("#storage-warning").hidden = !storageError && !favoritesError;
  $("#storage-message").textContent = [storageError, favoritesError].filter(Boolean).join(" ");
}
if (!backendMode) { readListings(); readFavorites(); }

function allProducts() {
  if (backendMode) return remoteProducts;
  return [...myListings.map(product => ({ ...product, owned:true })), ...catalog];
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[character]));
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
  // Giữ nguyên dữ liệu lỗi để người dùng có thể sao lưu trước khi khôi phục.
  if (favoritesError) { notify(favoritesError); return; }
  try { localStorage.setItem(favoriteKey, JSON.stringify([...savedIds])); }
  catch {
    favoritesError = "Đã cập nhật yêu thích cho phiên này. Trình duyệt chưa lưu được thay đổi. Hãy kiểm tra quyền lưu trữ và dung lượng, rồi bấm Thử đọc lại.";
    renderStorageWarning();
    notify(favoritesError);
  }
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
  for (const input of [minPrice, maxPrice, conditionFilter, locationFilter, statusFilter, animeFilter]) input.value = "";
  setCategory("all");
}
function leaveSellerPage() {
  if(!sellerPageId)return;
  sellerPageId=null;routeError='';$('#seller-page').hidden=true;history.replaceState({},'','/');
}
function scrollToMarket() { $("#market").scrollIntoView({ behavior:"smooth" }); }

// Lọc → sắp xếp → tạo các thẻ sản phẩm. Bộ đếm luôn tính từ dữ liệu hiện có.
function renderProducts(options = {}) {
  if (backendMode) {
    remotePage = options.page || 1;
    clearTimeout(remoteTimer);
    remoteController?.abort();
    remoteRequest++;
    remoteTimer = setTimeout(loadRemoteProducts, 180);
    return;
  }
  paintProducts();
}
function paintProducts() {
  const products = allProducts();
  const selectedAnime = animeFilter.value;
  animeFilter.innerHTML = '<option value="">Tất cả anime</option>' + [...new Set(backendMode ? metadata.anime : products.map(product => product.anime))].sort((a,b) => a.localeCompare(b, "vi")).map(anime => `<option value="${escapeHtml(anime)}">${escapeHtml(anime)}</option>`).join("");
  animeFilter.value = selectedAnime;
  const error = [minPrice, maxPrice].some(input => input.validity.badInput)
    ? "Vui lòng nhập giá lọc hợp lệ." : priceRangeError(minPrice.value, maxPrice.value);
  $("#filter-error").textContent = error;
  $("#filter-error").hidden = !error;
  for (const input of [minPrice, maxPrice]) input.setAttribute("aria-invalid", String(Boolean(error)));
  const filtered = error ? [] : backendMode ? products : filterProducts(products, {
    query:searchInput.value, anime:animeFilter.value, category, savedOnly:savedOnly.checked, mineOnly:mineOnly.checked,
    minPrice:minPrice.value, maxPrice:maxPrice.value, condition:conditionFilter.value,
    location:locationFilter.value, status:statusFilter.value, sort:sortInput.value,
  }, savedIds);
  document.querySelectorAll("[data-category]").forEach(button => {
    const value = button.dataset.category;
    button.querySelector("span").textContent = backendMode
      ? (value === "all" ? metadata.categories.reduce((n,row)=>n+row.count,0) : metadata.categories.find(row=>row.category===value)?.count || 0)
      : value === "all" ? products.length : products.filter(product => product.category === value).length;
  });
  grid.innerHTML = filtered.map(product => {
    const saved = savedIds.has(product.id);
    return `<article class="product-card">
      <div class="product-visual">
        <button class="art-button" type="button" data-detail="${product.id}" aria-label="Xem chi tiết ${escapeHtml(product.name)}">${photoMarkup(product)}</button>
        <button type="button" class="favorite-button" data-favorite="${product.id}" aria-label="${saved ? "Bỏ lưu" : "Lưu"} ${escapeHtml(product.name)}" aria-pressed="${saved}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/></svg></button>
        <span class="condition">${product.hidden ? 'Đã bị ẩn' : product.status === 'reserved' ? 'Đang giữ chỗ' : product.status === "sold" ? "Đã bán" : escapeHtml(product.condition)}</span>${product.owned ? '<span class="own-badge">Tin của bạn</span>' : ""}
      </div>
      <p class="product-category">${categoryNames[product.category]} <span>·</span> ${escapeHtml(product.anime)}</p>
      <h3 class="product-title"><button type="button" class="title-button" data-detail="${product.id}">${escapeHtml(product.name)}</button></h3>
      <p class="product-price">${money.format(product.price)}</p>
      <div class="product-meta"><span>${escapeHtml(product.location)}</span><span>${escapeHtml(product.seller)}</span></div>
    </article>`;
  }).join("");
  $("#result-count").textContent = `${backendMode ? remoteTotal : filtered.length} tin đăng${mineOnly.checked ? " của bạn" : ""}${category === "all" ? "" : ` · ${categoryNames[category]}`}`;
  $("#empty-state").hidden = filtered.length > 0;
  $("#empty-title").textContent = error ? "Khoảng giá chưa hợp lệ" : mineOnly.checked ? "Chưa có tin phù hợp của bạn" : "Chưa tìm thấy món phù hợp";
  $("#empty-description").textContent = error ? "Chỉnh lại khoảng giá hoặc bấm Xóa bộ lọc để tiếp tục." : mineOnly.checked ? "Đăng món đồ đầu tiên hoặc thử thay đổi bộ lọc." : "Thử từ khóa khác hoặc xem thêm các danh mục nhé.";
}

function attributeMarkup(product) {
  const labels = { brand:"Hãng sản xuất", scale:"Kích thước / tỉ lệ", included:"Các món đi kèm", type:"Loại món đồ", size:"Kích cỡ", measurements:"Số đo / ghi chú", dimensions:"Kích thước / số lượng" };
  return Object.entries(product.details || {}).filter(([key, value]) => labels[key] && value)
    .map(([key, value]) => `<div><dt>${labels[key]}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
}
function showDetails(id, photoIndex = 0) {
  const product = allProducts().find(item => item.id === id) || (backendMode && currentProduct?.id===id ? currentProduct : null);
  if (!product) return;
  currentProduct = product;
  social?.recordView(product);
  photoIndex = Math.min(photoIndex, product.photos.length - 1);
  $("#dialog-content").innerHTML = `<div class="detail-layout">
    <div class="detail-gallery"><button type="button" class="detail-art" id="detail-photo" data-zoom="${photoIndex}" aria-label="Phóng to ảnh sản phẩm">${photoMarkup(product, photoIndex, false)}<span class="zoom-hint">⤢ Nhấn để phóng to</span></button>
      ${product.photos.length > 1 ? `<div class="gallery-thumbs">${product.photos.map((photo, index) => `<button type="button" data-photo="${index}" aria-label="Xem ảnh ${index + 1}" aria-pressed="${index === photoIndex}">${photoMarkup(product, index)}</button>`).join("")}</div>` : ""}
    </div>
    <div class="detail-info"><p class="product-category">${categoryNames[product.category]} · ${escapeHtml(product.anime)}</p><h2 id="dialog-title">${escapeHtml(product.name)}</h2><p class="product-price">${money.format(product.price)}</p>
      <span class="detail-condition">${product.hidden ? 'Đã bị ẩn' : product.status === 'reserved' ? 'Đang giữ chỗ' : product.status === "sold" ? "Đã bán" : escapeHtml(product.condition)}</span><p class="detail-description">${escapeHtml(product.description)}</p>
      <dl class="attributes"><div><dt>Nhân vật</dt><dd>${escapeHtml(product.character)}</dd></div>${attributeMarkup(product)}</dl>
      <div class="seller-box"><span class="seller-avatar" aria-hidden="true">${escapeHtml(product.seller.slice(0, 1).toUpperCase())}</span><div><strong>${escapeHtml(product.seller)}</strong><span>${escapeHtml(product.location)}</span></div></div>
      ${backendMode && !product.owned && !product.isDemo && !product.hidden ? '<button type="button" class="button button-primary contact-button" data-chat>Nhắn người bán</button>' : ''}
      ${product.status === 'sold' ? '<p class="contact-note">Món đồ này đã bán.</p>' : product.contact ? (backendMode ? `<button type="button" class="button button-outline" data-phone>Xem số điện thoại</button><a class="button button-outline contact-button" id="phone-contact" hidden href="tel:${escapeHtml(product.contact.replace(/[^+0-9]/g,''))}">Gọi ${escapeHtml(product.contact)}</a>` : `<a class="button button-primary contact-button" href="tel:${escapeHtml(product.contact.replace(/[^+0-9]/g,''))}">Liên hệ: ${escapeHtml(product.contact)}</a>`) : '<p class="contact-note">Người bán chọn liên hệ qua chat.</p>'}
      ${backendMode ? `<p class="field-help">Có sẵn: ${product.stock} · ${product.authenticity==='authentic' ? 'Người bán khai báo chính hãng' : product.authenticity==='unofficial' ? 'Không chính hãng' : 'Chưa xác định nguồn gốc'} · ${product.hasBox ? 'Còn hộp' : 'Không có hộp'}</p>${product.defects ? `<p class="detail-description">Lỗi / thiếu sót: ${escapeHtml(product.defects)}</p>` : ''}<div class="feature-actions"><button type="button" class="button button-outline" data-seller="${product.sellerId}">Hồ sơ người bán</button><button type="button" class="button button-outline" data-share="${product.id}">Sao chép link tin</button>${!product.owned ? '<button type="button" class="text-link" data-report>Báo cáo tin</button>' : ''}</div>${product.isDemo ? '<p class="field-help">Tin mẫu minh họa, không có người bán thật để giao dịch.</p>' : ''}${product.hidden ? '<p class="form-error">Tin đã bị quản trị viên ẩn, không hiển thị cho người khác.</p>' : ''}` : ''}
      <button type="button" class="button button-outline detail-save" data-save-detail="${product.id}" aria-pressed="${savedIds.has(product.id)}">${savedIds.has(product.id) ? "♥ Đã lưu yêu thích" : "♡ Lưu vào yêu thích"}</button>
      ${product.owned && !product.hidden ? `<button type="button" class="button button-outline" data-edit="${product.id}">Sửa tin</button>${product.held && !product.stock ? '<button type="button" class="button button-outline" data-open-trades>Giao dịch đang giữ hàng</button>' : `<button type="button" class="button button-outline" data-status="${product.id}">${product.status === "sold" ? "Mở bán lại" : "Đánh dấu đã bán"}</button>`}<button type="button" class="delete-listing" data-delete="${product.id}">Xóa tin của tôi</button>` : ""}
    </div></div>`;
  if (!detailDialog.open) {
    detailOpener = document.activeElement;
    detailDialog.showModal();
  }
}
detailDialog.addEventListener("close", () => {
  if (linkedListing) {history.replaceState({},'',sellerPageId ? `/nguoi-ban/${sellerPageId}` : '/');linkedListing=false;}
  queueMicrotask(() => {
    if (listingDialog.open || detailDialog.open) return;
    const fallback = currentProduct && grid.querySelector(`[data-detail="${currentProduct.id}"]`);
    (detailOpener?.isConnected ? detailOpener : fallback || $("#clear-filters")).focus({ preventScroll:true });
  });
});
async function toggleFavorite(id) {
  if (backendMode) {
    if (!ensureAccount()) return;
    if (mutationBusy) return;
    mutationBusy = true;
    try {
      await api(`/api/listings/${id}/favorite`, {method:savedIds.has(id) ? 'DELETE' : 'PUT'});
      savedIds.has(id) ? savedIds.delete(id) : savedIds.add(id);
      if (savedOnly.checked) renderProducts({page:remotePage}); else paintProducts();
    } catch(error) { handleApiError(error); }
    finally { mutationBusy = false; }
    return;
  }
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
  $('#close-listing').disabled = busy;
  $('#cancel-listing').disabled = busy;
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
let editingId = null;
function openListingForm() {
  if (readingPhotos || (backendMode && !ensureAccount())) return;
  editingId = null;
  listingForm.reset();
  $('#server-listing-fields').hidden=!backendMode;$('#server-listing-fields').disabled=!backendMode;
  uploadedPhotos.clear();
  if (backendMode) {
    listingForm.elements.namedItem('seller').value = account.display_name;
    listingForm.elements.namedItem('seller').readOnly = true;
  }
  updatePricePreview(); pendingPhotos = []; renderPhotoPreviews(); updateCategoryFields();
  $("#listing-title").textContent = "Đăng bán trên AniMarket";
  submitButton.textContent = "Đăng tin ngay ↗";
  $("#form-error").hidden = !storageError;
  if (storageError) $("#form-error").textContent = storageError;
  if (!listingDialog.open) listingDialog.showModal();
}

$("#search-form").addEventListener("submit", event => event.preventDefault());
searchInput.addEventListener("input", renderProducts);
sortInput.addEventListener("change", renderProducts);
savedOnly.addEventListener("change", () => { if(savedOnly.checked)leaveSellerPage();renderProducts(); });
mineOnly.addEventListener("change", () => { if(mineOnly.checked)leaveSellerPage();renderProducts(); });
for (const input of [minPrice, maxPrice, locationFilter]) input.addEventListener("input", renderProducts);
for (const input of [conditionFilter, statusFilter, animeFilter]) input.addEventListener("change", renderProducts);
$("#clear-filters").addEventListener("click", () => { resetFilters(); renderProducts(); searchInput.focus(); });
document.querySelectorAll("[data-category]").forEach(button => button.addEventListener("click", () => { setCategory(button.dataset.category); renderProducts(); }));
document.querySelectorAll("[data-jump-category]").forEach(button => button.addEventListener("click", () => {
  resetFilters(); setCategory(button.dataset.jumpCategory); renderProducts(); scrollToMarket();
}));
document.querySelectorAll("[data-open-product]").forEach(button => button.addEventListener("click", () => {
  const id = Number(button.dataset.openProduct);
  if (!backendMode) { showDetails(id); return; }
  resetFilters();
  searchInput.value = catalog.find(item=>item.id===id)?.character || '';
  renderProducts(); scrollToMarket();
}));
$("#view-saved").addEventListener("click", () => { leaveSellerPage();resetFilters(); savedOnly.checked = true; renderProducts(); scrollToMarket(); });
$("#view-mine").addEventListener("click", () => { leaveSellerPage();resetFilters(); mineOnly.checked = true; renderProducts(); scrollToMarket(); });
$("#reset-filters").addEventListener("click", () => { resetFilters(); renderProducts(); searchInput.focus(); });
grid.addEventListener("click", async event => {
  const favorite = event.target.closest("[data-favorite]");
  if (favorite) {
    const id = productId(favorite.dataset.favorite);
    await toggleFavorite(id);
    (grid.querySelector(`[data-favorite="${id}"]`) || grid.querySelector("[data-favorite]") || $("#clear-filters")).focus({ preventScroll:true });
    return;
  }
  const detail = event.target.closest("[data-detail]");
  if (detail) showDetails(productId(detail.dataset.detail));
});
$("#close-dialog").addEventListener("click", () => detailDialog.close());
detailDialog.addEventListener("click", async event => {
  if (backendMode && currentProduct) {
    const seller=event.target.closest('[data-seller]');
    if(seller) marketplace.showSeller(seller.dataset.seller);
    if(event.target.closest('[data-report]')) marketplace.showReport(currentProduct);
    if(event.target.closest('[data-chat]')) social.contact(currentProduct);
    if(event.target.closest('[data-phone]')) {$('#phone-contact').hidden=false;event.target.closest('[data-phone]').hidden=true;}
    if(event.target.closest('[data-open-trades]')) social.openInbox({selling:true,listingId:currentProduct.id});
    if(event.target.closest('[data-share]')) {
      const url=new URL(`/tin/${currentProduct.id}`,location.origin).href;
      try {await navigator.clipboard.writeText(url);notify('Đã sao chép link tin.');}
      catch {window.prompt('Sao chép link tin:',url);}
    }
  }
  const zoom = event.target.closest("[data-zoom]");
  if (zoom && currentProduct) openZoom(currentProduct, Number(zoom.dataset.zoom));
  const edit = event.target.closest("[data-edit]");
  if (edit && currentProduct) {
    const product = currentProduct;
    detailDialog.close();
    openListingForm(); editingId = product.id;
    for (const name of ["name", "anime", "character", "category", "price", "condition", "location", "seller", "contact", "description"]) listingForm.elements.namedItem(name).value = product[name] ?? "";
    $("#listing-price").value = shortPrice(product.price);
    updatePricePreview();
    const fields = product.category === "figure" ? { brand:"brand", scale:"scale", "figure-included":"included" } : product.category === "merch" ? { "merch-type":"type", dimensions:"dimensions" } : { "cosplay-type":"type", size:"size", measurements:"measurements", "cosplay-included":"included" };
    for (const [name, key] of Object.entries(fields)) listingForm.elements.namedItem(name).value = product.details[key] || "";
    if (backendMode) for (const image of product.images) uploadedPhotos.set(image.url,image.id);
    if(backendMode) {
      for(const name of ['stock','status','authenticity','defects']) listingForm.elements.namedItem(name).value=name==='stock' ? (product.inventoryStock ?? product.stock) : name==='status' ? (product.actualStatus ?? product.status) : product[name];
      listingForm.elements.namedItem('publicPhone').value=String(product.publicPhone!==false);
      listingForm.elements.namedItem('hasBox').value=String(product.hasBox);
      if(product.reservedUntil) {
        const d=new Date(product.reservedUntil);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
        listingForm.elements.namedItem('reservedUntil').value=d.toISOString().slice(0,16);
      }
    }
    pendingPhotos = [...product.photos]; renderPhotoPreviews(); updateCategoryFields();
    $("#listing-title").textContent = "Sửa tin đăng"; submitButton.textContent = "Lưu thay đổi";
    $("#listing-name").focus();
  }
  const status = event.target.closest("[data-status]");
  if (status && currentProduct) {
    if(backendMode && currentProduct.status!=='sold'){social.markSold(currentProduct);return;}
    if (backendMode && mutationBusy) return;
    mutationBusy = true;
    status.disabled = true;
    try {
      const id = currentProduct.id;
      if (backendMode) {
        const sold = currentProduct.status !== 'sold';
        const {listing} = await api(`/api/listings/${id}`,{method:'PATCH',body:{status:sold ? 'sold' : 'active',stock:sold ? 0 : 1,reservedUntil:null}});
        replaceRemoteListing(listing);
      } else myListings = repository.setStatus(id, currentProduct.status === "sold" ? "active" : "sold");
      if (!backendMode) renderProducts(); else paintProducts();
      showDetails(id);
      if (backendMode) renderProducts({page:remotePage});
      detailDialog.querySelector("[data-status]").focus({ preventScroll:true });
      notify("Đã cập nhật trạng thái tin.");
    } catch (error) { handleApiError(error); }
    finally { mutationBusy = false; status.disabled = false; }
  }
  const photo = event.target.closest("[data-photo]");
  if (photo && currentProduct) {
    $("#detail-photo").innerHTML = photoMarkup(currentProduct, Number(photo.dataset.photo), false) + '<span class="zoom-hint">⤢ Nhấn để phóng to</span>';
    $("#detail-photo").dataset.zoom = photo.dataset.photo;
    detailDialog.querySelectorAll("[data-photo]").forEach(button => button.setAttribute("aria-pressed", String(button === photo)));
  }
  const save = event.target.closest("[data-save-detail]");
  if (save) {
    await toggleFavorite(productId(save.dataset.saveDetail));
    const saved = savedIds.has(productId(save.dataset.saveDetail));
    save.textContent = saved ? "♥ Đã lưu yêu thích" : "♡ Lưu vào yêu thích";
    save.setAttribute("aria-pressed", String(saved));
  }
  const remove = event.target.closest("[data-delete]");
  if (remove && window.confirm("Xóa tin này khỏi danh sách của bạn?")) {
    if (backendMode && mutationBusy) return;
    mutationBusy = true;
    remove.disabled = true;
    try {
      const id = productId(remove.dataset.delete);
      if (backendMode) {
        await api(`/api/listings/${id}`,{method:'DELETE'});
        await refreshMetadata().catch(()=>{});
      } else myListings = repository.remove(id);
      savedIds.delete(id);
      if (!backendMode) saveFavorites();
      detailDialog.close();
      renderProducts();
      notify("Đã xóa tin của bạn.");
    } catch (error) { handleApiError(error); }
    finally { mutationBusy = false; remove.disabled = false; }
  }
});
$("#open-listing").addEventListener("click", openListingForm);
document.querySelectorAll("[data-open-listing]").forEach(button => button.addEventListener("click", openListingForm));
$("#close-listing").addEventListener("click", () => listingDialog.close());
$("#cancel-listing").addEventListener("click", () => listingDialog.close());
$("#listing-category").addEventListener("change", updateCategoryFields);
$("#photo-previews").addEventListener("click", event => {
  const remove = event.target.closest("[data-remove-photo]");
  if (remove && !readingPhotos) {
    const index = Number(remove.dataset.removePhoto);
    pendingPhotos.splice(index, 1); renderPhotoPreviews();
    ($(`#photo-previews [data-remove-photo="${Math.min(index, pendingPhotos.length - 1)}"]`) || photoInput).focus();
  }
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
listingForm.addEventListener("submit", async event => {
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
    const draft = { name:value("name"), anime:value("anime"), character:value("character"), category:selected, price:value("price"), condition:value("condition"), location:value("location"), seller:value("seller"), contact:value("contact"), description:value("description"), photos:pendingPhotos, details };
    if (backendMode) {
      if (!ensureAccount()) return;
      if (!pendingPhotos.length) throw new Error('Vui lòng thêm ít nhất một ảnh sản phẩm.');
      setPhotoBusy(true);
      const photos = [];
      for (const photo of pendingPhotos) {
        if (!uploadedPhotos.has(photo)) {
          const image = await uploadPhoto(photo);
          uploadedPhotos.set(photo,image.id);
        }
        photos.push(uploadedPhotos.get(photo));
      }
      const {seller,...body} = draft;
      body.price = parsePrice(body.price); body.photos = photos;
      body.stock=Number(value('stock'));body.status=value('status');body.authenticity=value('authenticity');body.hasBox=value('hasBox')==='true';body.publicPhone=value('publicPhone')==='true';body.defects=value('defects');
      body.reservedUntil=body.status==='reserved' && value('reservedUntil') ? new Date(value('reservedUntil')).toISOString() : null;
      await api(editingId ? `/api/listings/${editingId}` : '/api/listings',{method:editingId ? 'PATCH' : 'POST',body});
      await refreshMetadata().catch(()=>{});
    } else myListings = repository[editingId === null ? "add" : "update"](...(editingId === null ? [] : [editingId]), draft);
    uploadedPhotos.clear();
    listingForm.reset(); updatePricePreview(); pendingPhotos = []; renderPhotoPreviews(); updateCategoryFields();
    listingDialog.close(); leaveSellerPage();resetFilters(); mineOnly.checked = true; renderProducts(); scrollToMarket();
    notify(editingId === null ? "Đã đăng tin. Bạn có thể xem trong Tin của tôi." : "Đã lưu thay đổi tin đăng.");
  } catch (error) {
    if (error.status === 401) handleApiError(error);
    showFormError(error.message);
  } finally { setPhotoBusy(false); }
});

function refreshStoredData({ listings = true, favorites = true } = {}) {
  if (listings) readListings();
  if (favorites) readFavorites();
  renderStorageWarning();
  renderProducts();
  if (listings && imageDialog.open && zoomProduct) {
    const product = allProducts().find(item => item.id === zoomProduct.id);
    if (product) {
      zoomProduct = product;
      zoomIndex = Math.min(zoomIndex, product.photos.length - 1);
      renderZoom();
    } else {
      imageDialog.close();
      zoomProduct = null;
    }
  }
  if (!detailDialog.open || !currentProduct) return;
  if (!allProducts().some(product => product.id === currentProduct.id)) {
    detailDialog.close();
    currentProduct = null;
    notify(storageError ? "Không thể đọc tin đang xem. Hãy kiểm tra thông báo tại danh sách tin." : "Tin đang xem đã được xóa ở tab khác.");
  } else if (listings) {
    const focused = document.activeElement;
    const selector = ["data-edit", "data-status", "data-delete", "data-save-detail", "data-photo"]
      .find(attribute => focused?.hasAttribute(attribute));
    const value = selector ? focused.getAttribute(selector) : null;
    const photoIndex = Number(detailDialog.querySelector('[data-photo][aria-pressed="true"]')?.dataset.photo || 0);
    showDetails(currentProduct.id, photoIndex);
    if (selector) detailDialog.querySelector(`[${selector}="${value}"]`)?.focus({ preventScroll:true });
  } else {
    const button = detailDialog.querySelector("[data-save-detail]");
    const saved = savedIds.has(currentProduct.id);
    button.textContent = saved ? "♥ Đã lưu yêu thích" : "♡ Lưu vào yêu thích";
    button.setAttribute("aria-pressed", String(saved));
  }
}
// Chỉ phản ứng với dữ liệu của AniMarket trên cùng vùng localStorage.
window.addEventListener("storage", event => {
  if (backendMode || event.storageArea !== window.localStorage) return;
  if (event.key !== null && ![LISTINGS_KEY, favoriteKey].includes(event.key)) return;
  refreshStoredData({ listings:event.key === null || event.key === LISTINGS_KEY, favorites:event.key === null || event.key === favoriteKey });
});
$("#retry-storage").addEventListener("click", () => {
  refreshStoredData();
  if (!storageError && !favoritesError) notify("Đã đọc lại dữ liệu đã lưu.");
});
$("#backup-storage").addEventListener("click", () => {
  try {
    const backup = { version:1, exportedAt:new Date().toISOString(), listings:localStorage.getItem(LISTINGS_KEY), favorites:localStorage.getItem(favoriteKey) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type:"application/json" }));
    const link = document.createElement("a");
    link.href = url; link.download = "animarket-backup.json";
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Đã xuất bản sao dữ liệu gốc. Hãy giữ file trước khi sửa hoặc đặt lại bộ nhớ.");
  } catch { notify("Không thể sao lưu vì trình duyệt đang chặn đọc dữ liệu. Hãy bật quyền lưu trữ rồi thử lại."); }
});
document.addEventListener("error", event => {
  if (event.target instanceof HTMLImageElement) event.target.classList.add("image-unavailable");
}, true);
renderPhotoPreviews();
updateCategoryFields();
if (!backendMode) renderProducts();
renderStorageWarning();

function updatePricePreview() {
  const input = $("#listing-price");
  const price = parsePrice(input.value);
  const valid = Number.isSafeInteger(price) && price >= 1000 && price <= 100000000;
  input.setCustomValidity(input.value && !valid ? "Nhập giá từ 1.000đ đến 100.000.000đ, ví dụ 350k hoặc 3,5tr." : "");
  $("#price-preview").textContent = !input.value ? "Nhập 3tr = 3.000.000đ · 350k = 350.000đ" : valid ? `Giá bán: ${money.format(price)}` : "Nhập giá từ 1.000đ đến 100.000.000đ (ví dụ: 350k, 3tr, 3,5tr).";
}
$("#listing-price").addEventListener("input", updatePricePreview);
const imageDialog = $("#image-dialog");
const zoomImage = $("#zoom-image");
const zoomViewport = $("#zoom-viewport");
let zoomProduct, zoomIndex = 0, zoomScale = 1, panX = 0, panY = 0;
let drag = null, dragged = false;
function paintZoom() {
  const maxX = Math.max(0, (zoomImage.clientWidth * zoomScale - zoomViewport.clientWidth) / 2);
  const maxY = Math.max(0, (zoomImage.clientHeight * zoomScale - zoomViewport.clientHeight) / 2);
  panX = Math.max(-maxX, Math.min(maxX, panX));
  panY = Math.max(-maxY, Math.min(maxY, panY));
  zoomImage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomScale})`;
  zoomImage.classList.toggle("is-zoomed", zoomScale > 1);
}
function setZoom(scale) {
  zoomScale = Math.max(1, Math.min(4, scale));
  if (zoomScale === 1) panX = panY = 0;
  paintZoom();
  $("#zoom-level").textContent = `${Math.round(zoomScale * 100)}%`;
  $("#zoom-out").disabled = zoomScale === 1;
  $("#zoom-in").disabled = zoomScale === 4;
  $("#zoom-help").textContent = zoomScale > 1 ? "Kéo ảnh để xem chi tiết · Bấm ảnh để thu nhỏ" : "Bấm ảnh để phóng to · Esc hoặc bấm nền để đóng";
}
function fitZoomImage() {
  if (!zoomImage.naturalWidth) return;
  const fit = Math.min((zoomViewport.clientWidth - 32) / zoomImage.naturalWidth, (zoomViewport.clientHeight - 24) / zoomImage.naturalHeight, 1);
  zoomImage.style.width = `${Math.max(1, zoomImage.naturalWidth * fit)}px`;
  zoomImage.style.height = `${Math.max(1, zoomImage.naturalHeight * fit)}px`;
  paintZoom();
}
function renderZoom() {
  zoomImage.src = zoomProduct.photos[zoomIndex];
  zoomImage.alt = `${zoomProduct.name} — ảnh ${zoomIndex + 1}`;
  $("#zoom-caption").textContent = zoomProduct.name;
  $("#zoom-count").textContent = `${zoomIndex + 1} / ${zoomProduct.photos.length}`;
  for (const id of ["#zoom-prev", "#zoom-next"]) $(id).hidden = zoomProduct.photos.length < 2;
  setZoom(1);
  if (zoomImage.complete) fitZoomImage();
}
zoomImage.addEventListener("load", fitZoomImage);
window.addEventListener("resize", () => { if (imageDialog.open) fitZoomImage(); });
function openZoom(product, index = 0) {
  zoomProduct = product; zoomIndex = index;
  if (!imageDialog.open) imageDialog.showModal();
  renderZoom();
  $("#close-image").focus({preventScroll:true});
}
$("#zoom-in").addEventListener("click", () => setZoom(zoomScale + .5));
$("#zoom-out").addEventListener("click", () => setZoom(zoomScale - .5));
$("#zoom-reset").addEventListener("click", () => setZoom(1));
$("#zoom-prev").addEventListener("click", () => { zoomIndex = (zoomIndex - 1 + zoomProduct.photos.length) % zoomProduct.photos.length; renderZoom(); });
$("#zoom-next").addEventListener("click", () => { zoomIndex = (zoomIndex + 1) % zoomProduct.photos.length; renderZoom(); });
$("#close-image").addEventListener("click", () => imageDialog.close());
zoomImage.addEventListener("dragstart", event => event.preventDefault());
zoomImage.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  dragged = false;
  if (zoomScale === 1) return;
  drag = {x:event.clientX, y:event.clientY, panX, panY};
  zoomImage.setPointerCapture(event.pointerId);
  zoomImage.classList.add("is-dragging");
});
zoomImage.addEventListener("pointermove", event => {
  if (!drag) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) dragged = true;
  panX = drag.panX + dx; panY = drag.panY + dy;
  paintZoom();
});
function endZoomDrag() { drag = null; zoomImage.classList.remove("is-dragging"); }
zoomImage.addEventListener("pointerup", endZoomDrag);
zoomImage.addEventListener("pointercancel", () => { dragged = true; endZoomDrag(); });
zoomImage.addEventListener("click", () => { if (!dragged) setZoom(zoomScale > 1 ? 1 : 2); dragged = false; });
imageDialog.addEventListener("keydown", event => {
  if (["+", "=", "-", "ArrowLeft", "ArrowRight"].includes(event.key)) event.preventDefault();
  if (["+", "="].includes(event.key)) setZoom(zoomScale + .5);
  if (event.key === "-") setZoom(zoomScale - .5);
  if (event.key === "ArrowLeft") $("#zoom-prev").click();
  if (event.key === "ArrowRight") $("#zoom-next").click();
});
// Đóng một lớp mỗi lần, kể cả khi zoom đang nằm trên hộp chi tiết.
document.addEventListener("keydown", event => {
  const top = [...featureDialogs.map(item=>item.dialog).reverse(), accountDialog, imageDialog, listingDialog, detailDialog].find(dialog => dialog.open);
  if (!top) return;
  if (event.key === "Tab") {
    const controls = [...top.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
      .filter(element => !element.matches(':disabled') && element.tabIndex >= 0 && element.getClientRects().length > 0);
    if (controls.length) {
      event.preventDefault();
      const index = controls.indexOf(document.activeElement);
      const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
      controls[next].focus();
    }
    return;
  }
  if (event.key !== "Escape") return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (canCloseDialog(top)) top.close();
}, true);
function canCloseDialog(dialog) { return (dialog !== listingDialog || !readingPhotos) && (featureDialogs.find(item=>item.dialog===dialog)?.canClose?.() ?? true); }
for (const dialog of [accountDialog, imageDialog, detailDialog, listingDialog]) {
  dialog.addEventListener("cancel", event => { event.preventDefault(); if (canCloseDialog(dialog)) dialog.close(); });
  let startedOnBackground = false;
  const isBackground = event => {
    if (dialog === imageDialog) return event.target === dialog || event.target === zoomViewport;
    const rect = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom);
  };
  dialog.addEventListener("pointerdown", event => { startedOnBackground = isBackground(event); });
  dialog.addEventListener("click", event => {
    if (startedOnBackground && isBackground(event) && canCloseDialog(dialog)) dialog.close();
    startedOnBackground = false;
  });
}
imageDialog.addEventListener("close", () => {
  endZoomDrag();
  if (detailDialog.open) $("#detail-photo")?.focus({preventScroll:true});
});

// Mặc định theo hệ điều hành; chỉ lưu khi người dùng chọn chế độ.
const themeMedia = window.matchMedia("(prefers-color-scheme: dark)");
let themeMode = document.documentElement.dataset.themeMode || "system";
function applyTheme() {
  const theme = themeMode === "system" ? (themeMedia.matches ? "dark" : "light") : themeMode;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.themeMode = themeMode;
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#111a1e" : "#faf9f5";
  document.querySelectorAll("button[data-theme-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.themeMode === themeMode)));
}
document.querySelectorAll("button[data-theme-mode]").forEach(button => button.addEventListener("click", () => {
  themeMode = button.dataset.themeMode;
  try { localStorage.setItem("animarket:theme", themeMode); } catch { notify("Đã đổi giao diện cho phiên này. Trình duyệt chưa lưu được lựa chọn."); }
  applyTheme();
  $("#theme-picker").open = false;
  $("#theme-picker summary").focus({preventScroll:true});
}));
themeMedia.addEventListener("change", () => { if (themeMode === "system") applyTheme(); });
window.addEventListener("storage", event => {
  if (event.key !== "animarket:theme" && event.key !== null) return;
  themeMode = ["light", "dark", "system"].includes(event.newValue) ? event.newValue : "system";
  applyTheme();
});
document.addEventListener("click", event => { if (!event.target.closest("#theme-picker")) $("#theme-picker").open = false; });
$("#theme-picker").addEventListener("keydown", event => {
  if (event.key === "Escape") { $("#theme-picker").open = false; $("#theme-picker summary").focus(); }
});
applyTheme();


async function handleApiError(error) {
  if (backendMode && error.status === 401) {
    account = null; savedIds.clear(); uploadedPhotos.clear(); accountSyncError=''; social?.reset();updateAccount();
    try { await api('/api/auth/logout',{method:'POST'}); } catch {}
    detailDialog.close(); listingDialog.close();
    openAccount();
    renderProducts();
  }
  notify(error.message || 'Không kết nối được máy chủ. Vui lòng thử lại.');
}
function ensureAccount() {
  if (account) return true;
  openAccount();
  return false;
}
function replaceRemoteListing(listing) {
  remoteProducts = remoteProducts.map(item=>item.id===listing.id ? {...listing,owned:listing.sellerId===account?.id} : item);
}
async function refreshMetadata() { metadata = await api('/api/catalog'); }
async function loadRemoteProducts() {
  const version = ++remoteRequest;
  remoteController = new AbortController();
  showApiError();
  grid.removeAttribute('aria-busy');
  const error = priceRangeError(minPrice.value,maxPrice.value);
  if (error) { remoteProducts=[];remoteTotal=0;paintProducts();$('#pagination').hidden=true;return; }
  if ((savedOnly.checked || mineOnly.checked) && !account) {
    remoteProducts=[];remoteTotal=0;paintProducts();$('#empty-description').textContent='Đăng nhập để xem tin của bạn và các món đã lưu.';$('#pagination').hidden=true;return;
  }
  const params = new URLSearchParams({page:String(remotePage),limit:'20',sort:sortInput.value});
  for (const [key,value] of Object.entries({q:searchInput.value,category:category==='all' ? '' : category,anime:animeFilter.value,condition:conditionFilter.value,location:locationFilter.value,status:statusFilter.value,minPrice:minPrice.value ? parsePrice(minPrice.value) : '',maxPrice:maxPrice.value ? parsePrice(maxPrice.value) : '',mine:mineOnly.checked ? 'true' : '',saved:savedOnly.checked ? 'true' : ''})) {
    if (value !== '') params.set(key,String(value));
  }
  grid.setAttribute('aria-busy','true');
  $('#result-count').textContent='Đang tải tin đăng…';
  try {
    const result = await api((sellerPageId ? `/api/sellers/${sellerPageId}/listings?` : '/api/listings?')+params,{signal:remoteController.signal});
    if (version !== remoteRequest) return;
    if (!result.items.length && result.total && remotePage>1) {renderProducts({page:remotePage-1});return;}
    remoteProducts=result.items.map(item=>({...item,owned:item.sellerId===account?.id}));remoteTotal=result.total;
    paintProducts();
    $('#pagination').hidden=result.total<=result.limit;
    $('#previous-page').disabled=remotePage<=1;
    $('#next-page').disabled=remotePage*result.limit>=result.total;
    $('#page-number').textContent=`${remotePage} / ${Math.max(1,Math.ceil(result.total/result.limit))}`;
  } catch(error) {
    if (version !== remoteRequest || error.name==='AbortError') return;
    remoteProducts=[];remoteTotal=0;paintProducts();$('#pagination').hidden=true;
    showApiError(error.message || 'Không kết nối được máy chủ.');
    $('#empty-state').hidden=true;
    if (error.status===401) handleApiError(error);
  } finally { if (version===remoteRequest) grid.removeAttribute('aria-busy'); }
}
$('#retry-api').addEventListener('click',()=>connectBackend({page:remotePage}));
$('#previous-page').addEventListener('click',()=>renderProducts({page:remotePage-1}));
$('#next-page').addEventListener('click',()=>renderProducts({page:remotePage+1}));
let registering=false;
function updateAccount() {
  $('#account-button').hidden=!backendMode;
  $('#open-admin').hidden=account?.role!=='admin';
  $('#account-button').textContent=account ? account.display_name : 'Đăng nhập';
  $('#account-guest').hidden=!!account;
  $('#account-member').hidden=!account;
  $('#account-display-name').textContent=account?.display_name || '';
  $('#open-chat-admin').hidden=account?.role!=='admin';
  social?.refreshUnread();
  // Giữ tên truy cập cho dialog khi chuyển giữa khách và thành viên.
  if (account) {accountDialog.removeAttribute('aria-labelledby');accountDialog.setAttribute('aria-label','Tài khoản của bạn');}
  else {accountDialog.setAttribute('aria-labelledby','account-title');accountDialog.removeAttribute('aria-label');}
}
function openAccount() {
  updateAccount();$('#account-error').hidden=true;
  if (!accountDialog.open) accountDialog.showModal();
}
$('#account-button').addEventListener('click',openAccount);
$('#close-account').addEventListener('click',()=>accountDialog.close());
$('#account-switch').addEventListener('click',()=>{
  registering=!registering;
  $('#account-title').textContent=registering ? 'Tạo tài khoản' : 'Đăng nhập';
  $('#account-name-field').hidden=!registering;$('#account-name').disabled=!registering;$('#account-name').required=registering;
  $('#account-password').autocomplete=registering ? 'new-password' : 'current-password';
  $('#account-submit').textContent=registering ? 'Tạo tài khoản' : 'Đăng nhập';
  $('#account-switch').textContent=registering ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký';
  $('#account-error').hidden=true;
});
$('#account-form').addEventListener('submit',async event=>{
  event.preventDefault();
  $('#account-submit').disabled=true;$('#account-switch').disabled=true;$('#account-error').hidden=true;
  try {
    const body=Object.fromEntries(new FormData(event.currentTarget));
    const result=await api(registering ? '/api/auth/register' : '/api/auth/login',{method:'POST',body});
    account=result.user;savedIds.clear();uploadedPhotos.clear();event.target.reset();updateAccount();accountDialog.close();
    await refreshFavorites();
    renderProducts();notify(registering ? 'Đã tạo tài khoản. Bạn có thể đăng bán ngay.' : 'Đã đăng nhập.');
  } catch(error) {openAccount();$('#account-error').textContent=error.message;$('#account-error').hidden=false;}
  finally {$('#account-submit').disabled=false;$('#account-switch').disabled=false;}
});
$('#logout').addEventListener('click',async()=>{
  $('#logout').disabled=true;
  try {
    await api('/api/auth/logout',{method:'POST'});
    account=null;savedIds.clear();uploadedPhotos.clear();accountSyncError='';social?.reset();showApiError();updateAccount();detailDialog.close();listingDialog.close();accountDialog.close();renderProducts();notify('Đã đăng xuất.');
  } catch(error) {handleApiError(error);}
  finally {$('#logout').disabled=false;}
});
function showApiError(message='') {
  const messages=[routeError,accountSyncError,message].filter(Boolean);
  $('#api-error span').textContent=messages.join(' ');
  $('#api-error').hidden=!messages.length;
}
async function refreshFavorites() {
  savedIds.clear();accountSyncError='';
  if (account) {
    try {savedIds=new Set((await api('/api/me/favorites')).ids);}
    catch(error) {
      if (error.status===401) throw error;
      accountSyncError='Đã đăng nhập nhưng chưa tải được yêu thích. Bấm Thử lại để đồng bộ.';
    }
  }
  showApiError();
}
async function connectBackend({page=1}={}) {
  if (connecting) return;
  connecting=true;$('#retry-api').disabled=true;
  $('#connection-status').textContent='Đang kết nối với AniMarket…';
  try {
    const previousAccountId=account?.id;
    try {account=(await api('/api/me')).user;}
    catch(error) {
      if(error.status!==401) throw error;
      account=null;await api('/api/auth/logout',{method:'POST'});
    }
    if (previousAccountId!==account?.id) uploadedPhotos.clear();
    await refreshFavorites();
    await refreshMetadata();
    $('#connection-status').textContent='Tin đăng được lưu trên AniMarket và chia sẻ giữa các thiết bị.';
    updateAccount();renderProducts({page});
  } catch(error) {
    $('#connection-status').textContent='Chưa kết nối được backend AniMarket.';
    updateAccount();showApiError(error.message);$('#empty-state').hidden=true;
  } finally {connecting=false;$('#retry-api').disabled=false;}
}
function addFeatureDialog(dialog,canClose=()=>true) {
  featureDialogs.push({dialog,canClose});
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(canClose())dialog.close();});
  let startedOnBackground=false;
  const isBackground=event=>{
    const rect=dialog.getBoundingClientRect();
    return event.target===dialog && (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom);
  };
  dialog.addEventListener('pointerdown',event=>{startedOnBackground=isBackground(event);});
  dialog.addEventListener('click',event=>{
    if(startedOnBackground && isBackground(event) && canClose())dialog.close();
    startedOnBackground=false;
  });
}
async function refreshSocialListings() {
  await refreshMetadata();renderProducts({page:remotePage});
  if(detailDialog.open && currentProduct) {
    try {const {listing}=await api('/api/listings/'+currentProduct.id);currentProduct={...listing,owned:listing.sellerId===account?.id};replaceRemoteListing(currentProduct);showDetails(listing.id);}
    catch(error){if(error.status===404)detailDialog.close();else throw error;}
  }
}
async function openProductById(id) {
  if(!backendMode){showDetails(id);return;}
  try {const {listing}=await api('/api/listings/'+id);currentProduct={...listing,owned:listing.sellerId===account?.id};replaceRemoteListing(currentProduct);showDetails(id);}
  catch(error){notify(error.message);}
}
social=setupSocial({backendMode,getAccount:()=>account,ensureAccount,notify,escapeHtml,addDialog:addFeatureDialog,refreshListings:refreshSocialListings,openProduct:openProductById,getProducts:allProducts,onAuthError:handleApiError});
if (backendMode) {
  legacyOrders=setupLegacyOrders({getAccount:()=>account,ensureAccount,escapeHtml,addDialog:addFeatureDialog,refreshListings:refreshSocialListings});
  marketplace=setupMarketplace({getAccount:()=>account,ensureAccount,notify,escapeHtml,addDialog:addFeatureDialog,refreshListings:()=>{refreshMetadata().then(()=>renderProducts({page:remotePage})).catch(handleApiError);},onProfileSaved:profile=>{account={...account,...profile};updateAccount();},openOrders:()=>legacyOrders.open()});
  $('#open-profile').onclick=()=>{accountDialog.close();marketplace.showProfile();};
  $('#open-orders').onclick=()=>{accountDialog.close();legacyOrders.open();};
  $('#open-trades').onclick=()=>{accountDialog.close();social.openHistory();};
  $('#open-chat-admin').onclick=()=>{accountDialog.close();social.openChatReports();};
  $('#open-admin').onclick=()=>{accountDialog.close();marketplace.showAdmin();};
  $('#forgot-password').onclick=()=>{accountDialog.close();marketplace.forgotPassword();};
}
if (backendMode) {
  $('.storage-note').textContent='Tin và ảnh được lưu trên AniMarket. Số điện thoại sẽ hiển thị khi tin còn bán.';
  await connectBackend();
} else {
  $('#connection-status').textContent='Chế độ demo: tin chỉ lưu trong trình duyệt này.';
}

async function openRoute() {
  if(!backendMode)return;
  const listing=/^\/tin\/([0-9a-f-]{36})$/.exec(location.pathname);
  if(listing) {
    try {
      const {listing:product}=await api('/api/listings/'+listing[1]);
      currentProduct={...product,owned:product.sellerId===account?.id};replaceRemoteListing(currentProduct);showDetails(product.id);linkedListing=true;
    }catch(error){routeError=error.message;showApiError();}
  }
  if(sellerPageId) {
    try {const {profile}=await api('/api/sellers/'+sellerPageId);$('#seller-page').hidden=false;$('#seller-page').innerHTML=`<h2>${escapeHtml(profile.display_name)}</h2><p>${escapeHtml(profile.bio || 'Các tin công khai của người bán')}</p><p>${escapeHtml(profile.location)}</p><a class="text-link" href="/">← Tất cả tin</a>`;scrollToMarket();}
    catch(error){routeError=error.message;showApiError();}
  }
  await marketplace.consumeLink();
}
await openRoute();
window.addEventListener('hashchange',()=>marketplace?.consumeLink());
