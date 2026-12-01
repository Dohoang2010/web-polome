// Dữ liệu GIẢ dùng chung cho kiểm thử (không phải sản phẩm thật của Polome). File này không chứa bài kiểm thử.
import { parseTime } from '../server/util.js';

export const T = (s) => parseTime(s);                    // '2026-12-05T10:00' = giờ Việt Nam
export const NOW = T('2026-12-05T10:00');

export const SP = [
  { id: 1, name: 'Miến gà thử', slug: 'mien-ga-thu', price: 100000, stock: 50 },
  { id: 2, name: 'Nước dinh dưỡng thử', slug: 'nuoc-thu', price: 15000, stock: 500,
    variants: [{ label: 'Gói lẻ', price: 15000 }, { label: 'Thùng 24 gói', price: 330000 }, { label: '2 thùng', price: 650000 }] },
  { id: 3, name: 'Rong biển thử', slug: 'rong-bien-thu', price: 45000, stock: 100, compareAt: 55000 },
  { id: 4, name: 'Sữa thử', slug: 'sua-thu', price: 420000, stock: 20 },
  { id: 5, name: 'Quà gói sốt thử', slug: 'qua-sot-thu', price: 20000, stock: 30 },
  { id: 6, name: 'Hàng đã ẩn', slug: 'an', price: 10000, hidden: true },
  { id: 7, name: 'Hàng hết', slug: 'het', price: 10000, stock: 0 },
];

export const flash = (x = {}) => ({ id: 'fs1', name: 'Flash thử', start: T('2026-12-05T00:00'), end: T('2026-12-06T00:00'), dailyFrom: '', dailyTo: '',
  items: [{ productId: 1, variant: null, pct: 10, price: null }], off: false, eventId: '', showOnHome: true, ...x });

export const coupon = (x = {}) => ({ code: 'G10', name: '', scope: 'shop', type: 'percent', value: 10, max: 0, min: 0, start: null, end: null, products: [],
  firstOrderOnly: false, totalLimit: 0, oncePerCustomer: false, description: '', off: false, ...x });

export const gift = (x = {}) => ({ id: 'qt1', name: 'Quà thử', start: T('2026-12-01T00:00'), end: T('2026-12-31T00:00'), off: false, kind: 'amount', scope: 'products',
  tiers: [{ min: 1000000, qty: 1 }, { min: 2000000, qty: 2 }], mainProducts: [4], exclude: [], unit: '', keyword: '', factors: {},
  giftName: 'hộp quà thử', giftOptions: [{ label: 'hộp quà thử', productId: null }], giftValue: 0, stack: false, orDiscountPct: 0, newCustomersOnly: false, eventId: '', description: '', ...x });

export const combo = (x = {}) => ({ id: 'cb1', name: 'Combo thử', items: [{ productId: 1, variant: null, qty: 1 }, { productId: 3, variant: null, qty: 2 }], price: 160000, start: null, end: null, off: false, ...x });

export const ctx = (promo = {}, x = {}) => ({ now: NOW, products: SP, promo, shipping: { fee: 30000, freeshipMin: 500000 }, ...x });
