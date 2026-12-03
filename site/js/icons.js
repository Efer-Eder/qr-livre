// Ícones próprios do QR Livre: traço de 1.75 numa grade de 24 (o traço vem do CSS, svg.i).
const P = {
  link: '<path d="M10 14a4 4 0 0 0 5.66 0l3.53-3.53a4 4 0 0 0-5.66-5.66L12 6.34"/><path d="M14 10a4 4 0 0 0-5.66 0l-3.53 3.53a4 4 0 0 0 5.66 5.66L12 17.66"/>',
  pix: '<path d="M12 3.5 20.5 12 12 20.5 3.5 12Z"/><path d="M8.5 9.2 12 12.7l3.5-3.5"/><path d="M8.5 14.8 12 11.3l3.5 3.5"/>',
  whatsapp: '<path d="M4.5 19.5 5.7 16A8 8 0 1 1 8.4 18.6Z"/><path d="M9.2 8.6c.2 2.9 2.4 5.6 5.6 6.2l1.1-1.4-1.9-1-.8.8c-1-.4-1.8-1.2-2.2-2.2l.8-.8-1-1.9Z"/>',
  wifi: '<path d="M3 9.5a13 13 0 0 1 18 0"/><path d="M6 12.8a8.5 8.5 0 0 1 12 0"/><path d="M9 16a4 4 0 0 1 6 0"/><path d="M12 19.2h.01"/>',
  contact: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9.5" cy="10.5" r="2.2"/><path d="M6 16.5c.6-1.6 2-2.5 3.5-2.5s2.9.9 3.5 2.5"/><path d="M15 10h3M15 13.5h3"/>',
  phone: '<path d="M6.5 3.8h3l1.4 4.3-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.3 1.4v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 6a2 2 0 0 1 2-2.2Z"/>',
  sms: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V16h-.5A1.5 1.5 0 0 1 4 14.5Z"/><path d="M8 9h8M8 12h5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  text: '<path d="M5 6.5V5h14v1.5"/><path d="M12 5v14"/><path d="M9.5 19h5"/>',
  pin: '<path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Z"/><circle cx="12" cy="10" r="2.4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8 13.5h2M14 13.5h2M8 16.5h2"/>',
  at: '<circle cx="12" cy="12" r="3.6"/><path d="M15.6 8.5v4.6a2.4 2.4 0 0 0 4.8 0V12a8.4 8.4 0 1 0-3.4 6.8"/>',
  star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6L12 16.6l-5 2.7.9-5.6-4-4 5.6-.8Z"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M10 7.5v9M10 8h3.2a2 2 0 0 1 0 4H10M10 12h3.8a2.2 2.2 0 0 1 0 4.4H10M12 6v1.5M12 16.5V18"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4 21 19.5H3Z"/><path d="M12 10v4.5M12 17h.01"/>',
  upload: '<path d="M12 15.5V4.5"/><path d="M7.5 9 12 4.5 16.5 9"/><path d="M4.5 19.5h15"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3L9.5 4.8h5L16.2 7h2.3A1.5 1.5 0 0 1 20 8.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18Z"/><circle cx="12" cy="13" r="3.4"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4 17.5 5-5 3.5 3.5 2.5-2.5 5 5"/>',
  scan: '<path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4h3M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3"/><path d="M7.5 12h9"/>',
  github: '<path d="M9 19.5c-4 1.3-4-2-5.6-2.5M14.6 21.5v-3.2c0-1 .1-1.5-.5-2.1 2.6-.3 5.4-1.3 5.4-5.8a4.5 4.5 0 0 0-1.2-3.1 4.2 4.2 0 0 0-.1-3.1s-1-.3-3.2 1.2a11 11 0 0 0-5.8 0C7 3.9 6 4.2 6 4.2a4.2 4.2 0 0 0-.1 3.1 4.5 4.5 0 0 0-1.2 3.1c0 4.5 2.8 5.5 5.4 5.8-.6.6-.6 1.2-.5 2.1v3.2"/>',
  out: '<path d="M8 6.5h9.5V16"/><path d="M6.5 17.5 17.5 6.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  infinity: '<path d="M12 12c-1.8-2.3-3.5-3.5-5.2-3.5a3.5 3.5 0 0 0 0 7c1.7 0 3.4-1.2 5.2-3.5Zm0 0c1.8 2.3 3.5 3.5 5.2 3.5a3.5 3.5 0 0 0 0-7c-1.7 0-3.4 1.2-5.2 3.5Z"/>',
  layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16 8.5 4.5 8.5-4.5"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6Z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  refresh: '<path d="M19.5 8.5A8 8 0 0 0 5 7.2"/><path d="M4.5 3.5v4h4"/><path d="M4.5 15.5A8 8 0 0 0 19 16.8"/><path d="M19.5 20.5v-4h-4"/>',
  printer: '<path d="M7 9V4h10v5"/><rect x="3.5" y="9" width="17" height="7.5" rx="1.5"/><path d="M7 14h10v6H7Z"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  eyeoff: '<path d="M4 4l16 16"/><path d="M10 6.2a9 9 0 0 1 2-.2c5 0 8.5 6 8.5 6a15 15 0 0 1-2.6 3.3M14.2 14.3A3 3 0 0 1 9.7 9.8M6.6 7.7A15 15 0 0 0 3.5 12s3.5 6 8.5 6a8.5 8.5 0 0 0 3.6-.8"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1 0 1.6-.7 1.6-1.6 0-1.2-1-1.5-1-2.6 0-.9.7-1.6 1.6-1.6h2.2A4.1 4.1 0 0 0 20.5 10.6C20.5 6.7 16.7 3.5 12 3.5Z"/><circle cx="8" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5z"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  heart: '<path d="M12 19.5s-7.5-4.4-7.5-9.7A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6c0 5.3-7.5 9.7-7.5 9.7Z"/>',
};

export function icon(name, cls = '') {
  const body = P[name] || P.grid;
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
    el.removeAttribute('data-icon');
  }
}
