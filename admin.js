// The owner's page. Everything it shows comes from the API, and every action it takes
// is checked again on the server: hiding a button here would not open anything up.
'use strict';

const $ = (id) => document.getElementById(id);
const money = (n) => Number(n).toLocaleString('en-GB') + ' EGP';

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value !== undefined && value !== null) node.setAttribute(key, value);
    }
  }
  for (const child of [].concat(children || [])) {
    if (child == null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

async function api(path, options) {
  const init = Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {});
  const res = await fetch(path, init);
  let body = null;
  try { body = await res.json(); } catch (e) { body = null; }
  if (res.status === 401 && !path.endsWith('/admin/auth')) {
    showGate();
    throw new Error('unauthorized');
  }
  if (!res.ok) {
    const error = new Error((body && body.message) || 'Something went wrong.');
    error.code = body && body.error;
    throw error;
  }
  return body;
}

function showGate() {
  $('app').hidden = true;
  $('gate').hidden = false;
  $('password').value = '';
  $('password').focus();
}

function showApp() {
  $('gate').hidden = true;
  $('app').hidden = false;
  switchTab('overview');
}

/* ---------- sign in ---------- */

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('loginError').textContent = '';
  const button = $('loginButton');
  button.disabled = true;
  try {
    await api('/api/admin/auth', { method: 'POST', body: JSON.stringify({ password: $('password').value }) });
    $('password').value = '';
    showApp();
  } catch (err) {
    $('loginError').textContent = err.message || 'That password is not right.';
  } finally {
    button.disabled = false;
  }
});

$('signOut').addEventListener('click', async () => {
  try { await api('/api/admin/auth', { method: 'DELETE' }); } catch (e) { /* leaving anyway */ }
  showGate();
});

/* ---------- tabs ---------- */

function switchTab(name) {
  for (const button of $('tabs').querySelectorAll('button')) {
    button.classList.toggle('on', button.dataset.tab === name);
  }
  for (const panel of document.querySelectorAll('.panel')) {
    panel.hidden = panel.id !== 'panel-' + name;
  }
  if (name === 'overview') loadOverview();
  if (name === 'bookings') loadBookings();
  if (name === 'menu') loadMenu();
  if (name === 'rooms') loadRooms();
  if (name === 'settings') loadSettings();
}

$('tabs').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-tab]');
  if (button) switchTab(button.dataset.tab);
});

/* ---------- overview ---------- */

async function loadOverview() {
  try {
    const data = await api('/api/admin/stats');
    const cards = [
      ['Today', data.totals.today, 'bookings'],
      ['Waiting for you', data.totals.pending, 'pending requests'],
      ['Coming up', data.totals.upcoming, 'from today on'],
      ['This week', data.totals.week, 'bookings'],
      ['Booked value', money(data.totals.bookedValue), 'all live bookings'],
      ['Confirmed value', money(data.totals.confirmedValue), data.totals.confirmed + ' confirmed']
    ];
    $('statCards').replaceChildren(...cards.map(([label, value, note]) => el('div', { class: 'stat' }, [
      el('span', { text: label }), el('b', { text: String(value) }), el('small', { text: note })
    ])));

    const people = (n) => n + (n === 1 ? ' person' : ' people');
    const today = data.today.length
      ? data.today.map((b) => el('div', { class: 'rowline' }, [
        el('span', {}, [el('b', { text: b.start }), ' · ' + b.name + ' · ' + b.room]),
        el('span', {}, [people(b.people) + ' · ' + b.hours + 'h · ', el('span', { class: 'pill ' + b.status, text: b.status })])
      ]))
      : [el('p', { class: 'muted', text: 'No bookings today yet.' })];
    $('todayList').replaceChildren(...today);

    $('roomStats').replaceChildren(...data.byRoom.map((room) => el('div', { class: 'rowline' }, [
      el('span', { text: room.name }),
      el('span', {}, [el('b', { text: String(room.bookings) }), (room.bookings === 1 ? ' booking · ' : ' bookings · ') + money(room.value)])
    ])));
  } catch (err) {
    if (err.message !== 'unauthorized') $('statCards').replaceChildren(el('p', { class: 'error', text: err.message }));
  }
}

/* ---------- bookings ---------- */

const filters = () => {
  const params = new URLSearchParams();
  if ($('fStatus').value) params.set('status', $('fStatus').value);
  if ($('fFrom').value) params.set('from', $('fFrom').value);
  if ($('fTo').value) params.set('to', $('fTo').value);
  if ($('fSearch').value.trim()) params.set('q', $('fSearch').value.trim());
  return params.toString();
};

async function loadBookings() {
  $('bookingsError').textContent = '';
  const tbody = $('bookingsTable').querySelector('tbody');
  tbody.replaceChildren(el('tr', {}, el('td', { colspan: 11, text: 'Loading…' })));
  try {
    const data = await api('/api/admin/bookings' + (filters() ? '?' + filters() : ''));
    if (!data.bookings.length) {
      tbody.replaceChildren(el('tr', {}, el('td', { colspan: 11, text: 'No bookings match that.' })));
      return;
    }
    tbody.replaceChildren(...data.bookings.map((b) => {
      const action = (status, label, cls) => el('button', {
        type: 'button',
        class: cls || '',
        text: label,
        onclick: async (event) => {
          event.target.disabled = true;
          try {
            await api('/api/admin/bookings?ref=' + encodeURIComponent(b.ref), { method: 'PATCH', body: JSON.stringify({ status }) });
            loadBookings();
            if (!$('panel-overview').hidden) loadOverview();
          } catch (err) {
            $('bookingsError').textContent = err.message;
            event.target.disabled = false;
          }
        }
      });
      return el('tr', {}, [
        el('td', {}, el('b', { text: b.ref })),
        el('td', { text: b.name }),
        el('td', {}, el('a', { href: 'tel:' + b.phone, text: b.phone })),
        el('td', { text: b.room.name.en }),
        el('td', { text: b.date }),
        el('td', { text: b.start }),
        el('td', { text: String(b.hours) }),
        el('td', { text: String(b.people) }),
        el('td', { text: money(b.total) }),
        el('td', {}, el('span', { class: 'pill ' + b.status, text: b.status })),
        el('td', {}, el('div', { class: 'rowbtns' }, [
          b.status !== 'confirmed' ? action('confirmed', 'Confirm') : null,
          b.status !== 'cancelled' ? action('cancelled', 'Cancel') : null,
          el('button', {
            type: 'button',
            class: 'danger',
            text: 'Delete',
            onclick: async (event) => {
              if (!confirm('Delete booking ' + b.ref + '? This cannot be undone.')) return;
              event.target.disabled = true;
              try {
                await api('/api/admin/bookings?ref=' + encodeURIComponent(b.ref), { method: 'DELETE' });
                loadBookings();
              } catch (err) {
                $('bookingsError').textContent = err.message;
                event.target.disabled = false;
              }
            }
          })
        ]))
      ]);
    }));
  } catch (err) {
    if (err.message !== 'unauthorized') $('bookingsError').textContent = err.message;
  }
}

for (const id of ['fStatus', 'fFrom', 'fTo']) $(id).addEventListener('change', loadBookings);
$('fSearch').addEventListener('input', () => {
  clearTimeout(window.__searchTimer);
  window.__searchTimer = setTimeout(loadBookings, 350);
});
$('fClear').addEventListener('click', () => {
  $('fStatus').value = '';
  $('fFrom').value = '';
  $('fTo').value = '';
  $('fSearch').value = '';
  loadBookings();
});

/* ---------- menu ---------- */

let imageKeys = [];

async function loadMenu() {
  $('menuError').textContent = '';
  const tbody = $('menuTable').querySelector('tbody');
  tbody.replaceChildren(el('tr', {}, el('td', { colspan: 7, text: 'Loading…' })));
  try {
    const data = await api('/api/admin/menu');
    imageKeys = data.imageKeys || [];
    const select = $('niImg');
    select.replaceChildren(...imageKeys.map((key) => el('option', { value: key, text: key })));

    tbody.replaceChildren(...data.items.map((item) => {
      const nameEn = el('input', { value: item.name_en, maxlength: 60 });
      const nameAr = el('input', { value: item.name_ar, maxlength: 60, dir: 'rtl' });
      const category = el('select', {}, ['hot', 'cold', 'sweet'].map((c) => {
        const option = el('option', { value: c, text: c });
        if (c === item.category) option.selected = true;
        return option;
      }));
      const price = el('input', { type: 'number', min: '0', step: '1', value: String(item.price) });
      const image = el('select', {}, imageKeys.map((key) => {
        const option = el('option', { value: key, text: key });
        if (key === item.image_key) option.selected = true;
        return option;
      }));
      const shown = el('input', { type: 'checkbox' });
      shown.checked = item.available;
      const save = el('button', {
        type: 'button',
        text: 'Save',
        onclick: async (event) => {
          event.target.disabled = true;
          try {
            await api('/api/admin/menu?id=' + item.id, {
              method: 'PATCH',
              body: JSON.stringify({
                name_en: nameEn.value, name_ar: nameAr.value, category: category.value,
                price: Number(price.value), image_key: image.value, available: shown.checked
              })
            });
            event.target.textContent = 'Saved';
            setTimeout(() => { event.target.textContent = 'Save'; }, 1200);
          } catch (err) {
            $('menuError').textContent = err.message;
          } finally {
            event.target.disabled = false;
          }
        }
      });
      return el('tr', {}, [
        el('td', {}, nameEn), el('td', {}, nameAr), el('td', {}, category), el('td', {}, price),
        el('td', {}, image), el('td', {}, shown),
        el('td', {}, el('div', { class: 'rowbtns' }, [
          save,
          el('button', {
            type: 'button',
            class: 'danger',
            text: 'Delete',
            onclick: async () => {
              if (!confirm('Delete ' + item.name_en + ' from the menu?')) return;
              try {
                await api('/api/admin/menu?id=' + item.id, { method: 'DELETE' });
                loadMenu();
              } catch (err) {
                $('menuError').textContent = err.message;
              }
            }
          })
        ]))
      ]);
    }));
  } catch (err) {
    if (err.message !== 'unauthorized') $('menuError').textContent = err.message;
  }
}

$('niAdd').addEventListener('click', async () => {
  $('menuError').textContent = '';
  try {
    await api('/api/admin/menu', {
      method: 'POST',
      body: JSON.stringify({
        name_en: $('niEn').value, name_ar: $('niAr').value, category: $('niCat').value,
        price: Number($('niPrice').value), image_key: $('niImg').value
      })
    });
    $('niEn').value = '';
    $('niAr').value = '';
    $('niPrice').value = '';
    loadMenu();
  } catch (err) {
    $('menuError').textContent = err.message;
  }
});

/* ---------- spaces ---------- */

async function loadRooms() {
  $('roomsError').textContent = '';
  const wrap = $('roomCards');
  wrap.replaceChildren(el('p', { class: 'muted', text: 'Loading…' }));
  try {
    const data = await api('/api/admin/rooms');
    wrap.replaceChildren(...data.rooms.map((room) => {
      const nameEn = el('input', { value: room.name_en, maxlength: 60 });
      const nameAr = el('input', { value: room.name_ar, maxlength: 60, dir: 'rtl' });
      const descEn = el('input', { value: room.desc_en, maxlength: 160 });
      const descAr = el('input', { value: room.desc_ar, maxlength: 160, dir: 'rtl' });
      const priceHour = el('input', { type: 'number', min: '0', step: '1', value: room.price_hour == null ? '' : String(room.price_hour) });
      const priceDay = el('input', { type: 'number', min: '0', step: '1', value: room.price_day == null ? '' : String(room.price_day) });
      const maxPeople = el('input', { type: 'number', min: '1', max: '50', value: String(room.max_people) });
      const active = el('input', { type: 'checkbox' });
      active.checked = room.active;
      return el('div', { class: 'roomcard' }, [
        el('h3', { text: room.name_en }),
        el('p', { class: 'sub', text: 'Slug: ' + room.slug + ' · photo: ' + room.image_key }),
        el('div', { class: 'grid-form' }, [
          el('label', {}, ['English name', nameEn]),
          el('label', {}, ['Arabic name', nameAr]),
          el('label', { class: 'wide' }, ['Description (English)', descEn]),
          el('label', { class: 'wide' }, ['Description (Arabic)', descAr]),
          el('label', {}, ['Price per hour', priceHour]),
          el('label', {}, ['Price for the day', priceDay]),
          el('label', {}, ['Holds up to', maxPeople]),
          el('label', {}, ['Shown on the booking page', active]),
          el('button', {
            type: 'button',
            class: 'primary',
            text: 'Save',
            onclick: async (event) => {
              event.target.disabled = true;
              try {
                await api('/api/admin/rooms?slug=' + encodeURIComponent(room.slug), {
                  method: 'PATCH',
                  body: JSON.stringify({
                    name_en: nameEn.value, name_ar: nameAr.value, desc_en: descEn.value, desc_ar: descAr.value,
                    price_hour: priceHour.value === '' ? null : Number(priceHour.value),
                    price_day: priceDay.value === '' ? null : Number(priceDay.value),
                    max_people: Number(maxPeople.value), active: active.checked
                  })
                });
                event.target.textContent = 'Saved';
                setTimeout(() => { event.target.textContent = 'Save'; }, 1200);
                loadRooms();
              } catch (err) {
                $('roomsError').textContent = err.message;
              } finally {
                event.target.disabled = false;
              }
            }
          })
        ])
      ]);
    }));
  } catch (err) {
    if (err.message !== 'unauthorized') $('roomsError').textContent = err.message;
  }
}

/* ---------- settings ---------- */

async function loadSettings() {
  $('settingsError').textContent = '';
  $('settingsSaved').hidden = true;
  try {
    const data = await api('/api/admin/settings');
    const s = data.settings;
    $('sName').value = s.cafe_name;
    $('sOpen').value = s.open_hour;
    $('sClose').value = s.close_hour;
    $('sAddrEn').value = s.address_en;
    $('sAddrAr').value = s.address_ar;
    $('sWa').value = s.whatsapp;
  } catch (err) {
    if (err.message !== 'unauthorized') $('settingsError').textContent = err.message;
  }
}

$('settingsForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('settingsError').textContent = '';
  $('settingsSaved').hidden = true;
  try {
    await api('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        cafe_name: $('sName').value,
        open_hour: Number($('sOpen').value),
        close_hour: Number($('sClose').value),
        address_en: $('sAddrEn').value,
        address_ar: $('sAddrAr').value,
        whatsapp: $('sWa').value
      })
    });
    $('settingsSaved').hidden = false;
  } catch (err) {
    $('settingsError').textContent = err.message;
  }
});

/* ---------- start ---------- */

(async function boot() {
  try {
    await api('/api/admin/auth');
    showApp();
  } catch (err) {
    showGate();
  }
})();
