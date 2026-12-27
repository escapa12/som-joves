// Drawings for «La mida importa». Each one lives in its own w × h box standing on y = h; `m` = the measured segment
// [x0, y0, x1, y1] (vertical or horizontal), whose length is the object's size.
import type { ComponentChildren } from 'preact';
import { MORE } from './MidaArtMore';
import { DUEL_ART } from './MidaArtDuel';

export interface Art { w: number; h: number; m: [number, number, number, number]; /** handle position across the width, 0–1 (default: centre) */ hx?: number; draw: (who?: string, face?: string | null) => ComponentChildren }
const O = '#15121f'; // outline
const ol = { stroke: O, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const;
const SKIN = '#f0b48c', SKIN2 = '#d8926a';
const SHIRT: Record<string, string> = { Escarpa: '#ffcc33', DjNovita: '#b38bff', Pere3: '#5be3a8', Markina: '#5bc0ff', MonkiBusiness: '#4a6fa5', Hanamichi: '#e5484d', Roc: '#ff8a5b', Granate: '#f4f0ff', WillyBux: '#3dd6c4' };

const Finger = ({ x, y, h, r = 0 }: { x: number; y: number; h: number; r?: number }) => (
  <g transform={`rotate(${r} ${x + 20} ${y + h})`}>
    <rect x={x} y={y} width={40} height={h} rx={19} fill={SKIN} {...ol} />
    <rect x={x + 10} y={y + 6} width={20} height={20} rx={8} fill="#ffe3d3" stroke={SKIN2} stroke-width={2} />
    <path d={`M${x + 9} ${y + 42}q11 6 22 0M${x + 10} ${y + 48}q10 5 20 0`} fill="none" stroke={SKIN2} stroke-width={2.5} />
    <path d={`M${x + 13} ${y + 60}l-2 7M${x + 20} ${y + 61}l0 8M${x + 27} ${y + 60}l2 7`} stroke="#4a2f22" stroke-width={2} stroke-linecap="round" />
  </g>
);

export const ART: Record<string, Art> = {
  ...MORE, ...DUEL_ART,
  padel: { w: 66, h: 66, m: [0, -9, 66, -9], draw: () => (
    <><circle cx={33} cy={33} r={32} fill="#d6ec3b" {...ol} stroke-width={2} />
      <path d="M12 10q18 22 0 46M54 10q-18 22 0 46" fill="none" stroke="#fff" stroke-width={3.5} /></>) },
  // lying on its side, fingers to the right: the thickness is measured vertically at the longest fingertip
  hand: { w: 236, h: 222, m: [246, 94, 246, 134], draw: () => (
    <g transform="translate(236 0) rotate(90)"><Finger x={42} y={98} h={112} r={-40} />
      <path d="M52 120h166v70q0 46-40 46H92q-28 0-40-40z" fill={SKIN} {...ol} />
      <Finger x={52} y={22} h={118} /><Finger x={94} y={0} h={140} /><Finger x={136} y={14} h={126} /><Finger x={178} y={42} h={98} />
      <path d="M55 126h160v36H55z" fill={SKIN} />
      <path d="M76 168q50 24 118-6M84 192q40 14 84 4" fill="none" stroke={SKIN2} stroke-width={3} stroke-linecap="round" /></g>) },
  // lower half of a face; only the pointy goatee below the chin is measured
  beard: { w: 140, h: 146, m: [112, 96, 112, 146], draw: () => (
    <><path d="M6 0Q4 58 34 82Q52 98 70 98T106 82Q136 58 134 0z" fill={SKIN} {...ol} />
      <path d="M7 26Q14 62 36 80Q54 96 70 96T104 80Q126 62 133 26Q118 54 100 52Q84 34 70 38Q56 34 40 52Q22 54 7 26z" fill="#4b3325" />
      <path d="M50 78Q58 100 70 146Q82 100 90 78z" fill="#4b3325" /><path d="M54 91Q62 112 70 146Q78 112 86 91" fill="none" {...ol} />
      <path d="M61 88l8 38M79 88l-8 38M70 86v46" stroke="#7a5640" stroke-width={2} stroke-linecap="round" />
      <path d="M46 58Q70 48 94 58Q70 74 46 58z" fill="#d9705f" {...ol} stroke-width={2} /><path d="M48 58q22 5 44 0" stroke={O} stroke-width={2} fill="none" />
      <path d="M58 6q-8 14 4 16q8 5 16 0q12-2 4-16" fill="none" stroke={SKIN2} stroke-width={4} stroke-linecap="round" /></>) },
  wine: { w: 76, h: 300, m: [86, 0, 86, 300], draw: () => (
    <><path d="M26 4h24v72q0 22 18 34q7 6 7 18v160q0 10-10 10H11q-10 0-10-10V128q0-12 7-18q18-12 18-34z" fill="#2f5a3a" {...ol} />
      <path d="M25 2h26v52H25z" fill="#8c1d35" {...ol} />
      <rect x={3} y={158} width={70} height={92} fill="#f5ecd6" stroke={O} stroke-width={2} />
      <text x={38} y={190} font-size={13} font-weight={900} fill="#8c1d35" text-anchor="middle" font-family="serif">PENEDÈS</text>
      <path d="M14 202h48M20 212h36" stroke="#b8a77e" stroke-width={3} /><text x={38} y={236} font-size={15} fill={O} text-anchor="middle">🍇</text>
      <path d="M10 136v14M10 258v24" stroke="#fff" opacity={0.4} stroke-width={5} stroke-linecap="round" /></>) },
  // no drawing of the real thing: an aubergine with a «CENSURAT» strip
  censored: { w: 116, h: 350, m: [126, 0, 126, 350], draw: () => (
    <><path d="M44 40C22 90 30 150 18 214C2 300 20 349 58 349S114 300 98 214C86 150 94 90 72 40z" fill="#6b2f8f" {...ol} />
      <path d="M46 92q-4 60-14 118" fill="none" stroke="#b07bd1" stroke-width={9} stroke-linecap="round" />
      <path d="M58 24q-34 4-34 40q14-6 20 8q8-10 14-2q6-8 14 2q6-14 20-8q0-36-34-40z" fill="#4d9a4a" {...ol} />
      <path d="M52 28Q50 10 62 2l10 5q-8 8-6 22z" fill="#3c7d3a" {...ol} />
      <g transform="rotate(-8 58 206)"><rect x={-8} y={180} width={132} height={44} fill={O} stroke="#fff" stroke-width={3} />
        <text x={58} y={210} font-size={22} font-weight={900} fill="#fff" text-anchor="middle" textLength="112" lengthAdjust="spacingAndGlyphs">CENSURAT</text></g></>) },
  person: { w: 74, h: 180, m: [84, 0, 84, 180], draw: (who = '', face) => {
    const c = SHIRT[who] ?? '#ffcc33';
    return (
      <><path d="M22 112h30l3 58H40l-3-40-3 40H19z" fill="#3b4a78" {...ol} />
        <path d="M34 168v11H8q0-9 12-11zM40 168v11h26q0-9-12-11z" fill="#f4f0ff" {...ol} stroke-width={2} />
        <path d="M20 62L6 112" stroke={O} stroke-width={15} stroke-linecap="round" /><path d="M20 62L6 112" stroke={SKIN} stroke-width={10} stroke-linecap="round" />
        <path d="M54 62L68 112" stroke={O} stroke-width={15} stroke-linecap="round" /><path d="M54 62L68 112" stroke={SKIN} stroke-width={10} stroke-linecap="round" />
        <path d="M22 52h30q10 2 12 12l3 20-13 3-1 29H21l-1-29-13-3 3-20q2-10 12-12z" fill={c} {...ol} />
        {face ? <image href={face} x={8} y={-1} width={58} height={58} />
          : <><circle cx={37} cy={28} r={27} fill={SKIN} {...ol} /><circle cx={28} cy={26} r={3} fill={O} /><circle cx={46} cy={26} r={3} fill={O} /><path d="M27 38q10 8 20 0" fill="none" stroke={O} stroke-width={3} /></>}</>
    );
  } },
  // drawn face on purpose: his avatar photo also has his baby in it, and this one stands next to the «CENSURAT» drawing
  aniol: { w: 74, h: 180, m: [84, 0, 84, 180], draw: () => (
    <><path d="M22 112h30l3 58H40l-3-40-3 40H19z" fill="#5a4632" {...ol} />
      <path d="M34 168v11H8q0-9 12-11zM40 168v11h26q0-9-12-11z" fill="#f4f0ff" {...ol} stroke-width={2} />
      <path d="M20 62L6 112M54 62L68 112" stroke={O} stroke-width={15} stroke-linecap="round" /><path d="M20 62L6 112M54 62L68 112" stroke={SKIN} stroke-width={10} stroke-linecap="round" />
      <path d="M22 52h30q10 2 12 12l3 20-13 3-1 29H21l-1-29-13-3 3-20q2-10 12-12z" fill="#ff8a5b" {...ol} />
      <path d="M17 24q0-20 20-20t20 20v10q0 20-20 22Q17 54 17 34z" fill={SKIN} {...ol} />
      <path d="M17 36q8 4 12 2 8-4 16 0 4 2 12-2-1 18-20 20-19-2-20-20z" fill="#3d2a1e" /><path d="M30 46q7-4 14 0" fill="none" stroke="#f0a090" stroke-width={3} stroke-linecap="round" />
      <path d="M15 24Q14 1 37 1T59 24Q52 12 37 12T15 24z" fill="#3d2a1e" {...ol} stroke-width={2} />
      <circle cx={29} cy={26} r={2.6} fill={O} /><circle cx={45} cy={26} r={2.6} fill={O} /><path d="M24 20l8 1M50 20l-8 1" stroke={O} stroke-width={2.5} stroke-linecap="round" /></>) },
  flask: { w: 100, h: 170, m: [110, 0, 110, 170], draw: () => (
    <><path d="M36 6V58L4 148Q-2 168 18 168H82Q102 168 96 148L64 58V6z" fill="#dff3ff" opacity={0.35} />
      <path d="M22 106L5 149Q-1 167 18 167H82Q101 167 95 149L78 106Q64 98 50 106T22 106z" fill="#5be3a8" /><path d="M22 106q14-8 28 0t28 0" fill="none" stroke="#c9ffe6" stroke-width={3} />
      {[[34, 142, 6], [58, 128, 5], [70, 150, 7], [48, 154, 4], [44, 118, 3.5], [52, 88, 4], [47, 70, 3]].map(([x, y, r]) => <circle cx={x} cy={y} r={r} fill="#c9ffe6" opacity={0.8} />)}
      <path d="M36 6V58L4 148Q-2 168 18 168H82Q102 168 96 148L64 58V6" fill="none" {...ol} stroke="#eaf7ff" /><rect x={30} y={1} width={40} height={8} rx={4} fill="#eaf7ff" />
      <path d="M70 100h-12M76 116h-12M81 132h-12" stroke="#fff" stroke-width={2.5} /><path d="M20 128l-8 24" stroke="#fff" stroke-width={4} stroke-linecap="round" opacity={0.8} /></>) },
  guitar: { w: 140, h: 360, m: [150, 0, 150, 360], draw: () => (
    <><path d="M58 4q12-8 24 0l4 46H54z" fill="#5a3520" {...ol} />{[14, 27, 40].map((y) => <><circle cx={50} cy={y} r={4} fill="#dfe3ec" stroke={O} stroke-width={1.5} /><circle cx={90} cy={y} r={4} fill="#dfe3ec" stroke={O} stroke-width={1.5} /></>)}
      <path d="M70 176Q104 172 112 200Q116 222 108 238Q138 262 136 304Q130 358 70 358T4 304Q2 262 32 238Q24 222 28 200Q36 172 70 176z" fill="#d98a3d" {...ol} />
      <path d="M70 184Q98 181 105 203Q108 222 99 240Q130 266 128 303Q122 350 70 350T12 303Q10 266 41 240Q32 222 35 203Q42 181 70 184z" fill="#eaa659" />
      <circle cx={70} cy={234} r={23} fill="#2a1810" stroke="#8c4f22" stroke-width={5} /><path d="M92 244q22 14 14 44q-14 6-24-20z" fill="#7a3d1e" />
      <rect x={60} y={48} width={20} height={168} fill="#6b4128" stroke={O} stroke-width={2.5} />{[66, 82, 97, 111, 124, 136, 147, 157, 166].map((y) => <path d={`M61 ${y}h18`} stroke="#d9d2c4" stroke-width={2} />)}
      <rect x={44} y={296} width={52} height={11} rx={4} fill="#3b2115" stroke={O} stroke-width={2} />{[64, 68, 72, 76].map((x) => <path d={`M${x} 48V300`} stroke="#f4f0ff" stroke-width={0.9} />)}</>) },
  broccoli: { w: 170, h: 180, m: [180, 0, 180, 180], draw: () => (
    <><path d="M66 92Q74 130 64 172Q84 184 106 172Q98 130 108 92z" fill="#a9d46b" {...ol} /><path d="M70 116L38 92M102 116l32-26" stroke={O} stroke-width={20} stroke-linecap="round" /><path d="M72 118L38 92M100 118l34-28" stroke="#a9d46b" stroke-width={14} stroke-linecap="round" />
      <path d="M82 122v42M92 128v30" stroke="#7fae48" stroke-width={3} stroke-linecap="round" />
      <path d="M22 98Q0 96 4 74Q0 54 22 50Q22 28 46 28Q56 4 84 4Q112 2 122 26Q148 26 148 48Q170 54 166 76Q168 98 146 98Q132 110 118 98Q102 112 86 100Q68 112 54 100Q36 110 22 98z" fill="#3f8f3a" {...ol} />
      {[[36, 60], [62, 40], [92, 30], [118, 48], [140, 70], [74, 70], [104, 74], [30, 82], [54, 84], [128, 86], [86, 50]].map(([x, y]) => <path d={`M${x - 9} ${y + 4}q0-12 9-12t9 12`} fill="none" stroke="#7cc45c" stroke-width={4} stroke-linecap="round" />)}</>) },
  // carton (28.4 cm) + half-litre bottle (21.6) + bag of breadsticks (20), 10 units per cm; generic packs with the names in plain letters
  snack: { w: 104, h: 700, m: [118, 0, 118, 700], draw: () => (
    <><g transform="translate(9 700) rotate(-90)"><rect x={2} y={2} width={280} height={82} rx={3} fill="#eef1f7" {...ol} stroke-width={5} /><path d="M4 60h276v22H4z" fill="#7fa6cf" />
      {[57, 114, 170, 227].map((x) => <path d={`M${x} 4v78`} stroke="#b9c2d3" stroke-width={2} stroke-dasharray="5 4" />)}
      <text x={142} y={47} font-size={44} font-weight={900} fill="#33507a" text-anchor="middle">LM LIGHT</text><text x={142} y={78} font-size={17} font-weight={700} fill="#fff" text-anchor="middle">10 paquets · 200 cigarrets</text></g>
      <path d="M41 228H63V246Q63 258 74 266Q86 276 86 292V396Q86 414 76 414H28Q18 414 18 396V292Q18 276 30 266Q41 258 41 246z" fill="#f3f0b4" {...ol} stroke-width={5} />
      <rect x={38} y={202} width={28} height={28} rx={4} fill="#2f74c9" {...ol} stroke-width={5} /><path d="M45 208v16M52 208v16M59 208v16" stroke="#8fbdf0" stroke-width={2.5} />
      <path d="M18 292H86V388H18z" fill="#2f74c9" stroke={O} stroke-width={4} /><text transform="translate(60 340) rotate(-90)" font-size={19} font-weight={900} fill="#fff" text-anchor="middle" textLength="86" lengthAdjust="spacingAndGlyphs">AQUARIUS</text>
      <path d="M29 280q2-6 9-11" fill="none" stroke="#fff" stroke-width={5} stroke-linecap="round" /><path d="M28 402h48" stroke="#d8d27a" stroke-width={4} />
      <path d="M6 14L14 2l8 10 8-10 8 10 8-10 8 10 8-10 8 10 8-10 8 10 8-10 4 12Q92 100 98 186L90 198l-8-10-8 10-8-10-8 10-8-10-8 10-8-10-8 10-8-10-8 10-6-12Q12 100 6 14z" fill="#e5484d" {...ol} stroke-width={5} />
      <path d="M22 30H82V112H22z" fill="#fff3dc" stroke={O} stroke-width={3} />{[29, 39, 49, 59, 69].map((x, k) => <path d={`M${x + 2} ${36 + (k % 2) * 8}V108`} stroke={O} stroke-width={10} stroke-linecap="round" />)}{[29, 39, 49, 59, 69].map((x, k) => <path d={`M${x + 2} ${36 + (k % 2) * 8}V108`} stroke="#e0a251" stroke-width={6.5} stroke-linecap="round" />)}
      <text x={52} y={150} font-size={20} font-weight={900} fill="#fff" text-anchor="middle" textLength="74" lengthAdjust="spacingAndGlyphs">PALITOS</text><path d="M28 164h48" stroke="#ffd9a0" stroke-width={5} stroke-linecap="round" /></>) },
  // drawn walking to the right, then turned 90°: nose up, so its length (nose to tail tip) stands next to a height
  tiger: { w: 104, h: 290, m: [114, 0, 114, 290], draw: () => {
    const leg = (x: number, c: string, k: number) => <path d={`M${x} 50Q${x - 2} 74 ${x + k} 84L${x + k} 94Q${x + k - 1} 102 ${x + k + 7} 102H${x + k + 21}Q${x + k + 23} 94 ${x + k + 15} 92L${x + 22} 74L${x + 26} 50z`} fill={c} {...ol} />;
    const S = (d: string, w = 4.5) => <path d={d} fill="none" stroke={O} stroke-width={w} stroke-linecap="round" />;
    return (
      <g transform="translate(0 290) rotate(-90)">
        <path d="M98 34Q66 26 44 42T8 48" fill="none" stroke={O} stroke-width={15} stroke-linecap="round" /><path d="M98 34Q66 26 44 42T8 48" fill="none" stroke="#f08a2c" stroke-width={9} stroke-linecap="round" />
        <path d="M14 48.5L8 48" stroke={O} stroke-width={10} stroke-linecap="round" />{S('M76 27v11M60 28l4 11M46 35l6 10M32 40l3 10M22 43l1 10')}
        {leg(112, '#c96a1c', -8)}{leg(196, '#c96a1c', 6)}
        <path d="M88 40Q90 22 116 20Q150 26 178 20Q206 12 226 22L236 52Q222 72 200 70Q160 78 128 68Q96 72 88 40z" fill="#f08a2c" {...ol} />
        <path d="M120 66Q160 76 200 68Q216 66 226 54Q190 62 160 60Q136 60 120 66z" fill="#fff1dc" />
        {leg(92, '#f08a2c', 4)}{leg(206, '#f08a2c', -4)}<path d="M95 52h20M209 50h20" stroke="#f08a2c" stroke-width={8} />
        {S('M108 21q-4 14 2 26M124 22q-5 14 0 28M140 24q-4 12 1 26M156 23q-4 14 1 28M172 21q-4 14 1 28M188 18q-4 16 2 30M204 16q-3 12 2 24')}{S('M97 58l14 3M98 72l12 1M212 60l13-2M210 74l12-1', 4)}
        <circle cx={232} cy={12} r={8} fill="#f08a2c" {...ol} /><circle cx={232} cy={12} r={3} fill="#fff1dc" />
        <path d="M218 32Q220 10 246 9Q264 10 270 24L285 32Q291 38 287 45Q280 56 262 56Q240 62 226 52Q216 44 218 32z" fill="#f08a2c" {...ol} />
        <path d="M264 30Q280 30 286 38Q288 50 268 54Q252 58 246 50Q254 46 256 38z" fill="#fff1dc" /><path d="M280 28Q290 30 289 37L282 37z" fill="#e8837a" stroke={O} stroke-width={2} />
        {S('M284 40q-6 7-20 5', 2.5)}{S('M240 11l2 10M250 11l0 9M226 26l9 3M224 38l10 0M230 49l8-4', 3.5)}
        <circle cx={261} cy={26} r={4.5} fill="#ffe27a" stroke={O} stroke-width={2} /><circle cx={262} cy={26} r={2} fill={O} />
      </g>
    );
  } },
  van: { w: 457, h: 196, m: [467, 0, 467, 196], draw: () => (
    <><path d="M10 160V40Q12 8 44 5L330 3Q356 3 372 20L424 88Q446 94 450 118V160Q450 170 440 170H20Q10 170 10 160z" fill="#cf2a2a" {...ol} stroke-width={4} />
      <path d="M12 112H449" stroke="#8f1717" stroke-width={4} /><path d="M12 121H449" stroke="#ff7b6b" stroke-width={2.5} />
      <path d="M28 28H112V88H24V40zM126 28H214V88H126zM228 28H300V88H228z" fill="#a9dcf2" stroke={O} stroke-width={4} stroke-linejoin="round" /><path d="M316 28H346L394 88H316z" fill="#a9dcf2" stroke={O} stroke-width={4} stroke-linejoin="round" />
      <path d="M40 82l28-48M142 82l28-48M330 82l14-40" stroke="#fff" stroke-width={6} opacity={0.55} stroke-linecap="round" />
      <path d="M120 16V166M221 16V166M308 16V166M398 100V150" stroke="#8f1717" stroke-width={3} /><path d="M232 128h20M318 128h20" stroke={O} stroke-width={6} stroke-linecap="round" />
      <path d="M8 156H452V172H8z" fill="#33333f" stroke={O} stroke-width={3} /><circle cx={440} cy={130} r={10} fill="#fff3c0" stroke={O} stroke-width={3} /><path d="M10 122h10v22H10z" fill="#ff9d3b" stroke={O} stroke-width={2.5} />
      {[98, 360].map((x) => <><circle cx={x} cy={163} r={32} fill="#1d1d26" {...ol} /><circle cx={x} cy={163} r={17} fill="#d8dce6" stroke={O} stroke-width={3} /><circle cx={x} cy={163} r={5} fill={O} /></>)}</>) },
  stego: { w: 560, h: 290, m: [570, 0, 570, 290], draw: () => {
    // plates along the back: [x, y of the base, height, tilt]
    const P = [[92, 158, 34, -26], [128, 134, 50, -20], [170, 108, 66, -13], [218, 88, 80, -5], [270, 82, 82, 2], [322, 92, 72, 9], [368, 116, 56, 16], [408, 146, 42, 22], [442, 172, 28, 28]];
    const plate = ([x, y, h, a]: number[], c: string, k = 1) => <path transform={`translate(${x} ${y + 8}) rotate(${a})`} d={`M${-h * 0.2 * k} 4L${-h * 0.42 * k} ${-h * 0.5}L0 ${-h - 6}L${h * 0.42 * k} ${-h * 0.5}L${h * 0.2 * k} 4z`} fill={c} {...ol} stroke-width={4} />;
    return (
      <><path d="M190 190h44l-4 96h-38zM352 196h36l2 90h-34z" fill="#5f7a35" {...ol} stroke-width={4} />
        {P.slice(0, -1).map(([x, y, h, a], i) => plate([(x + P[i + 1][0]) / 2, (y + P[i + 1][1]) / 2 - 2, h * 0.8, a], '#b5532a'))}
        <path d="M34 178L8 134M50 172L34 124" stroke={O} stroke-width={15} stroke-linecap="round" /><path d="M34 178L8 134M50 172L34 124" stroke="#efe6d0" stroke-width={8} stroke-linecap="round" />
        <path d="M4 192Q60 176 104 154Q160 96 252 84Q340 82 404 138Q440 172 474 186Q500 180 524 190L550 206Q560 216 548 224L508 232Q478 236 452 224Q420 236 384 232Q300 262 210 236Q160 214 122 192Q60 206 6 202z" fill="#86a84a" {...ol} stroke-width={4} />
        <path d="M136 194Q180 220 222 232Q300 254 380 228Q340 226 300 226Q210 226 136 194z" fill="#d6e2a0" />
        {P.map((p) => plate(p, '#e8763a'))}
        <path d="M152 176Q176 140 216 158Q246 184 226 220L222 286H172L178 232Q148 214 152 176z" fill="#86a84a" {...ol} stroke-width={4} /><path d="M362 190Q388 176 408 198Q414 224 402 240L404 286H364L366 238Q354 214 362 190z" fill="#86a84a" {...ol} stroke-width={4} />
        <path d="M178 280h38M370 280h28" stroke="#efe6d0" stroke-width={6} stroke-dasharray="8 5" />
        <circle cx={516} cy={200} r={6} fill="#fff" stroke={O} stroke-width={2.5} /><circle cx={518} cy={200} r={2.5} fill={O} /><path d="M550 216q-20 6-38 2" fill="none" stroke={O} stroke-width={3} stroke-linecap="round" />
        {[[270, 130], [300, 160], [250, 170], [330, 134], [290, 196], [340, 176], [130, 172], [430, 196]].map(([x, y]) => <circle cx={x} cy={y} r={7} fill="#6b8a39" />)}</>
    );
  } },
  needle: { w: 190, h: 400, m: [200, 0, 200, 400], draw: () => (
    <><path d="M44 399Q34 330 48 262Q42 190 58 130Q58 56 78 22Q94-4 114 6Q136 20 138 70Q150 130 144 196Q156 270 150 399z" fill="#c9ab8c" {...ol} stroke-width={4} />
      <path d="M100 6Q118 0 126 26Q138 60 137 100Q149 150 143 200Q155 280 149 397H112Q120 260 112 180Q116 80 100 6z" fill="#a98867" />
      <path d="M62 120q18 8 34 0M54 200q22 10 44 2M50 280q26 10 50 0M72 60q10 6 22 2M120 140q10 5 18 0M122 240q12 6 22 0M118 320q14 6 30 0" fill="none" stroke="#7d6248" stroke-width={4} stroke-linecap="round" />
      <path d="M0 400Q10 372 34 376Q44 352 66 370Q84 356 98 374Q120 354 138 370Q160 354 172 378Q188 378 190 400z" fill="#4d8a45" {...ol} stroke-width={3} />
      <path d="M96 4v-3M90 4h12" stroke="#fff" stroke-width={3} /></>) },
  bus: { w: 400, h: 104, m: [0, -10, 400, -10], draw: () => (
    <><path d="M12 2h374q8 0 10 10l3 40v32q0 6-6 6H8q-7 0-7-7V14Q1 2 12 2z" fill="#d8262f" {...ol} />
      <path d="M12 14h330v32H12z" fill="#223" /><path d="M352 14h34l5 34h-39z" fill="#9fd4ef" stroke={O} stroke-width={2} />
      {[22, 78, 190, 246].map((x) => <rect x={x} y={17} width={46} height={26} rx={3} fill="#9fd4ef" />)}
      {[133, 303].map((x) => <g><rect x={x} y={14} width={42} height={74} fill="#9fd4ef" stroke={O} stroke-width={3} /><path d={`M${x + 21} 14v74`} stroke={O} stroke-width={3} /></g>)}
      <path d="M4 56h125M179 56h120M349 56h48" stroke="#fff" stroke-width={5} />
      <text x={239} y={79} font-size={17} font-weight={900} fill="#fff" text-anchor="middle">SABADELL</text>
      {[84, 330].map((x) => <g><circle cx={x} cy={86} r={17} fill="#222" {...ol} /><circle cx={x} cy={86} r={7} fill="#c9cdd8" /></g>)}</>) },
  trex: { w: 400, h: 150, m: [0, -10, 400, -10], draw: () => (
    <><path d="M206 78l-22 34 12 24h-10l-4 12h34l-2-12-10-26 28-26z" fill="#4c7d3b" {...ol} />
      <path d="M1 52Q70 58 128 42Q190 20 250 34Q286 38 306 18Q318 2 344 3Q382 4 396 18Q402 27 396 38L350 42L352 48L388 46Q392 56 380 60L336 63Q314 66 300 76Q280 98 236 98Q180 100 140 76Q70 62 1 52z" fill="#6da64f" {...ol} />
      <path d="M352 41l3 7 5-7 5 7 5-8 5 7 5-8 5 7 5-9" fill="#fff" stroke={O} stroke-width={1.5} />
      <path d="M300 74Q280 96 236 96Q190 96 160 84Q230 88 268 68z" fill="#c9dc93" />
      <circle cx={346} cy={18} r={6} fill="#ffcc33" stroke={O} stroke-width={2} /><circle cx={348} cy={18} r={2.5} fill={O} /><path d="M334 9l20 3" stroke={O} stroke-width={3} stroke-linecap="round" />
      <path d="M278 80l14 12 10-3M292 92l8 5" fill="none" stroke={O} stroke-width={9} stroke-linecap="round" /><path d="M278 80l14 12 10-3M292 92l8 5" fill="none" stroke="#6da64f" stroke-width={5} stroke-linecap="round" />
      <path d="M174 60Q212 48 226 74Q230 94 204 108L222 132L238 138V149H200L196 134L172 108Q158 80 174 60z" fill="#6da64f" {...ol} />
      <path d="M100 52l4 13M124 47l4 15M150 40l3 14M214 30l2 14M240 32l1 12" stroke="#416d31" stroke-width={6} stroke-linecap="round" /></>) },
  sagrada: { w: 190, h: 345, m: [200, 0, 200, 345], draw: () => {
    const T = ({ x, w, top, c = '#d9b98a' }: { x: number; w: number; top: number; c?: string }) => {
      const y = 345 - top;
      return <><path d={`M${x - w / 2} 345V${y + top * 0.45}Q${x - w * 0.42} ${y + 26} ${x - 3} ${y + 14}H${x + 3}Q${x + w * 0.42} ${y + 26} ${x + w / 2} ${y + top * 0.45}V345z`} fill={c} stroke={O} stroke-width={2.5} stroke-linejoin="round" />
        {Array.from({ length: Math.floor(top / 26) }, (_, i) => <path d={`M${x - w * 0.18} ${y + 48 + i * 18}v9M${x + w * 0.18} ${y + 48 + i * 18}v9`} stroke="#8a6a42" stroke-width={3} />)}</>;
    };
    const dot = (x: number, top: number, c: string) => <circle cx={x} cy={345 - top + 8} r={7} fill={c} stroke={O} stroke-width={2} />;
    return (
      <><T x={95} w={52} top={328} c="#cbaa7c" />
        <path d="M91 0h8v10h10v8H99v14h-8V18H81v-8h10z" fill="#fff" stroke={O} stroke-width={2} />
        <T x={66} w={36} top={246} c="#c4a274" /><T x={124} w={36} top={246} c="#c4a274" />{dot(66, 246, '#ffcc33')}{dot(124, 246, '#ffcc33')}
        <T x={36} w={30} top={196} /><T x={154} w={30} top={196} /><T x={72} w={30} top={224} /><T x={118} w={30} top={224} />
        {dot(36, 196, '#ff6b6b')}{dot(154, 196, '#ff6b6b')}{dot(72, 224, '#5be3a8')}{dot(118, 224, '#5be3a8')}
        <path d="M4 345v-64l22-30 22 26 24-36 23-28 23 28 24 36 22-26 22 30v64z" fill="#e6cba0" stroke={O} stroke-width={3} stroke-linejoin="round" />
        <path d="M76 345v-46q19-40 38 0v46zM22 345v-30q12-24 24 0v30zM144 345v-30q12-24 24 0v30z" fill="#6a4a2c" stroke={O} stroke-width={2} />
        <circle cx={95} cy={258} r={11} fill="#5bc0ff" stroke={O} stroke-width={2} /></>
    );
  } },
  eiffel: { w: 250, h: 660, m: [262, 0, 262, 660], draw: () => (
    <><path d="M125 0v60" stroke={O} stroke-width={9} /><path d="M125 2v58" stroke="#a9845a" stroke-width={4} />
      <path d="M113 56h24l4 90Q146 300 172 424L190 520Q206 600 249 659H190Q176 590 125 588T60 659H1Q44 600 60 520L78 424Q104 300 109 146z" fill="#a9845a" {...ol} stroke-width={5} />
      <path d="M125 440Q100 440 92 512H158Q150 440 125 440z" fill="var(--card2)" stroke={O} stroke-width={4} />
      {[90, 130, 170, 210, 250, 290, 330, 370].map((y, i) => { const w = 9 + i * i * 0.45 + i * 1.6; return <path d={`M${125 - w} ${y}L${125 + w} ${y + 34}M${125 + w} ${y}L${125 - w} ${y + 34}`} stroke="#5f452a" stroke-width={3.5} />; })}
      <path d="M62 540l40 26M52 580l30 24M188 540l-40 26M198 580l-30 24M30 630l40-34M220 630l-40-34" stroke="#5f452a" stroke-width={5} />
      <rect x={104} y={50} width={42} height={16} fill="#8a683f" stroke={O} stroke-width={4} /><rect x={68} y={414} width={114} height={20} fill="#8a683f" stroke={O} stroke-width={4} /><rect x={44} y={512} width={162} height={24} fill="#8a683f" stroke={O} stroke-width={4} /></>) },
  earth: { w: 260, h: 260, m: [270, 0, 270, 260], draw: () => (
    <><circle cx={130} cy={130} r={128.5} fill="#2d7fd0" {...ol} />
      <path d="M112 34q24-16 44-6l22 4 26 18-12 14-26-4-10 14-22-2-14 12-16-8 4-18zM106 88q30-10 52 4l36 6 14 22 16 6-20 24-6 34-24 34-18-6-8-42-14-16-34 2-12-28z" fill="#59b35c" stroke="#357a3c" stroke-width={3} stroke-linejoin="round" />
      <path d="M8 96q22-20 34 0l10 26-14 40-14 22Q2 146 8 96zM222 172l12-10-4 26-10 6z" fill="#59b35c" stroke="#357a3c" stroke-width={3} stroke-linejoin="round" />
      <path d="M78 12q52-22 104 0-52 14-104 0zM74 246q56-14 112 0-56 24-112 0z" fill="#fff" opacity={0.9} />
      <path d="M40 66q26-12 52 0M150 78q34-14 62 2M52 206q34 12 60-4" fill="none" stroke="#fff" stroke-width={9} stroke-linecap="round" opacity={0.65} /></>) },
  moon: { w: 120, h: 120, m: [130, 0, 130, 120], draw: () => (
    <><circle cx={60} cy={60} r={59} fill="#d9d9e2" {...ol} stroke-width={2} />
      {[[38, 36, 14], [80, 30, 8], [76, 72, 18], [34, 82, 10], [52, 60, 6], [94, 52, 6], [60, 102, 8]].map(([x, y, r]) => <circle cx={x} cy={y} r={r} fill="#b1b1c0" stroke="#8f8fa3" stroke-width={2} />)}</>) },
  // a generic silver cup, fifteen times
  cups: { w: 66, h: 1102.5, m: [76, 0, 76, 1102.5], draw: () => (
    <>{Array.from({ length: 15 }, (_, i) => (
      <g transform={`translate(0 ${i * 73.5})`}>
        <path d="M14 12Q-2 10 3 28Q8 44 25 46M52 12Q68 10 63 28Q58 44 41 46" fill="none" stroke={O} stroke-width={6.5} /><path d="M14 12Q-2 10 3 28Q8 44 25 46M52 12Q68 10 63 28Q58 44 41 46" fill="none" stroke="#c3cad8" stroke-width={3.6} />
        <path d="M11 4H55Q55 38 40 52L38 62H28L26 52Q11 38 11 4z" fill="#dfe4ee" stroke={O} stroke-width={2} stroke-linejoin="round" /><path d="M9 1H57V6H9z" fill="#f6f8fc" stroke={O} stroke-width={1.8} />
        <path d="M20 62H46V67H50V73H16V67H20z" fill="#aab3c5" stroke={O} stroke-width={1.8} /><path d="M19 11Q19 32 28 44" fill="none" stroke="#fff" stroke-width={4} stroke-linecap="round" />
        <text x={36} y={30} font-size={15} font-weight={900} fill="#6b7590" text-anchor="middle">{15 - i}</text>
      </g>))}</>) },
  hoop: { w: 170, h: 395, m: [160, 90, 160, 395], draw: () => (
    <><rect x={14} y={60} width={16} height={332} fill="#8d92a8" {...ol} /><path d="M24 66L70 34M24 110l46-26" stroke={O} stroke-width={9} /><path d="M24 66L70 34M24 110l46-26" stroke="#8d92a8" stroke-width={5} />
      <rect x={0} y={380} width={56} height={14} rx={4} fill="#4d5270" {...ol} />
      <path d="M66 2h14v106H66z" fill="#fff" {...ol} />
      <path d="M88 92l10 44h32l10-44M96 92l26 44M132 92l-26 44M92 110h44M96 124h36" fill="none" stroke="#fff" stroke-width={2.5} />
      <path d="M80 90h62" stroke="#ff6a2b" stroke-width={7} stroke-linecap="round" /></>) },
};

/** Units (art) per measured length: |m|. */
export const artLen = (a: Art) => Math.abs(a.m[2] - a.m[0]) + Math.abs(a.m[3] - a.m[1]);
