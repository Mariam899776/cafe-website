// The booking page. It reads the rooms, the opening hours and the free slots from the
// server, and it lets the server work out the price and confirm the slot.
// Photos live in img.js and are picked by the room's image key.
const IMG = window.CC_IMG || {};

// Same-origin on the deployed site; the GitHub Pages copy points at the API origin.
const API_ORIGIN = document.documentElement.dataset.api || '';
const API = API_ORIGIN && API_ORIGIN.indexOf('__') !== 0 ? API_ORIGIN : '';

const D = CC.dict;
Object.assign(D, {
  b_h: ['احجز روم أو ترابيزة', 'Book a room or desk'],
  b_p: ['واي فاي سريع، شواحن، وهدوء. اختار نوع الحجز وابعت الطلب.', 'Fast Wi-Fi, power outlets and quiet. Pick a booking type and send your request.'],
  p1: ['📶 واي فاي سريع', '📶 Fast Wi-Fi'], p2: ['🔌 شواحن', '🔌 Power outlets'],
  p3: ['🤫 منطقة هادية', '🤫 Quiet zone'], p4: ['🖨️ طباعة', '🖨️ Printing'],
  f_name: ['الاسم', 'Name'], f_phone: ['رقم الموبايل', 'Mobile number'], f_date: ['التاريخ', 'Date'],
  f_start: ['وقت البداية', 'Start time'], f_hours: ['عدد الساعات', 'Hours'], f_people: ['عدد الأشخاص', 'People'],
  f_loading: ['جاري تحميل المواعيد…', 'Loading times…'],
  f_noslots: ['مفيش مواعيد فاضية في اليوم ده. جرّب يوم تاني.', 'No free times left that day. Try another day.'],
  total: ['الإجمالي', 'Total'], send: ['أكّد الحجز', 'Confirm booking'],
  note: ['الحجز بيتسجل عندنا على طول، والكافيه بيكلمك لو محتاج يأكد أي حاجة. الدفع في الكافيه.', 'Your booking is saved straight away and the cafe calls you if anything needs confirming. Pay at the cafe.'],
  ok_h: ['تم الحجز', 'Booked'], ok_p: ['احتفظ بالرقم ده. الكافيه شايف الحجز.', 'Keep this reference. The cafe can see your booking.'],
  ok_wa: ['ابعت التفاصيل على واتساب', 'Send the details on WhatsApp'], ok_again: ['احجز تاني', 'Book another'],
  per_hour: ['/ساعة', '/hour'], per_day: ['اليوم كله', 'whole day'],
  offline: ['الحجز الأونلاين مش متاح دلوقتي. تقدر تطلب على واتساب.', 'Online booking is not available right now. You can still ask on WhatsApp.'],
  pick_slot: ['اختار وقت', 'Choose a time']
});

const E = {
  name: ['اكتب اسمك', 'Enter your name'],
  bad_phone: ['رقم موبايل مصري غير صحيح', 'Invalid Egyptian mobile number'],
  bad_date: ['اختار تاريخ الحجز', 'Please choose a booking date'],
  past_date: ['التاريخ ده عدّى، اختار النهاردة أو بعده', 'That date has passed. Choose today or later.'],
  too_far: ['الحجز متاح 90 يوم للأمام', 'Bookings open 90 days ahead.'],
  bad_time: ['اختار وقت البداية', 'Choose a start time'],
  time_passed: ['الوقت ده عدّى النهاردة', 'That time has already passed today.'],
  closed: ['الكافيه بياخد حجوزات من 8 الصبح لـ 12 بالليل', 'The cafe takes bookings from 8 AM to midnight.'],
  past_closing: ['الحجز هيكمل بعد ما الكافيه يقفل', 'That booking would run past closing.'],
  too_many_people: ['العدد أكبر من سعة المكان', 'That is more people than this space holds.'],
  slot_taken: ['الوقت ده اتحجز للتو، اختار وقت تاني', 'That time was just taken. Pick another.'],
  rate_limited: ['محاولات كتير من الشبكة دي. جرّب بعد شوية أو كلم الكافيه.', 'Too many attempts from this connection. Try later or call the cafe.'],
  too_many_for_phone: ['في حجوزات كتير من الرقم ده النهاردة. كلم الكافيه.', 'Several requests from this number today. Please call the cafe.'],
  unknown_room: ['نوع الحجز ده مش متاح', 'That booking type is not available.'],
  network: ['مش قادرين نوصل للسيرفر. جرّب تاني.', 'Could not reach the server. Please try again.'],
  hours: ['اختار عدد الساعات', 'Choose how many hours.']
};

const state = { rooms: [], room: 'room', slots: [], start: null, settings: null };

function t(pair) { return pair[CC.lang] }

function money(n) { return Number(n).toLocaleString(CC.lang ? 'en-GB' : 'ar-EG') }

async function api(path, options) {
  const res = await fetch(API + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  let body = null;
  try { body = await res.json() } catch (e) { body = null }
  if (!res.ok) {
    const err = new Error((body && body.error) || 'network');
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function selectedRoom() { return state.rooms.find((r) => r.slug === state.room) }

// The price shown before booking is only a preview; the server sends the real total.
function previewTotal() {
  const room = selectedRoom();
  if (!room) return 0;
  if (room.priceDay != null && room.priceHour == null) return room.priceDay;
  const hours = Math.max(1, Math.min(12, parseInt(CC.$('hours').value) || 1));
  return (room.priceHour || 0) * hours;
}

function priceLabel(room) {
  if (room.priceDay != null && room.priceHour == null) return money(room.priceDay) + ' ' + t(D.egp) + ' · ' + t(D.per_day);
  return money(room.priceHour) + ' ' + t(D.egp) + t(D.per_hour);
}

function renderRooms() {
  const wrap = CC.$('rooms');
  wrap.textContent = '';
  for (const room of state.rooms) {
    const button = CC.el('button', 'opt' + (room.slug === state.room ? ' sel' : ''));
    button.type = 'button';
    const img = CC.el('img');
    img.src = (IMG[room.imageKey] || IMG.workspace || '');
    img.alt = '';
    button.appendChild(img);
    const box = CC.el('div', 'cb');
    box.appendChild(CC.el('h3', '', room.name[CC.lang ? 'en' : 'ar']));
    box.appendChild(CC.el('p', '', room.desc[CC.lang ? 'en' : 'ar']));
    box.appendChild(CC.el('span', 'price', priceLabel(room)));
    button.appendChild(box);
    button.onclick = () => { state.room = room.slug; renderRooms(); calc(); loadSlots(); };
    wrap.appendChild(button);
  }
}

function calc() {
  const room = selectedRoom();
  if (!room) return;
  const wholeDay = room.priceDay != null && room.priceHour == null;
  CC.$('hoursL').style.display = wholeDay ? 'none' : '';
  CC.$('people').max = room.maxPeople;
  if (Number(CC.$('people').value) > room.maxPeople) CC.$('people').value = room.maxPeople;
  CC.$('totalv').textContent = money(previewTotal());
}

function renderSlots() {
  const box = CC.$('slots');
  box.textContent = '';
  if (!state.slots.length) {
    box.appendChild(CC.el('span', 'slotnote', t(D.f_noslots)));
    return;
  }
  for (const slot of state.slots) {
    const b = CC.el('button', 'slot' + (state.start === slot.time ? ' sel' : ''));
    b.type = 'button';
    b.textContent = slot.time;
    b.disabled = !slot.available;
    b.onclick = () => { state.start = slot.time; renderSlots(); };
    box.appendChild(b);
  }
}

async function loadSlots() {
  const room = selectedRoom();
  if (!room) return;
  const day = CC.$('date').value;
  const wholeDay = room.priceDay != null && room.priceHour == null;
  const hours = wholeDay ? 1 : Math.max(1, Math.min(12, parseInt(CC.$('hours').value) || 1));
  state.slots = [];
  state.start = null;
  const box = CC.$('slots');
  box.textContent = '';
  box.appendChild(CC.el('span', 'slotnote', t(D.f_loading)));
  try {
    const data = await api('/api/availability?room=' + encodeURIComponent(room.slug) + '&date=' + day + '&hours=' + hours);
    state.slots = data.slots;
    const firstFree = state.slots.find((s) => s.available);
    state.start = firstFree ? firstFree.time : null;
    renderSlots();
  } catch (err) {
    box.textContent = '';
    box.appendChild(CC.el('span', 'slotnote', t(D.offline)));
  }
}

function showTicket(booking) {
  CC.$('bookForm').hidden = true;
  const ticket = CC.$('ticket');
  ticket.hidden = false;
  CC.$('tRef').textContent = booking.ref;
  const room = booking.room.name[CC.lang ? 'en' : 'ar'];
  CC.$('tLine').textContent = [room, booking.date + ' · ' + booking.start, booking.hours + ' ' + t(D.f_hours),
    booking.people + ' ' + t(D.f_people), booking.total + ' ' + t(D.egp)].join(' · ');
  const message = [
    CC.lang ? 'Coffee Corner booking ' + booking.ref : 'حجز كوفي كورنر ' + booking.ref,
    room, booking.date + ' ' + booking.start, booking.people + ' ' + t(D.f_people), booking.total + ' ' + t(D.egp)
  ].join('\n');
  CC.$('tWa').href = 'https://wa.me/' + (state.settings ? state.settings.whatsapp : '201021314935') + '?text=' + encodeURIComponent(message);
}

CC.onLang.push(() => {
  renderRooms();
  calc();
  renderSlots();
});

CC.$('hours').addEventListener('input', () => { calc(); loadSlots(); });
CC.$('date').addEventListener('change', () => { calc(); loadSlots(); });
CC.$('people').addEventListener('input', calc);
CC.$('again').addEventListener('click', () => {
  CC.$('ticket').hidden = true;
  CC.$('bookForm').hidden = false;
  CC.$('err').textContent = '';
  loadSlots();
});

function showError(code) {
  const pair = E[code] || E.network;
  CC.$('err').textContent = t(pair);
}

CC.$('bookForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  CC.$('err').textContent = '';
  const room = selectedRoom();
  if (!room) return;
  const name = CC.$('name').value.trim();
  const phone = CC.$('phone').value.replace(/[\s-]/g, '');
  const day = CC.$('date').value;
  const people = parseInt(CC.$('people').value) || 0;
  const wholeDay = room.priceDay != null && room.priceHour == null;
  const hours = wholeDay ? null : Math.max(1, Math.min(12, parseInt(CC.$('hours').value) || 1));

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

// Start the page: settings first so the header text matches the cafe's own hours, then
// the rooms, then the slots for today.
(async function start() {
  const d = new Date();
  const iso = today();
  CC.$('date').min = iso;
  CC.$('date').value = iso;
  try {
    state.settings = await api('/api/settings');
    if (state.settings.openHour != null) {
      CC.dict.hours = ['🕗 كل يوم من ' + state.settings.openHour + ' صباحًا لـ ' + state.settings.closeHour, '🕗 Every day ' + state.settings.openHour + ':00 to ' + (state.settings.closeHour === 24 ? 'midnight' : state.settings.closeHour + ':00')];
    }
  } catch (err) {
    state.settings = null;
  }
  try {
    const data = await api('/api/rooms');
    state.rooms = data.rooms;
    if (!state.rooms.find((r) => r.slug === state.room)) state.room = state.rooms[0] ? state.rooms[0].slug : null;
  } catch (err) {
    CC.$('offline').hidden = false;
    CC.$('offline').textContent = t(D.offline);
    CC.$('bookForm').hidden = true;
  }
  renderRooms();
  calc();
  if (state.rooms.length) loadSlots();
  CC.init();
})();
