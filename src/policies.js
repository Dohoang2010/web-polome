// Nội dung các trang thông tin & chính sách (cập nhật 01/12/2026).
// Căn cứ: Luật Thương mại điện tử 2025 (số 122/2025/QH15, hiệu lực 01/7/2026); Luật Bảo vệ quyền lợi người tiêu dùng 2023 (số 19/2023/QH15);
// Luật Bảo vệ dữ liệu cá nhân 2025 (số 91/2025/QH15, hiệu lực 01/01/2026); Bộ luật Dân sự 2015; quy định về an toàn thực phẩm, quảng cáo thực phẩm bảo vệ sức khoẻ.
// {company} {tax_code} {license} {representative} {name} {address} {hotline} {email} {hours} {zalo} {ship_fee} {freeship_min}
// được web tự điền theo Admin › Cài đặt. Sửa nội dung trực tiếp trong Admin › Trang nội dung.

const SELLER = `<div class="seller-box">
<p><b>Thông tin người bán</b></p>
<ul>
<li>Tên người bán: <b>{company}</b> (tên giao dịch: {name})</li>
<li>Tên tiếng Anh: {company_en}</li>
<li>Mã số thuế / Số giấy chứng nhận đăng ký kinh doanh: {tax_code} – cấp ngày, nơi cấp: {license}</li>
<li>Người đại diện: {representative}</li>
<li>Địa chỉ: {address}</li>
<li>Điện thoại / Zalo: {hotline} – Email: {email} – Giờ làm việc: {hours}</li>
</ul></div>`;

// Banner miến gà ở đầu trang Giới thiệu (ảnh không còn dấu shop cũ)
const BANNER = `<a class="about-banner" href="/san-pham/mien-ga-say-thang-hoa-masterchef-pham-tuan-hai"><span class="ab-txt"><span class="ab-tag">⭐ Món chủ lực của Polome</span><h2>Miến gà sấy thăng hoa – Masterchef Phạm Tuấn Hải</h2><ul class="ab-deals"><li><b>1 thùng</b> 435.000₫</li><li><b>2 thùng</b> 780.000₫</li><li>Mỗi gói một tô, pha nhanh tại nhà</li></ul><span class="ab-btn">Mua ngay →</span></span><img src="/img/sample/mien-ga-cf-2.jpg" alt="Miến gà sấy thăng hoa Masterchef Phạm Tuấn Hải" loading="lazy"></a>`;

module.exports = [
  {
    slug: 'gioi-thieu', title: 'Giới thiệu', content: `
${BANNER}
<p><b>{name}</b> là cửa hàng trực tuyến chuyên các món ngon tiện lợi và thực phẩm cho gia đình: miến gà sấy thăng hoa, đặc sản vùng miền, đồ ăn vặt, ngũ cốc, sữa, đồ uống, cùng một số sản phẩm chăm sóc mẹ và bé.</p>
<h2>Cam kết của chúng tôi</h2>
<ul>
<li><b>Hàng có nguồn gốc rõ ràng</b>: nhập từ nhà sản xuất hoặc nhà phân phối chính thức, có nhãn tiếng Việt / nhãn phụ, hạn sử dụng ghi rõ trên bao bì.</li>
<li><b>Thông tin trung thực</b>: mô tả, thành phần, công dụng lấy theo công bố của nhà sản xuất; không quảng cáo sai sự thật.</li>
<li><b>Giá niêm yết rõ ràng</b>, phí giao hàng hiển thị trước khi đặt; thanh toán khi nhận hàng, được kiểm tra hàng trước khi trả tiền.</li>
<li><b>Đổi trả trong 7 ngày</b> với hàng lỗi, hư hỏng, giao sai – xem <a href="/trang/chinh-sach-doi-tra">Chính sách đổi trả</a>.</li>
<li><b>Bảo vệ thông tin khách hàng</b> theo <a href="/trang/chinh-sach-bao-mat">Chính sách bảo mật</a>.</li>
</ul>
<p><i>Lưu ý: thực phẩm bảo vệ sức khoẻ bán tại cửa hàng không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.</i></p>
${SELLER}` },

  {
    slug: 'lien-he', title: 'Liên hệ', content: `
<p>Chúng tôi luôn sẵn sàng hỗ trợ bạn về sản phẩm, đơn hàng, đổi trả và mọi góp ý.</p>
<ul>
<li>☎️ Hotline / Zalo: <b>{hotline}</b> ({hours})</li>
<li>✉️ Email: {email}</li>
<li>📍 Địa chỉ: {address}</li>
</ul>
<p>Cần hỗ trợ về đơn hàng, vui lòng cho biết <b>mã đơn</b> và <b>số điện thoại đặt hàng</b> để được xử lý nhanh nhất. Khiếu nại được giải quyết theo <a href="/trang/giai-quyet-khieu-nai">Chính sách giải quyết khiếu nại</a>.</p>
${SELLER}` },

  {
    slug: 'huong-dan-mua-hang', title: 'Hướng dẫn mua hàng', content: `
<p>Bạn <b>không bắt buộc tạo tài khoản</b> để mua hàng. Chỉ cần họ tên, số điện thoại và địa chỉ nhận hàng.</p>
<h2>1. Đặt hàng trên website</h2>
<ol>
<li>Chọn sản phẩm, chọn phân loại và số lượng → bấm <b>Thêm vào giỏ</b> hoặc <b>Mua ngay</b>.</li>
<li>Mở <a href="/gio-hang">Giỏ hàng</a> để kiểm tra lại sản phẩm, nhập mã giảm giá (nếu có).</li>
<li>Bấm <b>Thanh toán</b>, điền thông tin nhận hàng. Website hiển thị đầy đủ: giá từng sản phẩm, giảm giá, phí giao hàng và <b>tổng số tiền phải trả</b> trước khi bạn xác nhận.</li>
<li>Bấm <b>Đặt hàng</b>. Màn hình hiện <b>mã đơn hàng</b> – vui lòng lưu lại để tra cứu.</li>
</ol>
<h2>2. Đặt hàng qua điện thoại / Zalo</h2>
<p>Gọi hoặc nhắn Zalo <b>{hotline}</b> ({hours}) kèm tên sản phẩm, số lượng, họ tên, số điện thoại và địa chỉ nhận hàng.</p>
<h2>3. Xác nhận đơn hàng – thời điểm giao kết hợp đồng</h2>
<p>Sau khi nhận đơn, chúng tôi gọi điện hoặc nhắn tin để xác nhận sản phẩm, số lượng, giá, địa chỉ và thời gian giao. <b>Hợp đồng mua bán được giao kết khi cửa hàng xác nhận đơn hàng</b>. Trường hợp không thể đáp ứng (hết hàng, sai giá do lỗi hệ thống…), chúng tôi sẽ thông báo và bạn có quyền huỷ đơn mà không mất phí.</p>
<h2>4. Thay đổi hoặc huỷ đơn</h2>
<p>Bạn được thay đổi hoặc huỷ đơn <b>miễn phí trước khi đơn được bàn giao cho đơn vị vận chuyển</b> bằng cách gọi / nhắn Zalo kèm mã đơn.</p>
<h2>5. Theo dõi đơn hàng</h2>
<p>Vào <a href="/tra-cuu-don">Tra cứu đơn hàng</a> (nhập mã đơn + số điện thoại) hoặc mục <a href="/tai-khoan">Tài khoản</a> nếu bạn đã đăng ký.</p>` },

  {
    slug: 'chinh-sach-giao-hang', title: 'Chính sách giao hàng', content: `
<h2>1. Phạm vi và thời gian giao hàng</h2>
<ul>
<li>Giao hàng <b>toàn quốc</b> qua đơn vị vận chuyển.</li>
<li>Thời gian dự kiến (tính từ khi đơn được xác nhận): nội thành 1–2 ngày làm việc; các tỉnh, thành khác 2–5 ngày làm việc. Vùng sâu, vùng xa, dịp lễ Tết hoặc thiên tai có thể lâu hơn – chúng tôi sẽ báo trước nếu giao chậm.</li>
</ul>
<h2>2. Phí giao hàng</h2>
<ul>
<li>Phí giao hàng tối thiểu <b>{ship_fee}</b>/đơn, đơn nặng hoặc cồng kềnh tính thêm theo cân nặng (cân thật hoặc quy đổi theo kích thước thùng) và khu vực nhận, theo bảng giá đơn vị vận chuyển.</li>
<li><b>Miễn phí giao hàng</b> cho cả đơn khi có từ 1 hộp váng sữa canxi Calciumore 90 gói (kể cả combo kèm D3K2 hoặc men Sysy). Không áp dụng cho loại 30 gói không hộp.</li>
<li>Phí giao hàng luôn được hiển thị rõ ở trang Thanh toán trước khi bạn đặt hàng. Cửa hàng không thu thêm khoản phí nào khác ngoài số tiền đã hiển thị.</li>
</ul>
<h2>3. Chính sách kiểm hàng</h2>
<ul>
<li>Bạn được <b>mở gói kiểm tra</b> sản phẩm (đúng loại, số lượng, tình trạng bao bì, hạn sử dụng) <b>trước khi thanh toán</b>. Không bóc tem niêm phong / mở nắp sản phẩm thực phẩm khi kiểm hàng.</li>
<li>Nếu hàng sai, thiếu, móp méo, rách vỡ, hết hạn: bạn có quyền <b>từ chối nhận</b> và không phải trả tiền; vui lòng chụp ảnh và báo ngay hotline {hotline} để được giao lại.</li>
<li>Nên quay video khi mở hộp để thuận tiện xử lý khi phát hiện lỗi sau đó.</li>
</ul>
<h2>4. Trách nhiệm trong quá trình giao hàng</h2>
<ul>
<li>Cửa hàng chịu rủi ro, mất mát, hư hỏng của hàng hoá cho đến khi hàng được giao tới bạn.</li>
<li>Thực phẩm được đóng gói phù hợp, bảo quản theo hướng dẫn của nhà sản xuất trong quá trình vận chuyển.</li>
<li>Không liên lạc được với người nhận sau 3 lần giao, đơn hàng sẽ được hoàn về; chúng tôi sẽ liên hệ lại trước khi huỷ đơn.</li>
</ul>` },

  {
    slug: 'chinh-sach-thanh-toan', title: 'Chính sách thanh toán', content: `
<h2>1. Hình thức thanh toán</h2>
<p>Cửa hàng không thu phí thanh toán. Bạn chọn một trong hai cách khi đặt hàng:</p>
<ul>
<li><b>Thanh toán khi nhận hàng (COD):</b> bạn kiểm tra hàng rồi trả tiền mặt cho nhân viên giao hàng. Chọn COD thì <b>không chuyển khoản trước</b> khi chưa nhận được hàng.</li>
<li><b>Chuyển khoản / quét mã VietQR:</b> sau khi đặt, website hiện mã QR đã có sẵn số tiền và mã đơn hàng. Tài khoản nhận tiền duy nhất của cửa hàng: {bank}.</li>
</ul>
<p>Cửa hàng <b>chỉ nhận chuyển khoản vào tài khoản trên, đứng tên {company}</b>. Nếu có người gọi điện / nhắn tin tự xưng nhân viên và đề nghị chuyển vào tài khoản khác, bạn đừng chuyển và báo ngay hotline {hotline}. Cửa hàng không yêu cầu khách cung cấp mật khẩu, mã OTP hay thông tin thẻ ngân hàng dưới bất kỳ hình thức nào.</p>
<h2>2. Giá bán</h2>
<ul>
<li>Giá niêm yết trên website là giá bán bằng Đồng Việt Nam, đã bao gồm thuế theo quy định (nếu có); phí giao hàng được hiển thị riêng.</li>
<li>Số tiền bạn trả = tổng tiền hàng − giảm giá + phí giao hàng, đúng như hiển thị khi đặt hàng và trong trang chi tiết đơn.</li>
</ul>
<h2>3. Hoá đơn, chứng từ</h2>
<p>Cửa hàng xuất hoá đơn / chứng từ bán hàng theo quy định pháp luật về hoá đơn. Nếu cần hoá đơn ghi thông tin doanh nghiệp, vui lòng ghi tên, mã số thuế, địa chỉ vào ô <b>Ghi chú</b> khi đặt hàng hoặc báo hotline.</p>
<h2>4. Hoàn tiền</h2>
<p>Khi đơn hàng được chấp nhận trả hàng / hoàn tiền theo <a href="/trang/chinh-sach-doi-tra">Chính sách đổi trả</a>, cửa hàng hoàn tiền bằng chuyển khoản vào tài khoản do bạn cung cấp trong vòng <b>7 ngày làm việc</b> kể từ khi nhận lại hàng hoặc kể từ khi xác nhận lỗi.</p>` },

  {
    slug: 'chinh-sach-doi-tra', title: 'Chính sách đổi trả', content: `
<p>Chính sách này không hạn chế các quyền của người tiêu dùng theo Luật Bảo vệ quyền lợi người tiêu dùng và các quy định pháp luật khác.</p>
<h2>1. Trường hợp được đổi / trả miễn phí (trong 7 ngày kể từ khi nhận hàng)</h2>
<ul>
<li>Sản phẩm lỗi do nhà sản xuất, hư hỏng, móp vỡ, rò rỉ do vận chuyển.</li>
<li>Giao sai sản phẩm, sai phân loại, thiếu số lượng so với đơn hàng.</li>
<li>Sản phẩm hết hạn sử dụng, hoặc có hạn sử dụng ngắn hơn mức đã thông báo.</li>
<li>Sản phẩm có dấu hiệu biến chất, không an toàn (mốc, có mùi lạ, bao bì phồng…) khi còn trong hạn và được bảo quản đúng hướng dẫn.</li>
</ul>
<p>Cửa hàng chịu toàn bộ phí vận chuyển hai chiều; bạn được chọn <b>đổi sản phẩm mới</b> hoặc <b>hoàn tiền</b>.</p>
<h2>2. Đổi / trả theo nhu cầu (không do lỗi)</h2>
<ul>
<li>Áp dụng trong <b>3 ngày</b> kể từ khi nhận hàng, sản phẩm <b>còn nguyên tem, niêm phong, chưa mở, chưa sử dụng</b>.</li>
<li>Bạn chịu phí vận chuyển đổi / trả.</li>
<li>Vì lý do an toàn thực phẩm và vệ sinh, <b>không áp dụng</b> cho: thực phẩm, đồ uống, sữa đã mở bao bì; mỹ phẩm đã mở nắp / bóc seal; đồ lót, đồ dùng cá nhân đã qua sử dụng hoặc mất tem mác; sản phẩm được bảo quản không đúng hướng dẫn.</li>
</ul>
<h2>3. Cách yêu cầu đổi trả</h2>
<ol>
<li>Liên hệ hotline / Zalo <b>{hotline}</b> hoặc email {email}, cung cấp mã đơn, số điện thoại, hình ảnh / video sản phẩm và mô tả vấn đề.</li>
<li>Cửa hàng phản hồi trong vòng <b>24 giờ làm việc</b>, hướng dẫn gửi lại hàng (hoặc thu hồi tận nơi).</li>
<li>Sau khi nhận và kiểm tra hàng, cửa hàng gửi sản phẩm thay thế hoặc hoàn tiền trong <b>7 ngày làm việc</b>.</li>
</ol>
<h2>4. Quà tặng, khuyến mại</h2>
<p>Khi trả lại sản phẩm chính có kèm quà tặng, vui lòng gửi kèm quà tặng; nếu quà đã sử dụng, giá trị quà sẽ được trừ vào số tiền hoàn lại theo giá trị đã công bố trong chương trình.</p>
<h2>5. Thu hồi sản phẩm</h2>
<p>Khi nhà sản xuất hoặc cơ quan nhà nước có thông báo thu hồi sản phẩm có khuyết tật, cửa hàng sẽ thông báo cho khách đã mua và thực hiện thu hồi, đổi hoặc hoàn tiền theo quy định, không thu bất kỳ chi phí nào.</p>` },

  {
    slug: 'chinh-sach-bao-mat', title: 'Chính sách bảo mật', content: `
<p>Chính sách này giải thích cách <b>{company}</b> ("chúng tôi") thu thập, sử dụng và bảo vệ dữ liệu cá nhân của bạn, phù hợp với Luật Bảo vệ dữ liệu cá nhân 2025 và các văn bản hướng dẫn. Bằng việc đặt hàng, đăng ký tài khoản hoặc gửi liên hệ, bạn đồng ý cho chúng tôi xử lý dữ liệu theo chính sách này.</p>
<h2>1. Dữ liệu chúng tôi thu thập</h2>
<ul>
<li><b>Khi đặt hàng</b>: họ tên, số điện thoại, địa chỉ nhận hàng, email (không bắt buộc), ghi chú.</li>
<li><b>Khi đăng ký tài khoản</b>: thêm mật khẩu (được mã hoá một chiều, chúng tôi không thể đọc được).</li>
<li><b>Khi gửi liên hệ</b>: họ tên, số điện thoại, email, nội dung tin nhắn.</li>
<li><b>Khi nhờ shop gọi lại tư vấn</b>: số điện thoại và sản phẩm bạn đang xem.</li>
<li><b>Khi viết đánh giá sản phẩm</b>: tên hiển thị, số sao, nội dung, ảnh bạn tải lên.</li>
<li><b>Dữ liệu kỹ thuật</b>: lịch sử đơn hàng; cookie đăng nhập và giỏ hàng lưu trên trình duyệt của bạn; địa chỉ IP trong nhật ký máy chủ phục vụ bảo mật.</li>
<li><b>Dữ liệu đo lường quảng cáo</b>: khi cửa hàng bật mã đo lường của Meta Pixel (Facebook, Instagram), TikTok, Zalo Ads, Google Ads, Google Analytics hoặc nền tảng quảng cáo khác, trình duyệt của bạn gửi tới nền tảng đó các thao tác trên website (xem trang, xem sản phẩm, thêm vào giỏ, bắt đầu thanh toán, đặt hàng thành công kèm mã sản phẩm và số tiền), cùng địa chỉ IP, thông tin trình duyệt và cookie của nền tảng. Chúng tôi <b>không</b> gửi họ tên, số điện thoại hay địa chỉ giao hàng của bạn cho các nền tảng này.</li>
<li><b>Đo nguồn khách</b>: website tự ghi bạn đến từ đâu (Facebook, Zalo, Google…) và các bước xem sản phẩm, thêm giỏ, thanh toán bằng một mã ngẫu nhiên lưu trong cookie <code>pl_src</code> (30 ngày); mã này không chứa họ tên, số điện thoại hay địa chỉ IP. Trình duyệt bật "Do Not Track" thì không ghi.</li>
</ul>
<p>Chúng tôi <b>không</b> thu thập dữ liệu cá nhân nhạy cảm, không thu thập thông tin thẻ ngân hàng. Ngoài các mã đo lường nêu trên, website không dùng cookie quảng cáo hay theo dõi của bên thứ ba khác. Website có tải phông chữ từ Google Fonts (Google có thể nhận địa chỉ IP của bạn khi tải phông chữ).</p>
<h2>2. Mục đích xử lý</h2>
<ul>
<li>Xác nhận, đóng gói, giao hàng, thu tiền COD và chăm sóc sau bán (đổi trả, bảo hành, giải quyết khiếu nại).</li>
<li>Quản lý tài khoản, hiển thị lịch sử đơn hàng, điền sẵn thông tin cho lần mua sau.</li>
<li>Trả lời liên hệ; thực hiện nghĩa vụ kế toán, thuế, hoá đơn theo quy định.</li>
<li>Gửi thông tin khuyến mại <b>chỉ khi bạn đồng ý</b>; bạn có thể từ chối bất cứ lúc nào.</li>
<li>Đo lường hiệu quả quảng cáo trên Facebook / Instagram, TikTok, Zalo, Google và hiển thị quảng cáo phù hợp hơn (khi bật mã đo lường tương ứng).</li>
</ul>
<h2>3. Chia sẻ dữ liệu</h2>
<p>Chúng tôi <b>không bán, không cho thuê</b> dữ liệu cá nhân. Dữ liệu chỉ được chia sẻ ở mức cần thiết cho:</p>
<ul>
<li>Đơn vị vận chuyển: họ tên, số điện thoại, địa chỉ, số tiền thu hộ – để giao hàng.</li>
<li>Nhà cung cấp máy chủ đặt tại Việt Nam – để lưu trữ website.</li>
<li>Meta Platforms (Facebook, Instagram), TikTok, Zalo, Google – khi bật mã đo lường của nền tảng nào thì nền tảng đó nhận dữ liệu đo lường quảng cáo nêu ở mục 1, có thể được chuyển và xử lý ở ngoài Việt Nam theo chính sách của nền tảng đó. Bạn có thể hạn chế bằng cách chặn cookie của bên thứ ba trong trình duyệt hoặc chỉnh mục cài đặt quảng cáo trong tài khoản Facebook, TikTok, Zalo, Google.</li>
<li>Cơ quan nhà nước có thẩm quyền khi có yêu cầu theo quy định pháp luật.</li>
</ul>
<h2>4. Lưu trữ và bảo vệ</h2>
<ul>
<li>Dữ liệu được lưu trên máy chủ tại Việt Nam, được sao lưu định kỳ; chỉ người được phân quyền mới truy cập trang quản trị.</li>
<li>Mật khẩu được mã hoá một chiều; tài khoản quản trị bị khoá tạm khi đăng nhập sai nhiều lần.</li>
<li>Thời gian lưu trữ: dữ liệu đơn hàng lưu theo thời hạn lưu trữ chứng từ kế toán theo quy định; dữ liệu tài khoản lưu đến khi bạn yêu cầu xoá; tin nhắn liên hệ lưu tối đa 24 tháng.</li>
<li>Khi xảy ra sự cố lộ, mất dữ liệu, chúng tôi sẽ thông báo cho cơ quan có thẩm quyền và người bị ảnh hưởng theo quy định của pháp luật.</li>
</ul>
<h2>5. Quyền của bạn</h2>
<p>Bạn có quyền: được biết về việc xử lý dữ liệu; đồng ý hoặc <b>rút lại sự đồng ý</b>; xem, <b>chỉnh sửa</b> dữ liệu (tự sửa tại mục <a href="/tai-khoan">Tài khoản</a>); yêu cầu <b>xoá</b>, hạn chế hoặc phản đối xử lý dữ liệu; yêu cầu cung cấp dữ liệu; khiếu nại, tố cáo, khởi kiện theo quy định pháp luật.</p>
<p>Gửi yêu cầu qua email <b>{email}</b> hoặc hotline {hotline}. Chúng tôi phản hồi trong thời hạn luật định. Lưu ý: việc xoá dữ liệu không áp dụng cho thông tin chúng tôi buộc phải lưu theo quy định về kế toán, thuế.</p>
<h2>6. Trẻ em</h2>
<p>Website không hướng tới việc tự mua hàng của trẻ em dưới 16 tuổi. Trẻ em dưới 16 tuổi chỉ đặt hàng khi có sự đồng ý của cha mẹ hoặc người giám hộ.</p>
<h2>7. Đơn vị chịu trách nhiệm xử lý dữ liệu</h2>
${SELLER}
<p>Chính sách có thể được cập nhật; phiên bản mới được đăng tại trang này kèm ngày hiệu lực. Cập nhật lần cuối: 01/12/2026.</p>` },

  {
    slug: 'dieu-khoan-su-dung', title: 'Điều khoản sử dụng', content: `
<p>Điều khoản này là <b>điều kiện giao dịch chung</b> áp dụng khi bạn truy cập và mua hàng tại website {name}. Vui lòng đọc kỹ trước khi đặt hàng.</p>
<h2>1. Người bán</h2>
${SELLER}
<h2>2. Tài khoản</h2>
<p>Bạn có thể mua hàng không cần tài khoản. Khi đăng ký, bạn cung cấp thông tin chính xác và tự bảo mật mật khẩu; thông báo ngay cho cửa hàng nếu phát hiện tài khoản bị sử dụng trái phép.</p>
<h2>3. Thông tin sản phẩm</h2>
<ul>
<li>Thông tin, hình ảnh, thành phần, công dụng được cung cấp <b>theo công bố của nhà sản xuất</b>. Hình ảnh có thể khác thực tế ở màu sắc, mẫu bao bì theo lô sản xuất.</li>
<li><b>Thực phẩm bảo vệ sức khoẻ không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.</b> Vui lòng đọc kỹ hướng dẫn sử dụng; người có bệnh lý, phụ nữ mang thai, cho con bú nên hỏi ý kiến bác sĩ trước khi dùng.</li>
<li>Bảo quản sản phẩm theo hướng dẫn trên bao bì; kiểm tra hạn sử dụng trước khi dùng.</li>
</ul>
<h2>4. Giá, đặt hàng và giao kết hợp đồng</h2>
<ul>
<li>Giá niêm yết bằng Đồng Việt Nam. Tổng tiền phải trả (gồm phí giao hàng) được hiển thị trước khi bạn bấm Đặt hàng.</li>
<li>Đơn hàng trên website là đề nghị giao kết hợp đồng của bạn. <b>Hợp đồng được giao kết khi cửa hàng xác nhận đơn</b> qua điện thoại / tin nhắn.</li>
<li>Trường hợp giá hoặc thông tin bị hiển thị sai rõ ràng do lỗi kỹ thuật, cửa hàng sẽ liên hệ để bạn chọn mua theo giá đúng hoặc huỷ đơn miễn phí.</li>
<li>Mã giảm giá áp dụng theo điều kiện công bố kèm theo mã, không quy đổi thành tiền mặt.</li>
</ul>
<h2>5. Giao hàng, thanh toán, đổi trả</h2>
<p>Thực hiện theo <a href="/trang/chinh-sach-giao-hang">Chính sách giao hàng</a>, <a href="/trang/chinh-sach-thanh-toan">Chính sách thanh toán</a>, <a href="/trang/chinh-sach-doi-tra">Chính sách đổi trả</a> – là một phần không tách rời của Điều khoản này.</p>
<h2>6. Hành vi bị cấm</h2>
<p>Đặt hàng giả mạo, sử dụng thông tin của người khác, can thiệp trái phép vào hệ thống, sao chép nội dung / hình ảnh của website vì mục đích thương mại khi chưa được phép.</p>
<h2>7. Quyền sở hữu trí tuệ</h2>
<p>Nội dung, giao diện, hình ảnh do cửa hàng tạo ra thuộc quyền của cửa hàng; nhãn hiệu sản phẩm thuộc về chủ sở hữu tương ứng.</p>
<h2>8. Dữ liệu cá nhân</h2>
<p>Được xử lý theo <a href="/trang/chinh-sach-bao-mat">Chính sách bảo mật</a>.</p>
<h2>9. Giải quyết tranh chấp và luật áp dụng</h2>
<p>Điều khoản được điều chỉnh bởi pháp luật Việt Nam. Tranh chấp được ưu tiên giải quyết bằng thương lượng theo <a href="/trang/giai-quyet-khieu-nai">Chính sách giải quyết khiếu nại</a>; không thành, các bên có quyền yêu cầu hoà giải, trọng tài hoặc khởi kiện tại Toà án có thẩm quyền theo quy định của pháp luật.</p>
<h2>10. Sửa đổi</h2>
<p>Cửa hàng có thể cập nhật Điều khoản; nội dung mới có hiệu lực kể từ khi đăng trên website và không áp dụng ngược với đơn hàng đã được xác nhận trước đó. Cập nhật lần cuối: 01/12/2026.</p>` },

  {
    slug: 'giai-quyet-khieu-nai', title: 'Giải quyết khiếu nại', content: `
<p>Chúng tôi tôn trọng mọi phản hồi và giải quyết khiếu nại của khách hàng nhanh chóng, minh bạch, theo Luật Bảo vệ quyền lợi người tiêu dùng.</p>
<h2>1. Kênh tiếp nhận</h2>
<ul>
<li>Hotline / Zalo: <b>{hotline}</b> ({hours})</li>
<li>Email: <b>{email}</b></li>
<li>Form liên hệ: <a href="/trang/lien-he">trang Liên hệ</a></li>
<li>Trực tiếp tại: {address}</li>
</ul>
<h2>2. Quy trình và thời hạn</h2>
<ol>
<li><b>Tiếp nhận</b>: bạn cung cấp mã đơn, số điện thoại, nội dung khiếu nại, hình ảnh / video (nếu có). Chúng tôi xác nhận đã tiếp nhận trong vòng <b>24 giờ làm việc</b>.</li>
<li><b>Xác minh</b>: kiểm tra thông tin đơn hàng, sản phẩm, làm việc với đơn vị vận chuyển / nhà sản xuất nếu cần.</li>
<li><b>Phản hồi phương án</b> (đổi hàng, giao bù, hoàn tiền, bồi thường) trong vòng <b>7 ngày làm việc</b> kể từ khi tiếp nhận đủ thông tin; trường hợp phức tạp sẽ thông báo rõ thời gian dự kiến.</li>
<li><b>Thực hiện</b> phương án đã thống nhất và thông báo kết quả cho bạn.</li>
</ol>
<h2>3. Nếu bạn chưa hài lòng</h2>
<p>Bạn có quyền yêu cầu tổ chức xã hội tham gia bảo vệ quyền lợi người tiêu dùng (Hội Bảo vệ người tiêu dùng) hỗ trợ, gửi yêu cầu đến cơ quan quản lý nhà nước về bảo vệ quyền lợi người tiêu dùng, hoặc lựa chọn hoà giải, trọng tài, khởi kiện tại Toà án theo quy định của pháp luật. Tổng đài tư vấn, hỗ trợ người tiêu dùng quốc gia: <b>1800 6838</b>.</p>
<p>Cửa hàng cam kết không gây khó khăn, không trả đũa khách hàng khi khiếu nại, và bảo mật thông tin trong quá trình giải quyết.</p>
${SELLER}` },
];
module.exports.BANNER = BANNER;
