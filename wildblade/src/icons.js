// Small drawn icons for cards and ability buttons (inline SVG, no image files).
const svg = (body, vb = '0 0 64 64') => `<svg viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  sword: svg('<path d="M46 6 L58 6 L58 18 L26 50" fill="currentColor" fill-opacity=".25"/><path d="M20 38 L32 50"/><path d="M14 44 L20 50 L12 58 L6 52 Z" fill="currentColor"/>'),
  helmet: svg('<path d="M12 40 C12 18 52 18 52 40 L52 50 L38 50 L38 40 L26 40 L26 50 L12 50 Z" fill="currentColor" fill-opacity=".25"/><path d="M32 12 L32 22"/>'),
  fire: svg('<path d="M32 6 C40 20 50 26 48 40 C46 52 38 58 32 58 C24 58 16 52 16 42 C16 32 24 28 26 18 C30 24 32 26 34 30 C36 22 34 14 32 6 Z" fill="currentColor" fill-opacity=".35"/>'),
  frost: svg('<path d="M32 6 V58 M9 19 L55 45 M55 19 L9 45"/><path d="M26 10 L32 16 L38 10 M26 54 L32 48 L38 54"/>'),
  storm: svg('<path d="M36 4 L14 36 L30 36 L26 60 L50 26 L34 26 Z" fill="currentColor" fill-opacity=".35"/>'),
  leap: svg('<path d="M8 52 C16 14 44 10 54 30"/><path d="M46 30 L54 30 L54 22"/><path d="M14 58 H50"/>'),
  whirl: svg('<path d="M32 32 m-4 0 a4 4 0 1 1 8 0 a10 10 0 1 1 -20 0 a16 16 0 1 1 32 0 a22 22 0 1 1 -44 0"/>'),
  throw: svg('<path d="M10 40 L30 20 M24 20 H32 V28"/><path d="M40 30 C52 30 56 44 46 52 C40 56 32 52 32 46" stroke-dasharray="4 6"/>'),
  nova: svg('<circle cx="32" cy="32" r="8" fill="currentColor" fill-opacity=".4"/><path d="M32 6 V16 M32 48 V58 M6 32 H16 M48 32 H58 M13 13 L20 20 M44 44 L51 51 M51 13 L44 20 M20 44 L13 51"/>'),
  heal: svg('<path d="M32 54 C10 40 8 22 20 16 C26 13 30 16 32 20 C34 16 38 13 44 16 C56 22 54 40 32 54 Z" fill="currentColor" fill-opacity=".3"/>'),
};
