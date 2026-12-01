# Nhật ký thay đổi – gói 09 "Khuyến mãi & sự kiện"

## 01/12/2026 – thêm cho gói 16 "Hạng khách & quà tặng" (chỉ cộng thêm, không đổi hành vi cũ)

Người sửa: phiên làm gói `16-hang-khach-qua-tang`. Trước khi sửa: `node --test` 38/38 đạt. Sau khi sửa: 42/42 đạt (38 bài cũ không đổi + 4 bài mới trong `test/qua-tang-chon-vi.test.mjs`).

Lý do: HCK cho khách chọn vị quà (Hồng / Cam) ngay ở giỏ hàng, vị đi kèm vào đơn, tin báo và cột "Quà tặng" ở quản trị. Gói 09 đã có `giftOptions` và `ctx.giftOption` cho quà chính, nhưng chưa có vị mặc định do admin chọn, chưa có vị cho quà cộng dồn, và đơn lưu chưa có câu chữ quà kèm vị. Gói 16 cần thêm hạng khách đọc từ đơn hàng, nên hook `customerInfo` cần biết khách đang đăng nhập là ai.

| File | Thay đổi |
|---|---|
| `server/config.js` | `normalizeGift`: mỗi lựa chọn quà có thêm `isDefault` (true/false). |
| `server/gift.js` | `giftChoices` chuyển tiếp `isDefault`; `pickGift` trả thêm `defaultOption` cho quà chính và cho từng quà cộng dồn (`extras[].defaultOption`). |
| `server/pricing.js` | `tinhGio`: nhận thêm `ctx.giftOptions = { programmeId: nhãn }` (ưu tiên hơn `ctx.giftOption`). Khách chưa chọn hoặc gửi nhãn không có thì lấy `defaultOption`, không có thì lấy lựa chọn đầu tiên như cũ. `extras[].chosen` mới. Trả thêm `gift.lines = [{ programmeId, name, qty, option }]` và `gift.text` (vd "5 gói nước ép (Cam – đề kháng)", như HCK `${moTa} (${vi})`). Khách chọn "giảm % thay quà" thì quà chính không có trong `gift.lines`, giống HCK. |
| `server/service.js` | `quote` và `adminTry` nhận thêm `giftOptions` (làm sạch bằng hàm mới `giftOptionMap`). `adminTry` nhận thêm `giftOption`. `customerCtx` gọi `hooks.customerInfo(phone, user)`: thêm tham số thứ hai. Nếu hook trả `verified: false` thì không tính là đã xác thực (không trả thì như cũ). `orderSummary(...).gift` có thêm `text` và `lines`. |
| `server/index.js` | Xuất thêm `giftOptionMap`. |
| `public/admin-km-tabs.js` | Tab Quà tặng: mỗi lựa chọn quà có thêm ô "Mặc định khi khách chưa chọn". |
| `test/qua-tang-chon-vi.test.mjs` | Tệp mới, 4 bài kiểm thử cho các phần trên. |

Hành vi cũ giữ nguyên: không đánh dấu mặc định thì vẫn chọn lựa chọn đầu tiên. `giftOption` vẫn dùng được. Hook `customerInfo(phone)` cũ (một tham số, không trả `verified`) vẫn chạy y như trước.

Gỡ: chép lại các file trên từ bản trước ngày 01/12/2026, rồi xoá `test/qua-tang-chon-vi.test.mjs`.
