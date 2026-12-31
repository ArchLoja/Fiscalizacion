// Consultas: resumen por fechas, gasolineras, industriales, actas y mes.
import { buscarDestinos, despachosEn, diasConDatos, resumenActas, valoresDiarios } from "../modelo/consultas.js";
import { state } from "../modelo/estado.js";
import { diasDelMes } from "../modelo/fechas.js";
import { NOM } from "../modelo/nombres.js";
import { norm } from "../modelo/numeros.js";
import { diasRango, moverRango, rangoInvalido, rangoTodoElMes, textoRango } from "../modelo/rango.js";
import { $, aviso } from "../vista/comun.js";
import * as vista from "../vista/consultas.js";
import { crearRangos } from "../vista/marco.js";
import { registrarPantalla, render } from "./navegacion.js";

function mostrarDia() {
  if (rangoInvalido()) { vista.pintarDiaInvalido(); return; }
  const d = state.datos, dias = diasRango();
  const despachos = (tipo, titulo) => Object.assign({ titulo }, despachosEn(tipo, d, dias));
  vista.pintarDia({
    texto: textoRango(), dias, conDatos: diasConDatos(d, dias), secciones: NOM.secciones(d), registros: d.registros,
    despachos: [despachos("gasolineras", "(6) Dato diario"), despachos("industriales", "(7) Industrial")]
  });
}

function mostrarBuscar() {
  vista.pintarCabeceraBuscar(state.buscarTipo, state.datos.titulo);
  if (vista.textoBuscado().trim() || state.listarTodos) buscar(state.listarTodos);
}

function buscar(todos) {
  state.listarTodos = !!todos;
  if (rangoInvalido()) { vista.pintarBuscarInvalido(); return; }
  const texto = vista.textoBuscado();
  if (!todos && !norm(texto)) { vista.pedirTexto(); return; }
  vista.pintarResultados(buscarDestinos(state.buscarTipo, state.datos, diasRango(), todos ? null : texto), textoRango());
}

function mostrarActas() {
  vista.pintarActas(state.datos.titulo, rangoInvalido() ? null : resumenActas(state.datos, diasRango()), textoRango());
}

function mostrarMes() {
  vista.pintarMes(state.datos, rangoInvalido() ? null : valoresDiarios(state.datos, diasRango()), textoRango());
}

function cambiarRango(extremo, valor) {
  if (!valor || !state.datos) return;
  if (!diasDelMes(state.datos).includes(valor)) {
    aviso("Elija fechas de " + state.datos.titulo + ". Para otro mes, cámbielo arriba en «Mes».", true);
    return;
  }
  moverRango(extremo, valor);
  render();
}

export function iniciarConsultas() {
  registrarPantalla("dia", { dibujar: mostrarDia });
  registrarPantalla("actas", { dibujar: mostrarActas });
  registrarPantalla("mes", { dibujar: mostrarMes });
  ["gasolineras", "industriales"].forEach((tipo) => registrarPantalla(tipo, {
    id: "buscarView", dibujar: mostrarBuscar, alEntrar: () => { state.buscarTipo = tipo; vista.limpiarBusqueda(); }
  }));
  crearRangos({ alCambiar: cambiarRango, alPedirTodo: () => { if (state.datos) { rangoTodoElMes(); render(); } } });
  $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); buscar(false); });
  $("clearButton").addEventListener("click", () => { state.listarTodos = false; vista.limpiarBusqueda(); });
  $("listAllButton").addEventListener("click", () => buscar(true));
}
