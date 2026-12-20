/* Selbst gezeichnete Werkzeug-Symbole (keine Herstellerbilder, neutrale Farben). Ein Symbol je Werkzeugart, Bits nur als Profil.
   Jedes Symbol steht einmal als <symbol> im Dokument, die Listen verweisen mit <use> darauf.
   werkSym(name) sucht am Namen das passende Symbol heraus, '' = nichts Passendes. */
const SYM = (() => {
  const K = '#23272b', p = (d, f, s = K, w = 2.2) => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`, l = (d, s = K, w = 1.6) => p(d, 'none', s, w);
  const ST = 'url(#w-st)', DK = 'url(#w-dk)', FL = 'url(#w-fl)', GR = 'url(#w-gr)', YE = 'url(#w-ye)', CU = 'url(#w-cu)';
  const mir = s => `<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`, dreh = (a, s) => `<g transform="rotate(${a} 100 100)">${s}</g>`, um = (t, s) => `<g transform="${t}">${s}</g>`;
  const kreis = (x, y, r, f, s = K, w = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
  const niete = (x, y, r) => kreis(x, y, r, 'url(#w-ni)') + kreis(x, y, r * .5, 'none', '#7b8289', 1.2);
  const eck = (n, x, y, r, o = 0) => 'M' + Array.from({ length: n }, (_, i) => `${(x + r * Math.cos(o + i * 2 * Math.PI / n)).toFixed(1)} ${(y + r * Math.sin(o + i * 2 * Math.PI / n)).toFixed(1)}`).join('L') + 'Z';
  const zahn = (x0, y0, x1, y1, n, h) => Array.from({ length: 2 * n + 1 }, (_, i) => `L${(x0 + (x1 - x0) * i / (2 * n)).toFixed(1)} ${(y0 + (y1 - y0) * i / (2 * n) + (i % 2 ? h : 0)).toFixed(1)}`).join('');
  // Stange oder Griff entlang einer Linie: Rand, Farbe, Schatten, Einlage, Glanz
  const griff = (d, w = 18) => [['#17191b', w + 4, 0], ['#ffb900', w, 0], ['#cf8c00', w * .34, w * .3], ['#2c2c2c', w * .44, -.5], ['#6a6a6a', w * .12, -w * .12]].map(([c, b, o]) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${b.toFixed(1)}" transform="translate(${o.toFixed(1)} 0)"/>`).join('');
  const stange = (d, w = 12, c = ['#23272b', '#aab1b8', '#eef1f3']) => [[c[0], w + 4, 0], [c[1], w, 0], [c[2], w * .3, -w * .18]].map(([f, b, o]) => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${b.toFixed(1)}" transform="translate(${o.toFixed(1)} ${o.toFixed(1)})"/>`).join('');
  /* Zangen: linke Kopfhälfte wird gespiegelt */
  const ARM = p('M92 88C80 96 72 106 69 120L82 124C84 112 92 106 106 100Z', DK), G1 = 'M74 118C63 142 66 164 73 188';
  const zange = (h, mitte = '', { y = 84, g = griff(G1), arm = ARM, naht = 'M100 14V74' } = {}) => arm + mir(arm) + g + mir(g) + mir(h) + h + (naht ? l(naht, '#1c1f22', 2.4) : '') + mitte + niete(100, y, 11);
  const rillen = (a, b, x = 89, d = 5) => { let s = ''; for (let y = a; y <= b; y += d) s += `M${x} ${y}H100`; return l(s, '#6b7279', 1.5); };
  const kombi = zange(p('M100 12H88L80 34L76 62C74 74 77 84 84 92L94 100H100Z', FL) + l('M80 36L78 62', '#fff', 2) + p('M100 47Q90 48 90 58Q90 68 100 69Z', '#4a5056', K, 1.5) + rillen(18, 42));
  const seiten = zange(p('M100 22C84 23 70 36 68 56C67 66 69 75 74 82L92 98H100Z', FL) + p('M100 22C91 24 85 33 85 45C87 55 93 62 100 66Z', '#f4f6f7', '#7a8188', 1.5), '', { naht: 'M100 22V66' });
  const spitz = zange(p('M100 4H95L89 38L80 70C77 80 80 88 86 94L94 100H100Z', FL) + rillen(10, 50, 94), '', { naht: 'M100 5V74' });
  const flach = zange(p('M100 14H84L80 60L78 74C77 84 81 90 86 94L94 100H100Z', FL) + rillen(20, 52, 88), '', { naht: 'M100 15V74' });
  const ring = zange(p('M94 10H89L88 38H94Z', DK) + p('M96 34H88L80 58L76 74C74 82 79 90 86 94L94 100H100V66Z', FL) + l('M85 50L79 72', '#fff', 2), '', { naht: 'M100 66V74' });
  const vorn = zange(p('M100 22C80 20 62 32 62 52C62 66 72 74 82 82L92 98H100V84C88 76 82 66 84 54C86 44 92 40 100 40Z', FL) + l('M68 46Q71 32 88 27', '#fff', 2.4), '', { naht: 'M100 22V40' });
  const kabel = zange(p('M97 10C76 18 62 38 65 60C67 74 76 86 86 94L94 100H100V80C86 74 79 62 81 46C82 32 90 22 97 10Z', FL) + l('M71 60C70 44 76 30 86 21', '#fff', 2), kreis(100, 50, 15, '#2c2c2c') + kreis(100, 50, 8, CU, '#7a3d12', 1.5), { naht: '', y: 86 });
  const abiso = zange(p('M100 12H86L75 28V64C73 78 78 87 86 94L94 100H100Z', FL) + l('M79 32V62', '#fff', 2), kreis(100, 44, 12, '#2c2c2c') + kreis(100, 44, 6, CU, '#7a3d12', 1.5) + p('M62 112H80V120H62Z', ST), { naht: 'M100 12V74' });
  const crimp = zange(p('M100 8H72L58 26V68L76 90L94 100H100Z', DK) + l('M64 30V64', '#9aa1a8', 2.4) + p('M100 18L86 24V30L100 36ZM100 42L87 47V53L100 58Z', '#e5e8ea', K, 1.4), '', { naht: 'M100 8V74' });
  const GB = 'M86 104C76 130 66 160 62 190', AB = p('M90 86L76 112L92 118L104 98Z', DK);
  const bolzen = zange(p('M100 16H94C80 24 73 38 73 54V80L86 94H100V58Q88 52 88 42Q90 30 100 26Z', DK) + l('M78 54C78 42 83 31 91 24', '#b5bcc3', 2.4), '', { naht: 'M100 58V76', g: griff(GB, 17), arm: AB, y: 80 });
  const grip = zange(p('M100 12H88L78 36L74 64C73 76 78 86 86 94L94 100H100Z', ST) + rillen(18, 60, 86, 6), '', { g: stange(G1, 13), naht: 'M100 12V74' }) + p('M122 184H138V198H122Z', DK);
  const wapu = (a, b) => dreh(32, griff('M86 92C78 126 70 152 70 188', 17) + griff('M114 108C126 132 124 160 118 188', 17)
    + p(`M62 18C70 8 92 4 128 8L134 12L132 26${zahn(130, 27, 94, 30, a, b)}C88 34 88 40 92 46L126 88C132 98 126 112 114 112C106 112 102 106 98 100L68 64C58 50 54 30 62 18Z`, DK) + l('M72 22C78 15 92 12 122 14', '#9aa1a8', 2.4) + l('M88 54L116 90', '#15181a', 9) + l([0, 1, 2, 3, 4, 5].map(i => `M${(88 + i * 4.6).toFixed(1)} ${(51 + i * 5.9).toFixed(1)}l4 -2`).join(''), '#8f969d', 1.8)
    + p(`M98 50${zahn(98, 50, 136, 46, a, -b)}L144 54C146 66 140 78 130 88L124 108C120 116 106 116 104 106L104 92L112 78C112 66 104 62 98 50Z`, FL) + l('M140 56C140 68 134 78 126 86', '#fff', 2.2) + niete(114, 94, 8.5));
  /* Schraubendreher: Klinge je nach Art, Griff gleich */
  const GRIFF = p('M84 92C80 96 80 104 84 110C76 118 74 134 77 150C78 166 80 180 88 187C94 191 106 191 112 187C120 180 122 166 123 150C126 134 124 118 116 110C120 104 120 96 116 92C110 88 90 88 84 92Z', GR, '#111') + p('M84 110C92 114 108 114 116 110L120 120C108 125 92 125 80 120Z', YE, '#111', 1.4) + p('M86 130C84 146 85 162 89 176L95 178V128Z', YE, '#111', 1.2) + p('M114 130C116 146 115 162 111 176L105 178V128Z', YE, '#111', 1.2) + l('M99 128V180', '#8a8a8a', 1.8) + p('M84 182C92 187 108 187 116 182L112 187C106 191 94 191 88 187Z', YE, '#111', 1.2);
  const HALS = p('M92 76H108V92H92Z', DK), dreher = kl => dreh(40, kl + HALS + GRIFF), KLINGE = p('M94 8H106V80H94Z', ST) + p('M94 8H106V20L104 25H96L94 20Z', '#3a3f44');
  const sd = dreher(KLINGE);
  const sdNuss = dreher(p('M95 40H105V80H95Z', ST) + p('M88 8H112V36L106 44H94L88 36Z', ST) + l('M96 9V34M105 9V34', '#6c737a', 1.6));
  const sdDreh = dreher(KLINGE) + dreh(40, p('M90 126H110V164H90Z', '#fff', '#111', 1.6) + l('M90 134H98M90 141H102M90 148H98M90 155H102', '#111', 1.8));
  const halter = dreher(p('M95 44H105V80H95Z', ST) + p('M89 28H111V60H89Z', DK) + l('M94 33V55M100 33V55M106 33V55', '#8f969d', 1.6) + p('M95 6L100 2L105 6V28H95Z', YE));
  const quer = dreh(35, p('M95 66H105V186H95Z', ST) + p('M95 174H105V186L102 190H98L95 186Z', '#3a3f44') + p('M90 60H110V80H90Z', DK) + p('M42 34C40 24 48 18 58 20C80 26 120 26 142 20C152 18 160 24 158 34V46C158 56 150 60 142 58C120 62 80 62 58 58C50 60 42 56 42 46Z', GR, '#111') + p('M60 28C82 34 118 34 140 28V35C118 41 82 41 60 35Z', YE, '#111', 1.2) + l('M60 48C82 53 118 53 140 48', '#8a8a8a', 2));
  /* Schlüssel */
  const MAUL = 'M92 58C78 52 70 40 74 22L81 10L88 14L87 34L100 41L113 34L112 14L119 10L126 22C130 40 122 52 108 58', STEG = y => p(`M96 66H104L105 ${y}H95Z`, '#9aa1a8', '#6c737a', 1.2) + l(`M97 68V${y - 2}`, '#eef1f3', 1.6);
  const zwoelf = 'M' + Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, r = i % 2 ? 11 : 14; return `${(100 + r * Math.cos(a)).toFixed(1)} ${(164 + r * Math.sin(a)).toFixed(1)}`; }).join('L') + 'Z';
  const ringmaul = `${p(MAUL + 'L110 142C122 148 124 160 123 166C121 181 110 188 100 188C90 188 79 181 77 166C76 160 78 148 90 142Z', ST)}${STEG(134)}${kreis(100, 164, 19, 'none', '#6c737a', 1.4)}${p(zwoelf, '#fff', K, 1.8)}${l('M78 24Q76 40 90 50M122 24Q124 40 110 50', '#fff', 2)}`;
  const maul = p(MAUL + 'V142C122 148 130 160 126 178L119 190L112 186L113 166L100 159L87 166L88 186L81 190L74 178C70 160 78 148 92 142Z', ST) + STEG(134) + l('M78 24Q76 40 90 50M78 176Q76 160 90 150', '#fff', 2);
  const doppelring = [32, 168].map(y => kreis(100, y, 24, ST)).join('') + p('M91 52H109V148H91Z', ST) + STEG(134) + [32, 168].map(y => p(eck(6, 100, y, 14), '#fff', K, 1.8)).join('');
  const wi = (x, y, w, c) => stange(`M${x} ${y}H${x + 46}Q${x + 62} ${y} ${x + 62} ${y + 16}V184`, w, c), SW = ['#15181a', '#4a5056', '#a7aeb5'];
  const winkel = stange('M46 34H112Q142 34 142 64V178', 16, SW);
  const winkelsatz = wi(92, 24, 12, SW) + wi(72, 46, 11, SW) + wi(52, 68, 10, SW) + wi(32, 90, 8, SW) + p('M84 128H164V156H84Z', YE, '#111') + l('M92 142H156', '#8a5f00', 2);
  /* Knarre und Zubehör */
  const knarre = dreh(40, p('M91 44H109V96H91Z', ST) + kreis(100, 32, 25, ST) + kreis(100, 32, 17, DK) + p('M91 23H109V41H91Z', FL) + kreis(100, 32, 3, '#6c737a', K, 1) + HALS + GRIFF);
  const moment = dreh(40, p('M92 34H108V136H92Z', ST) + kreis(100, 22, 18, ST) + p('M93 15H107V29H93Z', DK) + p('M94 74H106V118H94Z', '#fff', K, 1.4) + l('M94 82H100M94 90H103M94 98H100M94 106H103M94 113H100', K, 1.8) + p('M88 128H112V186Q112 194 100 194Q88 194 88 186Z', GR, '#111') + p('M88 134H112V142H88ZM88 178H112V185H88Z', YE, '#111', 1.2) + l('M95 146V174M101 146V174M107 146V174', '#7d7d7d', 1.8));
  const NUSS = p('M60 52V116L70 138V166Q100 180 130 166V138L140 116V52Z', ST) + `<ellipse cx="100" cy="52" rx="40" ry="20" fill="url(#w-fl)" stroke="${K}" stroke-width="2.2"/>` + p('M124 52L112 62.500H88L76 52L88 41.500H112Z', '#25292d') + p('M60 100Q100 120 140 100V112Q100 132 60 112Z', YE, K, 1.6);
  const bitnuss = p('M90 16L100 10L110 16V74H90Z', DK) + l('M96 20V70', '#a7aeb5', 2) + um('translate(0 22)', p('M66 52V104L72 120V152Q100 164 128 152V120L134 104V52Z', ST) + `<ellipse cx="100" cy="52" rx="34" ry="13" fill="url(#w-fl)" stroke="${K}" stroke-width="2.2"/>` + p('M66 86Q100 102 134 86V97Q100 113 66 97Z', YE, K, 1.6)) + p('M90 40L100 34L110 40V74Q100 79 90 74Z', DK);
  const verl = dreh(40, p('M92 8H108V30H92Z', FL) + kreis(100, 19, 4, 'url(#w-ni)', K, 1.2) + p('M86 30H114V48L108 56V146H92V56L86 48Z', ST) + p('M82 144H118V190H82Z', ST) + l('M88 150V184M94 150V184M100 150V184M106 150V184M112 150V184', '#6c737a', 2));
  const schaft = dreh(40, p('M90 8L100 2L110 8V54H90Z', YE) + p('M82 48H118V116H82Z', ST) + l('M82 60H118M82 104H118', '#6c737a', 2) + p('M88 116H112V128L108 134L112 140V188L108 194H92L88 188V140L92 134L88 128Z', DK) + l('M96 142V186', '#a7aeb5', 2));
  const bohrer = dreh(40, p('M100 4L112 18V128H88V18Z', ST) + [24, 48, 72, 96].map(y => p(`M88 ${y + 22}C96 ${y + 18} 106 ${y + 8} 112 ${y - 2}V${y + 8}C106 ${y + 18} 96 ${y + 28} 88 ${y + 32}Z`, '#4a5056', K, 1.2)).join('') + p('M86 128H114V186L108 194H92L86 186Z', YE) + l('M95 132V190M105 132V190', '#8a5f00', 2));
  /* Sätze, Koffer, Taschen */
  const sdKlein = KLINGE + HALS + GRIFF;
  const satz = (s, k = .86) => um(`translate(${100 - 100 * k - 52} ${100 - 100 * k}) scale(${k})`, s) + um(`translate(${100 - 100 * k} ${100 - 100 * k}) scale(${k})`, s) + um(`translate(${100 - 100 * k + 52} ${100 - 100 * k}) scale(${k})`, s);
  const bitsatz = p('M20 74H180V164Q180 174 170 174H30Q20 174 20 164Z', GR, '#111') + [34, 62, 90, 118, 146].map((x, i) => p(`M${x} 40L${x + 10} 32L${x + 20} 40V104H${x}Z`, i % 2 ? YE : ST) + l(`M${x + 7} 42V100`, '#fff', 1.6)).join('') + p('M20 100H180V124H20Z', YE, '#111') + l('M34 148H166', '#6a6a6a', 4);
  const nusssatz = p('M14 138H186V164Q186 170 180 170H20Q14 170 14 164Z', GR, '#111') + p('M14 138H186V147H14Z', YE, '#111', 1.4) + [[14, .34], [54, .4], [98, .46]].map(([x, s]) => um(`translate(${x - 60 * s + 8} ${140 - 168 * s - 2}) scale(${s} ${s * 1.1})`, NUSS)).join('') + um('translate(112 49.500) scale(.52 .55)', NUSS);
  const koffer = l('M76 54V38Q76 30 84 30H116Q124 30 124 38V54', '#111', 11) + p('M16 54H184V162Q184 172 174 172H26Q16 172 16 162Z', GR, '#111') + p('M16 92H184V106H16Z', YE, '#111', 1.4) + l('M24 62H176', '#7d7d7d', 3) + [46, 136].map(x => p(`M${x} 84H${x + 18}V116H${x}Z`, ST)).join('') + l('M30 124V162M170 124V162', '#5a5a5a', 3);
  const tasche = l('M66 60C66 18 134 18 134 60', '#111', 10) + p('M22 60H178L170 166Q169 174 160 174H40Q31 174 30 166Z', GR, '#111') + p('M22 60H178L177 76H23Z', YE, '#111', 1.4) + p('M50 100H150V154Q150 160 144 160H56Q50 160 50 154Z', '#3a3a3a', '#111') + l('M56 108H144', '#ffb900', 3) + p('M92 100H108V122H92Z', ST, K, 1.6);
  const rucksack = l('M80 28C80 10 120 10 120 28', '#111', 8) + p('M48 60C48 34 70 24 100 24C130 24 152 34 152 60V170Q152 180 142 180H58Q48 180 48 170Z', GR, '#111') + l('M60 66C62 44 80 38 100 38C120 38 138 44 140 66', '#ffb900', 4) + p('M62 100H138V160Q138 168 130 168H70Q62 168 62 160Z', '#3a3a3a', '#111') + l('M68 110H132', '#ffb900', 3) + p('M36 90H48V150H36ZM152 90H164V150H152Z', '#3a3a3a', '#111');
  /* Übriges */
  const messer = dreh(40, p('M90 88V30Q92 10 112 4V88Z', FL) + l('M106 12V84', '#fff', 2.4) + p('M86 86H114V96L118 104V178Q118 192 100 192Q82 192 82 178V104L86 96Z', GR, '#111') + p('M90 110H98V176H90Z', YE, '#111', 1.2) + l('M106 112V176', '#7d7d7d', 2));
  const mantel = dreh(40, p('M84 66V36C84 12 120 6 126 34L114 38C110 26 98 28 98 40V66Z', DK) + kreis(112, 50, 13, '#2c2c2c') + kreis(112, 50, 6, CU, '#7a3d12', 1.4) + p('M78 64H122V80L116 88V176Q116 192 100 192Q84 192 84 176V88L78 80Z', YE, '#111') + p('M91 98H109V170Q100 178 91 170Z', GR, '#111', 1.6) + l('M95 108H105M95 118H105M95 128H105M95 138H105M95 148H105M95 158H105', '#8a8a8a', 2));
  const schere = (() => { const a = p('M102 100L120 8Q128 40 114 108Z', FL) + `<ellipse cx="72" cy="154" rx="21" ry="29" fill="none" stroke="#111" stroke-width="15" transform="rotate(24 72 154)"/><ellipse cx="72" cy="154" rx="21" ry="29" fill="none" stroke="#ffb900" stroke-width="10" transform="rotate(24 72 154)"/>` + p('M84 128L102 96L114 106L94 134Z', DK); return a + mir(a) + niete(100, 104, 8); })();
  const pinzette = dreh(30, p('M100 8C76 40 70 110 88 178Q92 192 100 192V168C88 120 88 60 100 8Z', ST) + p('M100 8C124 40 130 110 112 178Q108 192 100 192V168C112 120 112 60 100 8Z', FL) + l('M80 92H88M79 100H88M80 108H89M81 116H90M112 92H120M112 100H121M111 108H120M110 116H119', '#6c737a', 2));
  const schrank = p('M86 18H114V86H182V114H114V182H86V114H18V86H86Z', ST) + p('M78 78H122V122H78Z', DK) + p(eck(4, 100, 100, 14, Math.PI / 4), YE, K, 1.8) + p('M92 18H108V32H92ZM168 92H182V108H168ZM18 92H32V108H18Z', '#25292d', K, 1.2) + p(eck(3, 100, 172, 9, -Math.PI / 2), '#25292d', K, 1) + l('M91 40V74M91 126V160M40 91H74M126 91H160', '#fff', 2.4);
  const hammer = dreh(35, p('M92 52H108V190Q100 196 92 190Z', YE, '#111') + p('M92 120H108V190Q100 196 92 190Z', GR, '#111') + p('M60 22H112L150 34V46L112 60H60Z', DK) + p('M50 18H66V64H50Z', ST) + l('M70 30H110', '#a7aeb5', 2.4));
  const messen = stange('M78 150C60 196 40 176 34 190', 6, ['#111', '#c0281c', '#e8796f']) + stange('M122 150C140 196 160 176 166 190', 6, ['#111', '#3a3a3a', '#8a8a8a']) + p('M54 18Q54 8 64 8H136Q146 8 146 18V158Q146 168 136 168H64Q54 168 54 158Z', YE, '#111') + p('M62 18H138V158H62Z', GR, '#111') + p('M70 26H130V58H70Z', '#cfd8c8', '#111') + l('M84 34V50M94 34H104V42H94V50H104M114 34H122V50H114ZM114 42H122', '#25292d', 3) + kreis(100, 98, 25, '#3a3a3a', '#111') + l('M100 98L114 82', '#ffb900', 5) + kreis(80, 144, 7, '#c0281c', '#111') + kreis(120, 144, 7, '#8a8a8a', '#111');
  const akku = p('M6 58H34V76H6Z', ST) + p('M34 46H62V88H34Z', DK) + p('M60 36H150Q176 38 176 66Q176 94 150 96H60Z', YE, '#111') + p('M108 94H146L156 154H118Z', GR, '#111') + p('M98 150H176V184H98Z', GR, '#111') + p('M98 150H176V159H98Z', YE, '#111', 1.4) + p('M98 96H110V116Q100 114 98 96Z', '#c0281c', '#111', 1.6) + l('M112 52H160M112 62H160M112 72H160', '#8a5f00', 3) + l('M44 52V82M52 52V82', '#a7aeb5', 2);
  /* Profile: nur die Form, gleiche gelbe Scheibe */
  const prof = s => um('translate(8 8) scale(.92)', kreis(100, 100, 84, '#ffb900', '#111', 7) + s), F = (d, x = '') => `<path d="${d}" fill="#111" ${x}/>`;
  const stern = (n, r, a) => 'M' + Array.from({ length: 96 }, (_, i) => { const t = i * Math.PI / 48, q = r + a * Math.cos(n * t); return `${(100 + q * Math.cos(t)).toFixed(1)} ${(100 + q * Math.sin(t)).toFixed(1)}`; }).join('L') + 'Z';
  const KREUZ = 'M88 46H112V88H154V112H112V154H88V112H46V88H88Z';
  return {
    kombi, seiten, spitz, flach, ring, vorn, kabel, abiso, crimp, bolzen, grip, wapu: wapu(8, 4), schluesselzange: wapu(1, 0), sd, sdNuss, sdDreh, halter, quer, ringmaul: dreh(42, ringmaul), maul: dreh(42, maul), doppelring: dreh(42, doppelring), winkel, winkelsatz, knarre, moment, nuss: NUSS, bitnuss, verl, schaft, bohrer,
    sdsatz: satz(sdKlein), maulsatz: satz(ringmaul), zangensatz: satz(kombi, .6), bitsatz, nusssatz, koffer, tasche, rucksack, messer, mantel, schere, pinzette, schrank, hammer, messen, akku,
    tx: prof(F(stern(6, 43, 8))), hex: prof(F(eck(6, 100, 100, 48))), sl: prof(F('M42 88H158V112H42Z')), ph: prof(F(KREUZ)), pz: prof(F(KREUZ) + l('M66 66L134 134M134 66L66 134', '#111', 8)), vk: prof(F('M66 66H134V134H66Z')), vz: prof(F(stern(12, 42, 5)))
  };
})();

const SYM_FARBEN = `<linearGradient id="w-st" x1="0" x2="1"><stop offset="0" stop-color="#8d949b"/><stop offset=".25" stop-color="#f3f5f7"/><stop offset=".55" stop-color="#b4bbc2"/><stop offset="1" stop-color="#6c737a"/></linearGradient>
<linearGradient id="w-dk" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="#6d747b"/><stop offset=".4" stop-color="#4a5056"/><stop offset="1" stop-color="#25292d"/></linearGradient>
<linearGradient id="w-fl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f8f9"/><stop offset=".5" stop-color="#c3c9ce"/><stop offset="1" stop-color="#8f969d"/></linearGradient>
<linearGradient id="w-gr" x1="0" x2="1"><stop offset="0" stop-color="#1b1b1b"/><stop offset=".3" stop-color="#5a5a5a"/><stop offset=".6" stop-color="#2b2b2b"/><stop offset="1" stop-color="#0c0c0c"/></linearGradient>
<linearGradient id="w-ye" x1="0" x2="1"><stop offset="0" stop-color="#d89300"/><stop offset=".35" stop-color="#ffd257"/><stop offset="1" stop-color="#d08c00"/></linearGradient>
<linearGradient id="w-cu" x1="0" x2="1"><stop offset="0" stop-color="#f0a56a"/><stop offset="1" stop-color="#b4601f"/></linearGradient>
<radialGradient id="w-ni" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#b9c0c6"/><stop offset="1" stop-color="#5d646a"/></radialGradient>`;
document.body.insertAdjacentHTML('afterbegin', `<svg class="wsprite" width="0" height="0" aria-hidden="true"><defs>${SYM_FARBEN}</defs>${Object.entries(SYM).map(([k, v]) => `<symbol id="w-${k}" viewBox="0 0 200 200">${v}</symbol>`).join('')}</svg>`);

// Profil am Namen (oder an der Wera-Nummer: 851 = PH, 855 = PZ, 867 = Torx ...)
const WERA_PROFIL = { 800: 'sl', 840: 'hex', 842: 'hex', 851: 'ph', 853: 'ph', 855: 'pz', 860: 'vz', 867: 'tx', 868: 'vk' };
const PROFIL = [['tx', /torx|\btx|\bt ?\d{1,2}\b|\bipr?\b/], ['pz', /pozidriv|\bpz/], ['ph', /phillips|\bph|kreuz|\bacr\b/], ['vz', /xzn|vielzahn/], ['vk', /vierkantschraub|innen-?vierkant|vierkant-schraub|robertson/], ['hex', /sechskant|inbus|imbus|\bhex/], ['sl', /schlitz/]];
const profil = t => PROFIL.find(([, r]) => r.test(t))?.[0] || WERA_PROFIL[t.match(/wera 3?(8\d\d)\b/)?.[1]] || '';
// Reihenfolge zählt: Der erste Treffer gewinnt. '' = bewusst kein eigenes Symbol. „+“ = Profil klein dazu
const ARTEN_SYM = [
  ['', /reparatur|ersatzteil|kalibrierungs|thekendisplay|für tool-check|handschuh|fangleine|karabiner|schlaufe|spreizdorn|pad-set|eimer|schraubkralle|manschette/],
  ['messen', /multimeter|messgerät|spannungsmess|strommess|stromzange/], ['rucksack', /rucksack/], ['koffer', /koffer|l-boxx|werkstattwagen|werkzeug-box|werkzeug-sets?$|elektro.*set$|installationsset/],
  ['bitsatz', /kraftform (kompakt|xxl|2go)|bit-(check|safe|box)|tool-check|bicycle|wera 2go|terrassen|gitarren/],
  ['zangensatz', /(zangen?-?|cobra-|twingrip-)sets?\b/], ['tasche', /tasche|holster/],
  ['winkelsatz', /(winkelschlüssel|inbus|imbus|sechskantschlüssel|stiftschlüssel).*(satz|\bset\b)|big pack multicolour|modular winkel/],
  ['sdsatz', /schraub(endreher|meißel|enzieher).*(satz|\bsets?\b|rack)|rack für|magnetleiste kraftform|kraftform.*big pack/],
  ['maulsatz', /(maul|ringratsch|joker|schraubenschlüssel|gabelschlüssel).*(satz|\bset\b)/],
  ['nusssatz', /(nuss|nüsse|knarren|ratschen|steckschlüssel|zyklop|koloss|impaktor).*(satz|\bset\b)|nuss-magnetleiste|(wera|^) ?belt/],
  ['bohrer', /bohrer|senker/], ['bitsatz', /\bbits?\b.*(satz|\bset\b)|werkzeugs(atz|et)/],
  ['pinzette', /pinzett/], ['schaft', /universalhalter|bit-?halter|kombihalter|impaktor halter|abstandhalter|magnethalter/],
  ['sdDreh', /drehmoment(schraub|indikator|-hand)|safe-torque speed/], ['moment', /drehmoment|click-torque|safe-torque/],
  ['ring', /(sicherungsring|sprengring|seegerring).*|seeger/, /zange|seeger/], ['crimp', /crimp|presszange|aderendhülse|kompressionswerk/],
  ['mantel', /abmantelungswerk|abisolierwerk|ergostrip|abmantler|anlegewerk/], ['abiso', /abisolier|abmantelungszange|stripper|strip\b/],
  ['schluesselzange', /zangenschlüssel/], ['wapu', /wasserpump|cobra|alligator|rohrzange|siphon|smartgrip|pumpenzange/], ['grip', /gripzange|schraubzange/],
  ['bolzen', /bolzen|drahtseil|mattenschneid|freileitung|bowden/], ['kabel', /kabelsch|rohr(ab)?schneid|bix schneid|flachbandkabel|schneider für kunst/], ['schere', /schere\b/],
  ['seiten', /seitenschneid|knips|schrägschneid|bündigschneid|twinforce/], ['vorn', /vornschneid|kneifzange|beißzange|monierzange|hammerzange|hufbeschlag/],
  ['kombi', /kombizange/], ['spitz', /flachrund|spitzzange|langbeck|nadelzange|storch|telefonzange|rundzange|greifzange|justierzange/], ['flach', /flachzange|mechanikerzange|montierzange|verdrahtung|bestückung/], ['kombi', /zange/],
  ['messer', /(^|[^h])messer|cutter/], ['schrank', /schaltschrank|universalschlüssel/], ['winkel+', /winkelschlüssel|fähnchen|inbus|imbus|sechskantschlüssel|stiftschlüssel/],
  ['quer+', /quergriff.*(schraub|halter)|t-griff/], ['halter', /handhalter|handgriff|vario verl/],
  ['verl', /verbindungsteil|verlängerung|kardan|werkzeugsch[aä]ft|adapter|quergriff|einsteckwerkzeug|wera 870/],
  ['bitnuss+', /bitnuss|steckschlüsseleinsteck für (innen|torx)/], ['nuss', /nuss\b|nüsse|steckschlüsseleinsteck|stecknuss/],
  ['ringmaul', /ringmaul|maul-ring|ringratsch|schraubenschlüssel/], ['maul', /maul|gabelschl/], ['doppelring', /ringschlüssel/], ['knarre', /knarre|ratsche|koloss/],
  ['+', /\bbits?\b|kombiklinge|wera 3?8[0-6]\d\//], ['sdNuss', /steckschlüssel/], ['sd+', /schraub(endreher|enzieher|meißel)|schraubendreher|phasenprüf|spannungsprüf/],
  ['hammer', /hammer/], ['akku', /akku(schraub|bohr)|bohrmaschine|schlagschrauber/]
];
const symMerk = new Map();
function werkSym(name) {
  if (symMerk.has(name)) return symMerk.get(name);
  const t = String(name || '').toLowerCase().replace(/(^|[^q])ue/g, '$1ü').replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/eins[aä]tze?/g, 'einsteck').replace(/®/g, '');
  const [k] = ARTEN_SYM.find(([, a, b]) => a.test(t) && (!b || b.test(t))) || [''], art = k.replace('+', ''), p = k.endsWith('+') ? profil(t.replace(/mit (innen|außen)\S*vierkant/, '')) || (art === 'winkel' ? 'hex' : '') : '';
  const u = (id, x = '') => `<use href="#w-${id}" ${x}/>`, li = art === 'winkel' ? 4 : 110;
  const r = k === '+' ? u(p || 'bitsatz') : art ? u(art) + (p ? u(p, `x="${li}" y="110" width="86" height="86"`) : '') : '';
  const svg = r && `<svg class="wsym" viewBox="0 0 200 200" aria-hidden="true">${r}</svg>`; symMerk.set(name, svg); return svg;
}
