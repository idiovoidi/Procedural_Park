/**
 * Pictures of goods
 * The foods creatures eat and what creatures make, drawn in flat paint like the game's coin, so
 * they look the same on every device (emoji don't). Each is the inside of a 24 x 24 SVG.
 *
 * Loads with the creature stats page: importing this from the first screen puts it in the first
 * download.
 */

const SHAPES: Readonly<Record<string, string>> = {
  // ---- Foods (ids from systems/food) ----
  berry:
    '<path fill="#7fb35a" d="M12.4 6.2c.6-2.6 2.9-4.3 6.4-4.2-.2 3.3-2.6 5-6.4 4.2Z"/><path fill="none" stroke="#7fb35a" stroke-width="1.5" stroke-linecap="round" d="M12.2 7.5c0-2-.8-3.6-2.4-4.7"/><circle cx="12" cy="10.2" r="4.4" fill="#4a68bd"/><circle cx="7.3" cy="16.2" r="4.8" fill="#6d8fe0"/><circle cx="16.7" cy="16.2" r="4.8" fill="#5b7bd2"/><g fill="#c9d8fb"><circle cx="5.7" cy="14.4" r="1.2"/><circle cx="15.1" cy="14.4" r="1.2"/><circle cx="10.7" cy="8.8" r="1"/></g>',
  meat: '<path fill="#f6e6cf" d="M14 3.4c4.7-.5 8.4 2.7 8 7-.4 4.2-3.9 5.2-6.5 7-2.7 1.9-4.7 4-8.4 3.1C3.3 19.6 1.2 16.1 2.2 12.5c.9-3.3 3.7-3.5 5.9-5.1C10.1 5.9 11 3.7 14 3.4Z"/><path fill="#d8604c" d="M14.3 5.4c3.5-.4 6.1 1.9 5.8 4.9-.3 3.1-3 3.8-5.5 5.5-2.5 1.7-4.2 3.5-6.9 2.8-2.7-.6-4.2-3-3.5-5.6.6-2.3 2.9-2.5 5-4 2-1.5 2.8-3.3 5.1-3.6Z"/><path fill="none" stroke="#f0a493" stroke-width="1.4" stroke-linecap="round" d="M7 15.5c2.3-.3 3.5-2 5.3-3.2"/><circle cx="15.6" cy="9.2" r="2.3" fill="#f6e6cf"/><circle cx="15.6" cy="9.2" r="1" fill="#c9a37c"/>',
  fish: '<path fill="#4f9ab8" d="m15.5 12 6.8-5.6c-1 3.7-1 7.5 0 11.2Z"/><path fill="#4f9ab8" d="M8.5 7.3c1-2.3 3.3-3.3 6-3.1-.3 1.7-.6 3-1.3 4.3Z"/><path fill="#7cc4db" d="M1.7 12.3C4.5 7.8 8.3 6 12 6.7c2.7.5 4.8 2.6 6.3 5.3-1.5 2.7-3.6 4.8-6.3 5.3-3.7.7-7.5-.8-10.3-5Z"/><path fill="#d3eef4" d="M1.7 12.3c4.3 2.1 10.6 2.3 16.6-.3-1.5 2.7-3.6 4.8-6.3 5.3-3.7.7-7.5-.8-10.3-5Z"/><circle cx="6.6" cy="10.6" r="1.3" fill="#17281f"/>',
  crystal:
    '<path fill="#4fb6c6" d="M12 1.5 5 8.5 12 22.5 19 8.5Z"/><path fill="#8fe3ea" d="M12 1.5 8.7 9 12 22.5 15.3 9Z"/><path fill="#d6f8fa" d="M12 1.5 8.7 9h6.6Z"/><path fill="#7ad3df" d="M12 1.5 5 8.5 8.7 9Z"/>',
  energy:
    '<path fill="#f3b63f" d="M12 1c.9 6.5 4.5 10.1 11 11-6.5.9-10.1 4.5-11 11-.9-6.5-4.5-10.1-11-11C7.5 11.1 11.1 7.5 12 1Z"/><path fill="#fff2b0" d="M12 6.5c.5 3.3 2.2 5 5.5 5.5-3.3.5-5 2.2-5.5 5.5-.5-3.3-2.2-5-5.5-5.5 3.3-.5 5-2.2 5.5-5.5Z"/>',
  // ---- What creatures make (ResourceType) ----
  fibre:
    '<circle cx="11.5" cy="11.5" r="9" fill="#d9b483"/><g fill="none" stroke="#9c7447" stroke-width="1.5" stroke-linecap="round"><path d="M4.5 8.5c5-1.5 10 1 13.5 6.5"/><path d="M3.3 12.5c4.5-1 8.7 1.5 11.2 6"/><path d="M8.5 4c4.5.3 8.5 3 11 7"/><path d="M15 19.3c2.3 2.3 4.7 2.7 7 1.7"/></g>',
  down: '<path fill="#e9eef0" d="M20.8 2.5c1.2 6.4-.6 11.6-5 14.8-2.9 2.1-6.2 2.5-9.3 1.7C5 11.6 11.3 4.3 20.8 2.5Z"/><path fill="#b4c5cd" d="M6.5 19C9 12.5 14 7 20.8 2.5c1.2 6.4-.6 11.6-5 14.8-2.9 2.1-6.2 2.5-9.3 1.7Z"/><path fill="none" stroke="#7e95a0" stroke-width="1.5" stroke-linecap="round" d="M3.2 21.5C7 15.5 11 10.5 16 7"/>',
  brine:
    '<path fill="#46a5a9" d="M12 1.5c4.7 5.3 7.5 9.5 7.5 13.3a7.5 7.5 0 0 1-15 0C4.5 11 7.3 6.8 12 1.5Z"/><path fill="none" stroke="#c5f0ec" stroke-width="1.7" stroke-linecap="round" d="M8 14.8c0 2.3 1.5 4 3.7 4.4"/><g fill="#e8fbf8"><path d="m13.8 9.5 1.5 1.5-1.5 1.5-1.5-1.5Z"/><path d="m15.3 13.8 1.2 1.2-1.2 1.2-1.2-1.2Z"/></g>',
  essence:
    '<path fill="#a67be0" d="M13 1.5c.5 3.8 6.8 6.8 6.8 13A7.7 7.7 0 0 1 12 22.3a7.7 7.7 0 0 1-7.8-7.6c0-3.2 1.7-5.3 3.3-7 .2 1.7.8 2.8 2 3.5C9.3 7.2 10.3 4 13 1.5Z"/><path fill="#e3cdfb" d="M12.5 11.5c.3 2 3 3 3 6a3.5 3.5 0 0 1-7 .1c0-2.5 2.5-3.6 4-6.1Z"/>',
  shards:
    '<path fill="#8f9fe0" d="m6.5 8.5-4 5L5.5 22H9Z"/><path fill="#aebcf2" d="m18 6.5 4 6L18.5 22H14Z"/><path fill="#dfe6ff" d="M12 1.5 8 7.5 9 22h6l1-14.5Z"/><path fill="#b9c6f7" d="M12 1.5 16 7.5 15 22h-3Z"/>',
}

/** The picture of a food or a resource by its id, or null for one that has none. */
export function goodsIcon(id: string): SVGSVGElement | null {
  const shape = SHAPES[id]
  if (!shape) return null
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'goods-icon')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = shape
  return svg
}

/** Is there a picture for this id? */
export const hasGoodsIcon = (id: string): boolean => id in SHAPES
