// The home page: two tile photos, the moving word strip, and the address and hours the
// owner can change from the admin page.
const API_ORIGIN = document.documentElement.dataset.api || '';
const API = API_ORIGIN && API_ORIGIN.indexOf('__') !== 0 ? API_ORIGIN : '';

if (window.CC_IMG) {
  document.getElementById('t1').src = CC_IMG.workspace;
  document.getElementById('t2').src = CC_IMG.room;
}

const words = ['ESPRESSO', 'LATTE', 'CAPPUCCINO', 'COLD BREW', 'DESSERTS', 'STUDY SPACE', 'PRIVATE ROOMS'];
document.getElementById('mq').textContent = (words.join('  ✦  ') + '  ✦  ').repeat(4);

function hoursText(open, close) {
  const closes = close === 24 ? 'midnight' : close + ':00';
  return '🕗 Every day ' + open + ':00 to ' + closes;
}

(async function start() {
  try {
    const res = await fetch(API + '/api/settings');
    if (res.ok) {
      const settings = await res.json();
      if (settings.openHour != null) document.getElementById('hours').textContent = hoursText(settings.openHour, settings.closeHour);
      if (settings.address) document.getElementById('addr').textContent = '📍 ' + settings.address.en;
    }
  } catch (err) {
    // The page keeps the text it already has.
  }
  CC.init();
})();
