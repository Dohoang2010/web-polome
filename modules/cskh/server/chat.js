// LUẬT CHAT – hàm thuần (chuyển từ HCK tools/apps-script.gs: apiChatGui, chatDinhKem_, chatDs_, chatMoTaDK_).
import { FROM } from './config.js';
import { MIN_MS, randomId } from './util.js';

/** Mã cuộc chat: do MÁY CHỦ tạo, ngẫu nhiên 24 ký tự hex (HCK để trình duyệt tự tạo; ở đây chặt hơn). Ai biết mã mới đọc được. */
export const newConversationId = () => randomId('c', 12);
export const conversationIdOk = (s) => /^c[a-f0-9]{24}$/.test(String(s || ''));

/**
 * Có tự trả lời + báo shop không (HCK apiChatGui):
 * tin đầu tiên của cuộc chat, hoặc khách quay lại sau `gapMinutes` phút im lặng.
 */
export function isFreshStart(conv, now, gapMinutes) {
  if (!conv || !conv.msgCount) return true;
  return now - Number(conv.lastAt || 0) > gapMinutes * MIN_MS;
}

/**
 * Câu tự động khi bắt đầu cuộc chat. HCK: không gửi nếu khách bấm nút chọn nhanh (đã có câu trả lời riêng)
 * hoặc nhân viên đã trả lời trong cuộc chat còn "nóng" (dưới 30 phút).
 */
export function autoGreeting({ fresh, topicReply, inHours, cfg, hoursLabel }) {
  if (!fresh || topicReply) return '';
  return inHours ? cfg.chat.autoReplyOpen : cfg.chat.autoReplyClosed.replace('{hours}', hoursLabel);
}

/** Mô tả ngắn đính kèm (danh sách cuộc chat, tin báo Zalo/Telegram). */
export function describeAttach(a) {
  if (!a) return '';
  if (a.type === 'image') return '[Ảnh]';
  if (a.type === 'video') return '[Video]';
  if (a.type === 'product') return (a.invite ? '[Mời đặt: ' : '[Sản phẩm: ') + (a.name || a.id) + ']';
  if (a.type === 'order') return '[Đơn hàng ' + a.code + ']';
  if (a.type === 'cart') return '[Giỏ hàng ' + a.count + ' món]';
  return '';
}

/** Một dòng xem trước cho danh sách cuộc chat. */
export const previewText = (m) => (String(m.text || '') || describeAttach(m.attach)).slice(0, 120);

/**
 * Cập nhật bản tóm tắt cuộc chat khi có tin mới (để danh sách admin không phải đọc hết tin).
 * Trả về patch cho store.updateConversation.
 */
export function conversationPatch(conv, msg) {
  const p = { lastAt: msg.at, msgCount: (conv.msgCount || 0) + 1 };
  if (msg.from !== FROM.SYSTEM) { p.lastText = previewText(msg); p.lastFrom = msg.from; }
  if (msg.from === FROM.CUSTOMER) p.unreadShop = (conv.unreadShop || 0) + 1;
  else p.unreadCustomer = (conv.unreadCustomer || 0) + 1;
  return p;
}

/** Bản tin gửi ra trình duyệt (khách hoặc admin). */
export function publicMessage(m) {
  const o = { id: m.id, at: m.at, from: m.from, text: m.text || '' };
  if (m.staff && m.from === FROM.SHOP) o.staff = m.staff;
  if (m.attach) o.attach = m.attach;
  return o;
}

/** Dòng trong danh sách cuộc chat (admin / phần mềm chat ngoài). */
export function conversationRow(c) {
  return { id: c.id, name: c.name || '', phone: c.phone || '', userId: c.userId ?? null, page: c.page || '',
    msgCount: c.msgCount || 0, unread: c.unreadShop || 0, lastText: c.lastText || '', lastFrom: c.lastFrom || '',
    lastAt: c.lastAt || c.createdAt, createdAt: c.createdAt };
}

/** Trang khách đang xem: chỉ giữ đường dẫn trong web (không lưu link ngoài). */
export function cleanPage(p) {
  const s = String(p || '').slice(0, 200);
  return /^\/(?![/\\])[^\s<>"'\\]*$/.test(s) ? s : '';   // chặn "//trang-ngoai" và dấu "\"
}
