export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
export function invalid(message) { throw new ApiError(400, 'VALIDATION_ERROR', message); }
export function notFound() { throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu.'); }
export function forbidden() { throw new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.'); }
