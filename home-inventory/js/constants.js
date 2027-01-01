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
  // === Exact verbatim 48x48 SVGs from Bill Layne Icon Pack ===
  // Living Room (home-belongings.svg)
  sofa: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M9 21 V13 Q9 7.5 14.5 7.5 H33.5 Q39 7.5 39 13 V21" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 7.5 V25" fill="none" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 24 Q3 19 7.6 19 Q12 19 12 24 V27.5 H36 V24 Q36 19 40.4 19 Q45 19 45 24 V35.5 Q45 38.5 42 38.5 H6 Q3 38.5 3 35.5 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="12" y="25.5" width="24" height="7" rx="2.2" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 39 V43 M39 39 V43" fill="none" stroke="#0B1F3A" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 15.5 L21.6 13.6 L23.4 20.6 L16.8 22.4 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Garage (home-structures.svg)
  garage: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 21 V42.5 H42 V21 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 5.5 L45 18.5 V23 H3 V18.5 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="15.6" r="2.4" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><rect x="12" y="27.5" width="24" height="15" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 32.5 H36 M12 37.5 H36" fill="none" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Collectibles (home-replacement.svg)
  star: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 20.5 L42 15 V35.5 L24 42.5 L6 35.5 V15 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 15 L24 20.5 V42.5 L6 35.5 Z" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 8.5 L42 15 L24 21 L6 15 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M36.40 2.60 L38.87 8.60 L45.34 9.10 L40.39 13.30 L41.93 19.60 L36.40 16.20 L30.87 19.60 L32.41 13.30 L27.46 9.10 L33.93 8.60 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Firearms (coverage-forgiveness.svg)
  shield: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2.6 Q31.2 8 43 8.6 V23 Q43 38.2 24 45.4 Q5 38.2 5 23 V8.6 Q16.8 8 24 2.6 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 7.6 Q30.6 11.9 39 12.5 V23 Q39 35 24 41 Q9 35 9 23 V12.5 Q17.4 11.9 24 7.6 Z" fill="#0C6CAC"/><path d="M24.00 13.80 L26.76 20.60 L34.08 21.12 L28.47 25.85 L30.23 32.98 L24.00 29.10 L17.77 32.98 L19.53 25.85 L13.92 21.12 L21.24 20.60 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Privacy lock (document-secure.svg)
  lock: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 21 V14.5 Q14 5 24 5 Q34 5 34 14.5 V21" fill="none" stroke="#0B1F3A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 21 V14.5 Q14 5 24 5 Q34 5 34 14.5 V21" fill="none" stroke="#CDEAF7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><rect x="6.5" y="20" width="35" height="25" rx="5.5" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="31" r="5.4" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 30 V33" fill="none" stroke="#0B1F3A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Download PDF (document-download.svg)
  download: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M19 4 H29 V19.5 H38 L24 34 L10 19.5 H19 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 33 V39.5 Q5 43.5 9 43.5 H39 Q43 43.5 43 39.5 V33" fill="none" stroke="#0B1F3A" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 33 V39.5 Q5 43.5 9 43.5 H39 Q43 43.5 43 39.5 V33" fill="none" stroke="#FFC72C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Send Email (contact-email.svg)
  mail: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="3" y="9" width="42" height="30.5" rx="4.5" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 37.8 L18.6 24.4 M43 37.8 L29.4 24.4" fill="none" stroke="#0C6CAC" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.2 11.2 Q5.4 9 7.5 9 H40.5 Q42.6 9 43.8 11.2 L26.8 26 Q24 28.3 21.2 26 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',

  // === Matching custom 48x48 SVGs in Bill Layne filled-outline style ===
  // Kitchen (stove / range + pot lid)
  kitchen: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="13" width="32" height="30" rx="4" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="8" y="13" width="32" height="8.5" rx="3" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15" cy="17.2" r="2.2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.5"/><circle cx="24" cy="17.2" r="2.2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.5"/><circle cx="33" cy="17.2" r="2.2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.5"/><rect x="13" y="26.5" width="22" height="11.5" rx="2.5" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 24 H32" stroke="#0B1F3A" stroke-width="2.2" stroke-linecap="round"/><path d="M14 13 V9.5 Q14 7 16.5 7 H25.5 Q28 7 28 9.5 V13 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 7 V5 H23 V7" fill="none" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Master Bedroom (bed + two gold pillows + sky blanket)
  bed: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M7 22 V12 Q7 8 11 8 H37 Q41 8 41 12 V22" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="11" y="14.5" width="11.5" height="7" rx="2.5" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.9"/><rect x="25.5" y="14.5" width="11.5" height="7" rx="2.5" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.9"/><rect x="4" y="21.5" width="40" height="10" rx="3.5" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5"/><path d="M4 27.5 H44 V35.5 Q44 38.5 41 38.5 H7 Q4 38.5 4 35.5 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><rect x="8" y="24" width="32" height="5.5" rx="2" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.6"/><path d="M9 39 V43 M39 39 V43" fill="none" stroke="#0B1F3A" stroke-width="3.6" stroke-linecap="round"/></svg>',
  // Bathroom (bathtub + faucet + bubbles)
  bath: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M11 23 V10 Q11 6 15 6 Q19 6 19 10 V11.5" fill="none" stroke="#0B1F3A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 12 H22 L20.5 15 H17.5 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8" stroke-linejoin="round"/><circle cx="26" cy="18.5" r="3" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><circle cx="33.5" cy="16.5" r="2.2" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.6"/><circle cx="38" cy="20" r="2.8" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.6"/><path d="M4 23 H44 V29 Q44 38.5 34.5 38.5 H13.5 Q4 38.5 4 29 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><rect x="3" y="21.5" width="42" height="5" rx="2.5" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.3"/><path d="M12 38.5 L10 43 M36 38.5 L38 43" fill="none" stroke="#0B1F3A" stroke-width="3.2" stroke-linecap="round"/><path d="M16 32.5 H32" fill="none" stroke="#CDEAF7" stroke-width="2.8" stroke-linecap="round"/></svg>',
  // Office (monitor + screen + desk surface)
  office: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="7" width="36" height="24" rx="3.8" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><rect x="10" y="11" width="28" height="16" rx="1.8" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><rect x="14" y="14.5" width="10" height="9" rx="1.5" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.6"/><path d="M27.5 16 H34.5 M27.5 20 H34.5 M27.5 24 H32" stroke="#0B1F3A" stroke-width="1.9" stroke-linecap="round"/><path d="M21 31 V36 H27 V31" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.2"/><path d="M14 36 H34" stroke="#0B1F3A" stroke-width="3" stroke-linecap="round"/><rect x="4" y="38.5" width="40" height="5" rx="2.2" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.3"/></svg>',
  // Dining Room (table + chairs + gold centerpiece bowl)
  dining: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 16 V39 M6 27 H13 V39" fill="none" stroke="#0B1F3A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="4.5" y="24.5" width="9" height="4.5" rx="1.5" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><path d="M42 16 V39 M42 27 H35 V39" fill="none" stroke="#0B1F3A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="34.5" y="24.5" width="9" height="4.5" rx="1.5" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><path d="M17.5 18.5 Q24 23.5 30.5 18.5 H17.5 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2" stroke-linejoin="round"/><rect x="11" y="21.5" width="26" height="5.5" rx="2.2" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.4"/><path d="M16 27 V39 M32 27 V39" fill="none" stroke="#0B1F3A" stroke-width="3" stroke-linecap="round"/><path d="M13 39 H19 M29 39 H35" fill="none" stroke="#0B1F3A" stroke-width="2.4" stroke-linecap="round"/></svg>',
  // Den (widescreen TV + console)
  tv: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="8" width="38" height="23" rx="3.5" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5"/><rect x="9" y="12" width="30" height="15" rx="1.6" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><path d="M21 15.8 L29 19.5 L21 23.2 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8" stroke-linejoin="round"/><path d="M18 31 V34 H30 V31" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2"/><rect x="8" y="34.5" width="32" height="8" rx="2.2" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.4"/><path d="M24 34.5 V42.5" stroke="#0B1F3A" stroke-width="2"/><circle cx="15" cy="38.5" r="1.4" fill="#0C6CAC"/><circle cx="33" cy="38.5" r="1.4" fill="#0C6CAC"/></svg>',
  // Basement (stepped stairs + storage box + hanging bulb)
  basement: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="7" width="38" height="35" rx="4" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5"/><path d="M5 33 H15 V26 H24 V19 H33 V12 H43 V42 H5 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.3" stroke-linejoin="round"/><path d="M15 7 V13" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="16" r="3.4" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8"/><rect x="26" y="31" width="11" height="8" rx="1.8" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><path d="M29.5 31 V39" stroke="#0B1F3A" stroke-width="1.5"/></svg>',
  // Attic (A-frame pitched roof + attic window + storage trunk)
  attic: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M5 24 L24 7 L43 24 V41 H5 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><path d="M2.5 25 L24 5.5 L45.5 25 L41.5 28.5 L24 12.5 L6.5 28.5 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><circle cx="24" cy="23.5" r="4.8" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2"/><path d="M24 18.8 V28.2 M19.2 23.5 H28.8" stroke="#0B1F3A" stroke-width="1.5"/><rect x="14" y="32" width="20" height="9" rx="2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2"/><path d="M21 35 H27" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round"/></svg>',
  // Fine Art (gold frame + landscape)
  art: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M16 12 L24 6 L32 12" fill="none" stroke="#0B1F3A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="5" y="12" width="38" height="29" rx="3.5" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.5"/><rect x="10" y="17" width="28" height="19" rx="1.5" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2"/><circle cx="17.5" cy="23" r="2.8" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="1.6"/><path d="M10 36 L20.5 25.5 L27 31.5 L31.5 27 L38 36 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  // Jewelry (gold ring band + faceted diamond)
  jewelry: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M16.5 6 H31.5 L37.5 13 L24 23 L10.5 13 Z" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><path d="M10.5 13 H37.5 M16.5 6 L20 13 L24 23 L28 13 L31.5 6" fill="none" stroke="#0C6CAC" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="31" r="11.5" fill="none" stroke="#0B1F3A" stroke-width="7.2"/><circle cx="24" cy="31" r="11.5" fill="none" stroke="#FFC72C" stroke-width="3.2"/></svg>',
  // Custom Room/Collection Tag (inspired by discount.svg)
  tag: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M26.6 4 H40.4 Q44 4 44 7.6 V21.4 Q44 23 42.8 24.2 L25.2 42 Q23 44.2 20.8 42 L6 27.2 Q3.8 25 6 22.8 L23.8 5.2 Q25 4 26.6 4 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="36.8" cy="11.2" r="2.8" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="1.8"/><path d="M22.5 19.5 L24.5 24 L29.2 24.4 L25.6 27.4 L26.7 32 L22.5 29.5 L18.3 32 L19.4 27.4 L15.8 24.4 L20.5 24 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  // Add Custom Plus
  plus: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2.5"/><path d="M24 14 V34 M14 24 H34" fill="none" stroke="#0B1F3A" stroke-width="7.2" stroke-linecap="round"/><path d="M24 14 V34 M14 24 H34" fill="none" stroke="#FFC72C" stroke-width="3.2" stroke-linecap="round"/></svg>',
  // Camera (Photos mode)
  camera: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M16 12 L19.5 7.5 H28.5 L32 12 H40 Q44 12 44 16 V36 Q44 40 40 40 H8 Q4 40 4 36 V16 Q4 12 8 12 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><rect x="9.5" y="16.5" width="7" height="4" rx="1.2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.6"/><circle cx="24" cy="26" r="9" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.4"/><circle cx="24" cy="26" r="5.2" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8"/><circle cx="26.2" cy="23.8" r="1.5" fill="#FFFFFF"/></svg>',
  // Upload (mirror of document-download.svg)
  upload: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M19 32 H29 V17 H38 L24 4 L10 17 H19 Z" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 33 V39.5 Q5 43.5 9 43.5 H39 Q43 43.5 43 39.5 V33" fill="none" stroke="#0B1F3A" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 33 V39.5 Q5 43.5 9 43.5 H39 Q43 43.5 43 39.5 V33" fill="none" stroke="#FFC72C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // Video Walkthrough
  video: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="12" width="29" height="24" rx="4.5" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5"/><path d="M33 20 L44 13.5 V34.5 L33 28 Z" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><circle cx="13" cy="20" r="3.2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.7"/><rect x="19" y="18" width="9" height="12" rx="2" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="1.8"/></svg>',
  // Receipt / Serial Tag
  receipt: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M10 4 H38 V44 L32.5 40.5 L27 44 L21 40.5 L15.5 44 L10 40.5 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><rect x="10" y="4" width="28" height="9" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.3" stroke-linejoin="round"/><path d="M15.5 20 H32.5 M15.5 26 H27" stroke="#0B1F3A" stroke-width="2.2" stroke-linecap="round"/><rect x="15" y="30.5" width="18" height="7" rx="2" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.8"/><path d="M19 34 H29" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round"/></svg>',
  // Voice Note Microphone
  mic: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><rect x="17" y="4" width="14" height="24" rx="7" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.5"/><path d="M17.5 13 H30.5 M17.5 18.5 H30.5" stroke="#CDEAF7" stroke-width="1.8"/><path d="M10.5 21.5 A13.5 13.5 0 0 0 37.5 21.5" fill="none" stroke="#0B1F3A" stroke-width="3.2" stroke-linecap="round"/><path d="M24 35 V43 M15.5 43 H32.5" fill="none" stroke="#0B1F3A" stroke-width="3.2" stroke-linecap="round"/><circle cx="24" cy="35" r="2.8" fill="#FFC72C" stroke="#0B1F3A" stroke-width="1.6"/></svg>',
  // Sparkle / Verify Retail Price
  spark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M22 4 L26.5 17.5 L40 22 L26.5 26.5 L22 40 L17.5 26.5 L4 22 L17.5 17.5 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><path d="M38 6 L39.8 11.2 L45 13 L39.8 14.8 L38 20 L36.2 14.8 L31 13 L36.2 11.2 Z" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  // Lightbulb Tip
  bulb: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 A13 13 0 0 0 15 27.6 Q17 29.8 17 33 H31 Q31 29.8 33 27.6 A13 13 0 0 0 24 5 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><rect x="17" y="33" width="14" height="6" rx="1.8" fill="#0C6CAC" stroke="#0B1F3A" stroke-width="2.2"/><path d="M19.5 43 H28.5" stroke="#0B1F3A" stroke-width="3" stroke-linecap="round"/><path d="M18.5 15 A6 6 0 0 1 24 11" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/></svg>',
  // Alert / NC HO-3 Sub-Limits Warning
  alert: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M21.4 7.5 Q24 3 26.6 7.5 L44.2 38 Q46.8 42.5 41.6 42.5 H6.4 Q1.2 42.5 3.8 38 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 17 V28.5" stroke="#0B1F3A" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="35.2" r="2.5" fill="#0B1F3A"/></svg>',
  // Small action icons (crisp in matching stroke weight / colors)
  edit: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M10 38 L13 28 L33 8 L40 15 L20 35 Z" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2.8" stroke-linejoin="round"/><path d="M29 12 L36 19" stroke="#0B1F3A" stroke-width="2.6"/><path d="M10 38 L18 36 L12 30 Z" fill="#FFC72C" stroke="#0B1F3A" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 38 H41" stroke="#0C6CAC" stroke-width="3" stroke-linecap="round"/></svg>',
  trash: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M10 13 H38 V39 Q38 43 34 43 H14 Q10 43 10 39 Z" fill="#FFFFFF" stroke="#0B1F3A" stroke-width="2.6" stroke-linejoin="round"/><path d="M7 13 H41 M18 13 V8.5 Q18 6 20.5 6 H27.5 Q30 6 30 8.5 V13" fill="none" stroke="#0B1F3A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 21 V35 M29 21 V35" stroke="#0C6CAC" stroke-width="2.6" stroke-linecap="round"/></svg>',
  search: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="21" cy="21" r="13" fill="#CDEAF7" stroke="#0B1F3A" stroke-width="2.8"/><path d="M30.5 30.5 L42 42" stroke="#0B1F3A" stroke-width="5.5" stroke-linecap="round"/><path d="M30.5 30.5 L42 42" stroke="#FFC72C" stroke-width="2.4" stroke-linecap="round"/></svg>',
  // Crisp monochrome control icons for colored buttons / stepper circles
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6 6l-6-6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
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
