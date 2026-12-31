// El documento en pantalla: páginas, giro, zoom y marcas de lo leído.
import { lectura } from "../modelo/estado.js";
import { $ } from "../vista/comun.js";
import { limpiarInforme } from "../vista/revision.js";
import * as vista from "../vista/visor.js";

export async function mostrarPagina() {
  const { informe, doc } = lectura;
  if (informe && informe.items) {
    const n = lectura.pagina;
    lectura.pagina = 0;
    await verEnDocumento({ pag: n, caja: { x: 0, y: 0, w: 0, h: 0 } });
    vista.pintarMarcas(lectura.marcados, lectura.pagina, null);
    return;
  }
  const mio = ++lectura.turno;
  vista.pintarNumero(lectura.pagina, doc.paginas);
  vista.pintarBotones(lectura.pagina, doc.paginas);
  try {
    const { canvas } = await doc.dibujar(lectura.pagina, lectura.giro);
    if (mio === lectura.turno) vista.pintarHoja(canvas);
  } catch (e) {
    if (mio === lectura.turno) vista.estado("No se pudo abrir la página: " + e.message, true);
  }
}

function ajustarZoom(z) {
  lectura.zoom = Math.min(4, Math.max(1, z));
  vista.pintarZoom(lectura.zoom);
}

/** Abre la página de ese valor y lo marca. lista: todo lo que se marca junto con él. */
export async function verEnDocumento(it, lista) {
  if (!it || !it.caja || !lectura.doc) return;
  if (it.caja.w) lectura.marcados = lista || [it];
  const mio = ++lectura.turno;
  if (lectura.pagina !== it.pag || vista.hojaEnPantalla() !== String(it.pag)) {
    const { canvas } = await lectura.doc.dibujar(it.pag, (lectura.informe.giros[it.pag] + lectura.giro) % 360);
    if (mio !== lectura.turno) return;
    lectura.pagina = it.pag;
    vista.pintarHoja(canvas, it.pag);
    vista.pintarNumero(it.pag, lectura.doc.paginas);
    vista.pintarBotones(it.pag, lectura.doc.paginas);
  }
  if (lectura.zoom < 2) ajustarZoom(2);
  const m = vista.pintarMarcas(lectura.marcados, lectura.pagina, it);
  if (m) vista.centrarMarca(m);
}

/** Marca todos los despachos de un cliente (o de una de sus casillas) y se ubica en el primero. */
export function verGrupo(g, p) {
  // Una casilla sin valores muestra los del otro producto, para ubicar al cliente en el papel.
  const lista = p && g.ver[p].length ? g.ver[p] : g.ver.ECOPAIS.length && p !== "DIESEL" ? g.ver.ECOPAIS : g.ver.DIESEL.length ? g.ver.DIESEL : g.ver.ECOPAIS;
  if (lista.length) verEnDocumento(lista[0], lista);
}

/** Cierra el documento y descarta lo que no se guardó. */
export function quitar() {
  lectura.turno++;
  lectura.alQuitar();
  lectura.alQuitar = () => {};
  if (lectura.doc) lectura.doc.cerrar();
  Object.assign(lectura, { doc: null, informe: null, pagina: 1, giro: 0, marcados: [] });
  limpiarInforme();
  ajustarZoom(1);
  vista.limpiarHoja();
  vista.pintarMarcas([], 1, null);
  vista.ocultarPanel();
}

/** ¿Hay un documento leído que todavía no se guarda? */
export const pendiente = () => !!(lectura.informe && lectura.informe.items);

export function iniciarVisor() {
  // Mientras se lee el documento no se puede cambiar de página ni girar.
  const libre = () => lectura.doc && !(lectura.informe && lectura.informe.leyendo);
  $("escAnterior").addEventListener("click", () => { if (libre() && lectura.pagina > 1) { lectura.pagina--; mostrarPagina(); } });
  $("escSiguiente").addEventListener("click", () => { if (libre() && lectura.pagina < lectura.doc.paginas) { lectura.pagina++; mostrarPagina(); } });
  $("escGirar").addEventListener("click", () => { if (libre()) { lectura.giro = (lectura.giro + 90) % 360; mostrarPagina(); } });
  $("escMas").addEventListener("click", () => ajustarZoom(lectura.zoom + 0.5));
  $("escMenos").addEventListener("click", () => ajustarZoom(lectura.zoom - 0.5));
  $("escQuitar").addEventListener("click", quitar);
  // Sin quitar el cursor de la casilla que se está revisando.
  $("escValores").addEventListener("mousedown", (e) => e.preventDefault());
  $("escValores").addEventListener("click", (e) => {
    const b = e.target.closest("[data-valor]");
    if (b) verEnDocumento(lectura.marcados[b.dataset.valor], lectura.marcados);
  });
}
