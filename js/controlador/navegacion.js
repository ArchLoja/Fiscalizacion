// Cambio de pantalla. Cada controlador registra aquí cómo se dibuja la suya.
import { apiConfigurada } from "../modelo/api.js";
import { DOCS } from "../modelo/catalogos.js";
import { state } from "../modelo/estado.js";
import { diasDelMes } from "../modelo/fechas.js";
import { rango } from "../modelo/rango.js";
import * as marco from "../vista/marco.js";

const pantallas = {}; // vista: { id, dibujar, alEntrar }

export function registrarPantalla(vista, pantalla) { pantallas[vista] = pantalla; }

export const pintarEstado = () => marco.pintarEstado(state.datos, apiConfigurada());
export const pintarMeses = () => marco.pintarMeses((state.activo && state.activo.meses) || [], state.mesSel);

export function render() {
  pintarEstado();
  if (!state.datos) return;
  const caja = marco.cajaRango();
  if (caja) marco.pintarRango(caja, rango(), diasDelMes(state.datos));
  const p = pantallas[state.vista];
  if (p) p.dibujar();
}

export function irA(vista) {
  if (DOCS[vista]) { state.doc = vista; vista = "registro"; }
  state.vista = vista;
  const p = pantallas[vista] || {};
  marco.mostrarVista(p.id || vista + "View");
  if (p.alEntrar) p.alEntrar();
  render();
  marco.subir();
}
