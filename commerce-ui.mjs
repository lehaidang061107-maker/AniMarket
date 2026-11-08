// Chỉ giữ lịch sử và xử lý các đơn được tạo trước khi chuyển sang chat.
import {api} from './api-client.mjs';
export function setupLegacyOrders({getAccount,ensureAccount,escapeHtml:e,addDialog,refreshListings}) {
 const d=document.createElement('dialog');d.id='legacy-orders-dialog';d.className='feature-dialog';d.setAttribute('aria-label','Đơn cũ');
 d.innerHTML='<button class="close-dialog" type="button" aria-label="Đóng">×</button><h2>Đơn cũ</h2><p class="field-help">Lưu giữ dữ liệu trước khi chuyển sang chat. Các đơn này không tự tính là giao dịch được hai bên xác nhận.</p><div class="legacy-body"></div>';
 document.body.append(d);addDialog(d);d.querySelector('button').onclick=()=>d.close();
 const labels={pending:'Chờ xác nhận',confirmed:'Đã xác nhận',shipped:'Đang giao',completed:'Hoàn thành theo luồng cũ',cancelled:'Đã hủy'};
 async function open() {
  if(!ensureAccount())return;if(!d.open)d.showModal();const body=d.querySelector('.legacy-body');body.textContent='Đang tải…';
  try{const {items}=await api('/api/orders');body.innerHTML=items.length ? items.map(o=>{const buying=o.buyer_id===getAccount()?.id;const steps=[];if(!buying && o.status==='pending')steps.push(['confirmed','Xác nhận đơn cũ']);if(!buying && o.status==='confirmed')steps.push(['shipped','Đã giao đơn cũ']);if(buying && o.status==='shipped')steps.push(['completed','Đã nhận đơn cũ']);if(['pending','confirmed'].includes(o.status))steps.push(['cancelled','Hủy đơn cũ']);return `<article class="order-card"><strong>${e(o.id.slice(0,8))} · ${labels[o.status]}</strong><ul>${o.items.map(i=>`<li>${e(i.name)} × ${i.quantity}</li>`).join('')}</ul><p>${e(o.recipient)} · ${e(o.phone)}<br>${e(o.address)}</p>${steps.map(([status,label])=>`<button class="button button-outline" data-order="${o.id}" data-next="${status}">${label}</button>`).join('')}</article>`;}).join('') : '<p>Không có đơn cũ.</p>';}catch(err){body.textContent=err.message;}
 }
 let busy=false;d.addEventListener('click',async event=>{const button=event.target.closest('[data-order]');if(!button || busy || !confirm(button.dataset.next==='cancelled' ? 'Hủy đơn cũ và hoàn lại tồn kho?' : 'Xác nhận cập nhật đơn theo luồng cũ?'))return;busy=true;button.disabled=true;try{await api('/api/orders/'+button.dataset.order,{method:'PATCH',body:{status:button.dataset.next}});await open();refreshListings();}catch(err){d.querySelector('.legacy-body').textContent=err.message;}finally{busy=false;}});
 return {open};
}
