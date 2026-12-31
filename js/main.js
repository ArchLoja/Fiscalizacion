// Punto de entrada: conecta los controladores y carga los datos.
import { iniciarConsultas } from "./controlador/consultas.js";
import { iniciarEscaner } from "./controlador/escaner.js";
import { iniciarExtraer } from "./controlador/extraer.js";
import { irA, pintarEstado } from "./controlador/navegacion.js";
import { iniciarRegistro } from "./controlador/registro.js";
import { iniciarRevision } from "./controlador/revision.js";
import { cambiarMes, cargar, sincronizar } from "./controlador/sesion.js";
import { iniciarVisor, pendiente, quitar } from "./controlador/visor.js";
import { $, confirmar } from "./vista/comun.js";
import { limpiarNuevo } from "./vista/nuevo.js";

function iniciarMenu() {
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => irA(b.dataset.view)));
  document.querySelectorAll(".back-home").forEach((b) => b.addEventListener("click", () => {
    if (pendiente() && !confirmar("El documento todavía no se ha guardado. ¿Salir y descartarlo?")) return;
    limpiarNuevo();
    quitar();
    irA("home");
  }));
  $("refreshButton").addEventListener("click", sincronizar);
  $("monthSelect").addEventListener("change", (e) => cambiarMes(e.target.value));
  window.addEventListener("online", () => { pintarEstado(); sincronizar(); });
  window.addEventListener("offline", pintarEstado);
  window.addEventListener("beforeunload", (e) => { if (pendiente()) { e.preventDefault(); e.returnValue = ""; } });
}

iniciarMenu();
iniciarRegistro();
iniciarExtraer();
iniciarConsultas();
iniciarVisor();
iniciarRevision();
iniciarEscaner();
cargar();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
  });
}
