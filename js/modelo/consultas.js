// Cálculos de las consultas. Reciben los datos del mes y los días elegidos; no tocan la pantalla.
import { destinos } from "./destinos.js";
import { NOM } from "./nombres.js";
import { norm, suma, tieneValor } from "./numeros.js";

/** Los destinos con solo los despachos de esos días. */
function destinosEn(tipo, datos, dias) {
  return destinos(tipo, datos).map((x) => Object.assign({}, x, { dias: Object.fromEntries(Object.entries(x.dias).filter(([f]) => dias.includes(f))) }));
}

const conDespachos = (x) => Object.keys(x.dias).length > 0;

/* ---- resumen por fechas ---- */

/** Un día cuenta si tiene algo ingresado a mano: las fórmulas dan 0 o "SI" aunque esté vacío. */
export function diasConDatos(datos, dias) {
  const secciones = NOM.secciones(datos);
  return dias.filter((x) => secciones.some((sec) => sec.campos.some((c) => {
    const v = datos.registros[sec.id] && datos.registros[sec.id][x] && datos.registros[sec.id][x][c.id];
    return tieneValor(v) && v !== 0;
  })));
}

/** Lo despachado a cada destino en esos días y el total por producto. */
export function despachosEn(tipo, datos, dias) {
  const total = { ECOPAIS: 0, DIESEL: 0 };
  const filas = destinosEn(tipo, datos, dias).filter(conDespachos).map((x) => {
    const de = (p) => Object.values(x.dias).flatMap((v) => v[p] || []);
    const fila = { nombre: x.nombre, sub: x.sub, ECOPAIS: de("ECOPAIS"), DIESEL: de("DIESEL") };
    total.ECOPAIS += suma(fila.ECOPAIS);
    total.DIESEL += suma(fila.DIESEL);
    return fila;
  });
  return { filas, total };
}

/* ---- gasolineras e industriales ---- */

/** Destinos que tienen todas las palabras buscadas; sin texto, todos los que tienen despachos. */
export function buscarDestinos(tipo, datos, dias, texto) {
  const lista = destinosEn(tipo, datos, dias);
  if (texto === null) return lista.filter(conDespachos);
  const palabras = norm(texto).split(/\s+/);
  return lista.filter((d) => palabras.every((p) => d.buscar.includes(p)));
}

/** Despachos de un destino, día por día, con su total. */
export function despachosPorDia(destino) {
  const total = { ECOPAIS: 0, DIESEL: 0 };
  const filas = Object.keys(destino.dias).sort().map((fecha) => {
    const ECOPAIS = destino.dias[fecha].ECOPAIS || [], DIESEL = destino.dias[fecha].DIESEL || [];
    total.ECOPAIS += suma(ECOPAIS);
    total.DIESEL += suma(DIESEL);
    return { fecha, ECOPAIS, DIESEL };
  });
  return { filas, total };
}

/* ---- diferencia de actas ---- */

export function resumenActas(datos, dias) {
  const reg = datos.registros.actas || {};
  const vol = ["C", "E", "C@1", "E@1"];
  const columnas = NOM.tarjetas(datos.esquema.find((s) => s.id === "actas")).flatMap((t) => t.grupos.flatMap((g) => g.columnas.map((c) => c.id)));
  // Los días sin volúmenes salen como "SI" en la hoja, pero no hay nada que comparar.
  const conDatos = dias.filter((f) => reg[f] && vol.some((c) => tieneValor(reg[f][c]) && reg[f][c] !== 0));
  return { registros: reg, columnas, dias: conDatos, malos: conDatos.filter((f) => reg[f].F !== "SI" || reg[f]["F@1"] !== "SI") };
}

/* ---- resumen del mes ---- */

const COLUMNAS_MES = [["existencias", "B"], ["existencias", "D"], ["existencias", "F"], ["existencias", "P"], ["existencias", "U"],
  ["ingresos", "O"], ["ingresos", "V"], ["actas", "F"], ["actas", "F@1"]];

export function valoresDiarios(datos, dias) {
  const r = datos.registros;
  const tieneDatos = (f) => r.existencias[f] && ["B", "D", "F"].some((c) => r.existencias[f][c] !== "");
  return {
    titulos: COLUMNAS_MES.map(([s, c]) => NOM.completo(s, c)),
    filas: dias.filter(tieneDatos).map((fecha) => ({ fecha, valores: COLUMNAS_MES.map(([s, c]) => (r[s] && r[s][fecha] ? r[s][fecha][c] : "")) }))
  };
}

/* ---- extraer informes ---- */

/** ¿Hay algo registrado en esa hoja ese día? */
export function hayDatosEn(datos, id, f) {
  if (datos[id]) return datos[id].some((e) => { const v = e.dias[f]; return v && (Array.isArray(v) ? v.length : suma(v.ECOPAIS) + suma(v.DIESEL)); });
  const reg = (datos.registros[id] && datos.registros[id][f]) || {}, sec = datos.esquema.find((s) => s.id === id);
  return sec.campos.some((c) => tieneValor(reg[c.id]));
}
