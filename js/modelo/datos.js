// Datos de los meses: de dónde salen, dónde se guardan y qué hay registrado.
import { apiGet } from "./api.js";
import { store } from "./almacen.js";
import { destinos } from "./destinos.js";
import { state } from "./estado.js";
import { NOM } from "./nombres.js";

function guardarEnCache(datos) {
  if (datos.estado === "activo") store.set("activo", datos);
  else store.set("mes:" + datos.clave, datos);
}

export const activoEnCache = () => NOM.aplicar(store.get("activo"));
export const mesEnCache = (clave) => NOM.aplicar(store.get("mes:" + clave));

/** Lee un mes del Google Sheet (sin clave, el mes en curso) y lo guarda en el dispositivo. */
export async function leerMes(clave) {
  const d = await apiGet(clave ? { accion: "datos", mes: clave } : { accion: "datos" });
  guardarEnCache(d);
  return d;
}

export function usarActivo(datos) {
  state.activo = datos;
  if (!state.mesSel || state.mesSel === datos.clave || (state.datos && state.datos.estado === "activo")) {
    state.mesSel = datos.clave;
    state.datos = datos;
  }
}

export function consultarMes(clave, datos) {
  state.mesSel = clave;
  state.datos = datos;
}

/** Datos que devuelve el Google Sheet después de guardar. */
export function usarGuardado(d) {
  guardarEnCache(d);
  if (d.estado === "activo") { usarActivo(d); return; }
  state.anterior = d;
  if (state.datos && state.datos.clave === d.clave) state.datos = d;
  if (state.activo && d.meses) state.activo.meses = d.meses;
}

/* ---- lo que necesita la revisión del documento escaneado ---- */

const datosDe = (f) => [state.activo, state.anterior].find((d) => d && d.clave === f.slice(0, 7)) || null;

export const fondos = () => (state.activo && state.activo.fondos) || {};

export const seccionesActivas = () => (state.activo ? NOM.secciones(state.activo).map((s) => ({ id: s.id, titulo: s.titulo, tarjetas: NOM.tarjetas(s) })) : []);

/** Lo registrado ese día en una sección, o null si el día no está abierto para registrar. */
export function registro(f, seccion) {
  const d = datosDe(f), ant = state.activo && state.activo.mesAnterior;
  // Del mes anterior solo mientras siga abierto para completarse.
  if (!d || (d !== state.activo && !(ant && ant.clave === d.clave))) return null;
  return (d.registros[seccion] && d.registros[seccion][f]) || null;
}

/** Gasolineras y clientes industriales, con lo ya guardado ese día. */
export function destinosDelDia(f) {
  const d = datosDe(f) || state.activo;
  return ["gasolineras", "industriales"].flatMap((tipo) => destinos(tipo, d).map((x) => ({
    clave: tipo + ":" + x.etiqueta, tipo, nombre: x.nombre, com: x.com, segmento: x.segmento || "", transferencia: x.transferencia,
    etiqueta: x.etiqueta, filas: x.filas, dia: x.dias[f] || {}
  })));
}

// Clientes que el usuario ya reconoció en documentos anteriores.
export const aprendidos = () => store.get("clientes") || {};
export const aprender = (id, clave) => store.set("clientes", Object.assign(aprendidos(), { [id]: clave }));
