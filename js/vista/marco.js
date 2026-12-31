// Lo que rodea a las pantallas: encabezado, selector de mes, cambio de pantalla y bloque de fechas.
import { $, esc } from "./comun.js";

export function pintarEstado(d, configurada) {
  const st = $("connectionStatus");
  st.textContent = navigator.onLine ? "● En línea" : "● Sin conexión (datos guardados)";
  st.classList.toggle("offline", !navigator.onLine);
  if (!configurada) {
    $("dataInfo").textContent = "Falta configurar la URL de Apps Script en config.js.";
    return;
  }
  if (!d) { $("dataInfo").textContent = "Cargando datos…"; return; }
  const hora = d.generado ? d.generado.replace("T", " ").slice(0, 16) : "";
  $("dataInfo").textContent = d.titulo + (d.estado === "activo" ? " · mes en curso" : " · mes cerrado (solo consulta)") +
    (hora ? " · datos del " + hora : "");
}

export function pintarFaltaConfigurar() {
  $("homeView").insertAdjacentHTML("afterbegin", '<div class="notice">Falta pegar la URL /exec de Apps Script en <strong>config.js</strong>.</div>');
}

export function pintarMeses(meses, elegido) {
  const sel = $("monthSelect");
  sel.innerHTML = meses.map((m) =>
    `<option value="${esc(m.clave)}">${esc(m.titulo)}${m.estado === "activo" ? " (en curso)" : ""}</option>`).join("");
  if (elegido) sel.value = elegido;
}

export function mostrarVista(id) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  $(id).classList.remove("hidden");
}

export const subir = () => window.scrollTo({ top: 0, behavior: "smooth" });

/** Dibuja los bloques de fechas vacíos; se llenan al abrir cada consulta. */
export function crearRangos({ alCambiar, alPedirTodo }) {
  document.querySelectorAll("[data-rango]").forEach((caja) => {
    caja.innerHTML = `<label class="field"><span>Desde</span><input type="date" data-extremo="desde"></label>
        <label class="field"><span>Hasta</span><input type="date" data-extremo="hasta"></label>
        <button class="button button-light" type="button">Todo el mes</button>`;
    caja.addEventListener("change", (e) => alCambiar(e.target.dataset.extremo, e.target.value));
    caja.querySelector("button").addEventListener("click", alPedirTodo);
  });
}

export const cajaRango = () => document.querySelector(".view:not(.hidden) [data-rango]");

export function pintarRango(caja, r, dias) {
  caja.querySelectorAll("input").forEach((inp) => {
    inp.min = dias[0];
    inp.max = dias[dias.length - 1];
    const v = r[inp.dataset.extremo];
    if (inp.value !== v) inp.value = v;
  });
}

/* ---- clave de registro: hay una casilla en cada pantalla que guarda ---- */

const CAJAS = { nuevo: "nue", extraer: "ext" };
const caja = (vista) => CAJAS[vista] || "reg";

export const leerClave = (vista) => ({ clave: $(caja(vista) + "Key").value.trim(), recordar: $(caja(vista) + "Remember").checked });
export const enfocarClave = (vista) => $(caja(vista) + "Key").focus();
export function ponerClave(clave) {
  ["reg", "nue", "ext"].forEach((c) => { $(c + "Key").value = clave; $(c + "Remember").checked = true; });
}
