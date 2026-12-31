// Carga de los datos, cambio de mes y envío al Google Sheet.
import { store } from "../modelo/almacen.js";
import { apiConfigurada, apiPost } from "../modelo/api.js";
import { activoEnCache, consultarMes, leerMes, mesEnCache, usarActivo, usarGuardado } from "../modelo/datos.js";
import { state } from "../modelo/estado.js";
import { $, aviso } from "../vista/comun.js";
import { enfocarClave, leerClave, pintarFaltaConfigurar, ponerClave } from "../vista/marco.js";
import { pintarEstado, pintarMeses, render } from "./navegacion.js";

function mostrarActivo(datos) {
  usarActivo(datos);
  pintarMeses();
}

/** Primera carga: lo guardado en el dispositivo y luego lo del Google Sheet. */
export async function cargar() {
  const k = store.get("clave");
  if (k) ponerClave(k);
  pintarEstado();
  if (!apiConfigurada()) { pintarFaltaConfigurar(); return; }
  const cache = activoEnCache();
  if (cache) { mostrarActivo(cache); render(); }
  if (navigator.onLine) {
    try {
      mostrarActivo(await leerMes());
      render();
    } catch (err) {
      aviso("No se pudieron cargar los datos: " + err.message, true);
    }
  }
  pintarEstado();
}

export async function sincronizar() {
  if (!apiConfigurada()) return;
  if (!navigator.onLine) { aviso("No hay conexión: se muestran los datos guardados en este dispositivo.", true); return; }
  const boton = $("refreshButton");
  boton.disabled = true;
  try {
    if (state.mesSel && state.activo && state.mesSel !== state.activo.clave) {
      const d = await leerMes(state.mesSel);
      state.datos = d;
      if (d.meses) state.activo.meses = d.meses;
    } else {
      mostrarActivo(await leerMes());
    }
    render();
    aviso("Datos actualizados.");
  } catch (err) {
    aviso("No se pudo sincronizar: " + err.message, true);
  } finally {
    boton.disabled = false;
    pintarEstado();
  }
}

export async function cambiarMes(clave) {
  if (!state.activo) return;
  const guardado = clave === state.activo.clave ? state.activo : mesEnCache(clave);
  if (guardado) {
    consultarMes(clave, guardado);
    render();
    return;
  }
  const sel = $("monthSelect");
  if (!navigator.onLine) {
    aviso("Ese mes no está guardado en este dispositivo y no hay conexión.", true);
    sel.value = state.mesSel;
    return;
  }
  sel.disabled = true;
  try {
    consultarMes(clave, await leerMes(clave));
    render();
  } catch (err) {
    aviso("No se pudo abrir el mes: " + err.message, true);
    sel.value = state.mesSel;
  } finally {
    sel.disabled = false;
  }
}

/** La clave escrita en la pantalla abierta, o "" si falta. La recuerda si así se pidió. */
export function claveRegistro() {
  const { clave, recordar } = leerClave(state.vista);
  if (!clave) { aviso("Escriba la clave de registro.", true); enfocarClave(state.vista); return ""; }
  if (recordar) store.set("clave", clave); else store.del("clave");
  return clave;
}

export const avisarErrorApi = (err) =>
  aviso(/^Acción no reconocida/.test(err.message) ? "Falta actualizar el código de Apps Script en el Google Sheet." : err.message, true);

/** Guarda en el Google Sheet y muestra los datos que devuelve. */
export async function enviar(cuerpo, boton, ok) {
  if (!navigator.onLine) { aviso("Sin conexión: no se puede guardar ahora.", true); return false; }
  state.ocupado = true;
  const texto = boton ? boton.textContent : "";
  if (boton) { boton.disabled = true; boton.textContent = "Guardando…"; }
  try {
    const d = await apiPost(cuerpo);
    usarGuardado(d);
    if (d.estado === "activo" || (state.activo && d.meses)) pintarMeses();
    aviso(ok);
    render();
    return true;
  } catch (err) {
    avisarErrorApi(err);
    return false;
  } finally {
    state.ocupado = false;
    if (boton) { boton.disabled = false; boton.textContent = texto; }
  }
}
