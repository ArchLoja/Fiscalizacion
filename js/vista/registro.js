import { fechaLarga } from "../modelo/fechas.js";
import { $, esc } from "./comun.js";

/** doc: el documento que se registra. ant: el mes anterior, mientras se pueda completar. */
export function pintarRegistro(doc, ant) {
  $("registroTitle").textContent = doc.titulo;
  $("registroText").textContent = doc.texto;
  const nota = $("registroNota");
  nota.classList.toggle("hidden", !ant);
  if (ant) nota.innerHTML = `Todavía puede completar <strong>${esc(ant.titulo)}</strong> hasta el <strong>${esc(fechaLarga(ant.hasta))}</strong>: suba el documento de ese día.`;
}
