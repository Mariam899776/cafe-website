// The booking page. It reads the spaces, the opening hours and the free hours from the
// server, and it lets the server work out the price and confirm the slot.
const IMG = window.CC_IMG || {};

// Same origin on the deployed site; the GitHub Pages copy points at the API origin.
const API_ORIGIN = document.documentElement.dataset.api || '';
const API = API_ORIGIN && API_ORIGIN.indexOf('__') !== 0 ? API_ORIGIN : '';

const MESSAGES = {
  name: 'Enter your name.',
  bad_phone: 'Enter a valid Egyptian mobile number.',
  bad_date: 'Please choose a booking date.',
  past_date: 'That date has passed. Choose today or later.',
  too_far: 'Bookings open 90 days ahead.',
  bad_time: 'Choose a start time.',
  time_passed: 'That time has already passed today.',
  closed: 'The cafe takes bookings between 8:00 and midnight.',
  past_closing: 'That booking would run past closing time.',
  too_many_people: 'That is more people than this space holds.',
  bad_hours: 'Choose how many hours you need.',
  slot_taken: 'That time was just taken. Pick another.',
  rate_limited: 'Too many attempts from this connection. Try again later or call the cafe.',
  too_many_for_phone: 'There are already several requests from this number today. Please call the cafe.',
  unknown_room: 'That booking type is not available.',
  network: 'Could not reach the server. Please try again.'
};

// The page opens on the private room: it is the one people book for meetings.
const state = { rooms: [], room: 'room', slots: [], start: null, settings: null };

const money = (n) => Number(n).toLocaleString('en-GB');

async function api(path, options) {
  const res = await fetch(API + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  let body = null;
  try { body = await res.json(); } catch (e) { body = null; }
  if (!res.ok) {
    const error = new Error((body && body.error) || 'network');
    error.status = res.status;
    error.body = body;
    throw error;
  }
  return body;
}

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const selectedRoom = () => state.rooms.find((room) => room.slug === state.room);
const isWholeDay = (room) => room && room.priceDay != null && room.priceHour == null;

// Only a preview: the server sends the real total when the booking is made.
function previewTotal() {
  const room = selectedRoom();
  if (!room) return 0;
  if (isWholeDay(room)) return room.priceDay;
  const hours = Math.max(1, Math.min(12, parseInt(CC.$('hours').value, 10) || 1));
  return (room.priceHour || 0) * hours;
}

function priceLabel(room) {
  if (isWholeDay(room)) return money(room.priceDay) + ' EGP · whole day';
  return money(room.priceHour) + ' EGP/hour';
}

function renderRooms() {
  const wrap = CC.$('rooms');
  wrap.textContent = '';
  for (const room of state.rooms) {
    const button = CC.el('button', 'opt' + (room.slug === state.room ? ' sel' : ''));
    button.type = 'button';
    const img = CC.el('img');
    img.src = IMG[room.imageKey] || IMG.workspace || '';
    img.alt = '';
    button.appendChild(img);
    const box = CC.el('div', 'cb');
    box.appendChild(CC.el('h3', '', room.name.en));
    box.appendChild(CC.el('p', '', room.desc.en));
    box.appendChild(CC.el('span', 'price', priceLabel(room)));
    button.appendChild(box);
    button.onclick = () => { state.room = room.slug; renderRooms(); calc(); loadSlots(); };
    wrap.appendChild(button);
  }
}

function calc() {
  const room = selectedRoom();
  if (!room) return;
  CC.$('hoursL').style.display = isWholeDay(room) ? 'none' : '';
  CC.$('people').max = room.maxPeople;
  if (Number(CC.$('people').value) > room.maxPeople) CC.$('people').value = room.maxPeople;
  CC.$('totalv').textContent = money(previewTotal());
}

function renderSlots() {
  const box = CC.$('slots');
  box.textContent = '';
  if (!state.slots.length) {
    box.appendChild(CC.el('span', 'slotnote', 'No free times left that day. Try another date.'));
    return;
  }
  for (const slot of state.slots) {
    const button = CC.el('button', 'slot' + (state.start === slot.time ? ' sel' : ''), slot.time);
    button.type = 'button';
    button.disabled = !slot.available;
    button.onclick = () => { state.start = slot.time; renderSlots(); };
    box.appendChild(button);
  }
}

async function loadSlots() {
  const room = selectedRoom();
  if (!room) return;
  const day = CC.$('date').value;
  const hours = isWholeDay(room) ? 1 : Math.max(1, Math.min(12, parseInt(CC.$('hours').value, 10) || 1));
  state.slots = [];
  state.start = null;
  const box = CC.$('slots');
  box.textContent = '';
  box.appendChild(CC.el('span', 'slotnote', 'Loading times…'));
  try {
    const data = await api('/api/availability?room=' + encodeURIComponent(room.slug) + '&date=' + day + '&hours=' + hours);
    state.slots = data.slots;
    const firstFree = state.slots.find((slot) => slot.available);
    state.start = firstFree ? firstFree.time : null;
    renderSlots();
  } catch (err) {
    box.textContent = '';
    box.appendChild(CC.el('span', 'slotnote', 'Times are unavailable right now.'));
  }
}

function showTicket(booking) {
  CC.$('bookForm').hidden = true;
  CC.$('ticket').hidden = false;
  CC.$('tRef').textContent = booking.ref;
  CC.$('tLine').textContent = [booking.room.name.en, booking.date + ' · ' + booking.start,
    booking.hours + ' hours', booking.people + ' people', booking.total + ' EGP'].join(' · ');
  const message = ['Coffee Corner booking ' + booking.ref, booking.room.name.en,
    booking.date + ' ' + booking.start, booking.people + ' people', booking.total + ' EGP'].join('\n');
  CC.$('tWa').href = 'https://wa.me/' + (state.settings ? state.settings.whatsapp : '201021314935') + '?text=' + encodeURIComponent(message);
}

function showError(code) {
  CC.$('err').textContent = MESSAGES[code] || MESSAGES.network;
}

CC.$('hours').addEventListener('input', () => { calc(); loadSlots(); });
CC.$('date').addEventListener('change', () => { calc(); loadSlots(); });
CC.$('people').addEventListener('input', calc);
CC.$('again').addEventListener('click', () => {
  CC.$('ticket').hidden = true;
  CC.$('bookForm').hidden = false;
  CC.$('err').textContent = '';
  loadSlots();
});

CC.$('bookForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  CC.$('err').textContent = '';
  const room = selectedRoom();
  if (!room) return;
  const name = CC.$('name').value.trim();
  const phone = CC.$('phone').value.replace(/[\s-]/g, '');
  const day = CC.$('date').value;
  const people = parseInt(CC.$('people').value, 10) || 0;
  const hours = isWholeDay(room) ? null : Math.max(1, Math.min(12, parseInt(CC.$('hours').value, 10) || 1));

  if (name.length < 2) return showError('name');
  if (!/^(\+20|0020|0)?1[0125]\d{8}$/.test(phone)) return showError('bad_phone');
  if (!day) return showError('bad_date');
  if (!state.start) return showError('bad_time');
  if (people < 1 || people > room.maxPeople) return showError('too_many_people');

  const button = event.target.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    const data = await api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({ room: room.slug, name, phone, date: day, start: state.start, hours, people })
    });
    state.settings = { whatsapp: data.booking.whatsapp };
    showTicket(data.booking);
  } catch (err) {
    const code = err.body && err.body.error;
    showError(code || 'network');
    if (code === 'slot_taken') loadSlots();
  } finally {
    button.disabled = false;
  }
});

// Start: settings first so the hours match the cafe's own, then the spaces, then today's
// free hours.
(async function start() {
  const iso = today();
  CC.$('date').min = iso;
  CC.$('date').value = iso;
  try {
    state.settings = await api('/api/settings');
  } catch (err) {
    state.settings = null;
  }
  try {
    const data = await api('/api/rooms');
    state.rooms = data.rooms;
    if (!state.rooms.find((room) => room.slug === state.room)) state.room = state.rooms[0] ? state.rooms[0].slug : null;
  } catch (err) {
    CC.$('offline').hidden = false;
    CC.$('offline').textContent = 'Online booking is not available right now. ';
    const link = document.createElement('a');
    link.href = 'https://wa.me/201021314935';
    link.textContent = 'Ask on WhatsApp instead.';
    CC.$('offline').appendChild(link);
    CC.$('bookForm').hidden = true;
  }
  renderRooms();
  calc();
  if (state.rooms.length) loadSlots();
  CC.init();
})();
