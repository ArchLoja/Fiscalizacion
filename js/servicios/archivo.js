// Abre el PDF o la foto dentro del navegador: el archivo no se envía a ningún lado.
import { lienzo } from "./imagen.js";

const base = new URL("../../vendor/", import.meta.url).href;
const LADO_MAX = 2600; // píxeles del lado mayor al leer la página
let pdfjs = null;

async function obtenerPdfjs() {
  if (!pdfjs) {
    pdfjs = await import(base + "pdfjs/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = base + "pdfjs/pdf.worker.min.mjs";
  }
  return pdfjs;
}

async function abrirPdf(archivo) {
  const lib = await obtenerPdfjs();
  const pdf = await lib.getDocument({
    data: new Uint8Array(await archivo.arrayBuffer()),
    wasmUrl: base + "pdfjs/wasm/", standardFontDataUrl: base + "pdfjs/standard_fonts/", isEvalSupported: false
  }).promise;
  return {
    paginas: pdf.numPages,
    cerrar: () => pdf.loadingTask.destroy(),
    async dibujar(n, g, lado) {
      const pag = await pdf.getPage(n);
      const rot = (pag.rotate + g) % 360;
      const v1 = pag.getViewport({ scale: 1, rotation: rot });
      const v = pag.getViewport({ scale: (lado || LADO_MAX) / Math.max(v1.width, v1.height), rotation: rot });
      const canvas = lienzo(v.width, v.height);
      await pag.render({ canvas, canvasContext: canvas.getContext("2d"), viewport: v }).promise;
      return { canvas };
    }
  };
}

async function abrirImagen(archivo) {
  let img;
  try { img = await createImageBitmap(archivo); }
  catch (e) { throw new Error("No se pudo abrir la imagen. Use JPG, PNG o PDF."); }
  return {
    paginas: 1,
    cerrar: () => img.close(),
    async dibujar(n, g) {
      const k = Math.min(2, LADO_MAX / Math.max(img.width, img.height));
      const w = img.width * k, h = img.height * k, girada = g % 180 !== 0;
      const canvas = lienzo(girada ? h : w, girada ? w : h);
      const ctx = canvas.getContext("2d");
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(g * Math.PI / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      return { canvas };
    }
  };
}

/** Devuelve { paginas, cerrar(), dibujar(n, giro, lado) }. */
export const abrirArchivo = (archivo) => (/pdf$/i.test(archivo.type) || /\.pdf$/i.test(archivo.name) ? abrirPdf(archivo) : abrirImagen(archivo));
