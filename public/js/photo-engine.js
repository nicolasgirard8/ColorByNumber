// Moteur « Tes images » : transforme une photo ou une image en grille de cases numérotées.
// Il tourne dans un Worker (le calcul ne fige pas l'écran) ou, à défaut, dans la page.
'use strict';
(function (root) {
  // ---------- Couleurs : OKLab, où les distances suivent la perception humaine ----------
  const toLin = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    toLin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function oklab(r, g, b) {
    const R = toLin[r], G = toLin[g], B = toLin[b];
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
  }
  const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const hex = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
  const lumOf = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  // Petit générateur pseudo-aléatoire : le même image donne toujours le même coloriage.
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Pixels de l'image de travail par case : beaucoup pour les petites grilles, moins pour les énormes.
  function workSize(size, srcW, srcH) {
    const S = Math.max(2, Math.min(6, Math.floor(2400 / size)));
    const long = Math.max(srcW, srcH);
    // Inutile d'agrandir une petite image au-delà de deux pixels par case.
    const target = Math.min(size * S, Math.max(long, size * 2));
    const k = target / long;
    return { W: Math.max(1, Math.round(srcW * k)), H: Math.max(1, Math.round(srcH * k)) };
  }

  // ---------- Calcul principal ----------
  // job : { data (RGBA), W, H, size, colors, drawing }
  // drawing = true : fond retiré, recadrage et contour noir (images de coloriage, dessins animés).
  function run(job) {
    const { data, W, H, size, colors, drawing } = job;
    const N = W * H;

    // 1. Pixels visibles.
    const alpha = new Uint8Array(N);
    for (let i = 0; i < N; i++) alpha[i] = data[i * 4 + 3] >= 128 ? 1 : 0;

    // 2. Fond enlevé : remplissage depuis les bords sur la couleur des coins.
    if (drawing) {
      const corner = [0, W - 1, (H - 1) * W, N - 1];
      const ref = [0, 1, 2].map((k) => corner.reduce((s, i) => s + data[i * 4 + k], 0) / 4);
      const near = (i) => Math.hypot(data[i * 4] - ref[0], data[i * 4 + 1] - ref[1], data[i * 4 + 2] - ref[2]) < 48;
      const seen = new Uint8Array(N);
      const stack = new Int32Array(N);
      let sp = 0;
      const push = (i) => { if (!seen[i]) { seen[i] = 1; stack[sp++] = i; } };
      for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
      for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
      while (sp) {
        const i = stack[--sp];
        // On traverse le transparent et la couleur du fond ; on s'arrête sur le sujet.
        if (alpha[i] && !near(i)) continue;
        alpha[i] = 0;
        const x = i % W;
        if (x > 0) push(i - 1);
        if (x < W - 1) push(i + 1);
        if (i >= W) push(i - W);
        if (i < N - W) push(i + W);
      }
    }

    // 3. Recadrage sur le sujet.
    let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
    if (drawing) {
      x0 = W; y0 = H; x1 = -1; y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!alpha[y * W + x]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const pad = drawing ? 1 : 0;
    const inner = size - 2 * pad;
    const w = Math.max(4, Math.round(bw >= bh ? inner : (inner * bw) / bh)) + 2 * pad;
    const h = Math.max(4, Math.round(bh >= bw ? inner : (inner * bh) / bw)) + 2 * pad;
    const cellW = bw / (w - 2 * pad), cellH = bh / (h - 2 * pad);

    // 4. Histogramme de TOUS les pixels du sujet (5 bits par canal) : précis et rapide.
    const key = new Uint16Array(N);
    const count = new Float64Array(32768);
    const sum = new Float64Array(32768 * 3);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (!alpha[i]) continue;
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      key[i] = k;
      count[k]++;
      sum[k * 3] += r; sum[k * 3 + 1] += g; sum[k * 3 + 2] += b;
    }
    const bins = [];
    for (let k = 0; k < 32768; k++) if (count[k]) bins.push(k);
    const nb = bins.length;
    if (!nb) return { w, h, palette: ['#ffffff'], cells: new Int16Array(w * h).fill(-1) };
    const binIdx = new Int32Array(32768).fill(-1);
    bins.forEach((k, j) => { binIdx[k] = j; });
    const bL = new Float64Array(nb), bA = new Float64Array(nb), bB = new Float64Array(nb), bWt = new Float64Array(nb);
    bins.forEach((k, j) => {
      const c = count[k];
      const [L, A, B] = oklab(Math.round(sum[k * 3] / c), Math.round(sum[k * 3 + 1] / c), Math.round(sum[k * 3 + 2] / c));
      bL[j] = L; bA[j] = A; bB[j] = B;
    });

    // Espace de travail « éclairci » : les images sombres (scène de nuit, fond bleu nuit)
    // gardent des nuances dans leurs ombres au lieu de tout fondre en une seule couleur.
    // On étire la clarté entre les 2 % les plus sombres et les 2 % les plus clairs, puis on
    // relève les tons foncés pour que la clarté médiane tombe au milieu. Les couleurs
    // affichées restent celles de la vraie image.
    // La teinte compte double face à la clarté : un citron reste jaune et un bâton doré reste
    // doré au lieu de se fondre dans un beige voisin de même clarté.
    const CW = 2;
    {
      const order = bins.map((_, j) => j).sort((a, b) => bL[a] - bL[b]);
      let tot = 0;
      for (let j = 0; j < nb; j++) tot += count[bins[j]];
      const pct = (q) => { let acc = 0; for (const j of order) { acc += count[bins[j]]; if (acc >= q * tot) return bL[j]; } return bL[order[nb - 1]]; };
      const lo = pct(0.02), hi = Math.max(pct(0.98), lo + 0.15), mid = pct(0.5);
      const midN = Math.max(0.02, Math.min(0.98, (mid - lo) / (hi - lo)));
      const gamma = Math.max(0.45, Math.min(1, Math.log(0.5) / Math.log(midN)));
      for (let j = 0; j < nb; j++) {
        const n = Math.max(0, Math.min(1, (bL[j] - lo) / (hi - lo)));
        const t = Math.pow(n, gamma);
        // Les couleurs suivent la clarté : une ombre bleutée reste distincte d'une ombre grise.
        const cs = Math.min(4, (t + 0.06) / (n + 0.06) / (hi - lo));
        bL[j] = t; bA[j] *= cs * CW; bB[j] *= cs * CW;
      }
    }

    // Poids de chaque teinte : sa quantité, fortement atténuée, multipliée par le détail
    // (contraste local) des endroits où elle se trouve. Un visage, des mains ou des plis
    // reçoivent ainsi plus de couleurs qu'un grand fond uni (ciel, mur, nuit).
    const detail = new Float64Array(32768);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (!alpha[i]) continue;
      const j = binIdx[key[i]];
      const r = x < x1 && alpha[i + 1] ? binIdx[key[i + 1]] : j;
      const d = y < y1 && alpha[i + W] ? binIdx[key[i + W]] : j;
      detail[key[i]] += Math.abs(bL[j] - bL[r]) + Math.abs(bL[j] - bL[d]);
    }
    let meanDetail = 0, tot = 0;
    bins.forEach((k) => { meanDetail += detail[k]; tot += count[k]; });
    meanDetail = meanDetail / tot || 1;
    bins.forEach((k, j) => {
      const sal = Math.min(4, detail[k] / count[k] / meanDetail);
      bWt[j] = Math.pow(count[k], 0.6) * (0.65 + 0.35 * sal);
    });

    // 5. Palette : k-moyennes pondérées dans OKLab, départ k-means++.
    const K = Math.min(colors, nb);
    const rand = rng(w * 7919 + h * 31 + colors);
    const cL = new Float64Array(K), cA = new Float64Array(K), cB = new Float64Array(K);
    const dist = (j, c) => { const dl = bL[j] - cL[c], da = bA[j] - cA[c], db = bB[j] - cB[c]; return dl * dl + da * da + db * db; };
    const dmin = new Float64Array(nb).fill(Infinity);
    let kc = 0;
    const seedAt = (j) => {
      cL[kc] = bL[j]; cA[kc] = bA[j]; cB[kc] = bB[j];
      for (let t = 0; t < nb; t++) { const d = dist(t, kc); if (d < dmin[t]) dmin[t] = d; }
      kc++;
    };
    // Premier centre : la couleur la plus présente.
    let first = 0;
    for (let j = 1; j < nb; j++) if (bWt[j] > bWt[first]) first = j;
    seedAt(first);
    while (kc < K) {
      let total = 0;
      for (let j = 0; j < nb; j++) total += dmin[j] * bWt[j];
      if (total <= 0) break;
      let t = rand() * total, j = 0;
      for (; j < nb - 1; j++) { t -= dmin[j] * bWt[j]; if (t <= 0) break; }
      seedAt(j);
    }
    const nK = kc;
    const lab = new Int16Array(nb);
    for (let iter = 0; iter < 24; iter++) {
      let moved = 0;
      for (let j = 0; j < nb; j++) {
        let best = 0, bd = Infinity;
        for (let c = 0; c < nK; c++) { const d = dist(j, c); if (d < bd) { bd = d; best = c; } }
        if (lab[j] !== best || iter === 0) { moved++; lab[j] = best; }
      }
      const sL = new Float64Array(nK), sA = new Float64Array(nK), sB = new Float64Array(nK), sW = new Float64Array(nK);
      for (let j = 0; j < nb; j++) {
        const c = lab[j], wt = bWt[j];
        sL[c] += bL[j] * wt; sA[c] += bA[j] * wt; sB[c] += bB[j] * wt; sW[c] += wt;
      }
      for (let c = 0; c < nK; c++) if (sW[c]) { cL[c] = sL[c] / sW[c]; cA[c] = sA[c] / sW[c]; cB[c] = sB[c] / sW[c]; }
      if (iter > 0 && moved < nb * 0.001) break;
    }
    // Couleur affichée : moyenne des vrais pixels de chaque groupe.
    const pr = new Float64Array(nK), pg = new Float64Array(nK), pb = new Float64Array(nK), pn = new Float64Array(nK);
    const binLabel = new Int16Array(32768).fill(-1);
    bins.forEach((k, j) => {
      const c = lab[j];
      binLabel[k] = c;
      pr[c] += sum[k * 3]; pg[c] += sum[k * 3 + 1]; pb[c] += sum[k * 3 + 2]; pn[c] += count[k];
    });
    let rgb = [];
    for (let c = 0; c < nK; c++) rgb.push(pn[c] ? [pr[c] / pn[c], pg[c] / pn[c], pb[c] / pn[c]] : [255, 255, 255]);
    const lum = rgb.map(([r, g, b]) => lumOf(r, g, b));

    // 6. Une case = la couleur la plus présente dans son bloc de pixels.
    //    Dessins : les traits foncés passent en priorité pour garder des contours continus.
    let cells = new Int16Array(w * h).fill(-1);
    const cellRGB = new Float32Array(w * h * 3);
    const tally = new Float64Array(nK);
    const touched = new Int16Array(nK);
    for (let cy = pad; cy < h - pad; cy++) {
      const ay = y0 + (cy - pad) * cellH;
      const ya = Math.floor(ay), yb = Math.min(y1 + 1, Math.max(ya + 1, Math.ceil(ay + cellH)));
      for (let cx = pad; cx < w - pad; cx++) {
        const ax = x0 + (cx - pad) * cellW;
        const xa = Math.floor(ax), xb = Math.min(x1 + 1, Math.max(xa + 1, Math.ceil(ax + cellW)));
        let nt = 0, opaque = 0, total = 0, mL = 0, mA = 0, mB = 0, sr = 0, sg = 0, sb = 0;
        for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
          total++;
          const i = y * W + x;
          if (!alpha[i]) continue;
          opaque++;
          const c = binLabel[key[i]];
          if (!tally[c]) touched[nt++] = c;
          tally[c]++;
          const j = binIdx[key[i]];
          mL += bL[j]; mA += bA[j]; mB += bB[j];
          sr += data[i * 4]; sg += data[i * 4 + 1]; sb += data[i * 4 + 2];
        }
        const ci = cy * w + cx;
        cellRGB[ci * 3] = sr / (opaque || 1); cellRGB[ci * 3 + 1] = sg / (opaque || 1); cellRGB[ci * 3 + 2] = sb / (opaque || 1);
        if (total && opaque * 2 >= total && !drawing) {
          // Photo : la couleur moyenne de la case (dans l'espace de travail), la plus proche
          // de la palette. Les dégradés et les petits reflets gardent leur juste nuance.
          mL /= opaque; mA /= opaque; mB /= opaque;
          let best = 0, bd = Infinity;
          for (let c = 0; c < nK; c++) {
            const dl = mL - cL[c], da = mA - cA[c], db = mB - cB[c], d = dl * dl + da * da + db * db;
            if (d < bd) { bd = d; best = c; }
          }
          cells[cy * w + cx] = best;
        } else if (total && opaque * 2 >= total) {
          let best = touched[0], ink = -1;
          for (let t = 0; t < nt; t++) {
            const c = touched[t];
            if (tally[c] > tally[best]) best = c;
            if (drawing && lum[c] < 0.22 && tally[c] >= opaque * 0.22 && (ink < 0 || lum[c] < lum[ink])) ink = c;
          }
          cells[cy * w + cx] = ink >= 0 ? ink : best;
        }
        for (let t = 0; t < nt; t++) tally[touched[t]] = 0;
      }
    }

    // 7. Nettoyage : les toutes petites taches rejoignent la couleur voisine la plus présente.
    //    Plus la grille est grande, plus une tache de 2-3 cases est minuscule et pénible à trouver.
    const minArea = size <= 80 ? 2 : size <= 200 ? 3 : 4;
    // Photo : une tache bien différente de ses voisines (un œil, un reflet) est un détail, on la garde.
    const close = (a, b) => Math.hypot(cL[a] - cL[b], cA[a] - cA[b], cB[a] - cB[b]) < 0.14;
    cleanSpecks(cells, w, h, minArea, drawing ? lum : null, drawing ? null : close);

    // 8. Couleurs presque identiques réunies, couleurs inutilisées retirées.
    const used = new Float64Array(nK);
    for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) used[cells[i]]++;
    if (!drawing) {
      // Photo : chaque couleur de la palette = la moyenne exacte des cases qui la portent,
      // pour coller au plus près de la vraie image.
      const acc = new Float64Array(nK * 3);
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (c < 0) continue;
        acc[c * 3] += cellRGB[i * 3]; acc[c * 3 + 1] += cellRGB[i * 3 + 1]; acc[c * 3 + 2] += cellRGB[i * 3 + 2];
      }
      for (let c = 0; c < nK; c++) if (used[c]) rgb[c] = [acc[c * 3] / used[c], acc[c * 3 + 1] / used[c], acc[c * 3 + 2] / used[c]];
    }
    const labs = rgb.map(([r, g, b]) => oklab(Math.round(r), Math.round(g), Math.round(b)));
    const target = rgb.map((_, c) => c);
    const thr = 0.02;
    const byUse = rgb.map((_, c) => c).filter((c) => used[c]).sort((a, b) => used[b] - used[a]);
    for (let a = 0; a < byUse.length; a++) for (let b = 0; b < a; b++) {
      const ca = byUse[a], cb = byUse[b];
      if (target[cb] !== cb || target[ca] !== ca) continue;
      // Comparées dans l'espace de travail : deux ombres proches mais distinctes restent séparées.
      if (Math.hypot(cL[ca] - cL[cb], cA[ca] - cA[cb], cB[ca] - cB[cb]) < thr) target[ca] = cb;
    }

    // 9. Ordre de la palette : les gris du foncé au clair, puis les couleurs comme un arc-en-ciel.
    const keep = byUse.filter((c) => target[c] === c);
    const sortKey = (c) => {
      const [L, A, B] = labs[c];
      const chroma = Math.hypot(A, B);
      if (chroma < 0.035) return [0, L];
      // Teinte en 12 familles, en commençant par le rouge.
      const hue = ((Math.atan2(B, A) * 180) / Math.PI + 360 - 20) % 360;
      return [1 + Math.floor(hue / 30), L];
    };
    keep.sort((a, b) => { const ka = sortKey(a), kb = sortKey(b); return ka[0] - kb[0] || ka[1] - kb[1]; });
    const remap = new Int16Array(nK).fill(-1);
    keep.forEach((c, n) => { remap[c] = n; });
    for (let c = 0; c < nK; c++) remap[c] = remap[target[c]];
    for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) cells[i] = remap[cells[i]];
    rgb = keep.map((c) => rgb[c]);
    const palette = rgb.map(([r, g, b]) => hex(r, g, b));

    // 10. Contour net autour du sujet (style Dessin).
    if (drawing) {
      let darkest = 0;
      rgb.forEach(([r, g, b], c) => { if (lumOf(r, g, b) < lumOf(...rgb[darkest])) darkest = c; });
      const ink = palette.length && lumOf(...rgb[darkest]) < 0.22 ? darkest : palette.push('#2b2438') - 1;
      const out = cells.slice();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (cells[i] >= 0) continue;
        if ((x > 0 && cells[i - 1] >= 0) || (x < w - 1 && cells[i + 1] >= 0)
          || (y > 0 && cells[i - w] >= 0) || (y < h - 1 && cells[i + w] >= 0)) out[i] = ink;
      }
      cells = out;
    }

    // L'encre ajoutée peut rester inutilisée (sujet vide) : on la retire.
    const final = new Int32Array(palette.length);
    for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) final[cells[i]]++;
    if (final.some((v) => v === 0)) {
      const idx = new Int16Array(palette.length).fill(-1);
      const pal2 = [];
      palette.forEach((p, c) => { if (final[c]) idx[c] = pal2.push(p) - 1; });
      for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) cells[i] = idx[cells[i]];
      return { w, h, palette: pal2, cells };
    }
    return { w, h, palette, cells };
  }

  // Zones reliées (4 voisins) de moins de `minArea` cases : fusionnées avec le voisin le plus présent.
  // `lum` (style Dessin) : les traits foncés ne sont jamais avalés.
  function cleanSpecks(cells, w, h, minArea, lum, close) {
    const n = w * h;
    const comp = new Int32Array(n);
    const queue = new Int32Array(n);
    const votes = new Map();
    for (let pass = 0; pass < 3; pass++) {
      comp.fill(-1);
      let changed = 0, id = 0;
      for (let s = 0; s < n; s++) {
        if (cells[s] < 0 || comp[s] >= 0) continue;
        const c = cells[s];
        let qh = 0, qt = 0;
        queue[qt++] = s;
        comp[s] = id;
        while (qh < qt) {
          const i = queue[qh++], x = i % w;
          if (x > 0 && comp[i - 1] < 0 && cells[i - 1] === c) { comp[i - 1] = id; queue[qt++] = i - 1; }
          if (x < w - 1 && comp[i + 1] < 0 && cells[i + 1] === c) { comp[i + 1] = id; queue[qt++] = i + 1; }
          if (i >= w && comp[i - w] < 0 && cells[i - w] === c) { comp[i - w] = id; queue[qt++] = i - w; }
          if (i < n - w && comp[i + w] < 0 && cells[i + w] === c) { comp[i + w] = id; queue[qt++] = i + w; }
        }
        id++;
        if (qt >= minArea || (lum && lum[c] < 0.22)) continue;
        votes.clear();
        for (let q = 0; q < qt; q++) {
          const i = queue[q], x = i % w;
          const nbs = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < n - w ? i + w : -1];
          for (const j of nbs) {
            if (j < 0) continue;
            const v = cells[j];
            if (v >= 0 && v !== c) votes.set(v, (votes.get(v) || 0) + 1);
          }
        }
        let best = -1, bv = 0;
        votes.forEach((v, k) => { if (v > bv) { bv = v; best = k; } });
        if (best < 0 || (close && !close(c, best))) continue;
        for (let q = 0; q < qt; q++) cells[queue[q]] = best;
        changed++;
      }
      if (!changed) break;
    }
  }

  const api = { run, workSize, oklab };
  root.PhotoEngine = api;

  // Dans un Worker : reçoit une image, renvoie la grille.
  if (typeof document === 'undefined' && typeof root.postMessage === 'function') {
    root.onmessage = (e) => {
      const { id, job } = e.data;
      try {
        const t0 = Date.now();
        const res = run(job);
        res.ms = Date.now() - t0;
        root.postMessage({ id, res }, [res.cells.buffer]);
      } catch (err) {
        root.postMessage({ id, error: String(err && err.message || err) });
      }
    };
  }
})(typeof self !== 'undefined' ? self : this);
