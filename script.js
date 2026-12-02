const canvas = document.getElementById("space");
const ctx = canvas.getContext("2d");
const FONT = "Helvetica, Arial, sans-serif";

const TEX_W = 1536;
const TEX_H = 768;
const MOON_W = 1024;
const MOON_H = 512;
const SEA = 0.53;
const TILT = 0.41;
const SUN = unit(-0.78, 0.38, 0.5);
let W, H, cx, cy;

function unit(x, y, z) {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function local(v, ex, ey, ez) {
  return [dot(v, ex), dot(v, ey), dot(v, ez)];
}

function clamp(x) {
  return Math.min(1, Math.max(0, x));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function mc(a, b, t) {
  return [
    mix(a[0], b[0], t),
    mix(a[1], b[1], t),
    mix(a[2], b[2], t)
  ];
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx = W / 2;
  cy = H / 2;
}
window.addEventListener("resize", resize);
resize();

function hash(x, y, z, s) {
  let h = x * 374761393 + y * 668265263;
  h += z * 1274126177 + s * 362437;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y, z, s) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fy = y - iy;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  let sum = 0;
  for (let k = 0; k < 2; k++) {
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const wx = i ? fx : 1 - fx;
        const wy = j ? fy : 1 - fy;
        const wz = k ? fz : 1 - fz;
        const hv = hash(ix + i, iy + j, iz + k, s);
        sum += wx * wy * wz * hv;
      }
    }
  }
  return sum;
}

function fbm(x, y, z, octaves, s, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x, y, z, s + o);
    total += amp;
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
    amp *= gain;
  }
  return sum / total;
}

const FOREST = new Array(34, 72, 30);
const GRASS = new Array(88, 116, 48);
const DESERT = new Array(188, 160, 108);
const TUNDRA = new Array(118, 118, 104);
const ROCK = new Array(112, 100, 90);
const SNOW = new Array(240, 244, 250);

let eCol, eOcean, eLight, eCloud;
let mCol;
let cr, cg, cb, ocean, lights;

function terrain(lat, x, y, z) {
  const w0 = fbm(x * 2, y * 2, z * 2, 3, 40);
  const warp = (w0 - 0.5) * 0.9;
  const px = x * 1.5 + warp;
  const py = y * 1.5 + warp;
  const pz = z * 1.5 + warp;
  const e = fbm(px, py, pz, 7, 1, 0.58);
  const m = fbm(x * 3 + 9, y * 3, z * 3, 4, 70);
  const d = fbm(x * 9, y * 9, z * 9, 3, 90);
  const edge = fbm(x * 4, y * 4, z * 4, 2, 120) - 0.5;
  const polar = Math.abs(lat) + edge * 0.35;
  const ice = smooth(1.18, 1.28, polar);
  ocean = 0;
  lights = 0;
  if (e < SEA) {
    const k = Math.pow(clamp((SEA - e) / 0.2), 0.7);
    cr = mix(40, 5, k);
    cg = mix(125, 28, k);
    cb = mix(150, 78, k);
    ocean = 255;
  } else {
    const h = clamp((e - SEA) / (1 - SEA));
    const temp = 1 - Math.abs(lat) / 1.1 - h * 0.3;
    const wet = smooth(0.56, 0.42, m);
    const dry = wet * smooth(0.2, 0.5, temp);
    let c = mc(FOREST, GRASS, smooth(0.45, 0.6, d));
    c = mc(c, DESERT, dry);
    c = mc(c, TUNDRA, smooth(0.45, 0.2, temp));
    c = mc(c, ROCK, smooth(0.5, 0.9, h));
    c = mc(c, SNOW, smooth(0.85, 1.1, h));
    const grain = noise(x * 40, y * 40, z * 40, 77);
    const v = (0.85 + 0.3 * d) * (0.88 + 0.24 * grain);
    cr = c[0] * v;
    cg = c[1] * v;
    cb = c[2] * v;
    const town = noise(x * 60, y * 60, z * 60, 95);
    const dots = smooth(0.55, 0.7, town);
    lights = 255 * smooth(0.6, 0.75, d) * dots;
    const cold = smooth(1.1, 0.5, Math.abs(lat));
    lights *= (1 - dry * 0.8) * cold;
  }
  cr = mix(cr, SNOW[0], ice);
  cg = mix(cg, SNOW[1], ice);
  cb = mix(cb, SNOW[2], ice);
  ocean *= 1 - ice * 0.8;
  lights *= 1 - ice;
}

function cloudAt(x, y, z) {
  const w = fbm(x * 1.5, y * 3, z * 1.5, 2, 200) - 0.5;
  const qx = x * 2.8 + w * 2;
  const qz = z * 2.8 + w * 2;
  const c = fbm(qx, y * 6 + w, qz, 5, 210);
  return smooth(0.58, 0.76, c);
}

// --- Fortsetzung ab Zeile 164 (Tex-Generierung, Rendering & Animation) ---

function buildEarth() {
  const n = TEX_W * TEX_H;
  eCol = new Uint8ClampedArray(n * 3);
  eOcean = new Uint8Array(n);
  eLight = new Uint8Array(n);
  eCloud = new Uint8Array(n);

  for (let j = 0; j < TEX_H; j++) {
    const v = (j + 0.5) / TEX_H;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const y = Math.sin(lat);

    for (let i = 0; i < TEX_W; i++) {
      const u = (i + 0.5) / TEX_W;
      const lon = u * Math.PI * 2;
      const x = cosLat * Math.cos(lon);
      const z = cosLat * Math.sin(lon);

      terrain(lat, x, y, z);

      const idx = j * TEX_W + i;
      eCol[idx * 3] = cr;
      eCol[idx * 3 + 1] = cg;
      eCol[idx * 3 + 2] = cb;
      eOcean[idx] = ocean;
      eLight[idx] = lights;
      eCloud[idx] = cloudAt(x, y, z) * 255;
    }
  }
}

function buildMoon() {
  const n = MOON_W * MOON_H;
  mCol = new Uint8Array(n);

  // Krater-Positionen prozedural erzeugen
  const craters = [];
  for (let k = 0; k < 180; k++) {
    const lat = (hash(k, 1, 0, 300) - 0.5) * Math.PI * 0.92;
    const lon = hash(k, 2, 0, 300) * Math.PI * 2;
    craters.push({
      x: Math.cos(lat) * Math.cos(lon),
      y: Math.sin(lat),
      z: Math.cos(lat) * Math.sin(lon),
      r: 0.04 + Math.pow(hash(k, 3, 0, 300), 2.4) * 0.24
    });
  }

  for (let j = 0; j < MOON_H; j++) {
    const v = (j + 0.5) / MOON_H;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const y = Math.sin(lat);

    for (let i = 0; i < MOON_W; i++) {
      const u = (i + 0.5) / MOON_W;
      const lon = u * Math.PI * 2;
      const x = cosLat * Math.cos(lon);
      const z = cosLat * Math.sin(lon);

      const maria = fbm(x * 1.8, y * 1.8, z * 1.8, 5, 400);
      const detail = fbm(x * 14, y * 14, z * 14, 4, 420);
      let shade = 115 + (maria - 0.5) * 95 + (detail - 0.5) * 55;

      for (let c = 0; c < craters.length; c++) {
        const crObj = craters[c];
        const dist = Math.hypot(x - crObj.x, y - crObj.y, z - crObj.z);
        if (dist < crObj.r * 1.35) {
          const t = dist / crObj.r;
          if (t < 0.85) {
            shade -= (1 - (t / 0.85) ** 2) * 38;
          } else {
            const rim = 1 - Math.abs(t - 1.0) / 0.35;
            shade += Math.max(0, rim) * 26;
          }
        }
      }

      mCol[j * MOON_W + i] = clamp(shade / 255) * 255;
    }
  }
}

// Hintergrundsterne
const stars = Array.from({ length: 240 }, (_, i) => ({
  rx: hash(i, 1, 0, 999),
  ry: hash(i, 2, 0, 999),
  size: hash(i, 3, 0, 999) > 0.85 ? 1.4 : 0.8,
  alpha: 0.25 + hash(i, 4, 0, 999) * 0.65
}));

// Offscreen-Canvas für scharfes Pixel-Rendering
const offEarth = document.createElement("canvas");
const offEarthCtx = offEarth.getContext("2d");
const offMoon = document.createElement("canvas");
const offMoonCtx = offMoon.getContext("2d");

function renderEarth(R, spin, cloudSpin) {
  const pad = Math.ceil(R * 0.14);
  const size = (R + pad) * 2;
  if (offEarth.width !== size) {
    offEarth.width = size;
    offEarth.height = size;
  }

  const img = offEarthCtx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  const cosT = Math.cos(TILT);
  const sinT = Math.sin(TILT);
  const Hvec = unit(SUN[0], SUN[1], SUN[2] + 1); // Half-Vector für Ozean-Glanz

  for (let py = 0; py < size; py++) {
    const dy = (py + 0.5 - half) / R;
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - half) / R;
      const r2 = dx * dx + dy * dy;
      const pIdx = (py * size + px) * 4;

      if (r2 > 1.18) continue;

      if (r2 <= 1.0) {
        const dz = Math.sqrt(1 - r2);
        // Achsneigung der Erde anwenden
        const nx = dx * cosT - dy * sinT;
        const ny = dx * sinT + dy * cosT;
        const nz = dz;

        // UV-Koordinaten auf der Textur berechnen
        const lat = Math.asin(clamp(ny * 2 - 1) ? Math.max(-1, Math.min(1, ny)) : ny);
        const v = 0.5 - lat / Math.PI;
        let lon = Math.atan2(nz, nx) + spin;
        lon = ((lon % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const u = lon / (Math.PI * 2);

        let cLon = Math.atan2(nz, nx) + cloudSpin;
        cLon = ((cLon % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const cu = cLon / (Math.PI * 2);

        const tx = Math.min(TEX_W - 1, Math.floor(u * TEX_W));
        const ty = Math.min(TEX_H - 1, Math.floor(v * TEX_H));
        const ctxIdx = Math.min(TEX_W - 1, Math.floor(cu * TEX_W));

        const tIdx = ty * TEX_W + tx;
        const cIdx = ty * TEX_W + ctxIdx;

        // Beleuchtung (Sonne)
        const ndotl = dot([dx, -dy, dz], SUN);
        const day = smooth(-0.12, 0.22, ndotl);
        const night = 1 - smooth(-0.22, 0.05, ndotl);

        let r = eCol[tIdx * 3];
        let g = eCol[tIdx * 3 + 1];
        let b = eCol[tIdx * 3 + 2];

        // Ozean-Spiegelung
        if (eOcean[tIdx] > 50 && ndotl > 0) {
          const spec = Math.pow(Math.max(0, dot([dx, -dy, dz], Hvec)), 28) * (eOcean[tIdx] / 255);
          r += spec * 130;
          g += spec * 150;
          b += spec * 175;
        }

        // Wolken
        const cloud = (eCloud[cIdx] / 255) * 0.92;
        r = mix(r, 245, cloud);
        g = mix(g, 248, cloud);
        b = mix(b, 255, cloud);

        // Tag-Nacht-Helligkeit
        const lightFactor = 0.04 + day * 1.08;
        r *= lightFactor;
        g *= lightFactor;
        b *= lightFactor;

        // Stadtlichter auf der Nachtseite
        const city = (eLight[tIdx] / 255) * night * (1 - cloud * 0.7);
        r += city * 255;
        g += city * 200;
        b += city * 105;

        // Atmosphären-Schimmer am Rand (Fresnel)
        const rim = Math.pow(1 - dz, 3.2) * (0.15 + day * 0.85);
        r = mix(r, 95, rim * 0.65);
        g = mix(g, 165, rim * 0.75);
        b = mix(b, 255, rim * 0.9);

        data[pIdx] = Math.min(255, r);
        data[pIdx + 1] = Math.min(255, g);
        data[pIdx + 2] = Math.min(255, b);
        data[pIdx + 3] = 255;
      } else {
        // Äußerer blauer Atmosphären-Glow
        const dist = Math.sqrt(r2) - 1;
        const glow = Math.pow(Math.max(0, 1 - dist / 0.085), 2.5);
        const ndotl = dot(unit(dx, -dy, 0), SUN);
        const sunSide = 0.25 + smooth(-0.4, 0.5, ndotl) * 0.75;
        const a = glow * sunSide;
        if (a > 0.005) {
          data[pIdx] = 70;
          data[pIdx + 1] = 150;
          data[pIdx + 2] = 255;
          data[pIdx + 3] = Math.min(255, a * 210);
        }
      }
    }
  }

  offEarthCtx.putImageData(img, 0, 0);
  ctx.drawImage(offEarth, cx - half, cy + H * 0.05 - half);
}

function renderMoon(mx, my, mR, moonSpin) {
  const size = Math.ceil(mR * 2);
  if (size < 2) return;
  if (offMoon.width !== size) {
    offMoon.width = size;
    offMoon.height = size;
  }

  const img = offMoonCtx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  for (let py = 0; py < size; py++) {
    const dy = (py + 0.5 - half) / mR;
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - half) / mR;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1.0) continue;

      const dz = Math.sqrt(1 - r2);
      const lat = Math.asin(Math.max(-1, Math.min(1, dy)));
      const v = 0.5 - lat / Math.PI;
      let lon = Math.atan2(dz, dx) + moonSpin;
      lon = ((lon % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const u = lon / (Math.PI * 2);

      const tx = Math.min(MOON_W - 1, Math.floor(u * MOON_W));
      const ty = Math.min(MOON_H - 1, Math.floor(v * MOON_H));
      const base = mCol[ty * MOON_W + tx];

      const ndotl = dot([dx, -dy, dz], SUN);
      const light = 0.03 + smooth(-0.08, 0.18, ndotl) * 1.15;
      const val = Math.min(255, base * light);

      const pIdx = (py * size + px) * 4;
      data[pIdx] = val;
      data[pIdx + 1] = val * 0.99;
      data[pIdx + 2] = val * 0.97;
      data[pIdx + 3] = 255;
    }
  }

  offMoonCtx.putImageData(img, 0, 0);
  ctx.drawImage(offMoon, mx - half, my - half);
}

function drawOrbit(earthY, rx, ry, tiltAngle) {
  ctx.save();
  ctx.translate(cx, earthY);
  ctx.rotate(tiltAngle);
  ctx.beginPath();
  ctx.setLineDash([2, 6]);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Texturen einmalig beim Start berechnen
buildEarth();
buildMoon();

let last = performance.now();
let earthRot = 0.6;
let cloudRot = 0.6;
let moonAngle = 2.35; // Startposition unten links wie im Screenshot

function animate(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Rotationsgeschwindigkeiten
  earthRot -= dt * 0.22;      // Erde dreht sich um sich selbst
  cloudRot -= dt * 0.27;      // Wolken ziehen leicht schneller
  moonAngle += dt * 0.35;     // Mond umkreist die Erde

  ctx.fillStyle = "#030408";
  ctx.fillRect(0, 0, W, H);

  // Sterne zeichnen
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    ctx.fillStyle = `rgba(255,255,255,${s.alpha})`;
    ctx.fillRect(s.rx * W, s.ry * H, s.size, s.size);
  }

  // Titel oben
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${Math.max(16, Math.round(Math.min(W, H) * 0.032))}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.letterSpacing = "6px";
  ctx.fillText("EARTH & MOON", cx, Math.max(42, H * 0.065));

  const minDim = Math.min(W, H);
  const earthR = Math.round(minDim * 0.24);
  const earthY = cy + H * 0.05;

  // Parameter der elliptischen Mondbahn (wie im Bild hochkant geneigt)
  const orbitRx = earthR * 1.15;
  const orbitRy = earthR * 2.25;
  const orbitTilt = -0.18;

  // 3D-Position des Mondes auf der Umlaufbahn berechnen
  const lx = Math.cos(moonAngle) * orbitRx;
  const ly = Math.sin(moonAngle) * orbitRy;
  const cosO = Math.cos(orbitTilt);
  const sinO = Math.sin(orbitTilt);

  const moonX = cx + (lx * cosO - ly * sinO);
  const moonY = earthY + (lx * sinO + ly * cosO);
  const depth = Math.sin(moonAngle); // > 0 = vor der Erde, < 0 = hinter der Erde
  const moonR = Math.round(earthR * (0.27 + depth * 0.035));

  drawOrbit(earthY, orbitRx, orbitRy, orbitTilt);

  // Tiefensortierung: Mond hinter oder vor der Erde zeichnen
  if (depth < 0) {
    renderMoon(moonX, moonY, moonR, -moonAngle);
    renderEarth(earthR, earthRot, cloudRot);
  } else {
    renderEarth(earthR, earthRot, cloudRot);
    renderMoon(moonX, moonY, moonR, -moonAngle);
  }

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

