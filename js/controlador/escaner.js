/*
 * DOCUMENTO ESCANEADO
 * Lee un PDF o una foto dentro del navegador (el archivo no se envía a ningún lado),
 * reconoce si es MOVIMIENTOS LA TOMA o DESPACHO DIARIO y muestra los valores para revisarlos.
 * Las librerías (pdf.js y tesseract.js) están en vendor/ y se cargan al primer uso.
 */
import { aprendidos, destinosDelDia, fondos } from "../modelo/datos.js";
import { lectura } from "../modelo/estado.js";
import * as INF from "../modelo/informe.js";
import { abrirArchivo } from "../servicios/archivo.js";
import { encabezado, textoDeLado } from "../servicios/imagen.js";
import { alAvanzarLectura, leerLineas, leerTabla, obtenerLector, textoDe } from "../servicios/ocr.js";
import { $ } from "../vista/comun.js";
import { pintarPedirFecha } from "../vista/revision.js";
import { avance, avanceLectura, estado, mostrarPanel, pintarHoja, pintarNumero, reiniciarAvance } from "../vista/visor.js";
import { cambiarDocumento, prepararFecha } from "./registro.js";
import { mostrarInforme } from "./revision.js";
import { mostrarPagina, quitar } from "./visor.js";

async function abrir(archivo) {
  quitar();
  const mio = ++lectura.turno;
  mostrarPanel(archivo.name);
  reiniciarAvance();
  avance(0, 0.02, "Abriendo el documento…");
  try {
    const nuevo = await abrirArchivo(archivo);
    if (mio !== lectura.turno) { nuevo.cerrar(); return; }
    lectura.doc = nuevo;
    if (await leerInforme(mio) || mio !== lectura.turno) return;
    await mostrarPagina();
    estado("No se reconoció el documento. Suba el PDF escaneado completo de MOVIMIENTOS LA TOMA o de DESPACHO DIARIO.", true);
  } catch (e) {
    if (mio === lectura.turno) estado("No se pudo abrir: " + (e.name === "PasswordException" ? "el PDF tiene contraseña." : e.message), true);
  }
}

/** Si el documento es el informe diario, lo lee completo y muestra la revisión. */
async function leerInforme(mio) {
  const vigente = () => mio === lectura.turno;
  const cancelable = () => { if (!vigente()) throw new Error("cancelado"); };
  const { doc } = lectura;
  try {
    lectura.informe = { leyendo: true };
    avance(0.02, 0.1, "Preparando el lector… la primera vez tarda un poco.");
    await obtenerLector();
    cancelable();
    const hojas = [], giros = {};
    let ultimo = 270, deLado = false;
    for (let n = 1; n <= doc.paginas; n++) {
      // La lectura va del 10 % al 95 %, en partes iguales por página.
      const enPagina = (k) => 0.1 + 0.85 * (n - 1 + k) / doc.paginas;
      avance(enPagina(0), enPagina(0), "Leyendo el documento… página " + n + " de " + doc.paginas);
      let { canvas } = await doc.dibujar(n, 0);
      cancelable();
      const lado = textoDeLado(canvas);
      if (n === 1) deLado = lado;
      // Cada hoja puede venir derecha o de lado: se prueba hasta reconocer el encabezado.
      const orden = lado ? [ultimo, (ultimo + 180) % 360] : [0, ultimo, (ultimo + 180) % 360];
      let tipo = "", cab = "";
      for (const [i, g] of orden.entries()) {
        if (g) canvas = (await doc.dibujar(n, g)).canvas;
        cancelable();
        pintarHoja(canvas);
        pintarNumero(n, doc.paginas);
        avance(enPagina(0.1 + 0.1 * i), enPagina(0.2 + 0.1 * i));
        cab = textoDe(await leerLineas(encabezado(canvas), "6"));
        cancelable();
        tipo = INF.tipoHoja(cab);
        giros[n] = g;
        if (tipo) { if (g) ultimo = g; break; }
      }
      if (!tipo) giros[n] = lado ? ultimo : 0;
      if (n === 2 && !hojas.length && !tipo) { lectura.informe = null; lectura.giro = deLado ? ultimo : 0; return false; }
      if (!tipo || tipo === "otra") continue;
      // De las existencias de diésel y premezcla solo sirve la del día siguiente.
      const f = (cab.match(/PROCESO\D{0,6}(20\d{6})/i) || [])[1];
      if (tipo === "existencias" && !/ETANOL/i.test(cab)) {
        const previas = hojas.filter((h) => h.tipo !== "existencias").map((h) => textoDe(h.lineas)).join("\n").match(/20\d{6}/g) || [];
        if (f && previas.includes(f)) continue;
      }
      const hoja = { pag: n, tipo };
      const ventas = tipo === "ventas";
      avance(enPagina(0.4), enPagina(ventas ? 0.7 : 1));
      if (ventas) {
        const grande = (await doc.dibujar(n, giros[n], 3507)).canvas;
        cancelable();
        Object.assign(hoja, await leerTabla(grande, () => { if (vigente()) avance(enPagina(0.7), enPagina(1)); }));
      } else hoja.lineas = await leerLineas(canvas, "6");
      cancelable();
      hojas.push(hoja);
    }
    lectura.giro = 0;
    let r = INF.interpretar(hojas, fondos());
    if (!r || !r.valores.length) r = null;
    const previo = INF.interpretarDespachos(hojas, [], {});
    const fecha = (r && r.fecha) || (previo && previo.grupos.length ? previo.fecha || await pedirFecha(mio) : "");
    if (!fecha) { if (!vigente()) return true; lectura.informe = null; return false; }
    if (!vigente()) return true;
    avance(0.96, 1, "Comparando con el Google Sheet…");
    await prepararFecha(fecha);
    cancelable();
    const destinos = destinosDelDia(fecha), d = INF.interpretarDespachos(hojas, destinos, aprendidos());
    if (d && d.grupos.length) {
      r = r || { fecha, valores: [], avisos: [], faltan: [] };
      r.despachos = d;
      r.destinos = destinos;
    }
    if (!r) { lectura.informe = null; return false; }
    if (!r.despachos || !r.valores.length) cambiarDocumento(r.despachos ? "despachos" : "movimientos");
    r.giros = giros;
    mostrarInforme(r);
    return true;
  } catch (e) {
    if (!vigente()) return true;
    lectura.informe = null;
    throw e;
  }
}

/** Si la fecha del documento no se pudo leer, se pide antes de seguir. */
function pedirFecha(mio) {
  estado("No se pudo leer la fecha del documento.", true);
  return new Promise((ok) => {
    lectura.alQuitar = () => ok("");
    pintarPedirFecha((f) => ok(mio === lectura.turno ? f : ""));
  });
}

export function iniciarEscaner() {
  alAvanzarLectura(avanceLectura);
  $("escArchivo").addEventListener("change", (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) abrir(f);
  });
}
