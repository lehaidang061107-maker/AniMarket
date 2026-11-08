import {api} from './api-client.mjs';
export function setupMarketplace({getAccount,ensureAccount,notify,escapeHtml:e,addDialog,refreshListings,onProfileSaved,openOrders}) {
 function makeDialog(id,title) {
  const d=document.createElement('dialog');d.id=id;d.className='feature-dialog';d.setAttribute('aria-label',title);d.innerHTML=`<button type="button" class="close-dialog" data-close aria-label="Đóng">×</button><h2>${title}</h2><p class="form-error feature-error" role="alert" hidden></p><div class="feature-body"></div>`;document.body.append(d);addDialog(d);d.querySelector('[data-close]').onclick=()=>d.close();return d;
 }
 const profile=makeDialog('profile-dialog','Hồ sơ của bạn'),seller=makeDialog('seller-dialog','Hồ sơ người bán'),report=makeDialog('report-dialog','Báo cáo tin'),admin=makeDialog('admin-dialog','Quản lý báo cáo'),recovery=makeDialog('recovery-dialog','Khôi phục tài khoản');
 const body=d=>d.querySelector('.feature-body');
 function fail(d,err) {const p=d.querySelector('.feature-error');p.textContent=err.message;p.hidden=false;}
 function open(d) {d.querySelector('.feature-error').hidden=true;if(!d.open)d.showModal();}
 let profileBusy=false,reportId,reportBusy=false,adminPage=1,adminBusy=false;
 async function showProfile() {
  if(!ensureAccount())return;open(profile);body(profile).textContent='Đang tải…';
  try {
   const {profile:p}=await api('/api/me/profile');
   body(profile).innerHTML=`<p>${e(p.email)} · ${p.email_verified_at ? 'Đã xác minh email' : 'Chưa xác minh email'}</p><form id="profile-form"><label class="field">Tên hiển thị<input name="name" value="${e(p.display_name)}" minlength="2" maxlength="50" required></label><label class="field">Khu vực<input name="location" value="${e(p.location)}" maxlength="80"></label><label class="field">Giới thiệu<textarea name="bio" maxlength="500">${e(p.bio)}</textarea></label><div class="feature-actions"><button type="submit" class="button button-primary">Lưu hồ sơ</button>${!p.email_verified_at ? '<button type="button" class="button button-outline" id="send-verification">Gửi email xác minh</button>' : ''}</div></form>`;
  }catch(err){fail(profile,err);}
 }
 profile.addEventListener('submit',async event=>{
  event.preventDefault();if(profileBusy)return;profileBusy=true;const b=event.target.querySelector('button[type=submit]');b.disabled=true;
  try {const result=await api('/api/me/profile',{method:'PATCH',body:Object.fromEntries(new FormData(event.target))});onProfileSaved(result.profile);notify('Đã lưu hồ sơ.');profile.close();refreshListings();}catch(err){fail(profile,err);}finally{profileBusy=false;b.disabled=false;}
 });
 profile.addEventListener('click',async event=>{
  if(event.target.id!=='send-verification' || profileBusy)return;profileBusy=true;event.target.disabled=true;
  try {const result=await api('/api/auth/verification-request',{method:'POST',body:{}});notify(result.message);}catch(err){fail(profile,err);}finally{profileBusy=false;event.target.disabled=false;}
 });
 async function showSeller(id) {
  open(seller);body(seller).textContent='Đang tải…';
  try {const [{profile:p},reviews]=await Promise.all([api('/api/sellers/'+id),api('/api/sellers/'+id+'/reviews')]);body(seller).innerHTML=`<h3>${e(p.display_name)}</h3><p>${e(p.location || 'Chưa cập nhật khu vực')}</p><p class="preserve-lines">${e(p.bio || 'Người bán chưa viết giới thiệu.')}</p><p>${p.emailVerified ? 'Đã xác minh email' : 'Chưa xác minh email'} · ${p.listingCount} tin công khai</p><p class="field-help">Xác minh email chỉ xác nhận quyền sử dụng email, không bảo đảm giao dịch.</p><p>Hai bên xác nhận: ${reviews.counts.sold} lần bán · ${reviews.counts.bought} lần mua</p><div class="review-summary">${['seller','buyer'].map(role=>{const score=reviews.summary.find(s=>s.role===role);return `<p>${role==='seller' ? 'Khi bán' : 'Khi mua'}: ${score ? `${score.average}/5 · ${score.count} đánh giá từ ${score.partners} đối tác` : 'Chưa có đánh giá công khai'}</p>`;}).join('')}</div>${reviews.items.map(r=>`<article class="order-card"><strong>${e(r.author)} · ${r.stars}/5</strong><p>${e(r.content)}</p><small>${r.role==='seller' ? 'Trải nghiệm mua hàng' : 'Trải nghiệm bán hàng'}</small></article>`).join('')}<a class="button button-outline" href="/nguoi-ban/${p.id}">Xem các tin của người bán</a>`;}catch(err){fail(seller,err);}
 }
 function showReport(product) {
  if(!ensureAccount())return;reportId=product.id;open(report);body(report).innerHTML=`<p>${e(product.name)}</p><form id="report-form"><label class="field">Lý do báo cáo<textarea name="reason" minlength="10" maxlength="1000" placeholder="Mô tả cụ thể vấn đề để quản trị viên kiểm tra" required></textarea></label><button type="submit" class="button button-primary">Gửi báo cáo</button></form>`;
 }
 report.addEventListener('submit',async event=>{
  event.preventDefault();if(reportBusy)return;reportBusy=true;event.target.querySelector('button').disabled=true;
  try {await api(`/api/listings/${reportId}/reports`,{method:'POST',body:Object.fromEntries(new FormData(event.target))});report.close();notify('Đã gửi báo cáo để quản trị viên xem xét.');}catch(err){fail(report,err);}finally{reportBusy=false;event.target.querySelector('button').disabled=false;}
 });
 async function loadReports() {
  const status=admin.querySelector('#report-status')?.value || 'open';
  const r=await api(`/api/admin/reports?status=${status}&page=${adminPage}`);
  body(admin).innerHTML=`<label class="field">Trạng thái<select id="report-status"><option value="open">Chưa xử lý</option><option value="reviewed">Đã xử lý</option><option value="dismissed">Đã bỏ qua</option><option value="all">Tất cả</option></select></label><p>${r.total} báo cáo · Trang ${r.page}</p>${r.items.map(i=>`<article class="order-card"><h3>${e(i.listing_name)}</h3><p>${e(i.reporter)}: ${e(i.reason)}</p><p>${i.hidden_at ? 'Tin đang bị ẩn' : 'Tin đang công khai'}</p>${i.status==='open' ? `<form data-review="${i.id}"><label class="field">Ghi chú xử lý<textarea name="note" minlength="10" maxlength="500" required></textarea></label><label class="field">Kết quả<select name="decision"><option value="hide">Xác nhận vi phạm và ẩn tin</option><option value="review">Đã xem, giữ nguyên tin</option><option value="dismiss">Bỏ qua báo cáo</option></select></label><button class="button button-primary" type="submit">Lưu xử lý</button></form>` : `<p>Ghi chú: ${e(i.resolution_note)}</p>${i.hidden_at ? `<button type="button" class="button button-outline" data-restore="${i.listing_id}">Khôi phục tin</button>` : ''}`}</article>`).join('') || '<p>Không có báo cáo phù hợp.</p>'}<div class="feature-actions"><button type="button" id="admin-prev" class="button button-outline" ${r.page<=1 ? 'disabled' : ''}>Trang trước</button><button type="button" id="admin-next" class="button button-outline" ${r.page*20>=r.total ? 'disabled' : ''}>Trang sau</button></div>`;
  admin.querySelector('#report-status').value=status;
 }
 async function showAdmin() {if(!ensureAccount())return;open(admin);body(admin).textContent='Đang tải…';adminPage=1;try{await loadReports();}catch(err){fail(admin,err);}}
 admin.addEventListener('change',async event=>{if(event.target.id==='report-status'){adminPage=1;try{await loadReports();}catch(err){fail(admin,err);}}});
 admin.addEventListener('submit',async event=>{
  event.preventDefault();if(adminBusy)return;adminBusy=true;const b=Object.fromEntries(new FormData(event.target));
  try {await api('/api/admin/reports/'+event.target.dataset.review,{method:'PATCH',body:{note:b.note,status:b.decision==='dismiss' ? 'dismissed' : 'reviewed',action:b.decision==='hide' ? 'hide' : 'none'}});await loadReports();refreshListings();notify('Đã xử lý báo cáo.');}catch(err){fail(admin,err);}finally{adminBusy=false;}
 });
 admin.addEventListener('click',async event=>{
  if(adminBusy)return;const restore=event.target.closest('[data-restore]');
  if(!restore && !['admin-prev','admin-next'].includes(event.target.id))return;
  adminBusy=true;
  try {
   if(restore){const reason=prompt('Lý do khôi phục tin (ít nhất 10 ký tự):');if(reason===null)return;await api('/api/admin/listings/'+restore.dataset.restore,{method:'PATCH',body:{action:'restore',reason}});refreshListings();}
   else adminPage+=event.target.id==='admin-next' ? 1 : -1;
   await loadReports();
  }catch(err){fail(admin,err);}finally{adminBusy=false;}
 });
 let recoveryBusy=false,actionToken='';
 function forgotPassword() {open(recovery);body(recovery).innerHTML='<p>Nhập email đã đăng ký. Nếu tài khoản tồn tại, bạn sẽ nhận hướng dẫn đặt lại mật khẩu.</p><form id="forgot-form"><label class="field">Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label><button class="button button-primary" type="submit">Gửi hướng dẫn</button></form>';}
 recovery.addEventListener('submit',async event=>{
  event.preventDefault();if(recoveryBusy)return;recoveryBusy=true;event.target.querySelector('button').disabled=true;
  try {
   const reset=event.target.id==='reset-form';
   const result=await api(reset ? '/api/auth/reset' : '/api/auth/reset-request',{method:'POST',body:{...Object.fromEntries(new FormData(event.target)),...(reset ? {token:actionToken} : {})}});
   body(recovery).textContent=result.message;
   if(reset) {history.replaceState({},'',location.pathname);notify('Đã đặt lại mật khẩu. Vui lòng đăng nhập lại.');location.reload();}
  }catch(err){fail(recovery,err);}finally{recoveryBusy=false;event.target.querySelector('button').disabled=false;}
 });
 async function consumeLink() {
  const match=/^#(verify|reset)=([A-Za-z0-9_-]{43})$/.exec(location.hash);if(!match)return;
  actionToken=match[2];history.replaceState({},'',location.pathname);open(recovery);
  if(match[1]==='reset')body(recovery).innerHTML='<form id="reset-form"><label class="field">Mật khẩu mới<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><button type="submit" class="button button-primary">Lưu mật khẩu mới</button></form>';
  else {body(recovery).textContent='Đang xác minh…';try{const result=await api('/api/auth/verify',{method:'POST',body:{token:actionToken}});body(recovery).textContent=result.message;}catch(err){fail(recovery,err);}}
 }
 return {showProfile,showSeller,showReport,showAdmin,forgotPassword,consumeLink};
}
