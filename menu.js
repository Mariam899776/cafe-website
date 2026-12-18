// The menu page. The items and prices come from the database so the owner can change
// them from the admin page; the list below is only used if the server cannot be reached.
const IMG = window.CC_IMG || {};
const API_ORIGIN = document.documentElement.dataset.api || '';
const API = API_ORIGIN && API_ORIGIN.indexOf('__') !== 0 ? API_ORIGIN : '';

// name, photo key, category, price
const FALLBACK = [
  ['Espresso', 'espresso', 'hot', 45], ['Cappuccino', 'cappuccino', 'hot', 65],
  ['Latte', 'latte', 'hot', 70], ['Mint Tea', 'tea', 'hot', 35],
  ['Iced Coffee', 'icedcoffee', 'cold', 75], ['Fresh Orange Juice', 'juice', 'cold', 55],
  ['Strawberry Smoothie', 'juice', 'cold', 70], ['Chocolate Cake', 'cake', 'sweet', 80],
  ['Strawberry Cheesecake', 'cheesecake', 'sweet', 90], ['Butter Croissant', 'croissant', 'sweet', 50],
  ['Chocolate Chip Cookies', 'cookies', 'sweet', 40]
];

const CATS = { all: 'All', hot: 'Hot', cold: 'Cold', sweet: 'Desserts' };
let cat = 'all';
let items = FALLBACK.map(([name, imageKey, category, price], i) => ({ id: i, name: { en: name }, imageKey, category, price }));

function render() {
  const filters = CC.$('filters');
  filters.textContent = '';
  for (const key in CATS) {
    const button = CC.el('button', key === cat ? 'on' : '', CATS[key]);
    button.type = 'button';
    button.onclick = () => { cat = key; render(); };
    filters.appendChild(button);
  }
  const grid = CC.$('grid');
  grid.textContent = '';
  for (const item of items) {
    if (cat !== 'all' && item.category !== cat) continue;
    const card = CC.el('article', 'card rv');
    const photo = CC.el('div', 'ph');
    const img = CC.el('img');
    img.src = IMG[item.imageKey] || IMG.espresso || '';
    img.alt = item.name.en;
    photo.appendChild(img);
    card.appendChild(photo);
    card.appendChild(CC.el('div', 'glare'));
    const box = CC.el('div', 'cb');
    box.appendChild(CC.el('h3', '', item.name.en));
    box.appendChild(CC.el('span', 'price', item.price + ' EGP'));
    card.appendChild(box);
    CC.tilt(card);
    card.onclick = () => CC.lightbox(img.src, item.name.en + ' · ' + item.price + ' EGP');
    grid.appendChild(card);
  }
  CC.reveal();
}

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
