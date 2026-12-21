import type { CountryId } from '@/features/world-countries/data/countries'

export const FLAG_COLOURS = {
  black: { label: 'Black', swatch: '#171717' },
  blue: { label: 'Blue', swatch: '#2563eb' },
  brown: { label: 'Brown', swatch: '#8b4513' },
  green: { label: 'Green', swatch: '#16a34a' },
  grey: { label: 'Grey', swatch: '#9ca3af' },
  orange: { label: 'Orange', swatch: '#f97316' },
  pink: { label: 'Pink', swatch: '#ec4899' },
  purple: { label: 'Purple', swatch: '#9333ea' },
  red: { label: 'Red', swatch: '#dc2626' },
  white: { label: 'White', swatch: '#ffffff' },
  yellow: { label: 'Yellow', swatch: '#facc15' },
} as const

export const FLAG_OUTLINES = { rectangle: 'Rectangle', square: 'Square', pennant: 'Pennant' } as const

export type FlagColour = keyof typeof FLAG_COLOURS
export type FlagOutline = keyof typeof FLAG_OUTLINES
export interface FlagColourSample {
  colour: FlagColour
  rgb: number
}

export interface FlagConstructionDefinition {
  outline: FlagOutline
  colours: readonly FlagColour[]
  primaryColours: readonly FlagColour[]
  samples: readonly FlagColourSample[]
}

type FlagPalette = Readonly<Partial<Record<FlagColour, readonly number[]>>>

// Samples are taken from the exact bundled artwork. The paths at the end of
// each line identify the matching Factbook flag description reviewed at
// https://github.com/factbook/factbook.json/blob/144d6977b2b01ac1cbd220de754c0a005616760b/
// Palestine's reference is the Palestinian Embassy in Egypt (https://palembeg.ps/index.php/en/flag).
// Answers describe the depicted variants, including Afghanistan's tricolour and Venezuela's flag without the arms.
// Mexico's law lists the stripes and the coat of arms. Brown on the eagle and blue on the water
// follow the bundled emblem and the artwork palette at https://www.schemecolor.com/color-schemes-of-all-country-flags.php/13.
// Mexico's flag law: https://portalhcd.diputados.gob.mx/LeyesBiblio/pdf_mov/Ley_sobre_el_Escudo_la_Bandera_y_el_Himno.pdf#page=4
// Argentina's embassy specifies a gold-yellow sun (https://ejapo.cancilleria.gob.ar/en/national-symbols).
// Uruguay's bundled sun has distinct brown linework.
const palettes: Readonly<Partial<Record<CountryId, FlagPalette>>> = {
  AD: { blue: [0x0018a8], brown: [0xc7b37f, 0x703d29], red: [0xd0103a, 0xd52b1e], white: [0xffffff], yellow: [0xfedf00] }, // europe/an.json
  AE: { black: [0x000000], green: [0x00843d], red: [0xc8102e], white: [0xffffff] }, // middle-east/ae.json
  AF: { black: [0x000000], green: [0x007a36], red: [0xd32011], white: [0xffffff] }, // south-asia/af.json
  AG: { black: [0x000000], blue: [0x0072c6], red: [0xce1126], white: [0xffffff], yellow: [0xfcd116] }, // central-america-n-caribbean/ac.json
  AL: { black: [0x000000], red: [0xff0000] }, // europe/al.json
  AM: { blue: [0x0033a0], orange: [0xf2a800], red: [0xd90012] }, // central-asia/am.json
  AO: { black: [0x000000], red: [0xcc092f], yellow: [0xffcb00] }, // africa/ao.json
  AR: { blue: [0x74acdf], white: [0xffffff], yellow: [0xf6b40e] }, // south-america/ar.json
  AT: { red: [0xed2939], white: [0xffffff] }, // europe/au.json
  AU: { blue: [0x012169], red: [0xe4002b], white: [0xffffff] }, // australia-oceania/as.json
  AZ: { blue: [0x00b9e4], green: [0x3f9c35], red: [0xed2939], white: [0xffffff] }, // central-asia/aj.json
  BA: { blue: [0x002395], white: [0xffffff], yellow: [0xfecb00] }, // europe/bk.json
  BB: { black: [0x000000], blue: [0x00267f], yellow: [0xffc726] }, // central-america-n-caribbean/bb.json
  BD: { green: [0x006a4e], red: [0xf42a41] }, // south-asia/bg.json
  BE: { black: [0x000000], red: [0xed2939], yellow: [0xfae042] }, // europe/be.json
  BF: { green: [0x009e49], red: [0xef2b2d], yellow: [0xfcd116] }, // africa/uv.json
  BG: { green: [0x00966e], red: [0xd62612], white: [0xffffff] }, // europe/bu.json
  BH: { red: [0xce1126], white: [0xffffff] }, // middle-east/ba.json
  BI: { green: [0x1eb53a], red: [0xce1126], white: [0xffffff] }, // africa/by.json
  BJ: { green: [0x008751], red: [0xe8112d], yellow: [0xfcd116] }, // africa/bn.json
  BN: { black: [0x000000], red: [0xcf1126], white: [0xffffff], yellow: [0xf7e017] }, // east-n-southeast-asia/bx.json
  BO: { black: [0x000000], blue: [0x0079c7, 0x00a0e1], brown: [0x473125], green: [0x00702d, 0xb2aa00, 0xc8d700], grey: [0xced0d1], red: [0xd32011], white: [0xffffff], yellow: [0xf0e53c, 0xd9c753] }, // south-america/bl.json
  BR: { blue: [0x002776], green: [0x009b3a], white: [0xffffff], yellow: [0xfedf00] }, // south-america/br.json
  BS: { black: [0x000000], blue: [0x00778b], yellow: [0xffc72c] }, // central-america-n-caribbean/bf.json
  BT: { orange: [0xff4e12], white: [0xffffff], yellow: [0xffd520] }, // south-asia/bt.json
  BW: { black: [0x000000], blue: [0x6da9d2], white: [0xffffff] }, // africa/bc.json
  BY: { green: [0x009739], red: [0xd22730], white: [0xffffff] }, // europe/bo.json
  BZ: { blue: [0x171696, 0x9dc9e2, 0x006ac8], brown: [0x653024, 0xd67c59], green: [0x338a00, 0x358b03, 0x5ac800], red: [0xd90f19], white: [0xffffff, 0xe8e8e6], yellow: [0xffe682] }, // central-america-n-caribbean/bh.json
  CA: { red: [0xd52b1e], white: [0xffffff] }, // north-america/ca.json
  CD: { blue: [0x007fff], red: [0xce1021], yellow: [0xf7d618] }, // africa/cg.json
  CF: { blue: [0x003082], green: [0x289728], red: [0xd21034], white: [0xffffff], yellow: [0xffce00] }, // africa/ct.json
  CG: { green: [0x009543], red: [0xdc241f], yellow: [0xfbde4a] }, // africa/cf.json
  CH: { red: [0xda291c], white: [0xffffff] }, // europe/sz.json
  CI: { green: [0x009e60], orange: [0xf77f00], white: [0xffffff] }, // africa/iv.json
  CK: { blue: [0x012169], red: [0xc8102e], white: [0xffffff] }, // australia-oceania/cw.json
  CL: { blue: [0x0039a6], red: [0xd52b1e], white: [0xffffff] }, // south-america/ci.json
  CM: { green: [0x007a5e], red: [0xce1126], yellow: [0xfcd116] }, // africa/cm.json
  CN: { red: [0xee1c25], yellow: [0xffff00] }, // east-n-southeast-asia/ch.json
  CO: { blue: [0x003893], red: [0xce1126], yellow: [0xfcd116] }, // south-america/co.json
  CR: { blue: [0x002b7f, 0x0f47af, 0x89c5e3], green: [0x509164, 0x078930, 0x034418], red: [0xce1126], white: [0xffffff], yellow: [0xdca842, 0xfcdd09] }, // central-america-n-caribbean/cs.json
  CU: { blue: [0x002a8f], red: [0xcf142b], white: [0xffffff] }, // central-america-n-caribbean/cu.json
  CV: { blue: [0x003893], red: [0xcf2027], white: [0xffffff], yellow: [0xf7d116] }, // africa/cv.json
  CY: { green: [0x4e5b31], orange: [0xd57800], white: [0xffffff] }, // europe/cy.json
  CZ: { blue: [0x11457e], red: [0xd7141a], white: [0xffffff] }, // europe/ez.json
  DE: { black: [0x000000], red: [0xdd0000], yellow: [0xffce00] }, // europe/gm.json
  DJ: { blue: [0x6ab2e7], green: [0x12ad2b], red: [0xd7141a], white: [0xffffff] }, // africa/dj.json
  DK: { red: [0xc60c30], white: [0xffffff] }, // europe/da.json
  DM: { black: [0x000000], brown: [0x9c4a00], green: [0x006b3f], purple: [0x9461c9], red: [0xd41c30], white: [0xffffff], yellow: [0xfcd116] }, // central-america-n-caribbean/do.json
  DO: { blue: [0x002d62], green: [0x006300, 0x00863d], red: [0xce1126], white: [0xffffff] }, // central-america-n-caribbean/dr.json
  DZ: { green: [0x006233], red: [0xd21034], white: [0xffffff] }, // africa/ag.json
  EC: { blue: [0x034ea2, 0x557176, 0x0075af, 0x1ea8d1], brown: [0x452c25], green: [0x6dbe45], grey: [0xb1babf, 0xdcddde, 0x949699], red: [0xed1c24], white: [0xffffff], yellow: [0xffdd00, 0xc69024] }, // south-america/ec.json
  EE: { black: [0x000000], blue: [0x0072ce], white: [0xffffff] }, // europe/en.json
  EG: { black: [0x000000], red: [0xce1126], white: [0xffffff], yellow: [0xc09300] }, // africa/eg.json
  ER: { blue: [0x418fde], green: [0x43b02a], red: [0xe4002b], yellow: [0xffc72c] }, // africa/er.json
  ES: { blue: [0x005bbf, 0x0039f0], grey: [0xcccccc], pink: [0xed72aa], red: [0xc60b1e, 0xad1519], yellow: [0xffc400, 0xc8b100] }, // europe/sp.json
  ET: { blue: [0x0f47af], green: [0x078930], red: [0xda121a], yellow: [0xfcdd09] }, // africa/et.json
  FI: { blue: [0x003580], white: [0xffffff] }, // europe/fi.json
  FJ: { black: [0x000000], blue: [0x69b3e7, 0x012169], green: [0x00ad50], red: [0xc8102e, 0x862633], white: [0xffffff], yellow: [0xfedd00] }, // australia-oceania/fj.json
  FM: { blue: [0x75b2dd], white: [0xffffff] }, // australia-oceania/fm.json
  FR: { blue: [0x051440], red: [0xec1920], white: [0xffffff] }, // europe/fr.json
  GA: { blue: [0x3a75c4], green: [0x009e60], yellow: [0xfcd116] }, // africa/gb.json
  GB: { blue: [0x012169], red: [0xc8102e], white: [0xffffff] }, // europe/uk.json
  GD: { green: [0x007a5e], red: [0xce1126], yellow: [0xfcd116] }, // central-america-n-caribbean/gj.json
  GE: { red: [0xff0000], white: [0xffffff] }, // central-asia/gg.json
  GH: { black: [0x000000], green: [0x006b3f], red: [0xce1126], yellow: [0xfcd116] }, // africa/gh.json
  GL: { red: [0xd00c33], white: [0xffffff] }, // north-america/gl.json
  GM: { blue: [0x0c1c8c], green: [0x3a7728], red: [0xce1126], white: [0xffffff] }, // africa/ga.json
  GN: { green: [0x009460], red: [0xce1126], yellow: [0xfcd116] }, // africa/gv.json
  GQ: { blue: [0x0073ce], brown: [0xa36629, 0x73452b], green: [0x3e9a00, 0x009a3b], red: [0xe32118], white: [0xffffff], yellow: [0xffd700] }, // africa/ek.json
  GR: { blue: [0x0d5eaf], white: [0xffffff] }, // europe/gr.json
  GT: { blue: [0x4997d0], brown: [0x6c301e], green: [0x448127, 0x406325], grey: [0xb2b6ba], white: [0xffffff], yellow: [0xf9f0aa] }, // central-america-n-caribbean/gt.json
  GW: { black: [0x000000], green: [0x009e49], red: [0xce1126], yellow: [0xfcd116] }, // africa/pu.json
  GY: { black: [0x000000], green: [0x009e49], red: [0xce1126], white: [0xffffff], yellow: [0xfcd116] }, // south-america/gy.json
  HN: { blue: [0x0d3b99], white: [0xffffff] }, // central-america-n-caribbean/ho.json
  HR: { blue: [0x001489, 0x00a3e0], red: [0xc8102e], white: [0xffffff], yellow: [0xfedb00] }, // europe/hr.json
  HT: { blue: [0x00209f, 0x0a328c], green: [0x016a16], red: [0xd21034, 0xd20014], white: [0xffffff], yellow: [0xf1b517] }, // central-america-n-caribbean/ha.json
  HU: { green: [0x477050], red: [0xce2939], white: [0xffffff] }, // europe/hu.json
  ID: { red: [0xff0000], white: [0xffffff] }, // east-n-southeast-asia/id.json
  IE: { green: [0x009a44], orange: [0xff8200], white: [0xffffff] }, // europe/ei.json
  IL: { blue: [0x0038b8], white: [0xffffff] }, // middle-east/is.json
  IN: { blue: [0x000088], green: [0x128807], orange: [0xff9933], white: [0xffffff] }, // south-asia/in.json
  IQ: { black: [0x000000], green: [0x007a3d], red: [0xce1126], white: [0xffffff] }, // middle-east/iz.json
  IR: { green: [0x239f40], red: [0xda0000], white: [0xffffff] }, // middle-east/ir.json
  IS: { blue: [0x003087], red: [0xd50032], white: [0xffffff] }, // europe/ic.json
  IT: { green: [0x008c45], red: [0xcd212a], white: [0xffffff] }, // europe/it.json
  JM: { black: [0x2d2926], green: [0x007749], yellow: [0xffb81c] }, // central-america-n-caribbean/jm.json
  JO: { black: [0x000000], green: [0x007a3d], red: [0xce1126], white: [0xffffff] }, // middle-east/jo.json
  JP: { red: [0xbc002d], white: [0xffffff] }, // east-n-southeast-asia/ja.json
  KE: { black: [0x000000], green: [0x006600], red: [0xbb0000], white: [0xffffff] }, // africa/ke.json
  KG: { red: [0xee2737], yellow: [0xfedd00] }, // central-asia/kg.json
  KH: { blue: [0x032ea1], red: [0xe00025], white: [0xffffff] }, // east-n-southeast-asia/cb.json
  KI: { blue: [0x183070], red: [0xc81010], white: [0xffffff], yellow: [0xf8d000] }, // australia-oceania/kr.json
  KM: { blue: [0x3a75c4], green: [0x3d8e33], red: [0xce1126], white: [0xffffff], yellow: [0xffc61e] }, // africa/cn.json
  KN: { black: [0x000000], green: [0x009e49], red: [0xce1126], white: [0xffffff], yellow: [0xfcd116] }, // central-america-n-caribbean/sc.json
  KP: { blue: [0x024fa2], red: [0xed1c27], white: [0xffffff] }, // east-n-southeast-asia/kn.json
  KR: { black: [0x000000], blue: [0x0047a0], red: [0xcd2e3a], white: [0xffffff] }, // east-n-southeast-asia/ks.json
  KW: { black: [0x000000], green: [0x007a3d], red: [0xce1126], white: [0xffffff] }, // middle-east/ku.json
  KZ: { blue: [0x00afca], yellow: [0xfec50c] }, // central-asia/kz.json
  LA: { blue: [0x002868], red: [0xce1126], white: [0xffffff] }, // east-n-southeast-asia/la.json
  LB: { green: [0x00a651], red: [0xed1c24], white: [0xffffff] }, // middle-east/le.json
  LC: { black: [0x000000], blue: [0x66ccff], white: [0xffffff], yellow: [0xfcd116] }, // central-america-n-caribbean/st.json
  LI: { black: [0x000000], blue: [0x002b7f], red: [0xce1126], yellow: [0xffd83d] }, // europe/ls.json
  LK: { black: [0x000000], green: [0x00534e], orange: [0xeb7400], red: [0x8d153a], yellow: [0xffbe29] }, // south-asia/ce.json
  LR: { blue: [0x002868], red: [0xbf0a30], white: [0xffffff] }, // africa/li.json
  LS: { black: [0x000000], blue: [0x00209f], green: [0x009543], white: [0xffffff] }, // africa/lt.json
  LT: { green: [0x046a38], red: [0xbe3a34], yellow: [0xffb81c] }, // europe/lh.json
  LU: { blue: [0x00a3e0], red: [0xef3340], white: [0xffffff] }, // europe/lu.json
  LV: { red: [0x9d2235], white: [0xffffff] }, // europe/lg.json
  LY: { black: [0x000000], green: [0x239e46], red: [0xe70013], white: [0xffffff] }, // africa/ly.json
  MA: { green: [0x006341], red: [0xb7312c] }, // africa/mo.json
  MC: { red: [0xce1126], white: [0xffffff] }, // europe/mn.json
  MD: { black: [0x000000], blue: [0x003da5], brown: [0xad7c59], green: [0x007749], red: [0xc8102e], yellow: [0xffd100] }, // europe/md.json
  ME: { blue: [0x1d5e91], brown: [0xb96b29], green: [0x6d8c3e], red: [0xc40308], yellow: [0xd3ae3b, 0xd4af3a] }, // europe/mj.json
  MG: { green: [0x007e3a], red: [0xfc3d32], white: [0xffffff] }, // africa/ma.json
  MH: { blue: [0x003087], orange: [0xe57200], white: [0xffffff] }, // australia-oceania/rm.json
  MK: { red: [0xd82126], yellow: [0xf8e92e] }, // europe/mk.json
  ML: { green: [0x14b53a], red: [0xce1126], yellow: [0xfcd116] }, // africa/ml.json
  MM: { green: [0x34b233], red: [0xea2839], white: [0xffffff], yellow: [0xfecb00] }, // east-n-southeast-asia/bm.json
  MN: { blue: [0x0066b3], red: [0xda2032], yellow: [0xffd900] }, // east-n-southeast-asia/mg.json
  MR: { green: [0x00a95c], red: [0xd01c1f], yellow: [0xffd700] }, // africa/mr.json
  MT: { grey: [0xcccccc], red: [0xc8102e], white: [0xffffff] }, // europe/mt.json
  MU: { blue: [0x1a206d], green: [0x00a551], red: [0xea2839], yellow: [0xffd500] }, // africa/mp.json
  MV: { green: [0x007e3a], red: [0xd21034], white: [0xffffff] }, // south-asia/mv.json
  MW: { black: [0x000000], green: [0x339e35], red: [0xce1126] }, // africa/mi.json
  MX: { blue: [0x0c8489, 0x30c2dc, 0x8cbebf], brown: [0x8f4620, 0x4d2a15, 0xf9aa51, 0xd2a567, 0x202020, 0xab6d29, 0xdbad6c], green: [0x006847, 0x9ca168, 0x717732], red: [0xce1126], white: [0xffffff] }, // north-america/mx.json
  MY: { blue: [0x000066], red: [0xcc0000], white: [0xffffff], yellow: [0xffcc00] }, // east-n-southeast-asia/my.json
  MZ: { black: [0x000000], green: [0x007168], red: [0xd21034], white: [0xffffff], yellow: [0xfce100] }, // africa/mz.json
  NA: { blue: [0x003580], green: [0x009543], red: [0xd21034], white: [0xffffff], yellow: [0xffce00] }, // africa/wa.json
  NE: { green: [0x0db02b], orange: [0xe05206], white: [0xffffff] }, // africa/ng.json
  NG: { green: [0x008751], white: [0xffffff] }, // africa/ni.json
  NI: { blue: [0x0067c6], green: [0x97c924], white: [0xffffff], yellow: [0xede71f] }, // central-america-n-caribbean/nu.json
  NL: { blue: [0x21468b], red: [0xae1c28], white: [0xffffff] }, // europe/nl.json
  NO: { blue: [0x00205b], red: [0xba0c2f], white: [0xffffff] }, // europe/no.json
  NP: { blue: [0x003893], red: [0xdc143c], white: [0xffffff] }, // south-asia/np.json
  NR: { blue: [0x002b7f], white: [0xffffff], yellow: [0xffc61e] }, // australia-oceania/nr.json
  NU: { blue: [0x012169], red: [0xc8102e], white: [0xffffff], yellow: [0xfedd00] }, // australia-oceania/ne.json
  NZ: { blue: [0x012169], red: [0xc8102e], white: [0xffffff] }, // australia-oceania/nz.json
  OM: { green: [0x008000], red: [0xdb161b], white: [0xffffff] }, // middle-east/mu.json
  PA: { blue: [0x002855], red: [0xa6192e], white: [0xffffff] }, // central-america-n-caribbean/pm.json
  PE: { blue: [0x007ea8], brown: [0x9eab05], green: [0x00a854, 0x75b52b], orange: [0xd18219], red: [0xd91023], white: [0xffffff], yellow: [0xe7ca00] }, // south-america/pe.json
  PG: { black: [0x000000], red: [0xce1126], white: [0xffffff], yellow: [0xfcd116] }, // east-n-southeast-asia/pp.json
  PH: { blue: [0x0038a8], red: [0xce1126], white: [0xffffff], yellow: [0xfcd116] }, // east-n-southeast-asia/rp.json
  PK: { green: [0x01411c], white: [0xffffff] }, // south-asia/pk.json
  PL: { red: [0xdc143c], white: [0xffffff] }, // europe/pl.json
  PS: { black: [0x000000], green: [0x007a3d], red: [0xce1126], white: [0xffffff] }, // Palestinian Embassy
  PT: { blue: [0x003399], green: [0x006600], red: [0xff0000], white: [0xffffff], yellow: [0xffff00] }, // europe/po.json
  PW: { blue: [0x0099ff], yellow: [0xffff00] }, // australia-oceania/ps.json
  PY: { black: [0x000000], blue: [0x0038a8], red: [0xd52b1e], white: [0xffffff], yellow: [0xfedf00] }, // south-america/pa.json
  QA: { red: [0x8d1b3d], white: [0xffffff] }, // middle-east/qa.json
  RO: { blue: [0x002b7f], red: [0xce1126], yellow: [0xfcd116] }, // europe/ro.json
  RS: { blue: [0x012169], red: [0xe40046], white: [0xffffff], yellow: [0xffc72c] }, // europe/ri.json
  RU: { blue: [0x0032a0], red: [0xda291c], white: [0xffffff] }, // central-asia/rs.json
  RW: { blue: [0x00a1de], green: [0x20603d], yellow: [0xfad201, 0xe5be01] }, // africa/rw.json
  SA: { green: [0x006c35], white: [0xffffff] }, // middle-east/sa.json
  SB: { blue: [0x0051ba], green: [0x215b33], white: [0xffffff], yellow: [0xfcd116] }, // australia-oceania/bp.json
  SC: { blue: [0x003f87], green: [0x007a3d], red: [0xd62828], white: [0xffffff], yellow: [0xfcd856] }, // africa/se.json
  SD: { black: [0x000000], green: [0x007229], red: [0xd21034], white: [0xffffff] }, // africa/su.json
  SE: { blue: [0x006aa7], yellow: [0xfecc00] }, // europe/sw.json
  SG: { red: [0xed2939], white: [0xffffff] }, // east-n-southeast-asia/sn.json
  SI: { blue: [0x005ce5], red: [0xff0000], white: [0xffffff], yellow: [0xffe500] }, // europe/si.json
  SK: { blue: [0x0b4ea2], red: [0xee1c25], white: [0xffffff] }, // europe/lo.json
  SL: { blue: [0x0072c6], green: [0x1eb53a], white: [0xffffff] }, // africa/sl.json
  SM: { black: [0x000000], blue: [0x62b5e5, 0x9bcbeb], green: [0x4a783c, 0x789d4a, 0x2c5234], grey: [0xbbbcbc], white: [0xffffff, 0xf1f1f2], yellow: [0xf1c400, 0xeaaa00] }, // europe/sm.json
  SN: { green: [0x00853f], red: [0xe31b23], yellow: [0xfdef42] }, // africa/sg.json
  SO: { blue: [0x4189dd], white: [0xffffff] }, // africa/so.json
  SR: { green: [0x007a33], red: [0xc8102e], white: [0xffffff], yellow: [0xffcd00] }, // south-america/ns.json
  SS: { black: [0x000000], blue: [0x0f47af], green: [0x078930], red: [0xda121a], white: [0xffffff], yellow: [0xfcdd09] }, // africa/od.json
  ST: { black: [0x000000], green: [0x12ad2b], red: [0xd21034], yellow: [0xffce00] }, // africa/tp.json
  SV: { blue: [0x0047ab, 0x004bb3], green: [0x009900], white: [0xffffff], yellow: [0xffcc00] }, // central-america-n-caribbean/es.json
  SY: { black: [0x000000], green: [0x007a3d], red: [0xce1126], white: [0xffffff] }, // middle-east/sy.json
  SZ: { black: [0x000000], blue: [0x3e5eb9, 0x3d5da7], red: [0xb10c0c], white: [0xffffff], yellow: [0xffd900] }, // africa/wz.json
  TD: { blue: [0x00205b], red: [0xc8102e], yellow: [0xffcd00] }, // africa/cd.json
  TG: { green: [0x006a4e], red: [0xd21034], white: [0xffffff], yellow: [0xffce00] }, // africa/to.json
  TH: { blue: [0x2d2a4a], red: [0xa51931], white: [0xf4f5f8] }, // east-n-southeast-asia/th.json
  TJ: { green: [0x006600], red: [0xcc0000], white: [0xffffff], yellow: [0xf8c300] }, // central-asia/ti.json
  TL: { black: [0x000000], red: [0xdc241f], white: [0xffffff], yellow: [0xffc726] }, // east-n-southeast-asia/tt.json
  TM: { green: [0x00843d], red: [0xd22730], white: [0xffffff], yellow: [0xffc72c] }, // central-asia/tx.json
  TN: { red: [0xe70013], white: [0xffffff] }, // africa/ts.json
  TO: { red: [0xc10000], white: [0xffffff] }, // australia-oceania/tn.json
  TR: { red: [0xe30a17], white: [0xffffff] }, // middle-east/tu.json
  TT: { black: [0x000000], red: [0xce1126], white: [0xffffff] }, // central-america-n-caribbean/td.json
  TV: { blue: [0x009cde, 0x012169], red: [0xc8102e], white: [0xffffff], yellow: [0xfedd00] }, // australia-oceania/tv.json
  TW: { blue: [0x000095], red: [0xfe0000], white: [0xffffff] }, // east-n-southeast-asia/tw.json
  TZ: { black: [0x000000], blue: [0x00a3dd], green: [0x1eb53a], yellow: [0xfcd116] }, // africa/tz.json
  UA: { blue: [0x0057b7], yellow: [0xffd700] }, // europe/up.json
  UG: { black: [0x000000], grey: [0x9ca69c], red: [0xd90000], white: [0xffffff], yellow: [0xfcdc04] }, // africa/ug.json
  US: { blue: [0x3c3b6e], red: [0xb22234], white: [0xffffff] }, // north-america/us.json
  UY: { blue: [0x0038a8], brown: [0x7b3f00], white: [0xffffff], yellow: [0xfcd116] }, // south-america/uy.json
  UZ: { blue: [0x0099b5], green: [0x1eb53a], red: [0xce1126], white: [0xffffff] }, // central-asia/uz.json
  VA: { grey: [0xcccccc], red: [0xfa0204], white: [0xffffff], yellow: [0xffe000, 0xce9d09] }, // europe/vt.json
  VC: { blue: [0x002674], green: [0x007c2e], yellow: [0xfcd022] }, // central-america-n-caribbean/vc.json
  VE: { blue: [0x00247d], red: [0xcf142b], white: [0xffffff], yellow: [0xffcc00] }, // south-america/ve.json
  VN: { red: [0xda251d], yellow: [0xffff00] }, // east-n-southeast-asia/vm.json
  VU: { black: [0x000000], green: [0x009543], red: [0xd21034], yellow: [0xfdce12] }, // australia-oceania/nh.json
  WS: { blue: [0x002b7f], red: [0xce1126], white: [0xffffff] }, // australia-oceania/ws.json
  XK: { blue: [0x244aa5], white: [0xffffff], yellow: [0xd0a650] }, // europe/kv.json
  YE: { black: [0x000000], red: [0xce1126], white: [0xffffff] }, // middle-east/ym.json
  ZA: { black: [0x000000], blue: [0x001489], green: [0x007749], red: [0xe03c31], white: [0xffffff], yellow: [0xffb81c] }, // africa/sf.json
  ZM: { black: [0x000000], green: [0x198a00], orange: [0xef7d00], red: [0xde2010] }, // africa/za.json
  ZW: { black: [0x000000], green: [0x006400], red: [0xd40000], white: [0xffffff], yellow: [0xffd200] }, // africa/zi.json
}

export type FlagBaseShape = { orientation?: 'vertical' | 'horizontal'; bands?: readonly { colour: FlagColour; ratio: number }[]; custom?: 'dominican' | 'equatorial-guinea' | 'montenegro' | 'fiji' | 'dominica' | 'uruguay'; primary?: readonly FlagColour[] }

const baseShapes: Partial<Record<CountryId, FlagBaseShape>> = {
  DO: { custom: 'dominican', primary: ['blue', 'white', 'red'] },
  GQ: { custom: 'equatorial-guinea', primary: ['green', 'white', 'red', 'blue'] },
  ME: { custom: 'montenegro', primary: ['yellow', 'red'] },
  FJ: { custom: 'fiji', primary: ['blue', 'red', 'white'] },
  DM: { custom: 'dominica', primary: ['green', 'yellow', 'white', 'black', 'red'] },
  UY: { custom: 'uruguay', primary: ['blue', 'white', 'yellow'] },
  AD: { orientation: 'vertical', bands: [{ colour: 'blue', ratio: 32 }, { colour: 'yellow', ratio: 36 }, { colour: 'red', ratio: 32 }] },
  AF: { orientation: 'vertical', bands: [{ colour: 'black', ratio: 1 }, { colour: 'red', ratio: 1 }, { colour: 'green', ratio: 1 }] },
  BO: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'yellow', ratio: 1 }, { colour: 'green', ratio: 1 }] },
  BZ: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'blue', ratio: 8 }, { colour: 'red', ratio: 1 }] },
  CR: { orientation: 'horizontal', bands: [{ colour: 'blue', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'red', ratio: 2 }, { colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  EC: { orientation: 'horizontal', bands: [{ colour: 'yellow', ratio: 2 }, { colour: 'blue', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  EG: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'black', ratio: 1 }] },
  ES: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'yellow', ratio: 2 }, { colour: 'red', ratio: 1 }] },
  GT: { orientation: 'vertical', bands: [{ colour: 'blue', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  HR: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  HT: { orientation: 'horizontal', bands: [{ colour: 'blue', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  MD: { orientation: 'vertical', bands: [{ colour: 'blue', ratio: 1 }, { colour: 'yellow', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  MT: { orientation: 'vertical', bands: [{ colour: 'white', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  MX: { orientation: 'vertical', bands: [{ colour: 'green', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  NI: { orientation: 'horizontal', bands: [{ colour: 'blue', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  PE: { orientation: 'vertical', bands: [{ colour: 'red', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  PT: { orientation: 'vertical', bands: [{ colour: 'green', ratio: 2 }, { colour: 'red', ratio: 3 }] },
  PY: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  RS: { orientation: 'horizontal', bands: [{ colour: 'red', ratio: 1 }, { colour: 'blue', ratio: 1 }, { colour: 'white', ratio: 1 }] },
  SI: { orientation: 'horizontal', bands: [{ colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  SK: { orientation: 'horizontal', bands: [{ colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  SM: { orientation: 'horizontal', bands: [{ colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  SV: { orientation: 'horizontal', bands: [{ colour: 'blue', ratio: 1 }, { colour: 'white', ratio: 1 }, { colour: 'blue', ratio: 1 }] },
  UG: { orientation: 'horizontal', bands: [{ colour: 'black', ratio: 1 }, { colour: 'yellow', ratio: 1 }, { colour: 'red', ratio: 1 }, { colour: 'black', ratio: 1 }, { colour: 'yellow', ratio: 1 }, { colour: 'red', ratio: 1 }] },
  VA: { orientation: 'vertical', bands: [{ colour: 'yellow', ratio: 1 }, { colour: 'white', ratio: 1 }] },
}

export function getFlagConstructionDefinition(countryId: CountryId): FlagConstructionDefinition | undefined {
  const palette = Object.prototype.hasOwnProperty.call(palettes, countryId) ? palettes[countryId] : undefined
  if (!palette) return undefined
  const outline = countryId === 'NP' ? 'pennant' : countryId === 'CH' || countryId === 'VA' ? 'square' : 'rectangle'
  const colours = (Object.keys(FLAG_COLOURS) as FlagColour[]).filter(colour => palette[colour])
  const primaryColours = baseShapes[countryId] ? baseShapes[countryId]!.primary ?? colours.filter(colour => baseShapes[countryId]!.bands?.some(band => band.colour === colour)) : colours
  const samples = colours.flatMap(colour => (palette[colour] ?? []).map(rgb => ({ colour, rgb })))
  return { outline, colours, primaryColours, samples }
}

export function getFlagConstructionBaseShape(countryId: CountryId): FlagBaseShape | undefined {
  return baseShapes[countryId]
}

export function classifyFlagConstructionGuess(countryId: CountryId, colour: FlagColour, mode: 'primary' | 'all'): 'answer' | 'emblem-detail' | 'absent' {
  const definition = getFlagConstructionDefinition(countryId)
  if (!definition) return 'absent'
  if ((mode === 'all' ? definition.colours : definition.primaryColours).includes(colour)) return 'answer'
  return mode === 'primary' && definition.colours.includes(colour) ? 'emblem-detail' : 'absent'
}
