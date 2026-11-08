export async function api(path, {body, method='GET', ...options}={}) {
  let response;
  try {
    response=await fetch(path,{signal:AbortSignal.timeout(30000),...options,method,credentials:'same-origin',headers:{'X-AniMarket-Request':'1',...(body !== undefined ? {'Content-Type':'application/json'} : {}),...options.headers},body:body === undefined ? undefined : JSON.stringify(body)});
  } catch(error) {
    if(error.name==='AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Vui lòng thử lại.');
  }
  let result;
  try {result=response.status===204 ? null : await response.json();}
  catch {
    const wrongLocalPort = ['127.0.0.1','localhost'].includes(location.hostname) && location.port !== '5173';
    throw new Error(wrongLocalPort
      ? `Bạn đang mở web ở cổng ${location.port || '80'}. Hãy mở http://127.0.0.1:5173 để dùng backend AniMarket (chạy bằng npm start).`
      : 'Máy chủ trả dữ liệu không hợp lệ. Hãy khởi động lại server bằng npm start.');
  }
  if(!response.ok) {
    const error=new Error(result?.error?.message || 'Không thể thực hiện yêu cầu.');
    error.status=response.status;error.code=result?.error?.code;throw error;
  }
  return result;
}

export async function uploadPhoto(dataUrl) {
  const blob=await (await fetch(dataUrl)).blob();
  const response=await fetch('/api/uploads',{method:'POST',credentials:'same-origin',headers:{'X-AniMarket-Request':'1','Content-Type':blob.type},body:blob});
  const result=await response.json();
  if(!response.ok) {
    const error=new Error(result?.error?.message || 'Không thể tải ảnh.');
    error.status=response.status;throw error;
  }
  return result.image;
}
