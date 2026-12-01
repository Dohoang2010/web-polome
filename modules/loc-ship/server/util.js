/** Lỗi có mã HTTP, route trả về { ok:false, msg } với mã này. */
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
