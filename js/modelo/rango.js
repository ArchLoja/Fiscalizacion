// Bloque de fechas (desde - hasta) de cada consulta.
import { state } from "./estado.js";
import { ayerYmd, diasDelMes, fechaLarga, limitarFecha } from "./fechas.js";

/** Fechas elegidas en la consulta abierta; por defecto ayer (resumen por fechas) o todo el mes. */
export function rango() {
  const d = state.datos, dias = diasDelMes(d);
  const r = state.rangos[state.vista];
  if (r && dias.includes(r.desde) && dias.includes(r.hasta)) return r;
  if (state.vista !== "dia") return rangoTodoElMes();
  const ayer = limitarFecha(ayerYmd(), d);
  return (state.rangos[state.vista] = { desde: ayer, hasta: ayer });
}

export function rangoTodoElMes() {
  const dias = diasDelMes(state.datos);
  return (state.rangos[state.vista] = { desde: dias[0], hasta: dias[dias.length - 1] });
}

export function moverRango(extremo, valor) {
  const r = Object.assign({}, rango());
  // Con un solo día elegido, mover «Desde» mueve también «Hasta».
  if (extremo === "desde" && r.desde === r.hasta) r.hasta = valor;
  r[extremo] = valor;
  state.rangos[state.vista] = r;
}

export const rangoInvalido = () => rango().desde > rango().hasta;

export function diasRango() {
  const r = rango();
  return diasDelMes(state.datos).filter((f) => f >= r.desde && f <= r.hasta);
}

export function textoRango() {
  const r = rango();
  return r.desde === r.hasta ? fechaLarga(r.desde)
    : "del " + Number(r.desde.slice(8)) + " al " + Number(r.hasta.slice(8)) + " de " + state.datos.titulo;
}
