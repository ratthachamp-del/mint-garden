// ระบบสลับภาษา ไทย ⇄ อังกฤษ
// หลักการ: ข้อความต้นฉบับในหน้าเว็บเป็นภาษาไทย → ค้นคำแปลจากพจนานุกรม (i18n-en.js)
// ใช้ได้ทั้งกับข้อความในหน้า ข้อความที่สร้างทีหลังด้วย JS (MutationObserver) และ attribute เช่น alt/placeholder
import { EN } from './i18n-en.js';
import { ZH } from './i18n-zh.js';
import { JA } from './i18n-ja.js';

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const DICT = { en: EN, zh: ZH, ja: JA };
const RULES = {
  en: [
    [/^(\d[\d,]*)\s*ตร\.ม\.$/, (m, n) => `${n} sq.m.`],
    [/^(\d+)\s*วัน$/, (m, n) => `${n} ${n === '1' ? 'day' : 'days'}`],
  ],
  zh: [
    [/^(\d[\d,]*)\s*ตร\.ม\.$/, (m, n) => `${n} 平方米`],
    [/^(\d+)\s*วัน$/, (m, n) => `${n} 天`],
  ],
  ja: [
    [/^(\d[\d,]*)\s*ตร\.ม\.$/, (m, n) => `${n}㎡`],
    [/^(\d+)\s*วัน$/, (m, n) => `${n}日間`],
  ],
};
const HTML_LANG = { th: 'th', en: 'en', zh: 'zh-CN', ja: 'ja' };
const ATTRS = ['alt', 'placeholder', 'aria-label', 'title'];
const THAI = /[\u0E00-\u0E7F]/;

const META_EN = {
  title: 'Mint Supatida Landscape Design | Garden Design, English Gardens, Artificial Turf, Tiling, Tree Planting, Soil Subsidence Repair',
  description: 'Mint Supatida (Supatida Somkaeo) offers complete garden design: English gardens, artificial turf, outdoor tiling, tree planting of all kinds and soil-subsidence repair. Meticulous work, honest prices. Call 097-017-2072 or LINE: supatida_mint',
  ogTitle: 'Mint Supatida Landscape Design | Turn an ordinary space into a dream garden',
  ogDescription: 'Complete garden services: English gardens, artificial turf, tiling, tree planting and soil-subsidence repair, by Supatida Somkaeo. Call 097-017-2072',
};

const META_ZH = {
  title: 'Mint Supatida 园林设计 | 庭院设计、英式花园、人造草坪、铺砖、植树、地基塌陷修复',
  description: 'Mint Supatida（Supatida Somkaeo）提供一站式庭院设计：英式花园、人造草坪、户外铺砖、各类树木种植和地基塌陷修复。工艺精细，价格公道。电话 097-017-2072，LINE：supatida_mint',
  ogTitle: 'Mint Supatida 园林设计 | 将普通空间变成梦想花园',
  ogDescription: '一站式庭院服务：英式花园、人造草坪、铺砖、植树和地基塌陷修复，由 Supatida Somkaeo 提供。电话 097-017-2072',
};
const META_JA = {
  title: 'Mint Supatida ガーデンデザイン | 庭のデザイン、イングリッシュガーデン、人工芝、タイル張り、植栽、地盤沈下補修',
  description: 'Mint Supatida（Supatida Somkaeo）は、イングリッシュガーデン、人工芝、屋外タイル、あらゆる植栽、地盤沈下の補修まで、トータルな庭づくりを提供します。丁寧な施工と誠実な価格。電話 097-017-2072、LINE：supatida_mint',
  ogTitle: 'Mint Supatida ガーデンデザイン | ありふれた空間を、夢の庭に',
  ogDescription: 'イングリッシュガーデン、人工芝、タイル張り、植栽、地盤沈下補修までトータルに。Supatida Somkaeo が対応します。電話 097-017-2072',
};
const METAS = { en: META_EN, zh: META_ZH, ja: META_JA };

let lang = 'th';
const origText = new WeakMap(); // text node -> ข้อความไทยต้นฉบับ
const origAttr = new WeakMap(); // element -> { attr: ข้อความไทยต้นฉบับ }
const origMeta = {};

function lookup(raw) {
  const key = norm(raw);
  if (!key || !THAI.test(key) || lang === 'th') return null;
  const hit = DICT[lang][key];
  if (hit) return hit;
  for (const [re, fn] of RULES[lang]) if (re.test(key)) return key.replace(re, fn);
  return null;
}

function doText(node) {
  const p = node.parentElement;
  if (!p || p.closest('script,style,textarea')) return;
  if (lang !== 'th') {
    const orig = origText.has(node) && !THAI.test(node.nodeValue) ? origText.get(node) : node.nodeValue;
    const t = lookup(orig);
    if (t) {
      origText.set(node, orig);
      node.nodeValue = orig.match(/^\s*/)[0] + t + orig.match(/\s*$/)[0];
    }
  } else if (origText.has(node)) {
    node.nodeValue = origText.get(node);
  }
}

function doAttrs(el) {
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const saved = origAttr.get(el) || {};
    if (lang !== 'th') {
      const cur = el.getAttribute(a);
      const orig = a in saved && !THAI.test(cur) ? saved[a] : cur;
      const t = lookup(orig);
      if (t) {
        saved[a] = orig;
        origAttr.set(el, saved);
        if (cur !== t) el.setAttribute(a, t);
      }
    } else if (a in saved) {
      if (el.getAttribute(a) !== saved[a]) el.setAttribute(a, saved[a]);
    }
  }
}

function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) doText(n);
  if (root.matches?.('[alt],[placeholder],[aria-label],[title]')) doAttrs(root);
  root.querySelectorAll('[alt],[placeholder],[aria-label],[title]').forEach(doAttrs);
}

function setMeta() {
  const set = (sel, attr, key) => {
    const el = document.querySelector(sel);
    if (!el) return;
    if (!(key in origMeta)) origMeta[key] = el.getAttribute(attr);
    el.setAttribute(attr, lang === 'th' ? origMeta[key] : METAS[lang][key]);
  };
  set('meta[name="description"]', 'content', 'description');
  set('meta[property="og:title"]', 'content', 'ogTitle');
  set('meta[property="og:description"]', 'content', 'ogDescription');
  if (!('title' in origMeta)) origMeta.title = document.title;
  document.title = lang === 'th' ? origMeta.title : METAS[lang].title;
  document.documentElement.lang = HTML_LANG[lang];
}

const SHORT = { th: 'TH', en: 'EN', zh: '中文', ja: '日本語' };

function updateButtons() {
  document.querySelectorAll('[data-lang-switch]').forEach((b) => {
    const cur = b.querySelector('[data-lang-current]');
    if (cur) cur.textContent = SHORT[lang];
    b.querySelectorAll('[data-lang]').forEach((o) => {
      const on = o.dataset.lang === lang;
      o.classList.toggle('is-on', on);
      o.setAttribute('aria-selected', String(on));
    });
  });
}

function closeMenus() {
  document.querySelectorAll('[data-lang-switch]').forEach((b) => {
    const menu = b.querySelector('.lang-dd-menu');
    if (menu) menu.hidden = true;
    b.querySelector('.lang-dd-btn')?.setAttribute('aria-expanded', 'false');
  });
}

export function getLang() { return lang; }

export function setLang(next, persist = true) {
  lang = ['en', 'zh', 'ja'].includes(next) ? next : 'th';
  walk(document.body);
  setMeta();
  updateButtons();
  if (persist) { try { localStorage.setItem('lang', lang); } catch (e) { /* ignore */ } }
}

export function initI18n() {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) { /* ignore */ }
  const q = new URLSearchParams(location.search).get('lang');
  const ok = ['th', 'en', 'zh', 'ja'];
  const start = ok.includes(q) ? q : saved;

  document.querySelectorAll('[data-lang-switch]').forEach((b) => {
    const btn = b.querySelector('.lang-dd-btn');
    const menu = b.querySelector('.lang-dd-menu');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      closeMenus();
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    b.querySelectorAll('[data-lang]').forEach((o) => {
      const pick = () => { setLang(o.dataset.lang); closeMenus(); btn.focus(); };
      o.addEventListener('click', pick);
      o.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
    });
  });
  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

  // เนื้อหาที่ JS สร้างทีหลัง (บริการ/ผลงาน/รีวิว/หน้าต่างรายละเอียด) แปลให้อัตโนมัติเมื่ออยู่โหมดอังกฤษ
  new MutationObserver((muts) => {
    if (lang === 'th') return;
    for (const m of muts) {
      if (m.type === 'attributes') doAttrs(m.target);
      else m.addedNodes.forEach((n) => walk(n));
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ATTRS });

  updateButtons();
  if (start && start !== 'th' && ok.includes(start)) setLang(start, false);
}
