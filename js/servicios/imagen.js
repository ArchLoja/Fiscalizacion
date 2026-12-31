// Preparación de la imagen escaneada antes de leerla.

export function lienzo(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  return c;
}

/** Borra guiones y signos "=" (manchas muy planas): las filas de rayas tapan la fila de al lado. */
function quitarRayas(tinta, w, h) {
  const alto = Math.max(6, Math.round(Math.max(w, h) / 380)), visto = new Uint8Array(w * h), pila = [];
  for (let i = 0; i < tinta.length; i++) {
    if (!tinta[i] || visto[i]) continue;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    const mancha = [];
    visto[i] = 1;
    pila.push(i);
    while (pila.length) {
      const k = pila.pop(), x = k % w, y = (k - x) / w;
      mancha.push(k);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, n = ny * w + nx;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h && tinta[n] && !visto[n]) { visto[n] = 1; pila.push(n); }
      }
    }
    if (y1 - y0 < alto && x1 - x0 >= 2.2 * (y1 - y0 + 1) && x1 - x0 > alto) mancha.forEach((k) => { tinta[k] = 0; });
  }
}

/** Copia en blanco y negro sin las líneas de las tablas, que confunden al lector. */
export function limpiar(canvas, borde) {
  const w = canvas.width, h = canvas.height;
  const px = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const gris = new Uint8Array(w * h);
  for (let i = 0; i < gris.length; i++) gris[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
  // Umbral según el brillo de alrededor: tolera sombras y papel gris.
  const suma = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let fila = 0;
    for (let x = 0; x < w; x++) {
      fila += gris[y * w + x];
      suma[(y + 1) * (w + 1) + x + 1] = suma[y * (w + 1) + x + 1] + fila;
    }
  }
  const r = Math.round(Math.max(w, h) / 80), tinta = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const media = (suma[y1 * (w + 1) + x1] - suma[y0 * (w + 1) + x1] - suma[y1 * (w + 1) + x0] + suma[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      if (gris[y * w + x] < media * 0.86) tinta[y * w + x] = 1;
    }
  }
  quitarRayas(tinta, w, h);
  // Líneas: tramos rectos mucho más largos que un trazo de letra (algo torcidas también).
  const borrar = new Uint8Array(w * h), minimo = Math.round(Math.max(w, h) / 30);
  const tramos = (n, m, en) => {
    for (let a = 0; a < n; a++) {
      let ini = -1;
      for (let b = 0; b <= m; b++) {
        if (b < m && tinta[en(a, b)]) { if (ini < 0) ini = b; continue; }
        if (ini >= 0 && b - ini >= minimo) for (let k = ini; k < b; k++) borrar[en(a, k)] = 1;
        ini = -1;
      }
    }
  };
  tramos(h, w, (y, x) => y * w + x);
  tramos(w, h, (x, y) => y * w + x);
  if (borde) { // tablas: también el filo de la línea, que se pega a los números
    const filo = borrar.slice();
    for (let y = borde; y < h - borde; y++) for (let x = borde; x < w - borde; x++) {
      if (filo[y * w + x]) for (let d = -borde; d <= borde; d++) borrar[(y + d) * w + x] = borrar[y * w + x + d] = 1;
    }
  }
  const out = lienzo(w, h), ctx = out.getContext("2d"), img = ctx.createImageData(w, h);
  for (let i = 0; i < tinta.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = tinta[i] && !borrar[i] ? 0 : 255;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** ¿El texto va de lado? Compara cuánto varía la tinta entre filas y entre columnas. */
export function textoDeLado(canvas) {
  const k = 700 / Math.max(canvas.width, canvas.height), c = lienzo(canvas.width * k, canvas.height * k);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(limpiar(canvas), 0, 0, c.width, c.height); // sin rayas ni bordes
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const filas = new Float64Array(c.height), cols = new Float64Array(c.width);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const v = 255 - px[(y * c.width + x) * 4]; filas[y] += v / c.width; cols[x] += v / c.height; }
  const cambio = (a) => { let s = 0; for (let i = 1; i < a.length; i++) s += (a[i] - a[i - 1]) ** 2; return s / a.length; };
  return cambio(cols) > cambio(filas);
}

export function encabezado(canvas) {
  const c = lienzo(canvas.width, canvas.height * 0.27);
  c.getContext("2d").drawImage(canvas, 0, 0);
  return c;
}
