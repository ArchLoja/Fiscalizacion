// EXTRAER INFORMES: descarga en Excel las hojas del día elegido.
import { apiPost } from "../modelo/api.js";
import { INFORMES } from "../modelo/catalogos.js";
import { hayDatosEn } from "../modelo/consultas.js";
import { state } from "../modelo/estado.js";
import { ayerYmd, diasDelMes, limitarFecha } from "../modelo/fechas.js";
import { $, aviso } from "../vista/comun.js";
import * as vista from "../vista/extraer.js";
import { registrarPantalla } from "./navegacion.js";
import { avisarErrorApi, claveRegistro } from "./sesion.js";

function mostrarExtraer() {
  const d = state.datos, dias = diasDelMes(d), puesta = vista.fechaElegida();
  const fecha = dias.includes(puesta) ? puesta : limitarFecha(ayerYmd(), d);
  vista.pintarFecha(fecha, dias);
  vista.pintarHojas(fecha, (id) => hayDatosEn(d, id, fecha));
}

async function extraer() {
  if (state.ocupado || !state.datos) return;
  const fecha = vista.fechaElegida(), elegidas = vista.hojasElegidas();
  if (!elegidas.length) { aviso("Elija al menos una hoja.", true); return; }
  if (!navigator.onLine) { aviso("Sin conexión: no se puede extraer ahora.", true); return; }
  const clave = claveRegistro();
  if (!clave) return;
  const listas = [], avance = vista.barra("extProgreso", elegidas.length);
  state.ocupado = true;
  vista.bloquearExtraer(true);
  try {
    for (const id of elegidas) {
      vista.estadoExtraer("Preparando " + INFORMES.find((x) => x[0] === id)[1] + "… (" + (listas.length + 1) + " de " + elegidas.length + ")");
      const r = await apiPost({ accion: "extraer", clave, fecha, hoja: id });
      vista.descargar(r.nombre, Uint8Array.from(atob(r.contenido), (c) => c.charCodeAt(0)));
      listas.push(r.nombre);
      avance.paso();
    }
    vista.estadoExtraer("Descargado: " + listas.join(", ") + ".");
  } catch (err) {
    vista.estadoExtraer(listas.length ? "Se descargó solo: " + listas.join(", ") + "." : "No se descargó nada.");
    avisarErrorApi(err);
  } finally {
    avance.fin();
    state.ocupado = false;
    vista.bloquearExtraer(false);
  }
}

export function iniciarExtraer() {
  registrarPantalla("extraer", { dibujar: mostrarExtraer });
  $("extFecha").addEventListener("change", () => { vista.estadoExtraer(""); if (state.datos) mostrarExtraer(); });
  $("extForm").addEventListener("submit", (e) => { e.preventDefault(); extraer(); });
}
