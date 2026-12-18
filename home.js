const API_ORIGIN = document.documentElement.dataset.api || '';
const API = API_ORIGIN && API_ORIGIN.indexOf('__') !== 0 ? API_ORIGIN : '';

CC.dict.h1a = ['قهوة بتصحّيك', 'Coffee that wakes you up'];
CC.dict.h1b = ['ومكان يركّزك', 'A place that focuses you'];
CC.dict.hp = ['مشروبات متحمصة صح، حلويات طازة، ومساحة عمل وروم للمذاكرة والاجتماعات.', 'Properly roasted drinks, fresh desserts, and a workspace and rooms for study and meetings.'];
CC.dict.c_menu = ['شوف المنيو', 'See the menu'];
CC.dict.c_book = ['احجز روم أو ترابيزة', 'Book a room or desk'];
CC.dict.t_menu = ['المنيو', 'Menu'];
CC.dict.t_menu_d = ['مشروبات وحلويات بالأسعار', 'Drinks and desserts with prices'];
CC.dict.t_book = ['حجز الروم والترابيزة', 'Room and desk booking'];
CC.dict.t_book_d = ['مذاكرة، شغل، اجتماعات', 'Study, work, meetings'];
CC.dict.v_h = ['زورونا', 'Visit us'];

// The two tile photos come from img.js, the same file the booking page uses.
const tiles = document.querySelectorAll('.tile img');
if (tiles.length === 2 && window.CC_IMG) {
  tiles[0].src = CC_IMG.workspace;
  tiles[1].src = CC_IMG.room;
}
const words = ['ESPRESSO', 'LATTE', 'CAPPUCCINO', 'COLD BREW', 'DESSERTS', 'STUDY SPACE', 'PRIVATE ROOMS'];
document.getElementById('mq').textContent = (words.join('  ✦  ') + '  ✦  ').repeat(4);

// Opening hours and the address come from the database, so an edit in the admin page
// shows up here too. If the server is unreachable the page keeps the text it has.
(async function start() {
  try {
    const res = await fetch(API + '/api/settings');
    if (res.ok) {
      const s = await res.json();
      if (s.openHour != null) {
        CC.dict.hours = ['🕗 كل يوم من ' + s.openHour + ' صباحًا لـ ' + (s.closeHour === 24 ? '12 منتصف الليل' : s.closeHour),
          '🕗 Every day ' + s.openHour + ':00 to ' + (s.closeHour === 24 ? 'midnight' : s.closeHour + ':00')];
      }
      if (s.address) CC.dict.addr = ['📍 ' + s.address.ar, '📍 ' + s.address.en];
    }
  } catch (err) {
    // keep the defaults
  }
  CC.init();
})();
