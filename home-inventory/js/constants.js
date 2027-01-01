// Shared constants, accurate room/collection SVG icons, and NC HO-3 special sub-limit registry.

export const CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Poor'];

export const NC_SUBLIMITS = [
  { id: 'none', label: 'Standard Personal Property', shortLabel: 'Standard', cap: null, capLabel: 'No special cap' },
  { id: 'jewelry_watches_furs', label: 'Jewelry, Watches & Furs', shortLabel: 'Jewelry/Watches', cap: 1500, capLabel: '$1,500 theft cap' },
  { id: 'firearms', label: 'Firearms & Accessories', shortLabel: 'Firearms', cap: 2500, capLabel: '$2,500 theft cap' },
  { id: 'silverware', label: 'Silverware & Goldware', shortLabel: 'Silverware', cap: 2500, capLabel: '$2,500 theft cap' },
  { id: 'money_coins', label: 'Cash, Coins & Bullion', shortLabel: 'Money/Coins', cap: 200, capLabel: '$200 limit' },
  { id: 'business_property', label: 'Business Property (On Premises)', shortLabel: 'Business Prop.', cap: 2500, capLabel: '$2,500 limit' },
  { id: 'watercraft_trailers', label: 'Watercraft & Trailers', shortLabel: 'Watercraft', cap: 1500, capLabel: '$1,500 limit' },
  { id: 'fine_art_collectibles', label: 'Fine Art, Antiques & Collectibles', shortLabel: 'Art/Collectibles', cap: null, capLabel: 'Appraisal recommended' }
];

export function getSubLimitMeta(id) {
  return NC_SUBLIMITS.find(s => s.id === id) || NC_SUBLIMITS[0];
}

export function classifySubLimit(item) {
  if (item?.subLimitCategory && item.subLimitCategory !== 'none') {
    const valid = NC_SUBLIMITS.some(s => s.id === item.subLimitCategory);
    if (valid) return item.subLimitCategory;
  }
  const text = `${item?.name || ''} ${item?.brand || ''} ${item?.model || ''} ${item?.notes || ''}`.toLowerCase();
  if (/\b(ring|necklace|bracelet|earring|watch|rolex|omega|diamond|gold chain|pendant|jewelry|fur coat|mink|sapphire|ruby|emerald|pearl)\b/.test(text)) return 'jewelry_watches_furs';
  if (/\b(firearm|rifle|shotgun|handgun|pistol|revolver|glock|sig sauer|smith & wesson|remington|winchester|ar-15|gun safe)\b/.test(text)) return 'firearms';
  if (/\b(silverware|sterling silver|flatware|tea service|goldware|silver tray)\b/.test(text)) return 'silverware';
  if (/\b(cash|currency|bullion|gold coin|silver coin|numismatic|banknote|money collection)\b/.test(text)) return 'money_coins';
  if (/\b(kayak|canoe|paddleboard|boat trailer|utility trailer|jet ski|pwc|outboard motor|watercraft)\b/.test(text)) return 'watercraft_trailers';
  if (/\b(oil painting|watercolor|sculpture|fine art|signed print|antique|collectible|baseball card|pokemon card|comic book|vintage guitar|memorabilia|heirloom)\b/.test(text)) return 'fine_art_collectibles';
  if (/\b(commercial printer|pos terminal|inventory stock|salon chair|server rack|studio lighting|business equipment)\b/.test(text)) return 'business_property';
  return 'none';
}

export const ICONS = {
  sofa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 13a2 2 0 0 1 2-2h1v4h14v-4h1a2 2 0 0 1 2 2v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/><path d="M5 18v2m14-2v2"/></svg>',
  kitchen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 10h16"/><circle cx="8" cy="6.5" r="1"/><circle cx="12" cy="6.5" r="1"/><circle cx="16" cy="6.5" r="1"/><rect x="7" y="13" width="10" height="5" rx="1"/></svg>',
  bed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v11M21 11v7M3 14h18M7 10h4a2 2 0 0 1 2 2v2H5v-2a2 2 0 0 1 2-2zM13 14v-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  bath: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3z"/><path d="M6 12V6a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v1M7 19l-1 2m11-2 1 2"/></svg>',
  office: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/></svg>',
  dining: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h18M5 10v9m14-9v9M8 10V6a1 1 0 0 0-1-1H4m12 5V6a1 1 0 0 1 1-1h3"/></svg>',
  garage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10l9-6 9 6v10H3z"/><path d="M7 20v-7h10v7M7 16h10"/></svg>',
  tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8m-4-3v3"/></svg>',
  basement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18M4 16h4v-4h4V8h4V4h4v16"/></svg>',
  attic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 14L12 4l10 10M5 11v9h14v-9"/><path d="M9 15h6v5H9z"/></svg>',
  art: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="M21 16l-5-5-6 6-2-2-5 5"/></svg>',
  jewelry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M10 3l2 6 2-6"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V4h9l8.6 8.6a2 2 0 0 1 0 .8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0L8 8m4-4l4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l1.6 5.4L19 9l-5.4 1.6L12 16l-1.6-5.4L5 9l5.4-1.6z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-9 0l1 14a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-14"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6 6l-6-6 6-6"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2v.3h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

export const DEFAULT_ROOMS = [
  { name: 'Living Room', icon: 'sofa' },
  { name: 'Kitchen', icon: 'kitchen' },
  { name: 'Master Bedroom', icon: 'bed' },
  { name: 'Bathroom', icon: 'bath' },
  { name: 'Office', icon: 'office' },
  { name: 'Dining Room', icon: 'dining' },
  { name: 'Garage', icon: 'garage' },
  { name: 'Den', icon: 'tv' },
  { name: 'Basement', icon: 'basement' },
  { name: 'Attic', icon: 'attic' }
];

export const DEFAULT_COLLECTIONS = [
  { name: 'Fine Art', icon: 'art' },
  { name: 'Jewelry', icon: 'jewelry' },
  { name: 'Firearms', icon: 'shield' },
  { name: 'Collectibles', icon: 'star' }
];

export function getRoomTip(roomName) {
  const q = String(roomName || '').toLowerCase();
  if (q.includes('kitchen')) return 'Open cabinets and drawers for appliances, cookware, and silverware. Use Receipt / Serial Tag mode for refrigerator or range model stickers.';
  if (q.includes('bedroom')) return 'Closets, shoes, bedding, and jewelry boxes hold huge value. Try Voice Note mode to quickly list clothes ("25 shirts, 10 pairs of shoes").';
  if (q.includes('living') || q.includes('den')) return 'Take one wide corner shot plus close-ups of TVs, audio gear, and furniture. Or record a 20-second narrated video walkthrough!';
  if (q.includes('garage')) return 'Open tool chests and storage shelves. Power tools, mowers, bikes, and camping gear add up faster than almost any room.';
  if (q.includes('office')) return 'Snap close-ups of computer, monitor, and camera serial plates so Replacement Cost values match exact specs.';
  if (q.includes('bathroom')) return 'Include high-end hair tools, electric razors, skincare, and fragrances.';
  if (q.includes('basement') || q.includes('attic')) return 'Group totes and seasonal decor. A quick narrated video or voice list makes dark storage spaces fast to catalog.';
  return 'Start with a wide photo from the doorway, then add close-ups of brand names, serial tags, and high-value items.';
}

export const AI_TIPS = [
  'Tip: One wide room photo plus close-ups of high-value items gives the sharpest RCV estimate.',
  'Tip: Re-running AI merges new items safely without wiping out your manual edits.',
  'Tip: Snap TV or appliance serial stickers under Receipt / Tag mode for claim-ready proof.',
  'Tip: Standard NC HO-3 policies cap theft of jewelry at $1,500 and firearms at $2,500.',
  'Privacy: Photos stay in your browser\'s IndexedDB vault — never stored on our servers.'
];
