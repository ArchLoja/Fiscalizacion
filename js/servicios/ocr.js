// Lectura del texto con tesseract.js (vendor/), que se carga al primer uso.
import * as INF from "../modelo/informe.js";
import { lienzo, limpiar } from "./imagen.js";

const base = new URL("../../vendor/", import.meta.url).href;
let lector = null;
let avisarAvance = () => {};

/** Quién recibe los avisos de avance de tesseract. */
export function alAvanzarLectura(fn) { avisarAvance = fn; }

function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => { s.remove(); mal(new Error("No se pudo cargar el lector. Revise la conexión.")); };
    document.head.appendChild(s);
  });
}

async function crearLector() {
  if (!window.Tesseract) await cargarScript(base + "tesseract/tesseract.min.js");
  const w = await window.Tesseract.createWorker("spa", 1, {
    workerPath: base + "tesseract/worker.min.js",
    corePath: base + "tesseract",
    langPath: base + "tesseract",
    logger: (m) => avisarAvance(m)
  });
  return w;
}

export function obtenerLector() {
  if (!lector) lector = crearLector().catch((e) => { lector = null; throw e; });
  return lector;
}

/** Lee la imagen y devuelve sus líneas; cada palabra con su caja en % de la página. */
export async function leerLineas(canvas, modo, limpia) {
  return reconocer(limpia || limpiar(canvas), modo, "", 0, 1);
}

/** Lista de ventas: se lee entera y otra vez solo las columnas de números. */
export async function leerTabla(canvas, alMedio) {
  const limpia = limpiar(canvas, 3), a = 0.03, b = 0.45;
  const lineas = await leerLineas(canvas, "6", limpia);
  alMedio();
  const tira = lienzo(limpia.width * (b - a), limpia.height);
  tira.getContext("2d").drawImage(limpia, -limpia.width * a, 0);
  const hoja = { lineas, tira: await reconocer(tira, "6", "0123456789.", a, b - a), extra: [] };
  for (const f of INF.filasDudosas(hoja).slice(0, 12)) {
    const e = await releerFila(limpia, canvas, f);
    if (e) hoja.extra.push(e);
  }
  return hoja;
}

/** Lee otra vez, ampliada, la parte de los galones de una fila. Solo vale si sale un despacho posible. */
async function releerFila(limpia, original, f) {
  const x0 = 0.13, x1 = f.fin / 100 - 0.004, alto = Math.max(f.alto, 0.8) * 1.7 / 100, y0 = Math.max(0, f.y / 100 - alto / 2);
  if (x1 <= x0) return null;
  for (const [origen, k] of [[limpia, 2], [original, 2], [limpia, 3]]) {
    const c = lienzo(origen.width * (x1 - x0) * k, origen.height * alto * k), ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(origen, origen.width * x0, origen.height * y0, origen.width * (x1 - x0), origen.height * alto, 0, 0, c.width, c.height);
    const ps = (await reconocer(c, "7", "0123456789.", x0, x1 - x0)).flatMap((l) => l.palabras);
    for (const p of ps.reverse()) {
      const n = INF.entero(p.t);
      if (n >= 100 && (INF.posible(n, "DIESEL") || INF.posible(n, "ECOPAIS"))) return { y: f.y, n, caja: Object.assign(p, { y: (y0 + p.y / 100 * alto) * 100, h: p.h * alto }) };
    }
  }
  return null;
}

async function reconocer(canvas, modo, permitidos, desde, parte) {
  const w = await obtenerLector();
  await w.setParameters({ tessedit_pageseg_mode: modo, tessedit_char_whitelist: permitidos });
  const r = await w.recognize(canvas, {}, { text: false, blocks: true });
  const lineas = [];
  (r.data.blocks || []).forEach((b) => b.paragraphs.forEach((p) => p.lines.forEach((l) => lineas.push({
    texto: l.text.trim(),
    palabras: l.words.map((x) => ({
      t: x.text, conf: x.confidence,
      x: (desde + x.bbox.x0 / canvas.width * parte) * 100, y: x.bbox.y0 / canvas.height * 100,
      w: (x.bbox.x1 - x.bbox.x0) / canvas.width * parte * 100, h: (x.bbox.y1 - x.bbox.y0) / canvas.height * 100
    }))
  }))));
  return lineas;
}

export const textoDe = (lineas) => lineas.map((l) => l.texto).join("\n");
