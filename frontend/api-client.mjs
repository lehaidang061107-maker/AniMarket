// Chung một luồng xử lý HTTP, lỗi JSON và timeout cho API lẫn tải ảnh.
async function requestJson(path, {signal, ...options}={}) {
  const timeout=AbortSignal.timeout(30000);
  let response;
  try {
    response=await fetch(path,{...options,signal:signal ? AbortSignal.any([signal,timeout]) : timeout,credentials:'same-origin',headers:{'X-AniMarket-Request':'1',...options.headers}});
  } catch(error) {
    if(signal?.aborted) throw error;
    throw new Error(timeout.aborted ? 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.' : 'Không kết nối được máy chủ. Vui lòng thử lại.');
  }
  let result;
  try {result=response.status===204 ? null : await response.json();}
  catch(error) {
    if(signal?.aborted) throw error;
    if(timeout.aborted) throw new Error('Máy chủ phản hồi quá lâu. Vui lòng thử lại.');
    if(response.status===413) throw new Error('Ảnh vượt giới hạn tải lên của máy chủ. Vui lòng chọn ảnh nhỏ hơn.');
    const wrongLocalPort = ['127.0.0.1','localhost'].includes(location.hostname) && location.port !== '5173';
    throw new Error(wrongLocalPort
      ? `Bạn đang mở web ở cổng ${location.port || '80'}. Hãy mở http://127.0.0.1:5173 để dùng backend AniMarket (chạy bằng npm start).`
      : 'Máy chủ trả dữ liệu không hợp lệ. Vui lòng thử lại.');
  }
  if(!response.ok) {
    const error=new Error(result?.error?.message || 'Không thể thực hiện yêu cầu.');
    error.status=response.status;error.code=result?.error?.code;throw error;
  }
  return result;
}

export function api(path, {body, method='GET', ...options}={}) {
  return requestJson(path,{...options,method,headers:{...(body !== undefined ? {'Content-Type':'application/json'} : {}),...options.headers},body:body === undefined ? undefined : JSON.stringify(body)});
}

export async function uploadPhoto(dataUrl) {
  const blob=await (await fetch(dataUrl)).blob();
  return (await requestJson('/api/uploads',{method:'POST',headers:{'Content-Type':blob.type},body:blob})).image;
}
