import {requireUser} from './auth.mjs';
import {openConversation,inbox,thread,sendMessage,markRead,blockUser,reportChat} from './chat.mjs';
import {propose,actOnTrade,conversationTrades,history,externalSale,reviewTrade,publicReviews} from './trades.mjs';
import {recordView,recent,publicBatch} from './recent.mjs';
import {chatReports,reportedChat,reviewChatReport,hideReview} from './chat-moderation.mjs';
export async function socialRoute({db,user,request,url,readJson,json,response}) {
 const p=url.pathname,m=request.method;
 if(p==='/api/recent/public' && m==='GET'){json(response,200,await publicBatch(db,(url.searchParams.get('ids') || '').split(',').filter(Boolean),user));return true;}
 const reviews=/^\/api\/sellers\/([^/]+)\/reviews$/.exec(p);
 if(reviews && m==='GET'){json(response,200,await publicReviews(db,reviews[1]));return true;}
 const recognized=p.startsWith('/api/conversations') || p.startsWith('/api/blocks/') || p==='/api/trades' || p.startsWith('/api/trades/') || p==='/api/recent' || p.startsWith('/api/recent/') || p.startsWith('/api/admin/chat-reports') || p.startsWith('/api/admin/reviews/') || /\/external-sale$/.test(p);
 if(!recognized)return false;requireUser(user);
 if(p==='/api/conversations' && ['GET','POST'].includes(m)){json(response,m==='GET' ? 200 : 201,m==='GET' ? await inbox(db,user,url.searchParams) : {conversation:await openConversation(db,user,await readJson(request))});return true;}
 const c=/^\/api\/conversations\/([^/]+)(?:\/(messages|read|reports|trades))?$/.exec(p);
 if(c) {
  const id=c[1],action=c[2];
  if(!action && m==='GET') {json(response,200,await thread(db,user,id,url.searchParams));return true;}
  if(action==='messages' && m==='POST'){json(response,201,{message:await sendMessage(db,user,id,await readJson(request))});return true;}
  if(action==='read' && m==='POST'){await markRead(db,user,id,await readJson(request));json(response,204);return true;}
  if(action==='reports' && m==='POST'){await reportChat(db,user,id,await readJson(request));json(response,201,{message:'Đã gửi báo cáo. Quản trị viên có thể xem cuộc trò chuyện bị báo cáo để xử lý.'});return true;}
  if(action==='trades' && ['GET','POST'].includes(m)){json(response,m==='GET' ? 200 : 201,m==='GET' ? await conversationTrades(db,user,id) : {trade:await propose(db,user,id,await readJson(request))});return true;}
 }
 const block=/^\/api\/blocks\/([^/]+)$/.exec(p);
 if(block && ['PUT','DELETE'].includes(m)){await blockUser(db,user,block[1],m==='DELETE');json(response,204);return true;}
 if(p==='/api/trades' && m==='GET'){json(response,200,await history(db,user));return true;}
 const trade=/^\/api\/trades\/([^/]+)(\/reviews)?$/.exec(p);
 if(trade && !trade[2] && m==='PATCH'){json(response,200,{trade:await actOnTrade(db,user,trade[1],await readJson(request))});return true;}
 if(trade?.[2] && m==='POST'){await reviewTrade(db,user,trade[1],await readJson(request));json(response,201,{message:'Đã lưu đánh giá. Công khai khi cả hai bên đánh giá hoặc sau 3 ngày.'});return true;}
 const external=/^\/api\/listings\/([^/]+)\/external-sale$/.exec(p);
 if(external && m==='POST'){await externalSale(db,user,external[1],await readJson(request));json(response,204);return true;}
 if(p==='/api/recent' && ['GET','DELETE'].includes(m)){if(m==='GET')json(response,200,await recent(db,user));else{await db.query('DELETE FROM recent_listings WHERE user_id=$1',[user.id]);json(response,204);}return true;}
 const view=/^\/api\/recent\/([^/]+)$/.exec(p);
 if(view && m==='POST'){await recordView(db,user,view[1]);json(response,204);return true;}
 if(p==='/api/admin/chat-reports' && m==='GET'){json(response,200,await chatReports(db,user,url.searchParams));return true;}
 const report=/^\/api\/admin\/chat-reports\/([^/]+)$/.exec(p);
 if(report && m==='GET'){json(response,200,await reportedChat(db,user,report[1]));return true;}
 if(report && m==='PATCH'){await reviewChatReport(db,user,report[1],await readJson(request));json(response,204);return true;}
 const review=/^\/api\/admin\/reviews\/([^/]+)$/.exec(p);
 if(review && m==='PATCH'){await hideReview(db,user,review[1],await readJson(request));json(response,204);return true;}
 return false;
}
