import {api,uploadPhoto} from './api-client.mjs';
const recentKey='animarket:recent:v1';
const labels={proposed:'Chờ người mua đồng ý',accepted:'Đã thống nhất',problem:'Có vấn đề — chờ xử lý',completed:'Hai bên xác nhận hoàn thành',declined:'Đã từ chối',cancelled:'Đã hủy',expired:'Đề nghị hết hạn'};
const money=n=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(n);
export function setupSocial({backendMode,getAccount,ensureAccount,notify,escapeHtml:e,addDialog,refreshListings,openProduct,getProducts,onAuthError}) {
 function dialog(id,title) {
  const d=document.createElement('dialog');d.id=id;d.className='feature-dialog';d.setAttribute('aria-label',title);
  d.innerHTML=`<button class="close-dialog" type="button" data-close aria-label="Đóng">×</button><h2>${title}</h2><p class="form-error social-error" role="alert" hidden></p><div class="social-body"></div>`;
  document.body.append(d);return d;
 }
 const chat=dialog('chat-dialog','Tin nhắn'),history=dialog('trade-history-dialog','Lịch sử giao dịch'),action=dialog('social-action-dialog','Giao dịch'),viewed=dialog('recent-dialog','Tin đã xem'),moderation=dialog('chat-reports-dialog','Báo cáo trò chuyện');
 let busy=false,actionBusy=false,active=null,convo=null,messages=[],cursor=null,moreMessages=false,lastRead=null,lastSignature='',inboxPage=1,inboxFilter='all',listingFilter=null,offerTarget=null;
 let inboxLoading=false,threadLoading=null,historyLoading=false,reportPage=1,nextPoll=0;
 const avatar=name=>`<span class="chat-avatar" aria-hidden="true">${e(Array.from(name || '?')[0].toUpperCase())}</span>`;
 const emptyThread=()=>'<div class="chat-empty"><span aria-hidden="true">✉</span><h3>Cuộc trò chuyện của bạn</h3><p>Chọn một cuộc trò chuyện để hỏi về món đồ, trao đổi giá và hẹn giao nhận.</p></div>';
 const body=d=>d.querySelector('.social-body');
 const fail=(d,error)=>{if(error.status===401){onAuthError?.(error);return;}const p=d.querySelector('.social-error');p.textContent=error.message || String(error);p.hidden=false;};
 const clear=d=>{d.querySelector('.social-error').hidden=true;};
 function open(d) {clear(d);if(!d.open)d.showModal();}
 for(const d of [chat,history,action,viewed,moderation]) {
  addDialog(d,()=>d!==action || !actionBusy);
  d.querySelector('[data-close]').onclick=()=>{if(d!==action || !actionBusy)d.close();};
 }
 document.querySelector('.header-actions').insertAdjacentHTML('beforeend',`${backendMode ? '<button type="button" class="button button-outline" id="open-inbox">Tin nhắn <span id="unread-count"></span></button>' : ''}<button type="button" class="button button-outline" id="open-recent">Đã xem</button>`);
 body(chat).innerHTML=`<div class="chat-layout"><aside class="chat-sidebar"><div class="chat-sidebar-heading"><strong>Hộp thư</strong><span>Trao đổi về những món bạn yêu thích</span></div><label class="field">Lọc tin nhắn<select id="inbox-filter"><option value="all">Tất cả</option><option value="buying">Tôi mua</option><option value="selling">Tôi bán</option><option value="unread">Chưa đọc</option></select></label><button class="text-link" type="button" id="inbox-all" hidden>Xem tất cả tin</button><div id="conversation-list"></div><div class="feature-actions"><button type="button" id="inbox-prev" aria-label="Trang trò chuyện trước">←</button><span id="inbox-page"></span><button type="button" id="inbox-next" aria-label="Trang trò chuyện sau">→</button></div></aside><section class="chat-thread" aria-label="Nội dung trò chuyện">${emptyThread()}</section></div>`;
 function header() {
  const other=convo.buyer_id===getAccount()?.id ? convo.seller : convo.buyer;
  return `<button type="button" class="text-link chat-back" id="chat-back">← Danh sách</button><div class="chat-context">${avatar(other)}<div><strong>${e(other)}</strong><span>${convo.buyer_id===getAccount()?.id ? 'Người bán' : 'Người mua'}</span></div></div><div class="chat-listing"><span class="field-help">Đang trao đổi về</span><strong>${e(convo.listing_name)}</strong></div><div class="chat-tools"><button type="button" id="chat-block" class="text-link">${convo.blockedByMe ? 'Bỏ chặn' : 'Chặn người dùng'}</button><button type="button" id="chat-report" class="text-link">Báo cáo</button>${convo.seller_id===getAccount()?.id && convo.listing_id ? '<button type="button" id="make-offer" class="button button-outline">Đề nghị giao dịch</button>' : ''}</div><p id="chat-blocked" class="form-error" ${convo.blocked ? '' : 'hidden'}>Không thể gửi tin hoặc đề nghị vì cuộc trò chuyện đang bị chặn.</p><button type="button" id="older-messages" class="text-link" hidden>Xem tin nhắn cũ hơn</button><div id="chat-messages" class="chat-messages" role="log" aria-label="Tin nhắn trong cuộc trò chuyện" aria-live="polite"></div><details class="chat-trade-panel" hidden><summary>Giao dịch <span id="chat-trade-status"></span></summary><div id="chat-deals"></div></details><form id="message-form"><label class="chat-compose-input"><span class="sr-only">Tin nhắn</span><textarea name="content" maxlength="2000" rows="1" placeholder="Nhập tin nhắn…"></textarea></label><div class="chat-quick"><button type="button" data-quick="Món này còn không bạn?">Còn hàng không?</button><button type="button" data-quick="Bạn gửi thêm ảnh thật và mô tả lỗi giúp mình nhé.">Xin thêm ảnh</button><button type="button" data-quick="Giá này có thương lượng được không bạn?">Thương lượng</button></div><details class="chat-attachments"><summary aria-label="Đính kèm ảnh" title="Đính kèm tối đa 3 ảnh">＋</summary><label class="field">Mỗi ảnh tối đa 5 MB<input type="file" id="message-photos" accept="image/jpeg,image/png,image/webp" multiple></label></details><button type="submit" class="button button-primary" id="send-message" aria-label="Gửi tin nhắn" title="Gửi tin nhắn">➤</button></form>`;
 }
 function deal(t) {
  const buyer=t.buyer_id===getAccount()?.id;let buttons=[];
  if(t.status==='proposed')buttons=buyer ? [['accept','Đồng ý'],['decline','Từ chối']] : [['cancel','Rút đề nghị']];
  if(['accepted','problem'].includes(t.status)) {
   if(!buyer && !t.handover_at)buttons.push(['handed-over','Đã giao hàng']);
   if(!buyer && !t.seller_confirmed)buttons.push(['paid','Đã giao và nhận đủ tiền']);
   if(buyer && !t.buyer_confirmed)buttons.push(['received','Đã nhận hàng']);
   if(!t.handover_at && !t.buyer_confirmed && !t.seller_confirmed)buttons.push(['cancel','Hủy giao dịch']);
   buttons.push(['problem','Báo vấn đề']);
  }
  if(t.status==='completed' && !t.reviewed)buttons.push(['review','Đánh giá đối tác']);
  return `<article class="deal-card" data-deal-card="${t.id}"><strong>${e(t.name)} × ${t.quantity}</strong><p>${money(t.price)} / món · ${e(labels[t.status])}</p><p class="preserve-lines">${e(t.delivery)}${t.note ? '<br>'+e(t.note) : ''}</p>${t.status==='proposed' ? `<p class="field-help">Hết hạn: ${e(new Date(t.expires_at).toLocaleString('vi-VN'))}. Chưa giữ hàng cho đến khi người mua đồng ý.</p>` : ''}${['accepted','problem'].includes(t.status) ? `<p class="field-help">Người mua nhận hàng: ${t.buyer_confirmed ? 'Đã xác nhận' : 'Chưa xác nhận'} · Người bán giao và nhận tiền: ${t.seller_confirmed ? 'Đã xác nhận' : 'Chưa xác nhận'}</p>` : ''}${t.problem ? `<p class="form-error">${e(t.problem)}</p>` : ''}<div class="feature-actions">${buttons.map(([a,label])=>`<button type="button" class="button button-outline" data-trade="${t.id}" data-action="${a}">${label}</button>`).join('')}</div>${t.status==='completed' && t.reviewed ? '<p class="field-help">Đã gửi đánh giá; công khai khi cả hai bên đánh giá hoặc sau 3 ngày.</p>' : ''}</article>`;
 }
 async function loadInbox() {
  if(!getAccount() || inboxLoading)return;const accountId=getAccount().id;inboxLoading=true;
  try {
   const r=await api(`/api/conversations?filter=${inboxFilter}&page=${inboxPage}${listingFilter ? '&listing='+listingFilter : ''}`);
   if(getAccount()?.id!==accountId)return;
   document.querySelector('#unread-count').textContent=r.unread ? `(${r.unread})` : '';
   if(chat.open) {
    chat.querySelector('#conversation-list').innerHTML=r.items.map(c=>`<button type="button" class="conversation-row ${c.id===active ? 'selected' : ''} ${c.unread ? 'has-unread' : ''}" aria-pressed="${c.id===active}" data-conversation="${c.id}">${avatar(c.buyer_id===getAccount().id ? c.seller : c.buyer)}<span class="conversation-copy"><span class="conversation-heading"><strong>${e(c.buyer_id===getAccount().id ? c.seller : c.buyer)}</strong><time>${e(new Date(c.updated_at).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'}))}</time></span><span class="conversation-listing">${e(c.listing_name)}</span><small>${e(c.preview || 'Gửi lời chào đầu tiên')}</small></span>${c.unread ? `<span class="unread-pill" aria-label="${c.unread} tin chưa đọc">${c.unread}</span>` : ''}</button>`).join('') || '<div class="chat-empty"><h3>Chưa có cuộc trò chuyện</h3><p>Mở một tin bán và chọn “Nhắn người bán”, hoặc đổi bộ lọc hộp thư.</p></div>';
    chat.querySelector('#inbox-prev').disabled=inboxPage<=1;chat.querySelector('#inbox-next').disabled=!r.hasMore;chat.querySelector('#inbox-page').textContent='Trang '+inboxPage;
   }
  }catch(err){if(chat.open || err.status===401)fail(chat,err);}finally{inboxLoading=false;}
 }
 function drawMessages(older=false) {
  const box=chat.querySelector('#chat-messages');const atBottom=box.scrollHeight-box.scrollTop-box.clientHeight<80;const previousHeight=box.scrollHeight,previousTop=box.scrollTop;
  const signature=messages.map(m=>m.id).join(',');
  if(signature!==lastSignature){let day='';box.innerHTML=messages.map(m=>{const date=new Date(m.created_at).toLocaleDateString('vi-VN');const separator=date!==day ? `<div class="chat-day">${e(date)}</div>` : '';day=date;return separator+`<article class="chat-message ${m.kind==='system' ? 'system' : m.sender_id===getAccount()?.id ? 'mine' : ''}"><p>${e(m.content)}</p>${m.images.map(i=>`<a href="${e(i.url)}" target="_blank" rel="noopener"><img src="${e(i.url)}" alt="Ảnh bổ sung trong trò chuyện" loading="lazy"></a>`).join('')}<small>${e(new Date(m.created_at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}))}</small></article>`;}).join('') || '<div class="chat-empty"><h3>Gửi lời chào đầu tiên</h3><p>Hỏi thêm về tình trạng món đồ hoặc hẹn thời gian xem hàng.</p></div>';if(older)box.scrollTop=previousTop+box.scrollHeight-previousHeight;else if(atBottom || !lastSignature)box.scrollTop=box.scrollHeight;lastSignature=signature;}
  chat.querySelector('#older-messages').hidden=!moreMessages;
 }
 async function loadThread(older=false) {
  const id=active;if(!id || threadLoading===id || !chat.open)return;threadLoading=id;
  try {
   const r=await api(`/api/conversations/${id}${older && cursor ? '?before='+cursor : ''}`);if(active!==id)return;
   convo=r.conversation;
   if(!chat.querySelector('#message-form'))chat.querySelector('.chat-thread').innerHTML=header();
   const merged=new Map(messages.map(m=>[m.id,m]));for(const m of r.messages)merged.set(m.id,m);messages=[...merged.values()].sort((a,b)=>BigInt(a.id)<BigInt(b.id) ? -1 : 1);
   if(!cursor || older){cursor=messages[0]?.id;moreMessages=r.hasMore;}
   const messageBox=chat.querySelector('#chat-messages');const followLatest=!older && (!lastSignature || messageBox.scrollHeight-messageBox.scrollTop-messageBox.clientHeight<80);
   drawMessages(older);chat.querySelector('#chat-blocked').hidden=!convo.blocked;chat.querySelector('#chat-block').textContent=convo.blockedByMe ? 'Bỏ chặn' : 'Chặn người dùng';chat.querySelector('#send-message').disabled=convo.blocked || busy;
   const trades=await api(`/api/conversations/${id}/trades`);if(active!==id)return;chat.querySelector('#chat-deals').innerHTML=trades.items.slice(0,3).map(deal).join('')+(trades.items.length>3 ? '<button type="button" class="text-link" id="thread-history">Xem thêm trong lịch sử giao dịch</button>' : '');
   chat.querySelector('.chat-trade-panel').hidden=!trades.items.length;chat.querySelector('#chat-trade-status').textContent=trades.items.length ? labels[trades.items[0].status]+' · Xem chi tiết' : '';
   if(followLatest){messageBox.scrollTop=messageBox.scrollHeight;for(const img of messageBox.querySelectorAll('img'))if(!img.complete)img.addEventListener('load',()=>{if(messageBox.scrollHeight-messageBox.scrollTop-messageBox.clientHeight<img.height+80)messageBox.scrollTop=messageBox.scrollHeight;},{once:true});}
   const latest=messages.at(-1)?.id;
   if(latest && latest!==lastRead){await api(`/api/conversations/${id}/read`,{method:'POST',body:{messageId:latest}});lastRead=latest;await loadInbox();}
  }catch(err){if(active===id)fail(chat,err);}finally{if(threadLoading===id)threadLoading=null;}
 }
 async function openThread(id) {
  if(!ensureAccount())return;open(chat);active=id;convo=null;messages=[];cursor=null;lastRead=null;lastSignature='';moreMessages=false;
  chat.querySelector('.chat-thread').innerHTML='<p>Đang tải…</p>';chat.classList.add('thread-open');await loadThread();await loadInbox();
  if(offerTarget && convo?.listing_id===offerTarget){offerTarget=null;offerForm();}
 }
 async function openInbox(options={}) {
  if(!ensureAccount())return;inboxPage=1;inboxFilter=options.selling ? 'selling' : 'all';listingFilter=options.listingId || null;offerTarget=listingFilter;
  if(listingFilter){active=null;convo=null;chat.classList.remove('thread-open');chat.querySelector('.chat-thread').innerHTML='<p>Chọn người mua đã trò chuyện về tin này để gửi đề nghị.</p>';}
  chat.querySelector('#inbox-filter').value=inboxFilter;chat.querySelector('#inbox-all').hidden=!listingFilter;open(chat);await loadInbox();
 }
 function actionForm(title,html,handler) {
  open(action);action.querySelector('h2').textContent=title;body(action).innerHTML=html;
  const form=body(action).querySelector('form');
  if(form)form.onsubmit=async event=>{event.preventDefault();if(actionBusy)return;actionBusy=true;clear(action);const button=form.querySelector('button[type=submit]');button.disabled=true;try{await handler(Object.fromEntries(new FormData(form)));action.close();await loadThread();if(history.open)await loadHistory();await refreshListings();}catch(err){fail(action,err);}finally{actionBusy=false;button.disabled=false;}};
 }
 function offerForm() {
  if(!convo || convo.seller_id!==getAccount()?.id)return;
  let clientId=crypto.randomUUID(),offerSignature=null;actionForm('Đề nghị giao dịch',`<p>Người mua: ${e(convo.buyer)} · ${e(convo.listing_name)}</p><form id="offer-form"><label class="field">Giá chốt mỗi món (VNĐ)<input name="price" type="number" min="1000" max="100000000" required></label><label class="field">Số lượng<input name="quantity" type="number" min="1" max="20" value="1" required></label><label class="field">Cách giao nhận<textarea name="delivery" minlength="2" maxlength="300" required placeholder="Gặp trực tiếp hoặc giao hàng theo thỏa thuận"></textarea></label><label class="field">Ghi chú<textarea name="note" maxlength="500"></textarea></label><p class="field-help">Đề nghị có hạn 24 giờ. Sửa giá / số lượng sẽ thay đề nghị chưa được chấp nhận; không đổi giao dịch đã thống nhất.</p><button type="submit" class="button button-primary">Gửi đề nghị</button></form>`,async b=>{const signature=JSON.stringify(b);if(offerSignature!==null && signature!==offerSignature)clientId=crypto.randomUUID();offerSignature=signature;await api(`/api/conversations/${active}/trades`,{method:'POST',body:{...b,clientId,price:Number(b.price),quantity:Number(b.quantity)}});notify('Đã gửi đề nghị, chờ người mua đồng ý.');});
 }
 async function tradeAction(id,a) {
  if(a==='review') {actionForm('Đánh giá đối tác','<form id="trade-review-form"><label class="field">Số sao<select name="stars"><option value="5">5 sao</option><option value="4">4 sao</option><option value="3">3 sao</option><option value="2">2 sao</option><option value="1">1 sao</option></select></label><label class="field">Trải nghiệm thực tế<textarea name="content" minlength="10" maxlength="1000" required></textarea></label><p class="field-help">Đánh giá không sửa sau khi gửi. Công khai khi cả hai bên đánh giá hoặc sau 3 ngày.</p><button class="button button-primary" type="submit">Gửi đánh giá</button></form>',async b=>{await api(`/api/trades/${id}/reviews`,{method:'POST',body:{...b,stars:Number(b.stars)}});notify('Đã lưu đánh giá.');});return;}
  if(a==='problem') {actionForm('Báo vấn đề','<form id="trade-problem-form"><label class="field">Mô tả vấn đề<textarea name="reason" minlength="10" maxlength="1000" required></textarea></label><p class="field-help">Không tự hoàn kho hoặc xác nhận hoàn tiền. Quản trị viên có thể xem cuộc trò chuyện để hỗ trợ xem xét.</p><button type="submit" class="button button-primary">Gửi phản ánh</button></form>',b=>api(`/api/trades/${id}`,{method:'PATCH',body:{action:a,...b}}));return;}
  const prompts={accept:'Đồng ý giá và số lượng trong đề nghị? Hệ thống sẽ giữ hàng cho giao dịch này.',decline:'Từ chối đề nghị?',cancel:'Hủy giao dịch trước khi giao hàng và bỏ giữ hàng?',received:'Bạn xác nhận đã nhận hàng?',paid:'Bạn xác nhận đã giao hàng và nhận đủ tiền?', 'handed-over':'Bạn xác nhận đã giao hàng? Sau bước này không thể hủy trực tiếp.'};
  if(busy || !confirm(prompts[a] || 'Xác nhận?'))return;busy=true;
  try{await api(`/api/trades/${id}`,{method:'PATCH',body:{action:a}});await loadThread();if(history.open)await loadHistory();await refreshListings();notify('Đã cập nhật giao dịch.');}catch(err){fail(history.open ? history : chat,err);}finally{busy=false;const send=chat.querySelector('#send-message');if(send)send.disabled=!!convo?.blocked;}
 }
 chat.addEventListener('click',async event=>{
  if(!event.target.closest('.chat-attachments')){const attachments=chat.querySelector('.chat-attachments');if(attachments)attachments.open=false;}
  const row=event.target.closest('[data-conversation]'),quick=event.target.closest('[data-quick]'),trade=event.target.closest('[data-trade]');
  if(row){await openThread(row.dataset.conversation);return;}if(quick){const input=chat.querySelector('#message-form textarea');input.value=quick.dataset.quick;input.focus();return;}if(trade){await tradeAction(trade.dataset.trade,trade.dataset.action);return;}
  const id=event.target.id;
  if(id==='chat-back'){chat.classList.remove('thread-open');return;}
  if(id==='inbox-all'){listingFilter=null;offerTarget=null;inboxPage=1;chat.querySelector('#inbox-all').hidden=true;await loadInbox();}
  if(id==='inbox-prev' || id==='inbox-next'){inboxPage+=id==='inbox-next' ? 1 : -1;await loadInbox();}
  if(id==='older-messages')await loadThread(true);
  if(id==='make-offer')offerForm();
  if(id==='thread-history')openHistory();
  if(id==='chat-report')actionForm('Báo cáo trò chuyện','<form id="chat-report-form"><label class="field">Lý do<textarea name="reason" minlength="10" maxlength="1000" required></textarea></label><p class="field-help">Quản trị viên có thể xem nội dung cuộc trò chuyện này để xử lý báo cáo.</p><button type="submit" class="button button-primary">Gửi báo cáo</button></form>',async b=>{const r=await api(`/api/conversations/${active}/reports`,{method:'POST',body:b});notify(r.message);});
  if(id==='chat-block' && convo && confirm(convo.blockedByMe ? 'Bỏ chặn người dùng này?' : 'Chặn gửi tin và đề nghị mới giữa hai bên? Giao dịch đang có vẫn được xử lý.')) {
   const other=convo.buyer_id===getAccount().id ? convo.seller_id : convo.buyer_id;
   try{await api('/api/blocks/'+other,{method:convo.blockedByMe ? 'DELETE' : 'PUT'});await loadThread();}catch(err){fail(chat,err);}
  }
 });
 chat.querySelector('#inbox-filter').onchange=async event=>{inboxFilter=event.target.value;inboxPage=1;await loadInbox();};
 let pendingSend=null;
 chat.addEventListener('keydown',event=>{if(event.target.matches('#message-form textarea') && event.key==='Enter' && !event.shiftKey && !event.isComposing){event.preventDefault();event.target.form.requestSubmit();}});
 chat.addEventListener('submit',async event=>{
  if(event.target.id!=='message-form')return;event.preventDefault();if(busy || !active)return;busy=true;clear(chat);const conversationId=active,form=event.target,button=form.querySelector('[type=submit]');button.disabled=true;
  try {
   const files=[...form.querySelector('input[type=file]').files],content=form.elements.content.value;
   if(files.length>3 || files.some(f=>f.size>5*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(f.type)))throw new Error('Chọn tối đa 3 ảnh JPG/PNG/WebP, mỗi ảnh tối đa 5 MB.');
   const signature=conversationId+'|'+content+'|'+files.map(f=>f.name+f.size+f.lastModified).join(',');
   if(!pendingSend || pendingSend.signature!==signature)pendingSend={signature,clientId:crypto.randomUUID(),content,photos:[]};
   for(let i=pendingSend.photos.length;i<files.length;i++) {
    const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Không đọc được ảnh.'));r.readAsDataURL(files[i]);});
    pendingSend.photos.push((await uploadPhoto(data)).id);
   }
   await api(`/api/conversations/${conversationId}/messages`,{method:'POST',body:{clientId:pendingSend.clientId,content:pendingSend.content,photos:pendingSend.photos}});pendingSend=null;form.reset();form.querySelector('.chat-attachments').open=false;await loadThread();await loadInbox();
  }catch(err){fail(chat,err);}finally{busy=false;button.disabled=!!convo?.blocked;const current=chat.querySelector('#send-message');if(current)current.disabled=!!convo?.blocked;}
 });
 async function loadHistory() {
  if(historyLoading)return;historyLoading=true;
  try{const r=await api('/api/trades');const filter=history.querySelector('#trade-filter')?.value || 'all',id=getAccount().id;
   const items=r.items.filter(t=>filter==='all' || (filter==='buying' ? t.buyer_id===id : t.seller_id===id));
   body(history).innerHTML=`<label class="field">Lịch sử<select id="trade-filter"><option value="all">Tất cả</option><option value="buying">Tôi mua</option><option value="selling">Tôi bán</option></select></label><p class="field-help">Tối đa 100 giao dịch gần nhất. “Hai bên xác nhận” không phải bảo đảm thanh toán / giao hàng của AniMarket.</p>${items.map(t=>`<div><p>${t.buyer_id===id ? 'Người bán: '+e(t.seller) : 'Người mua: '+e(t.buyer)}</p>${deal(t)}<button type="button" class="text-link" data-goto-chat="${t.conversation_id}">Mở trò chuyện</button></div>`).join('') || '<p>Chưa có giao dịch phù hợp.</p>'}${filter!=='buying' && r.selfReported?.length ? `<h3>Tin cũ đã bán — tự ghi nhận</h3>${r.selfReported.map(t=>`<article class="order-card">${e(t.name)}<p class="field-help">Chưa có người mua xác nhận, không cộng vào giao dịch hoàn thành.</p></article>`).join('')}` : ''}${filter!=='buying' && r.external.length ? `<h3>Đã bán ngoài nền tảng — tự ghi nhận</h3>${r.external.map(t=>`<article class="order-card">${e(t.name)} × ${t.quantity} · ${money(t.price)}<p class="field-help">Không cộng giao dịch hai bên xác nhận hoặc mở đánh giá.</p></article>`).join('')}` : ''}`;
   history.querySelector('#trade-filter').value=filter;
  }catch(err){fail(history,err);}finally{historyLoading=false;}
 }
 history.addEventListener('change',()=>loadHistory());history.addEventListener('click',event=>{const b=event.target.closest('[data-trade]'),c=event.target.closest('[data-goto-chat]');if(b)tradeAction(b.dataset.trade,b.dataset.action);if(c){history.close();openThread(c.dataset.gotoChat);}});
 async function openHistory(){if(!ensureAccount())return;open(history);body(history).textContent='Đang tải…';await loadHistory();}
 async function markSold(product) {
  actionForm('Ghi nhận đã bán',`<p>${e(product.name)}</p><div class="feature-actions"><button type="button" id="sold-via-chat" class="button button-primary">Chọn người mua trong chat</button><button type="button" id="sold-outside" class="button button-outline">Bán ngoài nền tảng</button></div><p class="field-help">Chỉ giao dịch có hai bên xác nhận mới được tính vào số giao dịch hoàn thành.</p>`);
  action.querySelector('#sold-via-chat').onclick=()=>{action.close();openInbox({selling:true,listingId:product.id});};
  const saleId=crypto.randomUUID();
  action.querySelector('#sold-outside').onclick=()=>actionForm('Đã bán ngoài nền tảng',`<form id="outside-sale-form"><label class="field">Số lượng<input name="quantity" type="number" min="1" max="${product.stock}" value="1" required></label><label class="field">Giá chốt mỗi món (VNĐ)<input name="price" type="number" min="1000" max="100000000" value="${product.price}" required></label><button type="submit" class="button button-primary">Ghi nhận đã bán</button></form>`,b=>api(`/api/listings/${product.id}/external-sale`,{method:'POST',body:{clientId:saleId,quantity:Number(b.quantity),price:Number(b.price)}}));
 }
 function readLocal() {try{const ids=JSON.parse(localStorage.getItem(recentKey) || '[]');return Array.isArray(ids) ? ids.filter(x=>backendMode ? typeof x==='string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x) : Number.isSafeInteger(x)).slice(0,50) : [];}catch{return [];}}
 async function recordView(product) {
  if(backendMode && getAccount()){try{await api('/api/recent/'+product.id,{method:'POST'});}catch{}return;}
  try{const ids=readLocal();localStorage.setItem(recentKey,JSON.stringify([product.id,...ids.filter(id=>id!==product.id)].slice(0,50)));}catch{}
 }
 async function openRecent() {
  open(viewed);body(viewed).textContent='Đang tải…';
  try {
   const ids=readLocal();const items=backendMode ? (getAccount() ? await api('/api/recent') : await api('/api/recent/public?ids='+ids.join(','))).items : ids.map(id=>getProducts().find(p=>p.id===id)).filter(Boolean);
   body(viewed).innerHTML=`<p class="field-help">${getAccount() ? 'Lịch sử riêng theo tài khoản.' : 'Lịch sử trên trình duyệt này.'} Tối đa 50 tin, không công khai cho người bán.</p><button class="button button-outline" type="button" id="clear-recent">Xóa lịch sử</button><div class="recent-grid">${items.map(p=>`<button type="button" class="recent-card" data-recent="${p.id}"><img src="${e(p.photos[0])}" alt="" loading="lazy"><strong>${e(p.name)}</strong><span>${money(p.price)}</span></button>`).join('') || '<p>Chưa có tin đã xem hoặc tin không còn công khai.</p>'}</div>`;
  }catch(err){fail(viewed,err);}
 }
 viewed.addEventListener('click',async event=>{const r=event.target.closest('[data-recent]');if(r){viewed.close();await openProduct(backendMode ? r.dataset.recent : Number(r.dataset.recent));}if(event.target.id==='clear-recent' && confirm('Xóa lịch sử đã xem của bạn?')){try{if(backendMode && getAccount())await api('/api/recent',{method:'DELETE'});else localStorage.removeItem(recentKey);await openRecent();}catch(err){fail(viewed,err);}}});
 document.querySelector('#open-recent').onclick=openRecent;
 if(backendMode)document.querySelector('#open-inbox').onclick=()=>openInbox();
 setInterval(()=>{if(!backendMode || !getAccount() || document.hidden)return;const now=Date.now();if(now>=nextPoll){nextPoll=now+(chat.open ? 8000 : 20000);loadInbox();if(chat.open && active)loadThread();}},4000);
 async function loadChatReports() {
  const status=moderation.querySelector('#chat-report-status')?.value || 'open';
  const r=await api(`/api/admin/chat-reports?status=${status}&page=${reportPage}`);
  body(moderation).innerHTML=`<label class="field">Trạng thái<select id="chat-report-status"><option value="open">Chưa xử lý</option><option value="reviewed">Đã xem xét</option><option value="dismissed">Đã bỏ qua</option><option value="all">Tất cả</option></select></label>${r.items.map(x=>`<article class="order-card"><strong>${e(x.listing_name)}</strong><p>${e(x.reporter)}: ${e(x.reason)}</p><button type="button" class="button button-outline" data-chat-report="${x.id}">Xem cuộc trò chuyện bị báo cáo</button></article>`).join('') || '<p>Không có báo cáo phù hợp.</p>'}<div class="feature-actions"><button id="chat-report-prev" ${reportPage<=1 ? 'disabled' : ''}>Trang trước</button><button id="chat-report-next" ${!r.hasMore ? 'disabled' : ''}>Trang sau</button></div>`;
  moderation.querySelector('#chat-report-status').value=status;
 }
 async function openChatReports(){if(!ensureAccount())return;reportPage=1;open(moderation);body(moderation).textContent='Đang tải…';try{await loadChatReports();}catch(err){fail(moderation,err);}}
 moderation.addEventListener('change',async event=>{if(event.target.id==='chat-report-status'){reportPage=1;try{await loadChatReports();}catch(err){fail(moderation,err);}}});
 moderation.addEventListener('click',async event=>{
  const report=event.target.closest('[data-chat-report]'),review=event.target.closest('[data-hide-review]');
  try {
   if(event.target.id==='chat-report-prev' || event.target.id==='chat-report-next'){reportPage+=event.target.id==='chat-report-next' ? 1 : -1;await loadChatReports();}
   if(report){const r=await api('/api/admin/chat-reports/'+report.dataset.chatReport);body(moderation).innerHTML=`<button id="chat-report-back" class="text-link" type="button">← Danh sách</button><p>${e(r.report.reason)}</p><p class="field-help">Tối đa 200 tin nhắn gần nhất của cuộc trò chuyện bị báo cáo.</p><div class="moderation-messages">${r.messages.map(m=>`<article class="order-card"><strong>${e(m.author)}</strong><p class="preserve-lines">${e(m.content)}</p>${m.photos.map(p=>`<a href="${e(p)}" target="_blank" rel="noopener"><img src="${e(p)}" alt="Ảnh trong cuộc trò chuyện bị báo cáo"></a>`).join('')}</article>`).join('')}</div>${r.reviews.map(v=>`<article class="order-card">${v.stars} sao · ${e(v.content)}<button type="button" class="text-link" data-hide-review="${v.id}" data-hidden="${!v.hidden_at}">${v.hidden_at ? 'Khôi phục đánh giá' : 'Ẩn đánh giá vi phạm'}</button></article>`).join('')}<form id="review-chat-report-form" data-id="${r.report.id}"><label class="field">Giải quyết giao dịch<select name="cancelTradeId"><option value="">Giữ nguyên giao dịch</option>${r.trades.map(t=>`<option value="${t.id}">Hủy ${e(t.name)} × ${t.quantity} — đã kiểm tra hàng chưa giao hoặc đã trả về kho</option>`).join('')}</select></label><label class="field">Kết quả<select name="status"><option value="reviewed">Đã xem xét</option><option value="dismissed">Bỏ qua</option></select></label><label class="field">Ghi chú<textarea name="note" minlength="10" maxlength="500" required></textarea></label><button type="submit" class="button button-primary">Lưu xử lý</button></form>`;}
   if(event.target.id==='chat-report-back')await loadChatReports();
   if(review){const reason=prompt('Lý do điều chỉnh đánh giá (ít nhất 10 ký tự):');if(reason===null)return;await api('/api/admin/reviews/'+review.dataset.hideReview,{method:'PATCH',body:{hidden:review.dataset.hidden==='true',reason}});notify('Đã cập nhật hiển thị đánh giá.');await loadChatReports();}
  }catch(err){fail(moderation,err);}
 });
 moderation.addEventListener('submit',async event=>{if(event.target.id!=='review-chat-report-form')return;event.preventDefault();const button=event.target.querySelector('[type=submit]');button.disabled=true;try{await api('/api/admin/chat-reports/'+event.target.dataset.id,{method:'PATCH',body:Object.fromEntries(new FormData(event.target))});await loadChatReports();notify('Đã lưu kết quả xem xét.');}catch(err){fail(moderation,err);}finally{button.disabled=false;}});
 return {
  openInbox,openHistory,markSold,recordView,openRecent,openChatReports,refreshUnread:loadInbox,
  async contact(product){if(!ensureAccount())return;try{const r=await api('/api/conversations',{method:'POST',body:{listingId:product.id}});listingFilter=null;offerTarget=null;await openThread(r.conversation.id);}catch(err){notify(err.message);}},
  reset(){active=null;convo=null;messages=[];pendingSend=null;for(const d of [chat,history,action,viewed,moderation])d.close();const badge=document.querySelector('#unread-count');if(badge)badge.textContent='';}
 };
}
