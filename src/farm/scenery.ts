import { CREAM, INK, WOOD, WOOD_DARK, type Paint } from './paint';
import type { World } from './sim';

/**
 * Where each stage is, and when: a day and a night of walking, from the coop at
 * dawn to the mill at the next sunrise, so no two stages share a light or a
 * place. Scenery stays flat and pale; ink is kept for what can be touched.
 */
export interface Scenery {
  ground: { turf: string; blade: string; earth: string; fleck: string };
  rock?: { face: string; joint: string };
  water?: { deep: string; top: string };
  back: (p: Paint, w: World) => void;
}

/** Seconds since the corn was taken, or 0. */
const after = (w: World) => (w.solvedAt === null ? 0 : w.time - w.solvedAt);
/** A frame round every tiny way through, so a little arch always looks like one. */
export function archTrim(p: Paint, x: number, y: number, w: number, h: number) {
  p.shape((c) => { c.moveTo(x, y + h); c.lineTo(x, y + h * 0.45); c.quadraticCurveTo(x, y, x + 13, y); c.lineTo(x + w - 13, y); c.quadraticCurveTo(x + w, y, x + w, y + h * 0.45); c.lineTo(x + w, y + h); }, '#372c25', 0);
}

const hay: Scenery = {
  ground: { turf: '#93b56d', blade: '#769a54', earth: '#b98a5c', fleck: '#a0744a' },
  back(p, w) {
    p.sky('#f3cfc0', '#fdf0d6', 250);
    // The sun comes up right behind the corn.
    p.circle(335, 158, 66, '#fbdc9a');
    p.circle(335, 158, 50, '#f7bd62');
    p.cloud(90, 70, 1.1);
    p.cloud(620, 46, 1.4);
    p.hills(214, 16, '#d3b9a5', 0.6);
    p.hills(242, 10, '#b3bd8d', 2.2);
    p.fence(280, '#f3e4c6');
    // The coop, and who is still in bed.
    p.rect(-96, 168, 128, 112, '#b9543d', 1.8);
    for (let x = -80; x < 30; x += 16) p.line([[x, 170], [x, 279]], '#9c4431', 1.2);
    p.poly([[-108, 170], [-32, 112], [44, 170]], '#7a5238', 1.8);
    p.rect(-14, 212, 32, 68, '#3a2d24', 1.6, 3);
    p.rect(-70, 196, 34, 26, '#fbe3a4', 1.6, 2);
    p.line([[-53, 196], [-53, 222]], INK, 1.3);
    // A pail by the bales.
    p.poly([[196, 258], [220, 258], [216, 280], [200, 280]], '#a9acb0', 1.6);
    p.shape((c) => c.arc(208, 258, 12, Math.PI, 0), null, 1.5);
    if (after(w)) for (let i = 0; i < 3; i++) p.line([[24 + i * 7, 150 - i * 9], [31 + i * 9, 143 - i * 9]], INK, 1.6);
  },
};

const hedge: Scenery = {
  ground: { turf: '#8fbb68', blade: '#6f9c4d', earth: '#a97b4f', fleck: '#8f6440' },
  back(p) {
    p.sky('#bcdfe8', '#f4f1d6', 250);
    p.circle(92, 64, 24, '#f9dc8c');
    p.cloud(250, 60, 1.2);
    p.cloud(720, 84, 0.9);
    p.hills(210, 14, '#cfdcb2', 1);
    p.hills(240, 9, '#b4cb92', 3);
    // A glasshouse, far down the garden.
    p.poly([[318, 262], [318, 206], [366, 178], [414, 206], [414, 262]], 'rgba(233, 246, 243, 0.9)', 1.2, '#8fa79f');
    for (const x of [342, 366, 390]) p.line([[x, 262], [x, x === 366 ? 178 : 192]], '#8fa79f', 1.2);
    p.line([[318, 206], [414, 206]], '#8fa79f', 1.2);
    p.fence(270, '#f7efd9', 30);
    for (const [x, c] of [[24, '#d8604a'], [68, '#f0c04f'], [172, '#e7e0f2'], [320, '#d8604a'], [388, '#f0c04f'], [462, '#e7e0f2'], [-40, '#f0c04f'], [520, '#d8604a']] as const) p.flower(x, 270, 26 + (x % 9), c);
    // The hedge: one clipped block, taller than any ordinary hop.
    const lumps: [number, number, number][] = [];
    for (let x = 212; x <= 290; x += 13) lumps.push([x, 143, 9]);
    for (let y = 154; y < 244; y += 14) lumps.push([210, y, 7], [290, y, 7]);
    p.clump(lumps, '#558a43', 1.8);
    p.rect(205, 144, 90, 126, '#558a43');
    p.clip((c) => c.rect(205, 138, 90, 132), () => {
      for (let i = 0; i < 46; i++) {
        const x = 210 + ((i * 47.3) % 82);
        const y = 146 + ((i * i * 7.7 + i * 31) % 118);
        p.shape((c) => c.arc(x, y, 4.5, Math.PI * 1.1, Math.PI * 1.9), null, 1.8, i % 3 ? '#74a859' : '#3d6d31');
      }
    });
    p.line([[205, 148], [205, 270]], INK, 1.8);
    p.line([[295, 148], [295, 270]], INK, 1.8);
  },
};

const pond: Scenery = {
  ground: { turf: '#8cbd70', blade: '#6a9d50', earth: '#a27a52', fleck: '#8a6441' },
  water: { deep: '#3f8fa6', top: '#8fd0d8' },
  back(p, w) {
    p.sky('#a9dcec', '#eef7e6', 240);
    p.cloud(60, 58, 1.3);
    p.cloud(430, 84, 1);
    p.cloud(840, 44, 1.2);
    p.hills(196, 12, '#c4dfbf', 0.3);
    p.repeat(74, (x, i) => p.tree(x + (i % 3) * 9, 222, 0.8 + (((i * 7) % 5) + 5) % 5 * 0.07, i % 2 ? '#9cc58d' : '#8cb97e', '#8b7a5c'));
    p.hills(222, 5, '#a9cf94', 2);
    p.reeds(70, 242, 5, '#5d8f4a');
    p.reeds(384, 242, 5, '#5d8f4a');
    p.reeds(-30, 242, 6, '#5d8f4a');
    p.reeds(500, 242, 6, '#5d8f4a');
    // A duck, going about its business behind the pads.
    const x = 236 + Math.sin(p.time * 0.35) * 104;
    const way = Math.cos(p.time * 0.35) > 0 ? 1 : -1;
    p.at(x, 240 + Math.sin(p.time * 2) * 1, () => {
      p.shape((c) => { c.moveTo(-17, -7); c.quadraticCurveTo(-10, -2, -4, -8); c.quadraticCurveTo(6, -12, 10, -4); c.quadraticCurveTo(8, 8, -6, 8); c.quadraticCurveTo(-16, 6, -17, -7); }, '#f4ead4', 1.6);
      p.circle(9, -13, 6.5, '#3f7a55', 1.6);
      p.poly([[14, -14], [23, -11], [14, -9.5]], '#e8a23c', 1.3);
      p.circle(10.5, -14.5, 1, CREAM);
    }, 0, way, 1);
    if (after(w)) p.cloud(200, 30, 0.6);
  },
};

const pumpkins: Scenery = {
  ground: { turf: '#c1a24e', blade: '#a08439', earth: '#96633c', fleck: '#7c4f2e' },
  back(p, w) {
    p.sky('#f2cd8c', '#fbf0d2', 260);
    p.circle(80, 70, 27, '#fae3a4');
    p.cloud(260, 52, 1.2, 'rgba(255, 248, 230, 0.85)');
    p.cloud(700, 80, 1, 'rgba(255, 248, 230, 0.85)');
    p.hills(200, 18, '#dcaa66', 2.4);
    p.hills(236, 9, '#cf9448', 0.2);
    // Rows of the pumpkin patch.
    p.repeat(34, (x, i) => { p.oval(x, 262 - (i % 2) * 7, 7, 5.5, '#c66f2f'); p.line([[x, 257 - (i % 2) * 7], [x + 2, 253 - (i % 2) * 7]], '#7d8a45', 2); });
    // The scarecrow holds up the signs.
    p.rect(184, 146, 5, 134, WOOD_DARK, 1.4);
    p.rect(148, 141, 76, 5, WOOD_DARK, 1.4);
    p.poly([[166, 143], [207, 143], [202, 196], [171, 196]], '#6f8aa3', 1.6);
    p.rect(180, 168, 12, 11, '#c9793b', 1.2);
    p.circle(186, 126, 14, '#ecd6a6', 1.6);
    p.circle(181, 124, 1.7, INK);
    p.circle(191, 124, 1.7, INK);
    p.shape((c) => c.arc(186, 128, 6, 0.3, Math.PI - 0.3), null, 1.4);
    p.oval(186, 113, 22, 4.5, '#b98d45', 1.6);
    p.shape((c) => { c.moveTo(174, 112); c.quadraticCurveTo(176, 94, 186, 95); c.quadraticCurveTo(197, 94, 198, 112); }, '#b98d45', 1.6);
    // The shelf the wagon tipped onto.
    p.rect(412, 144, 9, 136, WOOD_DARK, 1.6);
    p.line([[421, 172], [446, 146]], WOOD_DARK, 6);
    p.rect(396, 130, Math.max(84, p.view.x + p.view.w - 396), 14, WOOD, 1.8, 2);
    p.at(438, 107, () => {
      p.poly([[-24, -30], [44, -48], [52, -12], [-10, 4]], '#a4482f', 1.8);
      for (const [x, y] of [[-14, -30], [2, -38], [18, -42]] as const) p.circle(x, y, 11, '#dd7f33', 1.5);
      p.poly([[-24, -30], [44, -48], [48, -30], [-17, -14]], '#b9543d', 1.8);
      p.circle(24, 14, 16, null, 3.2, WOOD_DARK);
      for (let i = 0; i < 4; i++) p.line([[24 + Math.cos(i * 0.785) * 15, 14 + Math.sin(i * 0.785) * 15], [24 - Math.cos(i * 0.785) * 15, 14 - Math.sin(i * 0.785) * 15]], WOOD_DARK, 2);
    }, 0, 0.76);
    if (after(w)) p.line([[172, 104], [164, 96]], INK, 1.6);
  },
};

/** Wheat, thick enough to hide a fox if he cared to. */
const wheat = (p: Paint, y: number, h: number, colour: string, ear: string, every: number) =>
  p.repeat(every, (x, i) => {
    const top = y - h - ((i * 17) % 11);
    const sway = Math.sin(p.time * 1.4 + x * 0.03) * 4;
    p.line([[x, y], [x + sway * 0.4, y - h * 0.5], [x + sway, top]], colour, 2);
    p.oval(x + sway, top, 2.6, 7, ear, 0, sway * 0.05);
  });

const fox: Scenery = {
  ground: { turf: '#c9a548', blade: '#ab8634', earth: '#a87647', fleck: '#8d5f36' },
  back(p) {
    p.sky('#eeb27a', '#fcebc4', 250);
    p.circle(410, 104, 30, '#fbe2a0');
    p.cloud(120, 66, 1.3, 'rgba(255, 240, 215, 0.8)');
    p.cloud(560, 40, 1.1, 'rgba(255, 240, 215, 0.8)');
    p.hills(186, 16, '#d9a469', 1.2);
    p.tree(62, 214, 1.1, '#b98b4a', '#8c6338');
    p.tree(330, 208, 0.9, '#b98b4a', '#8c6338');
    p.hills(216, 7, '#d8b25c', 0);
    wheat(p, 272, 44, '#cfa03f', '#e3bb58', 9);
    // Where he lies, flattened down.
    p.oval(252, 270, 62, 9, '#dcb65a');
  },
};

const roof: Scenery = {
  ground: { turf: '#7f9a5d', blade: '#647e46', earth: '#8d6347', fleck: '#744e37' },
  back(p, w) {
    p.sky('#d9785c', '#fbd9a0', 290);
    p.circle(70, 214, 40, '#fbe0a0');
    p.cloud(120, 74, 1.3, 'rgba(250, 205, 170, 0.85)');
    p.cloud(470, 42, 1.5, 'rgba(250, 205, 170, 0.85)');
    p.hills(248, 17, '#a9716c', 0.4);
    p.hills(276, 9, '#867565', 2);
    p.repeat(120, (x) => p.tree(x + 20, 286, 0.9, '#75705a', '#5c4c41'));
    // The house, evening lights on.
    p.rect(228, 82, 164, 218, '#f1dfbf', 1.8);
    p.rect(128, 192, 104, 108, '#e8d2ab', 1.8);
    for (let y = 100; y < 300; y += 14) p.line([[230, y], [390, y]], 'rgba(43,33,24,0.1)', 1.2);
    const pane = (x: number, y: number, ww: number, hh: number) => {
      p.rect(x, y, ww, hh, '#ffd98a', 1.7, 2);
      p.line([[x + ww / 2, y], [x + ww / 2, y + hh]], INK, 1.3);
      p.line([[x, y + hh / 2], [x + ww, y + hh / 2]], INK, 1.3);
    };
    pane(310, 112, 38, 40);
    pane(310, 216, 38, 44);
    pane(144, 222, 34, 30);
    p.rect(190, 232, 32, 68, '#8a3f2f', 1.8, 2);
    p.circle(215, 268, 2, '#e9b64f');
    // The cat watches the bird go up.
    const c = w.members[0]?.body;
    const look = c ? Math.max(-1.6, Math.min(1.6, (c.x - 329) * 0.02)) : 0;
    p.shape((q) => { q.moveTo(316, 260); q.quadraticCurveTo(315, 240, 321, 238); q.lineTo(322, 231); q.lineTo(327, 236); q.lineTo(332, 236); q.lineTo(337, 231); q.lineTo(338, 238); q.quadraticCurveTo(344, 242, 342, 260); }, '#4a4038', 1.5);
    for (const ex of [326, 334]) { p.circle(ex, 243, 2.6, '#cfe08a'); p.circle(ex + look, 243 + (c && c.y < 180 ? -1.4 : 0.4), 1.1, INK); }
    // Two roofs, near enough flat to stand on.
    const tiles = (x: number, y: number, ww: number, hh: number) => {
      p.rect(x, y, ww, hh, '#a34a35', 1.8, 2);
      for (let tx = x + 9; tx < x + ww - 4; tx += 14) p.shape((q) => q.arc(tx, y + hh - 2, 7, 0, Math.PI), '#b9583f', 1.4);
    };
    tiles(116, 184, 176, 12);
    p.rect(236, 36, 26, 40, '#b06a50', 1.8);
    p.rect(232, 32, 34, 7, '#7a5238', 1.6);
    for (let i = 0; i < 3; i++) { const k = (p.time * 0.25 + i / 3) % 1; p.fade((1 - k) * 0.5, () => p.circle(249 + Math.sin(k * 6 + i) * 6, 28 - k * 46, 5 + k * 9, '#fbeedd')); }
    tiles(214, 74, 186, 14);
    // The weathercock himself. Taking his corn sends him round.
    const s = after(w);
    const turn = s ? Math.cos(s * 9 * Math.max(0.25, 1 - s * 0.12)) : 0.9 + Math.sin(p.time * 0.8) * 0.1;
    p.line([[292, 74], [292, 30]], INK, 2.4);
    p.line([[279, 50], [305, 50]], INK, 1.8);
    p.at(292, 32, () => p.shape((q) => {
      q.moveTo(-16, -12); q.quadraticCurveTo(-23, -19, -17, -25); q.quadraticCurveTo(-12, -14, -4, -13); q.quadraticCurveTo(3, -14, 5, -23); q.lineTo(8, -28); q.lineTo(12, -24); q.lineTo(18, -21); q.lineTo(12, -18);
      q.quadraticCurveTo(12, -3, 0, -2); q.quadraticCurveTo(-13, -2, -16, -12);
    }, '#3a2d24'), 0, turn, 1);
  },
};

const cow: Scenery = {
  ground: { turf: '#6f9468', blade: '#557a51', earth: '#7d5b45', fleck: '#674935' },
  back(p) {
    p.sky('#6f86a6', '#eec2a0', 270);
    p.stars('rgba(255, 246, 220, 0.7)', 110);
    p.hills(214, 15, '#8d8a93', 1.8);
    p.hills(246, 8, '#74856f', 0.4);
    p.fence(280, '#cbbd9f');
    // The shed: open both ends, and a loft too low for anybody to hop her back.
    p.rect(146, 186, 218, 94, '#5d4636');
    for (let x = 162; x < 364; x += 18) p.line([[x, 188], [x, 280]], '#4f3a2d', 1.4);
    p.poly([[124, 100], [255, 26], [386, 100]], '#5e4436', 1.8);
    p.rect(140, 96, 230, 92, '#a8472f', 1.8);
    for (let x = 156; x < 370; x += 16) p.line([[x, 98], [x, 186]], '#8d3a27', 1.2);
    p.rect(222, 112, 66, 58, '#3a2d24', 1.7);
    p.clip((c) => c.rect(222, 100, 66, 70), () => p.clump([[236, 168, 16], [256, 160, 18], [276, 168, 15]], '#e3bd62', 1.6));
    p.rect(218, 168, 74, 6, WOOD, 1.6);
    for (const x of [146, 356]) p.rect(x, 188, 9, 92, WOOD_DARK, 1.6);
    p.lantern(382, 112);
    p.bale(-60, 236, 60, 44);
    p.bale(500, 236, 60, 44);
  },
};

const seesaw: Scenery = {
  ground: { turf: '#5f8068', blade: '#496852', earth: '#66543f', fleck: '#534330' },
  back(p, w) {
    p.sky('#34506b', '#9db3b0', 280);
    p.stars('#f4eccb', 190);
    p.circle(150, 82, 44, 'rgba(246, 236, 200, 0.25)');
    p.circle(150, 82, 34, '#f6ecc8');
    for (const [x, y, r] of [[140, 74, 6], [160, 92, 8], [158, 68, 3.5]] as const) p.circle(x, y, r, '#e6d9ac');
    p.hills(226, 15, '#6c8a90', 0.9);
    p.repeat(96, (x, i) => p.tree(x + (i % 2) * 20, 254, 0.9, '#567a78', '#43585a'));
    p.hills(254, 8, '#5d8078', 2.6);
    // The dovecote: a drum of stone, far too tall to jump, with its tenants asleep.
    const right = 512;
    p.stones({ x: 372, y: 104, w: right - 372, h: 176 }, '#b3a994', '#988d78');
    p.line([[372, 104], [372, 280]], INK, 1.8);
    p.line([[right, 104], [right, 280]], INK, 1.8);
    p.rect(364, 90, right - 356, 14, '#cfc4ab', 1.8, 2);
    for (const [x, y] of [[404, 134], [446, 134], [488, 134], [425, 176], [467, 176]] as const) {
      p.shape((c) => { c.moveTo(x - 9, y + 11); c.lineTo(x - 9, y); c.arc(x, y, 9, Math.PI, 0); c.lineTo(x + 9, y + 11); c.closePath(); }, '#4a4138', 1.5);
      const up = w.solved && x < 480;
      if (x !== 467) {
        p.oval(x, y + 6 - (up ? 4 : 0), 6.5, 5.5, '#e9e4d6', 1.2);
        if (up) p.circle(x - 2, y - 1, 1.2, INK);
        else p.line([[x - 5, y + 4], [x - 1, y + 4]], INK, 1.2);
      }
    }
  },
};

const wall: Scenery = {
  ground: { turf: '#527464', blade: '#3f5f50', earth: '#5a4c40', fleck: '#493d33' },
  water: { deep: '#2f5f78', top: '#7db4bf' },
  back(p) {
    p.sky('#263d55', '#7f9da4', 240);
    p.stars('#eae6cf', 170);
    p.circle(150, 72, 25, '#f3ecd0');
    p.circle(160, 66, 22, '#30485f');
    p.hills(188, 13, '#506f7f', 0.2);
    // The aqueduct this wall was once part of.
    p.rect(p.view.x, 140, p.view.w, 12, '#46626f');
    p.repeat(86, (x) => p.shape((c) => { c.rect(x - 9, 150, 18, 92); c.moveTo(x - 9, 178); c.quadraticCurveTo(x - 9, 152, x - 43, 152); c.lineTo(x + 43, 152); c.quadraticCurveTo(x + 9, 152, x + 9, 178); }, '#46626f'));
    p.reeds(20, 232, 4, '#3f6a58');
    p.reeds(426, 232, 3, '#3f6a58');
    p.stones({ x: 318, y: 88, w: 46, h: 230 }, '#a39c8c', '#837b6b', 18);
    p.line([[318, 90], [318, 318]], INK, 1.8);
    p.line([[364, 90], [364, 318]], INK, 1.8);
    p.rect(313, 80, 56, 11, '#b9b2a1', 1.8, 2);
    p.clump([[320, 82, 4], [327, 80, 5], [356, 81, 5]], '#5f8a54');
  },
};

const bridge: Scenery = {
  ground: { turf: '#7a8f72', blade: '#617659', earth: '#7c6a5e', fleck: '#67574c' },
  rock: { face: '#94796a', joint: '#7a6154' },
  water: { deep: '#4f8a94', top: '#b9dcd8' },
  back(p, w) {
    p.sky('#8c9fb3', '#efd8c6', 300);
    p.cloud(180, 60, 1.6, 'rgba(255, 245, 238, 0.55)');
    p.cloud(610, 96, 1.3, 'rgba(255, 245, 238, 0.55)');
    // One canyon wall behind another, going off into the mist.
    const wallOf = (l: number, r: number, top: number, colour: string) => {
      const { view: v } = p;
      p.poly([[v.x, top], [l - 22, top], [l - 6, top + 34], [l - 12, top + 80], [l + 8, top + 130], [l, v.y + v.h], [v.x, v.y + v.h]], colour);
      p.poly([[v.x + v.w, top + 12], [r + 20, top + 12], [r + 4, top + 44], [r + 14, top + 96], [r - 8, top + 140], [r, v.y + v.h], [v.x + v.w, v.y + v.h]], colour);
    };
    wallOf(214, 290, 118, '#c4b6b4');
    wallOf(166, 336, 142, '#af9b98');
    p.fade(0.5, () => p.rect(p.view.x, 232, p.view.w, 200, '#e3cfc4'));
    // What is left of the bridge: posts, and rope that no longer meets.
    for (const x of [88, 408]) p.rect(x, 126, 9, 46, WOOD_DARK, 1.7, 2);
    const sway = Math.sin(p.time * 1.5) * 4;
    p.shape((c) => { c.moveTo(97, 134); c.quadraticCurveTo(128, 146, 152, 146); c.quadraticCurveTo(166, 152, 164 + sway, 214); }, null, 2.4, '#6b4c2c');
    p.shape((c) => { c.moveTo(408, 134); c.quadraticCurveTo(388, 146, 374, 146); c.quadraticCurveTo(364, 152, 366 + sway * 0.8, 200); }, null, 2.4, '#6b4c2c');
    for (const x of [112, 138, 387]) p.line([[x, 142], [x, 172]], '#6b4c2c', 1.8);
    if (after(w)) p.cloud(420, 40, 0.7, 'rgba(255, 245, 238, 0.8)');
  },
};

const boulder: Scenery = {
  ground: { turf: '#a9a06a', blade: '#8c8350', earth: '#a5714f', fleck: '#8b5b3e' },
  rock: { face: '#c98d66', joint: '#ae7450' },
  back(p) {
    p.sky('#eaa98f', '#fce9c9', 270);
    p.circle(44, 188, 34, '#fbdba0');
    p.cloud(300, 60, 1.3, 'rgba(255, 238, 222, 0.85)');
    p.cloud(660, 92, 1, 'rgba(255, 238, 222, 0.85)');
    // The old quarry, cut in steps.
    const { view: v } = p;
    p.poly([[v.x, 236], [30, 236], [30, 206], [96, 206], [96, 170], [280, 170], [280, 194], [330, 194], [330, 150], [v.x + v.w, 150], [v.x + v.w, 290], [v.x, 290]], '#dfae8a');
    p.poly([[v.x, 262], [66, 262], [66, 240], [270, 240], [270, 254], [v.x + v.w, 254], [v.x + v.w, 290], [v.x, 290]], '#d39d78');
    // The old working behind the wall. It is dark in there, and the corn is not.
    p.rect(340, 140, Math.max(140, v.x + v.w - 340), 150, '#6b4335');
    for (let x = 400; x < v.x + v.w; x += 84) p.rect(x, 158, 9, 128, '#9a7044', 1.5);
    p.rect(384, 150, Math.max(100, v.x + v.w - 384), 10, '#9a7044', 1.5);
    // A crane nobody has worked in years.
    p.line([[288, 254], [296, 112], [322, 130]], '#a8795a', 4);
    p.line([[296, 112], [268, 134]], '#a8795a', 3);
    p.line([[268, 134], [268 + Math.sin(p.time) * 2, 176]], '#a8795a', 1.6);
  },
};

const mill: Scenery = {
  ground: { turf: '#98ad64', blade: '#7b914a', earth: '#a87c53', fleck: '#8f6541' },
  water: { deep: '#3f86a0', top: '#9ad4dc' },
  back(p, w) {
    p.sky('#f6cf86', '#fef3d8', 280);
    p.circle(56, 96, 46, '#fdebb8');
    p.circle(56, 96, 34, '#f9ce72');
    p.cloud(150, 44, 1.2);
    p.cloud(-80, 88, 1);
    p.hills(228, 13, '#d9c98e', 0.2);
    p.hills(262, 7, '#bcc07e', 1.9);
    p.fence(290, '#f6ebcf', 28);
    // The mill, with its front off so the works can be seen.
    const right = 520;
    p.poly([[186, 40], [264, -34], [456, -34], [right + 16, 40]], '#7a5238', 1.8);
    p.rect(200, 38, right - 200, 252, '#cf8a66', 1.8);
    for (let y = 48, i = 0; y < 290; y += 10, i++) for (let x = 204 + (i % 2) * 12; x < right - 8; x += 24) p.line([[x, y], [x + 14, y]], '#b87455', 1.2);
    p.rect(356, 96, right - 368, 194, '#5b4335', 1.6);
    p.rect(212, 48, 132, 242, '#7b5b42');
    for (let x = 228; x < 344; x += 16) p.line([[x, 50], [x, 290]], '#6a4d37', 1.4);
    const s = after(w);
    // The water wheel, still until the tank runs over.
    const turn = s ? Math.min(3, s) * s * 0.7 : 0;
    p.at(428, 214, () => {
      for (let i = 0; i < 10; i++) p.at(0, 0, () => { p.rect(-2.5, 8, 5, 48, WOOD_DARK, 1.3); p.rect(-10, 53, 20, 9, WOOD, 1.5); }, (i * Math.PI) / 5);
      p.circle(0, 0, 52, null, 5.5, INK);
      p.circle(0, 0, 52, null, 2.8, WOOD);
      p.circle(0, 0, 9, '#8c8f96', 1.7);
    }, turn);
    if (s) {
      const pour = Math.min(1, s * 2);
      p.shape((c) => { c.moveTo(346, 92); c.quadraticCurveTo(384, 90, 386, 100 + 84 * pour); }, null, 11, INK);
      p.shape((c) => { c.moveTo(346, 92); c.quadraticCurveTo(384, 90, 386, 100 + 84 * pour); }, null, 8, '#8fd0dc');
    }
    // The tank, open at the top, and the floor above the wheel.
    const stave = (x: number, y: number) => { p.rect(x, y, 12, 290 - y, WOOD, 1.8); for (const by of [110, 180, 250]) p.rect(x - 1.5, by, 15, 7, '#6d6861', 1.4); };
    stave(200, 54);
    stave(344, 84);
    p.rect(356, 84, right - 356, 12, WOOD, 1.8);
    // Up from the wheel and into the tank: what running does.
    const wheel = w.all('wheel')[0]!;
    const lifting = wheel.spin > 190;
    p.shape((c) => { c.moveTo(178, 290); c.lineTo(178, 40); c.quadraticCurveTo(178, 30, 188, 30); c.lineTo(226, 30); c.lineTo(226, 42); }, null, 13, INK);
    p.shape((c) => { c.moveTo(178, 289); c.lineTo(178, 40); c.quadraticCurveTo(178, 30, 188, 30); c.lineTo(226, 30); c.lineTo(226, 41); }, null, 9.6, lifting ? '#8fd0dc' : '#a9acb0');
    p.line([[106, 228], [178, 228]], INK, 6);
    p.line([[106, 228], [178, 228]], '#8c8f96', 3);
    p.circle(178, 228, 9, '#d9a441', 1.7);
    if (lifting) {
      const level = w.all('water')[0]!.y;
      p.rect(221, 42, 10, Math.max(0, level - 42), '#8fd0dc');
      p.line([[224, 42], [224, level]], '#d7f0f2', 1.6);
    }
  },
};

export const SCENERY: Record<string, Scenery> = { hay, hedge, pond, pumpkins, fox, roof, cow, seesaw, wall, bridge, boulder, mill };
