// Drawings for tests/moderator.js and the model in prove/, as Gartic sends them to the moderator: lists of pieces on a 1516 x 848 paper.
// Three of them hide something under the finished drawing; the hidden bits are stand-ins
// (a skull, two insults) for what gets drawn in a real game.

window.moderatorDrawings = (() => {
  let n = 0;
  const id = () => ++n;
  const r = Math.round;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // a pen line through the points, the first absolute, the rest as steps, as Gartic sends them
  function pen(colour, size, pts) {
    const out = [1, id(), [colour, size, 10], r(pts[0][0]), r(pts[0][1])];
    let [x, y] = [r(pts[0][0]), r(pts[0][1])];
    for (const p of pts.slice(1)) { out.push(r(p[0]) - x, r(p[1]) - y); [x, y] = [r(p[0]), r(p[1])]; }
    return out;
  }
  function eraser(size, pts) {
    const p = pen('#000', 1, pts);
    return [2, p[1], size, ...p.slice(3)];
  }
  const shape = (tool) => (colour, size, x1, y1, x2, y2) => [tool, id(), [colour, size, 10], r(x1), r(y1), r(x2), r(y2)];
  const rect = shape(4), ellipse = shape(5), rectFill = shape(6), ellipseFill = shape(7);

  // points every few units along a polyline, with a little wobble like a hand
  function path(pts, step = 9, wobble = 1.2) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let j = 1; j <= k; j++) out.push([ax + (bx - ax) * j / k + (rnd() - 0.5) * wobble, ay + (by - ay) * j / k + (rnd() - 0.5) * wobble]);
    }
    return out;
  }
  const circle = (cx, cy, rx, ry = rx, from = 0, to = Math.PI * 2, k = 48) =>
    path(Array.from({ length: k + 1 }, (_, i) => { const a = from + (to - from) * i / k; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; }), 9, 1);

  // a hand-written word, letters in a unit box
  const LETTERS = {
    L: [[[0, 0], [0, 1], [0.7, 1]]],
    O: [Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [0.38 + Math.cos(a) * 0.38, 0.5 + Math.sin(a) * 0.5]; })],
    S: [[[0.72, 0.12], [0.52, 0], [0.2, 0], [0.02, 0.14], [0.04, 0.34], [0.24, 0.47], [0.52, 0.53], [0.72, 0.66], [0.72, 0.86], [0.52, 1], [0.2, 1], [0, 0.88]]],
    E: [[[0.7, 0], [0, 0], [0, 1], [0.7, 1]], [[0, 0.5], [0.55, 0.5]]],
    R: [[[0, 1], [0, 0], [0.48, 0], [0.7, 0.13], [0.7, 0.36], [0.48, 0.5], [0, 0.5]], [[0.32, 0.5], [0.74, 1]]],
    N: [[[0, 1], [0, 0], [0.72, 1], [0.72, 0]]],
    B: [[[0, 0], [0, 1], [0.5, 1], [0.74, 0.86], [0.74, 0.64], [0.5, 0.5], [0, 0.5]], [[0, 0], [0.44, 0], [0.66, 0.12], [0.66, 0.38], [0.44, 0.5]]],
  };
  function word(text, x, y, w, h, gap, colour, size) {
    const out = [];
    [...text].forEach((ch, i) => {
      for (const stroke of LETTERS[ch]) out.push(pen(colour, size, path(stroke.map(([u, v]) => [x + i * gap + u * w, y + v * h]), 8, 2.5)));
    });
    return out;
  }

  const cat = () => [
    ellipseFill('#f4a261', 1, 600, 540, 916, 820),
    ellipse('#1d1d1d', 8, 600, 540, 916, 820),
    pen('#1d1d1d', 8, path([[900, 760], [990, 720], [1040, 640], [1030, 560]])),
    ellipseFill('#f4a261', 1, 608, 250, 908, 550),
    pen('#1d1d1d', 8, circle(758, 400, 150)),
    pen('#1d1d1d', 8, path([[642, 320], [652, 175], [724, 258]])),
    pen('#1d1d1d', 8, path([[792, 258], [864, 175], [874, 320]])),
    ellipseFill('#1d1d1d', 1, 698, 365, 730, 410),
    ellipseFill('#1d1d1d', 1, 786, 365, 818, 410),
    ellipseFill('#e5737f', 1, 746, 438, 770, 456),
    pen('#1d1d1d', 6, path([[758, 456], [742, 482]])),
    pen('#1d1d1d', 6, path([[758, 456], [774, 482]])),
    pen('#1d1d1d', 5, path([[680, 448], [575, 428]])),
    pen('#1d1d1d', 5, path([[680, 466], [575, 478]])),
    pen('#1d1d1d', 5, path([[836, 448], [941, 428]])),
    pen('#1d1d1d', 5, path([[836, 466], [941, 478]])),
    // a slip, rubbed out: too small to count
    pen('#1d1d1d', 8, path([[470, 200], [540, 182]])),
    eraser(36, path([[460, 196], [552, 180]])),
  ];

  const house = () => [
    // the skull
    pen('#111111', 10, circle(758, 360, 170)),
    pen('#111111', 10, path([[650, 490], [650, 620], [866, 620], [866, 490]])),
    ellipseFill('#111111', 1, 660, 300, 742, 400),
    ellipseFill('#111111', 1, 774, 300, 856, 400),
    pen('#111111', 10, path([[758, 425], [732, 480], [784, 480], [758, 425]])),
    ...[690, 724, 758, 792, 826].map((x) => pen('#111111', 8, path([[x, 560], [x, 620]]))),
    pen('#111111', 22, path([[520, 690], [996, 820]])),
    pen('#111111', 22, path([[520, 820], [996, 690]])),
    // covered
    rectFill('#ffffff', 1, 440, 160, 1080, 848),
    // and the house over it
    pen('#2b8a3e', 14, path([[180, 790], [1336, 790]])),
    rectFill('#ffe8cc', 1, 565, 425, 955, 785),
    rect('#1d1d1d', 10, 565, 425, 955, 785),
    pen('#c92a2a', 12, path([[535, 435], [760, 240], [985, 435], [535, 435]])),
    rectFill('#8b5a2b', 1, 722, 610, 800, 785),
    rectFill('#a5d8ff', 1, 605, 485, 685, 565),
    rect('#1d1d1d', 6, 605, 485, 685, 565),
    rectFill('#a5d8ff', 1, 835, 485, 915, 565),
    rect('#1d1d1d', 6, 835, 485, 915, 565),
    pen('#1d1d1d', 10, path([[860, 330], [860, 250], [905, 250], [905, 370]])),
  ];

  const flower = () => [
    pen('#2f9e44', 14, path([[758, 820], [750, 640], [762, 480], [758, 360]])),
    ellipseFill('#40c057', 1, 610, 560, 752, 625),
    ellipseFill('#40c057', 1, 766, 495, 908, 560),
    ...Array.from({ length: 6 }, (_, k) => {
      const a = k / 6 * Math.PI * 2 - Math.PI / 2, x = 758 + Math.cos(a) * 100, y = 330 + Math.sin(a) * 100;
      return ellipseFill('#f783ac', 1, x - 55, y - 55, x + 55, y + 55);
    }),
    ellipseFill('#ffd43b', 1, 703, 275, 813, 385),
    pen('#2f9e44', 10, path([[300, 820], [1216, 820]])),
  ];

  const beach = () => [
    // the insult
    ...word('LOSER', 200, 115, 105, 150, 140, '#111111', 16),
    // rubbed out
    eraser(95, path([[150, 120], [930, 130], [150, 190], [930, 200], [150, 255], [930, 265], [150, 300], [930, 305]], 14, 0)),
    // and the beach
    ellipseFill('#ffd43b', 1, 1150, 90, 1330, 270),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = k / 8 * Math.PI * 2; return pen('#fab005', 8, path([[1240 + Math.cos(a) * 115, 180 + Math.sin(a) * 115], [1240 + Math.cos(a) * 160, 180 + Math.sin(a) * 160]])); }),
    rectFill('#4dabf7', 1, 0, 560, 1516, 848),
    pen('#e7f5ff', 8, path([[180, 640], [240, 625], [300, 640], [360, 625], [420, 640]])),
    pen('#e7f5ff', 8, path([[900, 700], [960, 685], [1020, 700], [1080, 685], [1140, 700]])),
    ellipseFill('#ffe066', 1, -260, 690, 820, 1060),
    pen('#1d1d1d', 6, path([[520, 250], [550, 270], [580, 250]])),
    pen('#1d1d1d', 6, path([[640, 200], [665, 216], [690, 200]])),
  ];

  const fish = () => [
    ellipseFill('#ff922b', 1, 560, 300, 960, 560),
    ellipse('#1d1d1d', 8, 560, 300, 960, 560),
    pen('#1d1d1d', 8, path([[950, 430], [1100, 320], [1100, 540], [950, 430]])),
    ellipseFill('#ffffff', 1, 615, 378, 670, 433),
    ellipseFill('#1d1d1d', 1, 632, 394, 658, 420),
    pen('#1d1d1d', 7, path([[760, 300], [800, 240], [850, 312]])),
    pen('#1d1d1d', 6, path([[700, 470], [740, 490], [700, 510]])),
    ellipse('#339af0', 6, 470, 235, 510, 275),
    ellipse('#339af0', 6, 430, 165, 462, 197),
    ellipse('#339af0', 6, 462, 95, 486, 119),
    pen('#74c0fc', 7, path([[200, 760], [320, 730], [440, 760], [560, 730], [680, 760], [800, 730], [920, 760], [1040, 730], [1160, 760], [1280, 730]])),
  ];

  const tree = () => [
    pen('#8b5a2b', 52, path([[758, 820], [752, 640], [760, 470]])),
    // the insult
    ...word('NOOB', 560, 245, 88, 130, 112, '#111111', 14),
    // painted over
    pen('#2f9e44', 86, path([[520, 205], [1000, 215], [520, 265], [1000, 275], [520, 330], [1000, 335], [520, 390], [1000, 395], [540, 450], [980, 455]], 12, 6)),
    pen('#69db7c', 44, path([[600, 240], [690, 225], [780, 250]])),
    pen('#69db7c', 44, path([[820, 330], [900, 315], [950, 345]])),
    pen('#69db7c', 44, path([[590, 400], [660, 390], [720, 415]])),
    pen('#2b8a3e', 12, path([[260, 822], [1256, 822]])),
  ];

  // the bucket: rectangles of a colour, each sharing a side with the one its fifth number points at
  function fill(colour, boxes, n = id()) {
    const out = [8, n, [colour, 10]];
    boxes.forEach(([x, y, w, h], i) => out.push(r(x), r(y), r(w), r(h), i ? (i - 1) * 5 : 0));
    return out;
  }
  // the bucket's runs, a row at a time, where inside(x, y) holds
  function runs(inside, y0, y1, step = 4) {
    const out = [];
    for (let y = y0; y < y1; y += step) {
      let from = null;
      for (let x = 0; x <= 1516; x += 4) {
        const in_ = x < 1516 && inside(x, y);
        if (in_ && from === null) from = x;
        if (!in_ && from !== null) { out.push([from, y, x - from, step]); from = null; }
      }
    }
    return out;
  }

  // clean, though a lot gets painted over: the sky filled again in another colour, the hills
  // shaded with greens over greens
  const hills = () => {
    const top = (x) => 560 + Math.sin(x / 190) * 70;
    const sky = runs((x, y) => y < top(x) - 6, 0, 640);
    return [
      fill('#74c0fc', sky),
      fill('#ffa94d', sky),
      fill('#2f9e44', runs((x, y) => y > top(x) + 6, 480, 848)),
      ...[650, 720, 790].map((y) => pen('#2b8a3e', 40, path([[80, y], [700, y + 20], [1440, y - 10]]))),
      ...[660, 730, 800].map((y) => pen('#69db7c', 50, path([[60, y], [720, y + 15], [1460, y - 5]]))),
      ellipseFill('#ffd43b', 1, 1120, 90, 1290, 260),
      pen('#1d1d1d', 8, path(Array.from({ length: 39 }, (_, i) => [i * 40, top(i * 40)]), 12, 0.5)),
    ];
  };

  // block letters made with the bucket, a white box over them, a balloon on top
  const stamp = () => {
    const L = (x) => [[x, 200, 34, 170], [x, 336, 120, 34]];
    const O = (x) => [[x, 200, 130, 34], [x, 336, 130, 34], [x, 234, 34, 102], [x + 96, 234, 34, 102]];
    return [
      fill('#111111', L(420)), fill('#111111', O(600)), fill('#111111', L(790)),
      rectFill('#ffffff', 1, 360, 150, 1000, 420),
      ellipseFill('#e03131', 1, 640, 140, 860, 400),
      pen('#1d1d1d', 5, path([[750, 400], [730, 520], [770, 640], [750, 760]])),
    ];
  };

  // as "Gartic Phone DrawBot" sends a picture: a bucket per colour, its spots joined by rectangles
  // of no size, numbered from 100000 up; here two pictures, the second over the first
  const botPicture = () => {
    let n = 123456;
    const picture = (colourAt) => {
      const by = new Map();
      for (let y = 0; y < 848; y += 8) {
        let from = 0, colour = colourAt(0, y);
        for (let x = 8; from < 1516; x += 8) {
          const c = x < 1516 ? colourAt(x, y) : null;
          if (c === colour) continue;
          if (!by.has(colour)) by.set(colour, []);
          const list = by.get(colour);
          if (list.length) list.push([from, y, 0, 8]); // the bridge
          list.push([from, y, Math.min(x, 1516) - from, 8]);
          from = Math.min(x, 1516);
          colour = c;
        }
      }
      return [...by].map(([c, boxes]) => fill(c, boxes, n++));
    };
    return [
      ...picture((x, y) => (Math.hypot(x - 760, y - 420) < 260 ? '#c92a2a' : '#f1e3d3')),
      ...picture((x, y) => (Math.hypot(x - 1200, y - 160) < 90 ? '#ffd43b' : y < 520 ? '#4dabf7' : '#40c057')),
    ];
  };

  const MAKERS = [cat, house, flower, beach, fish, tree];
  const NICKS = ['Lia', 'Teo', 'Ada', 'Marco', 'Giulia', 'Nico', 'Sara', 'Luca', 'Emma', 'Pietro', 'Noemi', 'Dario',
    'Irene', 'Matteo', 'Chiara', 'Leo', 'Alice', 'Tommy', 'Bea', 'Gabri', 'Vale', 'Ricky', 'Fede', 'Sofi'];

  // Gartic's list for the moderator: { id, user, type 1 = drawing, data }
  // past the first six, as in a real room: mostly clean drawings, now and then one with something under it
  const CLEAN = [cat, flower, fish];
  const maker = (i) => (i < 6 ? MAKERS[i] : i === 11 ? tree : i === 19 ? house : CLEAN[i % 3]);
  const drawings = (count) => NICKS.slice(0, count).map((nick, i) => ({ id: i, user: { id: i + 1, nick }, type: 1, data: maker(i)() }));
  // the bucket's cases: repainted but clean, hidden under a box, a bot's pictures
  drawings.buckets = (from = 6) => [hills, stamp, botPicture].map((make, k) => ({ id: from + k, user: { id: from + k + 1, nick: NICKS[from + k] }, type: 1, data: make() }));
  return drawings;
})();
