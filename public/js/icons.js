const wrap = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const icons = {
  map: wrap('<circle cx="5" cy="7" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="8" cy="18" r="2"/><path d="M7 8l8-1M6.5 9.2l1 7M10 18l7-10"/>'),
  globe: wrap('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.8 3.8 5.8 3.8 9s-1.3 6.2-3.8 9c-2.5-2.8-3.8-5.8-3.8-9S9.5 5.8 12 3z"/>'),
  wifi: wrap('<path d="M5 10.5a10 10 0 0 1 14 0"/><path d="M8 13.5a6 6 0 0 1 8 0"/><path d="M12 18h.01"/>'),
  users: wrap('<path d="M16 20v-1.2A3.8 3.8 0 0 0 12.2 15H7.8A3.8 3.8 0 0 0 4 18.8V20"/><circle cx="10" cy="8" r="3"/><path d="M20 20v-1.1A3.2 3.2 0 0 0 17.2 16"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/>'),
  usb: wrap('<path d="M12 3v10"/><circle cx="12" cy="16" r="3"/><path d="M8 7V5M16 7V5"/>'),
  shield: wrap('<path d="M12 3l8 3v6c0 4.5-3.2 7.6-8 9-4.8-1.4-8-4.5-8-9V6l8-3z"/>'),
  cloud: wrap('<path d="M7 18h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.6A3.5 3.5 0 0 0 7 18z"/>'),
  wand: wrap('<path d="M4 20L16 8M14 6l4 4M13 4l1.5 1.5M18 9l1.5 1.5"/>'),
  mode: wrap('<rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="8" y="14" width="7" height="7" rx="1"/>'),
  net: wrap('<rect x="3" y="4" width="6" height="5"/><rect x="15" y="4" width="6" height="5"/><rect x="9" y="15" width="6" height="5"/><path d="M6 9v3h12V9M12 12v3"/>'),
  lock: wrap('<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  nat: wrap('<path d="M4 7h11l-3-3M20 17H9l3 3"/><path d="M15 4l3 3-3 3M9 14l-3 3 3 3"/>'),
  vpn: wrap('<path d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="9" rx="1"/><path d="M12 15v2"/>'),
  ipv6: wrap('<path d="M4 16V8l4 8V8M14 8h4M14 12h3M14 16h4M10 8v8"/>'),
  gear: wrap('<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'),
  mesh: wrap('<circle cx="12" cy="5" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M12 7l-6 9M12 7l6 9M7 18h10"/>'),
  power: wrap('<path d="M12 3v8"/><path d="M7 6.5a7 7 0 1 0 10 0"/>'),
  out: wrap('<path d="M10 7V5H5v14h5v-2"/><path d="M10 12h9M16 8l4 4-4 4"/>'),
  router: wrap('<rect x="3" y="9" width="18" height="8" rx="1.5"/><path d="M7 9V7M12 9V5M17 9V7M7 17v2M17 17v2"/>'),
  chev: wrap('<path d="M9 6l6 6-6 6"/>'),
};

export function icon(name) { return icons[name] || ""; }
