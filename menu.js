// The menu page. The items and prices come from the database so the owner can change
// them from the admin page; the list below is only used if the server cannot be reached.
const IMG = window.CC_IMG || {};
const API_ORIGIN = document.documentElement.dataset.api || '';
const API = API_ORIGIN && API_ORIGIN.indexOf('__') !== 0 ? API_ORIGIN : '';

// name (en), name (ar), image key, category, price
const FALLBACK = [
  ['Espresso', 'إسبريسو', 'espresso', 'hot', 45], ['Cappuccino', 'كابتشينو', 'cappuccino', 'hot', 65],
  ['Latte', 'لاتيه', 'latte', 'hot', 70], ['Mint Tea', 'شاي بالنعناع', 'tea', 'hot', 35],
  ['Iced Coffee', 'آيس كوفي', 'icedcoffee', 'cold', 75], ['Fresh Orange Juice', 'عصير برتقال فريش', 'juice', 'cold', 55],
  ['Strawberry Smoothie', 'سموذي فراولة', 'juice', 'cold', 70], ['Chocolate Cake', 'كيكة شوكولاتة', 'cake', 'sweet', 80],
  ['Strawberry Cheesecake', 'تشيز كيك فراولة', 'cheesecake', 'sweet', 90], ['Butter Croissant', 'كرواسون زبدة', 'croissant', 'sweet', 50],
  ['Chocolate Chip Cookies', 'كوكيز شوكولاتة', 'cookies', 'sweet', 40]
];

const CATS = { all: ['الكل', 'All'], hot: ['ساخن', 'Hot'], cold: ['بارد', 'Cold'], sweet: ['حلويات', 'Desserts'] };
let cat = 'all';
let items = FALLBACK.map(([en, ar, imageKey, category, price], i) => ({ id: i, name: { en, ar }, imageKey, category, price }));

CC.dict.menu_h = ['المنيو', 'Menu'];
CC.dict.menu_p = ['دوس على أي صنف تشوفه أكبر.', 'Tap any item to see it bigger.'];

function render() {
  const filters = CC.$('filters');
  filters.textContent = '';
  for (const key in CATS) {
    const b = CC.el('button', key === cat ? 'on' : '', CATS[key][CC.lang]);
    b.type = 'button';
    b.onclick = () => { cat = key; render(); };
    filters.appendChild(b);
  }
  const grid = CC.$('grid');
  grid.textContent = '';
  for (const item of items) {
    if (cat !== 'all' && item.category !== cat) continue;
    const card = CC.el('article', 'card rv');
    const ph = CC.el('div', 'ph');
    const img = CC.el('img');
    img.src = IMG[item.imageKey] || IMG.espresso || '';
    img.alt = item.name[CC.lang ? 'en' : 'ar'];
    ph.appendChild(img);
    card.appendChild(ph);
    card.appendChild(CC.el('div', 'glare'));
    const box = CC.el('div', 'cb');
    box.appendChild(CC.el('h3', '', item.name[CC.lang ? 'en' : 'ar']));
    box.appendChild(CC.el('span', 'price', item.price + ' ' + CC.dict.egp[CC.lang]));
    card.appendChild(box);
    CC.tilt(card);
    card.onclick = () => CC.lightbox(img.src, item.name[CC.lang ? 'en' : 'ar'] + ' · ' + item.price + ' ' + CC.dict.egp[CC.lang]);
    grid.appendChild(card);
  }
  CC.reveal();
}

CC.onLang.push(render);

(async function start() {
  try {
    const res = await fetch(API + '/api/menu');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.items) && data.items.length) items = data.items;
    }
  } catch (err) {
    // Keep the saved copy on screen; the page still works.
  }
  CC.init();
  render();
})();
