// Bấm ảnh người dùng trong khối chương trình → xem lớn. Đóng: nút ✕, phím Esc hoặc bấm ra ngoài.
(function () {
  var d; document.addEventListener('click', function (e) {
    var n = e.target.closest('[data-xem-anh]'); if (!n || !window.HTMLDialogElement) return;
    if (!d) { d = document.createElement('dialog'); d.className = 'at-lon'; d.innerHTML = '<button type="button" aria-label="Đóng">✕</button><img alt=""><p></p>'; document.body.appendChild(d); d.addEventListener('click', function (x) { if (x.target.tagName !== 'IMG') d.close(); }); }
    var i = n.querySelector('img'); d.querySelector('img').src = i.src; d.querySelector('img').alt = i.alt; d.querySelector('p').textContent = n.getAttribute('data-xem-anh'); d.showModal();
  });
})();
