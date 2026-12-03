// Trang Đo chỉ số: tab Bé / Bố mẹ + công cụ tính cho bố mẹ (BMI chuẩn châu Á, cân nặng nên có, vòng eo, calo/ngày – Mifflin-St Jeor).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  document.querySelectorAll('[data-dcs-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-dcs-tab]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
    document.querySelectorAll('[data-dcs-pane]').forEach((p) => { p.hidden = p.dataset.dcsPane !== b.dataset.dcsTab; });
    history.replaceState(null, '', b.dataset.dcsTab === 'bo-me' ? '#bo-me' : location.pathname);
  }));
  if (location.hash === '#bo-me') { const t = $('[data-dcs-tab="bo-me"]'); if (t) t.click(); }
  const f = $('#bmForm'), out = $('#bmOut'); if (!f) return;
  const n = (v) => Number(String(v).replace(',', '.'));
  const r1 = (x) => (Math.round(x * 10) / 10).toLocaleString('vi-VN');
  const LV = [[18.5, 'Thiếu cân', '#2B7BB9', 'Nên ăn đủ bữa, bổ sung đạm và tinh bột tốt; nếu sụt cân không rõ lý do hãy đi khám.'],
    [23, 'Bình thường', '#2F7D4F', 'Tuyệt vời! Giữ chế độ ăn cân bằng và vận động đều đặn.'],
    [25, 'Thừa cân', '#D98A00', 'Nên giảm đồ ngọt, đồ chiên; tăng rau xanh và đi bộ 30 phút mỗi ngày.'],
    [30, 'Béo phì độ I', '#D9622B', 'Nên điều chỉnh ăn uống, tăng vận động và kiểm tra huyết áp, đường huyết định kỳ.'],
    [Infinity, 'Béo phì độ II', '#B42318', 'Nên gặp bác sĩ dinh dưỡng để có kế hoạch giảm cân an toàn.']];
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const sex = f.sex.value, age = n(f.age.value), h = n(f.h.value), w = n(f.w.value), waist = n(f.waist.value), act = n(f.act.value);
    if (!(age >= 18 && age <= 100) || !(h >= 120 && h <= 220) || !(w >= 30 && w <= 250)) {
      out.hidden = false; out.innerHTML = '<p class="bm-err">Bạn nhập tuổi (18–100), chiều cao (120–220 cm) và cân nặng (30–250 kg) nhé.</p>'; return;
    }
    const m = h / 100, bmi = w / (m * m), lv = LV.find((x) => bmi < x[0]);
    const lo = 18.5 * m * m, hi = 22.9 * m * m;
    const bmr = 10 * w + 6.25 * h - 5 * age + (sex === 'm' ? 5 : -161), tdee = bmr * act;
    const cut = sex === 'm' ? 90 : 80;
    const waistTxt = waist >= 40 ? (waist >= cut ? `<b style="color:#B42318">${r1(waist)} cm – cao hơn ngưỡng ${cut} cm</b>: mỡ bụng nhiều, tăng nguy cơ tim mạch, tiểu đường.` : `<b style="color:#2F7D4F">${r1(waist)} cm – dưới ngưỡng ${cut} cm</b>: tốt.`) : `Đo vòng eo ngang rốn; ${sex === 'm' ? 'nam' : 'nữ'} nên dưới ${cut} cm.`;
    const pos = Math.max(0, Math.min(100, (bmi - 15) / (35 - 15) * 100));
    out.hidden = false;
    out.innerHTML = `<div class="bm-bmi" style="--c:${lv[2]}"><span>BMI của ${sex === 'm' ? 'bố' : 'mẹ'}</span><b>${r1(bmi)}</b><em>${lv[1]}</em></div>
      <div class="bm-bar" aria-hidden="true"><i style="left:${pos}%"></i></div><div class="bm-scale" aria-hidden="true"><span>Thiếu</span><span>Bình thường</span><span>Thừa</span><span>Béo phì</span></div>
      <p class="bm-tip">${lv[3]}</p>
      <ul class="bm-list">
        <li><span>⚖️ Cân nặng nên có</span><b>${r1(lo)} – ${r1(hi)} kg</b>${w > hi ? `<small>Cần giảm khoảng ${r1(w - hi)} kg</small>` : w < lo ? `<small>Cần tăng khoảng ${r1(lo - w)} kg</small>` : '<small>Đang trong mức chuẩn</small>'}</li>
        <li><span>📏 Vòng eo</span><small>${waistTxt}</small></li>
        <li><span>🔥 Calo cần mỗi ngày</span><b>~${Math.round(tdee / 10) * 10} kcal</b><small>Giữ cân. Muốn giảm cân: khoảng ${Math.round((tdee - 500) / 10) * 10} kcal/ngày (giảm ~0,5 kg/tuần).</small></li>
        <li><span>💧 Nước nên uống</span><b>~${r1(w * 0.033)} lít/ngày</b></li>
      </ul>
      <p class="muted bm-note">Ngưỡng BMI theo WHO cho người châu Á (2000). Phụ nữ mang thai / cho con bú, người tập thể hình nhiều cơ không nên dùng BMI để đánh giá.</p>`;
    out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
})();
