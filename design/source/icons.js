const paths={
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M7.5 14H8m4 0h.5m4 0h.2m-9.2 3.5H8m4 0h.5"/>',
 home:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
 guests:'<circle cx="9" cy="7.5" r="3.5"/><path d="M2 20v-1c0-3 2-5 6-5h2c4 0 6 2 6 5v1M16 4.5a3.5 3.5 0 010 6.3M18 14.5q4 1 4 5.5"/>',
 tasks:'<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12 3 3 6-6"/>',
 wallet:'<path d="M20 9V7H5a2 2 0 0 1-.4-4L16 1.8V7M3 5v13a3 3 0 0 0 3 3h14v-5"/><rect x="14" y="10" width="8" height="6" rx="2"/><path d="M17 13h.2"/>',
 bell:'<path d="M5 10a7 7 0 0 1 14 0c0 5 2.5 5 2.5 7H2.5C2.5 15 5 15 5 10ZM10 20q2 3 4 0"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
 heart:'<path d="M12 21 3.5 12.4C-2 6.2 6-1 12 6c6-7 14 0.2 8.5 6.4Z"/>',
 right:'<path d="M4 12h16m-7-7 7 7-7 7"/>',left:'<path d="M20 12H4m7-7-7 7 7 7"/>',
 down:'<path d="m6 9 6 6 6-6"/>',next:'<path d="m9 6 6 6-6 6"/>',
 tick:'<path d="m5 12 4 4 10-10"/>',x:'<path d="M6 6l12 12M6 18 18 6"/>',
 clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',minus:'<path d="M4 12h16"/>',
 exit:'<path d="M9 3H4v18h5m-1-9h13m-5-5 5 5-5 5"/>',
 user:'<circle cx="12" cy="7.5" r="4"/><path d="M4 21q0-7 8-7t8 7"/>',
 search:'<circle cx="10" cy="10" r="7.2"/><path d="M15.5 15.5 21 21"/>',
 list:'<path d="m2 6 2 2 4-4m-6 9 2 2 4-4m-6 9 2 2 4-4M12 6h10m-10 7h10m-10 7h10"/>',
 note:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.3"/>',
 refresh:'<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>',
 edit:'<path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1Zm10-10 5 5"/>'
}
export function icon(name){return `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">${paths[name]}</svg>`}

