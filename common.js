'use strict';
// Small helpers shared by the pages: building elements, the reveal animation on scroll,
// the tilt on the cards and the photo lightbox.
const CC = { onReady: [] };

CC.el = function (tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};
CC.$ = (id) => document.getElementById(id);

CC.init = function () {
  addEventListener('pointermove', (e) => {
    document.body.style.setProperty('--mx', e.clientX + 'px');
    document.body.style.setProperty('--my', e.clientY + 'px');
  });
  const io = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
  }), { threshold: 0.1 });
  CC.reveal = () => document.querySelectorAll('.rv:not(.in)').forEach((node) => io.observe(node));
  CC.reveal();
};

CC.tilt = function (card) {
  card.addEventListener('pointermove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    card.style.transform = 'rotateY(' + ((x - 0.5) * 14) + 'deg) rotateX(' + ((0.5 - y) * 14) + 'deg) translateZ(8px)';
    card.style.setProperty('--gx', x * 100 + '%');
    card.style.setProperty('--gy', y * 100 + '%');
  });
  card.addEventListener('pointerleave', () => { card.style.transform = ''; });
};

CC.lightbox = function (src, caption) {
  const box = CC.el('div', 'lb');
  const img = CC.el('img');
  img.src = src;
  img.alt = caption;
  box.appendChild(img);
  box.appendChild(CC.el('p', '', caption));
  const close = () => { box.remove(); removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  box.onclick = close;
  addEventListener('keydown', onKey);
  document.body.appendChild(box);
};
