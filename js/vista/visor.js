// El documento escaneado: página, zoom, marcas, mensajes y barra de avance.
import { $, nf } from "./comun.js";

export const mostrarPanel = (nombre) => { $("escPanel").classList.remove("hidden"); $("escNombre").textContent = nombre; };
export const ocultarPanel = () => $("escPanel").classList.add("hidden");
export const subirAlPanel = () => window.scrollTo({ top: $("escPanel").offsetTop, behavior: "smooth" });

export function estado(texto, error) {
  $("escEstado").textContent = texto;
  $("escEstado").classList.toggle("bad-text", !!error);
  $("escProgreso").classList.add("hidden");
}

/* ---- barra de avance (0 a 1) ---- */

// El tramo es la parte de la barra que ocupa la lectura en curso.
let avanzado = 0, tramo = [0, 0];

function pintarAvance(p) {
  avanzado = Math.max(avanzado, Math.min(1, p)); // nunca retrocede
  const n = Math.round(avanzado * 100);
  $("escBarra").value = n;
  $("escPorcentaje").textContent = n + " %";
}

export const reiniciarAvance = () => { avanzado = 0; };

export function avance(desde, hasta, texto) {
  if (texto) estado(texto);
  tramo = [desde, hasta];
  $("escProgreso").classList.remove("hidden");
  pintarAvance(desde);
}

/** Avisos de tesseract: carga del lector y lectura de cada imagen. */
export function avanceLectura(m) {
  if ($("escProgreso").classList.contains("hidden")) return;
  const partes = { "loading tesseract core": [0, 0.4], "loading language traineddata": [0.4, 0.9], "initializing api": [0.9, 1], "recognizing text": [0, 1] }[m.status];
  if (!partes) return;
  const k = partes[0] + (partes[1] - partes[0]) * (m.progress || 0);
  pintarAvance(tramo[0] + (tramo[1] - tramo[0]) * k);
}

/* ---- página ---- */

/** lista: página que queda en pantalla para la revisión; sin ella, solo se está mostrando. */
export function pintarHoja(canvas, lista) {
  const hoja = $("escHoja");
  hoja.innerHTML = "";
  hoja.appendChild(canvas);
  if (lista) hoja.dataset.lista = String(lista);
}

export const hojaEnPantalla = () => $("escHoja").dataset.lista;

export function limpiarHoja() {
  $("escHoja").innerHTML = "";
  delete $("escHoja").dataset.lista;
}

export const pintarNumero = (n, total) => { $("escPagina").textContent = "Página " + n + " de " + total; };

export function pintarBotones(n, total) {
  $("escAnterior").disabled = n <= 1;
  $("escSiguiente").disabled = n >= total;
}

export const pintarZoom = (zoom) => { $("escHoja").style.width = zoom * 100 + "%"; };

/* ---- marcas ---- */

/** Encima del documento, un botón por cada valor que se suma. */
function pintarValores(marcados, actual) {
  const caja = $("escValores"), varios = marcados.length > 1;
  caja.classList.toggle("hidden", !varios);
  if (!varios) { caja.innerHTML = ""; return; }
  const total = marcados.reduce((s, x) => s + (Number(x.gal) || 0), 0);
  caja.innerHTML = `<span>${marcados.length} despachos · suman <strong>${nf.format(total)}</strong></span>` +
    marcados.map((x, i) => `<button type="button" data-valor="${i}" class="${x === actual ? "actual" : ""}">${x.gal ? nf.format(x.gal) : "sin leer"} · pág. ${x.pag}</button>`).join("");
}

/** Marca en la página lo elegido y devuelve la marca actual, si está en esa página. */
export function pintarMarcas(marcados, pagina, actual) {
  const hoja = $("escHoja");
  let foco = null;
  hoja.querySelectorAll(".esc-marca").forEach((m) => m.remove());
  marcados.filter((x) => x.pag === pagina).forEach((x) => {
    const m = document.createElement("div"), c = x.caja;
    m.className = "esc-marca" + (marcados.length > 1 && x === actual ? " actual" : "");
    Object.assign(m.style, { left: c.x - 0.4 + "%", top: c.y - 0.5 + "%", width: c.w + 0.8 + "%", height: c.h + 1 + "%" });
    hoja.appendChild(m);
    if (x === actual) foco = m;
  });
  pintarValores(marcados, actual);
  return foco;
}

export function centrarMarca(m) {
  const visor = $("escHoja").parentElement;
  visor.scrollTo({ left: m.offsetLeft - visor.clientWidth / 2, top: m.offsetTop - visor.clientHeight / 2 });
}
