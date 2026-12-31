// Registro del día, cliente nuevo y cierre de mes.
import { DOCS, TRANSF } from "../modelo/catalogos.js";
import { leerMes, mesEnCache } from "../modelo/datos.js";
import { state } from "../modelo/estado.js";
import { distintos } from "../modelo/numeros.js";
import { $, aviso, confirmar } from "../vista/comun.js";
import * as vista from "../vista/nuevo.js";
import { pintarRegistro } from "../vista/registro.js";
import { irA, registrarPantalla, render } from "./navegacion.js";
import { claveRegistro, enviar } from "./sesion.js";

/* ---------------- registro del día ---------------- */

const mostrarRegistro = () => pintarRegistro(DOCS[state.doc], state.activo && state.activo.mesAnterior);

/** El lector avisa qué documento es, por si se subió en la otra sección. */
export function cambiarDocumento(doc) {
  if (state.doc === doc) return;
  state.doc = doc;
  mostrarRegistro();
  aviso("Este documento es " + DOCS[doc].titulo + ": se cambió a esa sección.");
}

/** Si la fecha es del mes anterior y todavía se puede completar, trae sus datos. */
export async function prepararFecha(f) {
  const ant = state.activo && state.activo.mesAnterior;
  if (!ant || ant.clave !== f.slice(0, 7)) return;
  if (state.anterior && state.anterior.clave === ant.clave) return;
  const cache = mesEnCache(ant.clave);
  if (cache) state.anterior = cache;
  if (!navigator.onLine) return;
  try {
    state.anterior = await leerMes(ant.clave);
  } catch (err) {
    aviso("No se pudo abrir " + ant.titulo + ": " + err.message, true);
  }
}

export async function guardarSeccion({ fecha, seccion, valores }) {
  if (state.ocupado) return false;
  const clave = claveRegistro();
  return clave ? enviar({ accion: "guardarSeccion", clave, fecha, seccion, valores }, null, "Guardado en el Google Sheet.") : false;
}

export async function guardarDespachos(fecha, tipo, cambios) {
  if (state.ocupado) return false;
  const clave = claveRegistro();
  return clave ? enviar({ accion: "guardarDespachos", clave, fecha, tipo, cambios }, null, "Despachos guardados.") : false;
}

async function cerrarMes() {
  const a = state.activo;
  if (!confirmar("¿Cerrar " + a.titulo + "?\n\nSe guardará una copia en el Histórico y el archivo quedará limpio para el mes siguiente. Esto no se puede deshacer desde la app.")) return;
  const clave = claveRegistro();
  if (!clave) return;
  const ok = await enviar({ accion: "cerrarMes", clave, mes: a.clave }, $("closeMonthButton"), a.titulo + " cerrado. Ya puede registrar el mes nuevo.");
  if (ok) render();
}

/* ---------------- gasolinera o industria nueva ---------------- */

function mostrarNuevo() {
  const tipo = vista.tipoElegido(), gas = tipo === "gasolineras", lista = state.activo[tipo];
  vista.pintarNuevo(tipo, lista, distintos(lista.filter((e) => !gas || !/TRANSF/i.test(e.grupo)).map((e) => e.comercializadora)));
  if (!gas) mostrarSegmentos();
}

// Solo los segmentos que esa comercializadora ya tiene en la hoja.
function mostrarSegmentos() {
  const com = vista.comercializadoraElegida();
  vista.pintarSegmentos(distintos(state.activo.industriales.filter((e) => e.comercializadora === com).map((e) => e.segmento)));
}

async function guardarNuevo() {
  if (state.ocupado || !state.activo) return;
  const cliente = vista.leerCliente();
  if (cliente.ruc && !/^\d{13}$/.test(cliente.ruc)) { aviso("El RUC debe tener 13 números.", true); vista.enfocarRuc(); return; }
  if (cliente.comercializadora === TRANSF) { cliente.comercializadora = "EP PETROECUADOR"; cliente.transferencia = true; }
  const clave = claveRegistro();
  if (!clave) return;
  if (!confirmar(`Se agregará ${cliente.nombre} en ${cliente.transferencia ? "Transferencias" : cliente.comercializadora} al Google Sheet. ¿Continuar?`)) return;
  const ok = await enviar({ accion: "agregarCliente", clave, cliente }, $("nuevoGuardar"), cliente.nombre + " se agregó al Google Sheet.");
  if (ok) { vista.limpiarNuevo(); irA("home"); }
}

export function iniciarRegistro() {
  registrarPantalla("registro", { dibujar: mostrarRegistro });
  // No se vuelve a dibujar si ya está abierto, para no borrar lo escrito.
  registrarPantalla("nuevo", { dibujar: () => { if (state.activo && !vista.estaAbierto()) mostrarNuevo(); } });
  $("nuevoTipo").addEventListener("change", () => { if (state.activo) mostrarNuevo(); });
  $("nuevoCampos").addEventListener("change", (e) => { if (e.target.name === "comercializadora" && vista.tipoElegido() === "industriales") mostrarSegmentos(); });
  $("nuevoForm").addEventListener("submit", (e) => { e.preventDefault(); guardarNuevo(); });
  $("closeMonthButton").addEventListener("click", cerrarMes);
}
