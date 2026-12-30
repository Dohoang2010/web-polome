// Hình trang trí động trang Tháng mua sắm (views/partials/sale-nen.ejs, CSS public/css/sale-nam.css): vẽ bằng SVG, không tải ảnh.
// Trên hình chỉ ghi "SALE", "%", "QUÀ" – không ghi mức giảm cụ thể để khỏi sai chương trình.
const chu = (x, y, s, t, m) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="900" fill="${m}">${t}</text>`;
const no = (x, m1, m2) => `<path d="M${x} 44c-30-40-66-22-46-2 12 11 46 2 46 2z" fill="${m1}"/><path d="M${x} 44c30-40 66-22 46-2-12 11-46 2-46 2z" fill="${m2}"/><circle cx="${x}" cy="42" r="8" fill="${m1}"/>`;
// Hộp quà: nắp bật lên hạ xuống, sao bay ra
const qua = (c, [than, toi, nap, no1, no2]) => `<svg class="${c}" viewBox="0 0 160 170" aria-hidden="true"><g class="sl-sao"><path d="M52 44l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#FFD23F"/><path d="M108 36l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff"/><circle cx="80" cy="44" r="5" fill="#FF8FA3"/></g>
<rect x="18" y="76" width="124" height="88" rx="8" fill="${than}"/><path d="M98 76h36a8 8 0 0 1 8 8v72a8 8 0 0 1-8 8H98z" fill="${toi}"/><rect x="68" y="76" width="24" height="88" fill="${no1}"/><g class="sl-nap"><rect x="10" y="52" width="140" height="32" rx="7" fill="${nap}"/><rect x="66" y="52" width="28" height="32" fill="${no1}"/>${no(80, no1, no2)}</g></svg>`;
const VANG = ['#FFC933', '#F7A823', '#FFD966', '#D7263D', '#F0485B'], DO = ['#E23145', '#C41E33', '#F0485B', '#FFD23F', '#FFE58A'], TRANG = ['#FFF6EC', '#FFE3CC', '#FFFFFF', '#FF7A2F', '#FF9A5C'];
// Tag giá treo dây
const tag = (c, m1, m2, t) => `<svg class="${c}" viewBox="0 0 110 190" aria-hidden="true"><path d="M55 -260v318" stroke="${m2}" stroke-width="2.5"/><path d="M55 46l42 34v92a10 10 0 0 1-10 10H23a10 10 0 0 1-10-10V80z" fill="${m1}"/><path d="M55 58l33 27v82a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6V85z" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="5 4" opacity=".75"/><circle cx="55" cy="74" r="7" fill="#FFF6EC" stroke="${m2}" stroke-width="2.5"/>${t === '%' ? chu(55, 144, 58, '%', '#fff') : chu(55, 124, 27, t, '#fff') + `<path d="M34 140h42M42 152h26" stroke="#FFE58A" stroke-width="5" stroke-linecap="round"/>`}</svg>`;
// Huy hiệu giảm giá hình sao nổ
const rang = Array.from({ length: 32 }, (_, i) => { const a = i * Math.PI / 16, r = i % 2 ? 50 : 60; return `${(64 + r * Math.cos(a)).toFixed(1)},${(64 + r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const huy = (c, m1, m2, t) => `<svg class="${c}" viewBox="0 0 128 128" aria-hidden="true"><polygon class="sl-rang" points="${rang}" fill="${m1}"/><circle cx="64" cy="64" r="42" fill="${m2}"/><circle cx="64" cy="64" r="37" fill="none" stroke="#fff" stroke-width="1.8" stroke-dasharray="4 4" opacity=".8"/>${t === '%' ? chu(64, 82, 52, '%', '#fff') : chu(64, 73, 25, t, '#fff')}</svg>`;
// Túi mua sắm, đồng xu
const tui = (c) => `<svg class="${c}" viewBox="0 0 130 160" aria-hidden="true"><path d="M42 60V40a23 23 0 0 1 46 0v20" fill="none" stroke="#9A3412" stroke-width="6" stroke-linecap="round"/><path d="M14 50h102l9 96a9 9 0 0 1-9 10H14a9 9 0 0 1-9-10z" fill="#FF7A2F"/><path d="M88 50h28l9 96a9 9 0 0 1-9 10H92z" fill="#EA5F14"/><circle cx="42" cy="66" r="5" fill="#9A3412"/><circle cx="88" cy="66" r="5" fill="#9A3412"/>${chu(62, 120, 32, 'SALE', '#fff')}</svg>`;
const xu = (c) => `<svg class="${c}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#F7A823"/><circle cx="32" cy="32" r="23" fill="#FFD23F"/>${chu(32, 41, 26, '₫', '#B45309')}</svg>`;
const bay = [qua('', DO), huy('', '#FF7A2F', '#D7263D', '%'), xu(''), tag('', '#D7263D', '#9A3412', '%'), qua('', VANG), xu(''), huy('', '#FFC933', '#E8590C', 'SALE'), tui(''), qua('', TRANG), tag('', '#F08C00', '#9A3412', 'SALE')];

module.exports = {
  nen: `<div class="sl-nen" aria-hidden="true"><i class="sl-tia"></i>${bay.map((s, i) => `<span class="sl-bay sl-bay--${i + 1}">${s}</span>`).join('')}
<div class="sl-ben sl-ben--t">${tag('sl-treo sl-treo--1', '#D7263D', '#9A3412', 'SALE')}${tag('sl-treo sl-treo--2', '#F08C00', '#9A3412', '%')}${huy('sl-huy', '#FFC933', '#D7263D', '%')}${qua('sl-qua', DO)}</div>
<div class="sl-ben sl-ben--p">${tag('sl-treo sl-treo--1', '#F08C00', '#9A3412', '%')}${tag('sl-treo sl-treo--2', '#D7263D', '#9A3412', 'QUÀ')}${tui('sl-huy')}${qua('sl-qua', VANG)}</div></div>`,
  bia: `<div class="sl-bia" aria-hidden="true">${huy('sl-bia-h', '#FFC933', '#D7263D', '%')}${qua('sl-bia-1', VANG)}${qua('sl-bia-2', TRANG)}${qua('sl-bia-3', DO)}</div>`,
};
