/*
 * REVISIÓN DEL DOCUMENTO ESCANEADO
 * Cálculos y reglas para comparar lo leído con lo que hay en pantalla y con el Google Sheet.
 * No toca la pantalla: la recibe ya leída en "pan" (ver leerPantalla en vista/revision.js):
 *   pan.casillas:  [{ i, texto, inactiva, mala }]   i = posición en informe.items
 *   pan.despachos: [{ cliente, ECOPAIS, DIESEL }]   una por cada grupo de informe.despachos
 */
import { COMERCIALIZADORAS } from "./catalogos.js";
import { registro } from "./datos.js";
import { fechaCorta } from "./fechas.js";
import { comercial } from "./informe.js";
import { NOM } from "./nombres.js";
import { leerSuma, suma } from "./numeros.js";

export const PRODS = Object.entries(NOM.productos);

const galones = (texto) => suma(leerSuma(texto));
const escrito = (g, p) => g.viajes[p].join(" + ");
const guardados = (dest, p) => (dest.dia[p] || []).filter((x) => x !== 0);
const destinoElegido = (informe, fila) => informe.destinos.find((x) => x.clave === fila.cliente);

export const diaAbierto = (f) => !!registro(f, "existencias");

/* ---- casillas del informe diario ---- */

// Lo que el informe no trae impreso: se deja la casilla para escribirlo.
const aMano = (r) => [
  { fecha: r.manana, seccion: "existencias", campo: "H", obligatorio: "FLOTANTE DIESEL" }, { fecha: r.manana, seccion: "existencias", campo: "J", obligatorio: "FLOTANTE PREMEZCLA" },
  { fecha: r.fecha, seccion: "ecopais", campo: "O", obligatorio: "ETANOL de VOLUMEN ACCULOAD" }
].concat(["L", "M", "N", "O", "Q", "R", "S", "T"]
  .filter((c) => !r.valores.some((v) => v.fecha === r.fecha && v.seccion === "existencias" && v.campo === c))
  .map((campo) => ({ fecha: r.fecha, seccion: "existencias", campo, recepcion: true })));

/** Todas las casillas del informe, cada una con lo que ya está guardado en la hoja (prev). */
export function armarCasillas(r) {
  if (!r.valores.length) return [];
  const items = r.valores.concat(r.faltan.map((x) => Object.assign({ mano: true, falta: true, valor: "" }, x)), aMano(r).map((x) => Object.assign({ mano: true, valor: "" }, x)));
  items.forEach((it) => {
    let prev = (registro(it.fecha, it.seccion) || {})[it.campo];
    if (it.parte !== undefined) prev = Array.isArray(prev) ? prev[it.parte] : "";
    it.prev = prev === "" || prev == null ? "" : Number(prev);
  });
  return items;
}

/** Casillas obligatorias (FLOTANTE y ETANOL Accuload) sin escribir y que tampoco están ya en la hoja. */
export const obligatoriasVacias = (informe, pan) => pan.casillas
  .filter((c) => informe.items[c.i].obligatorio && !c.inactiva && c.texto.trim() === "" && informe.items[c.i].prev === "")
  .map((c) => c.i);

export const nombresDe = (informe, vacias) => vacias.map((i) => { const it = informe.items[i]; return it.obligatorio + " del " + fechaCorta(it.fecha); }).join(", ");

/** Lo que se envía al Google Sheet, por fecha y sección. */
export function cambiosDiario(informe, pan) {
  const envios = {}, res = { lista: [], reemplaza: 0, dudas: 0, mal: false };
  pan.casillas.forEach((c) => {
    if (c.inactiva) return;
    const it = informe.items[c.i];
    if (c.mala) { res.mal = true; return; }
    if (c.texto.trim() === "") return;
    const n = Number(c.texto), k = it.fecha + "|" + it.seccion;
    if (!it.ok && !it.mano && n === it.valor) res.dudas++;
    const e = envios[k] = envios[k] || { fecha: it.fecha, seccion: it.seccion, valores: {}, nuevo: false };
    if (it.prev !== n) { e.nuevo = true; if (it.prev !== "") res.reemplaza++; }
    if (it.parte === undefined) { if (it.prev !== n) e.valores[it.campo] = n; }
    else (e.valores[it.campo] = e.valores[it.campo] || []).push(n);
  });
  res.lista = Object.values(envios).filter((e) => e.nuevo);
  return res;
}

/** Tras guardar solo una parte: lo ya enviado queda como guardado para no repetirlo. */
export function marcarEnviados(informe, pan, enviados) {
  pan.casillas.forEach((c) => {
    const it = informe.items[c.i];
    if (c.texto !== "" && enviados.some((e) => e.fecha === it.fecha && e.seccion === it.seccion)) it.prev = Number(c.texto);
  });
}

/* ---- despachos ---- */

const galonesDe = (pan, p) => pan.despachos.reduce((s, f) => s + galones(f[p]), 0);

/** ¿Lo que hay en pantalla de ese producto da el total impreso? */
function cuadra(informe, pan, p) {
  const d = informe.despachos, de = (k) => (d.sumas[k][p].length ? d.sumas[k][p] : [0]), s = galonesDe(pan, p);
  return de("v").some((a) => de("t").some((b) => Math.abs(a + b - s) < 0.5));
}

/** ¿Esa casilla sigue por revisar? Deja de estarlo cuando se corrige y la suma da el total. */
function casillaDudosa(informe, pan, i, p) {
  const g = informe.despachos.grupos[i];
  if (g.deducido[p]) return !(g.comprobado || {})[p] && pan.despachos[i][p].trim() === escrito(g, p);
  return g.ok[p] === false && !cuadra(informe, pan, p);
}

/** Estado de cada casilla de despachos y de cada aviso, con lo que hay en pantalla. */
export function repasar(informe, pan) {
  const d = informe.despachos, bien = {};
  PRODS.forEach(([p]) => { bien[p] = cuadra(informe, pan, p); });
  const casillas = d.grupos.flatMap((g, i) => PRODS.map(([p]) => {
    const duda = casillaDudosa(informe, pan, i, p);
    return { i, p, duda, bien: !duda && bien[p] && pan.despachos[i][p].trim() !== "", deducido: !!g.deducido[p], prev: g.destino ? guardados(g.destino, p) : [] };
  }));
  const industrial = d.grupos.reduce((s, g, i) => {
    const dest = destinoElegido(informe, pan.despachos[i]);
    return s + (dest && dest.tipo === "industriales" ? galones(pan.despachos[i].DIESEL) : 0);
  }, 0);
  const avisosListos = d.avisos.map((a) => a.tipo === "suma" ? bien[a.prod]
    : a.tipo === "control" ? PRODS.every(([p]) => bien[p])
    : a.tipo === "industrial" ? industrial === d.sumas.cons.DIESEL_IND
    : !casillas.some((c) => c.deducido && c.duda));
  return { casillas, avisosListos };
}

/** Lo que suma cada producto en pantalla y el total impreso (NaN si no se pudo leer). */
export function sumasDespachos(informe, pan) {
  const d = informe.despachos;
  return PRODS.map(([p, nombre]) => {
    const hay = (k) => d.filas.some((f) => !!f.transferencia === (k === "t"));
    return { nombre, suma: galonesDe(pan, p), total: ["v", "t"].filter(hay).reduce((a, k) => a + (d.sumas[k][p][0] || NaN), 0) };
  });
}

/** Lo vendido por cada comercializadora y el resumen de los despachos. */
export function resumenVentas(informe, pan) {
  const coms = {}, ventas = {}, transf = {};
  PRODS.forEach(([p]) => { ventas[p] = transf[p] = 0; });
  informe.despachos.grupos.forEach((g, i) => {
    const dest = destinoElegido(informe, pan.despachos[i]);
    PRODS.forEach(([p, nombre], orden) => {
      const gal = galones(pan.despachos[i][p]);
      if (!gal) return;
      // Las transferencias no son ventas: van aparte, igual que en el papel.
      if (dest ? dest.transferencia : g.transferencia) { transf[p] += gal; return; }
      ventas[p] += gal;
      const com = (dest && dest.com) || g.com, id = comercial(com) || com.trim().toUpperCase() || "SIN COMERCIALIZADORA";
      const c = coms[id] = coms[id] || { cod: "", nombre: id, lineas: {} };
      if (COMERCIALIZADORAS[id]) [c.cod, c.nombre] = COMERCIALIZADORAS[id];
      const seg = dest && dest.tipo === "industriales" ? dest.segmento || "INDUSTRIAL" : "";
      const l = c.lineas[orden + seg] = c.lineas[orden + seg] || { etiqueta: nombre + (seg ? " · " + seg : ""), gal: 0 };
      l.gal += gal;
    });
  });
  return {
    comercializadoras: Object.values(coms).sort((a, b) => (Number(a.cod) || Infinity) - (Number(b.cod) || Infinity) || a.nombre.localeCompare(b.nombre))
      .map((c) => ({ cod: c.cod, nombre: c.nombre, lineas: Object.keys(c.lineas).sort().map((k) => c.lineas[k]) })),
    productos: PRODS.map(([p, nombre]) => ({ nombre, ventas: ventas[p], transf: transf[p] }))
  };
}

/** Arma los cambios por tipo, o devuelve un error para mostrar. */
export function cambiosDespachos(informe, pan) {
  const porCelda = {}, res = { gasolineras: [], industriales: [], reemplaza: 0, dudas: 0, error: "" };
  if (!diaAbierto(informe.fecha)) return res;
  const error = (t) => { res.error = res.error || t; };
  informe.despachos.grupos.forEach((g, i) => {
    const dest = destinoElegido(informe, pan.despachos[i]);
    let algo = false;
    PRODS.forEach(([p, nombre]) => {
      const texto = pan.despachos[i][p];
      if (!texto.trim()) return;
      const v = leerSuma(texto);
      if (!v || v.some((x) => !(x > 0))) { error("Revise los galones de " + g.nombre + "."); return; }
      if (!dest) { error("Elija el cliente de " + g.nombre + "."); return; }
      if (!dest.filas[p]) { error(dest.nombre + " no tiene fila de " + nombre + " en la hoja."); return; }
      algo = true;
      if (casillaDudosa(informe, pan, i, p) && texto === escrito(g, p)) res.dudas++;
      const k = dest.clave + "|" + p;
      porCelda[k] = porCelda[k] || { dest, p, viajes: [] };
      porCelda[k].viajes.push(...v);
    });
    if (algo && dest && !g.seguro && !g.visto) res.dudas++;
  });
  if (!res.dudas) PRODS.forEach(([p]) => { if (!cuadra(informe, pan, p)) res.dudas++; });
  const igual = (a, b) => a.slice().sort().join() === b.slice().sort().join();
  Object.values(porCelda).forEach(({ dest, p, viajes }) => {
    const prev = guardados(dest, p);
    if (igual(prev, viajes)) return;
    if (prev.length) res.reemplaza++;
    res[dest.tipo].push({ fila: dest.filas[p], producto: p, viajes, cliente: dest.nombre + "|" + dest.com });
  });
  return res;
}

/* ---- veredicto ---- */

export const plural = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);

/** Si lo que hay en pantalla cuadra con el escaneado o qué falta revisar. */
export function veredicto(informe, pan) {
  const mal = [], bien = [];
  let tocadas = 0;
  if (informe.valores.length) {
    let dudas = 0, sinLeer = 0;
    pan.casillas.forEach((c) => {
      const it = informe.items[c.i], vacia = c.texto.trim() === "";
      if (it.obligatorio) return;
      if (it.recepcion) { if (!vacia) tocadas++; return; }
      if (vacia) sinLeer++;
      else if (it.falta || Number(c.texto) !== it.valor) tocadas++;
      else if (!it.ok) dudas++;
    });
    if (sinLeer) mal.push(plural(sinLeer, "casilla vacía", "casillas vacías"));
    if (dudas) mal.push(plural(dudas, "valor sin comprobar", "valores sin comprobar"));
    bien.push(plural(informe.valores.length, "valor leído", "valores leídos"));
  }
  let avisos = informe.avisos.length;
  if (informe.despachos) {
    const d = informe.despachos;
    let clientes = 0, viajes = 0;
    d.grupos.forEach((g, i) => {
      if (!pan.despachos[i].cliente || !(g.seguro || g.visto)) clientes++;
      PRODS.forEach(([p]) => {
        viajes += g.viajes[p].length;
        if (pan.despachos[i][p].trim() !== escrito(g, p)) tocadas++;
      });
    });
    if (clientes) mal.push(plural(clientes, "cliente por confirmar", "clientes por confirmar"));
    PRODS.forEach(([p, nombre]) => {
      if (!cuadra(informe, pan, p)) mal.push("los galones de " + nombre + " no suman el total del documento");
    });
    bien.push(plural(viajes, "viaje", "viajes") + " de " + plural(d.grupos.length, "cliente", "clientes"));
    avisos += repasar(informe, pan).avisosListos.filter((listo) => !listo).length;
  }
  if (avisos) mal.push(plural(avisos, "aviso", "avisos") + " más abajo");
  return { mal, bien, tocadas, vacias: obligatoriasVacias(informe, pan) };
}
