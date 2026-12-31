// Pantalla EXTRAER INFORMES.
import { INFORMES } from "../modelo/catalogos.js";
import { $ } from "./comun.js";

export const fechaElegida = () => $("extFecha").value;
export const hojasElegidas = () => Array.from($("extHojas").querySelectorAll("input:checked"), (i) => i.value);
export const estadoExtraer = (texto) => { $("extEstado").textContent = texto; };
export const bloquearExtraer = (si) => { $("extBoton").disabled = si; };

export function pintarFecha(fecha, dias) {
  const inp = $("extFecha");
  inp.min = dias[0];
  inp.max = dias[dias.length - 1];
  if (inp.value !== fecha) inp.value = fecha;
}

/** hayDatos(id): si esa hoja tiene algo registrado ese día. */
export function pintarHojas(fecha, hayDatos) {
  const [y, m, n] = fecha.split("-").map(Number), sig = new Date(y, m - 1, n + 1);
  const corta = (a, b, c) => [String(c).padStart(2, "0"), String(b).padStart(2, "0"), a].join("-");
  const quitadas = Array.from($("extHojas").querySelectorAll("input:not(:checked)"), (i) => i.value);
  $("extHojas").innerHTML = INFORMES.map(([id, titulo, archivo]) => {
    const fecha = id === "existencias" ? corta(sig.getFullYear(), sig.getMonth() + 1, sig.getDate()) : corta(y, m, n);
    return `<label><input type="checkbox" value="${id}"${quitadas.includes(id) ? "" : " checked"}><span><strong>${titulo}</strong>
      <small>${archivo} ${fecha}.xlsx${id === "existencias" ? " · lleva la fecha del stock inicial, el día siguiente" : ""}${hayDatos(id) ? "" : ' · <span class="bad-text">sin datos registrados ese día</span>'}</small></span></label>`;
  }).join("");
}

export function descargar(nombre, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Barra de una descarga por pasos. Google no informa cuánto lleva cada paso: la barra
 * avanza sola dentro del paso, cada vez más lento, y solo lo completa cuando termina.
 */
export function barra(id, pasos) {
  const caja = $(id), prog = caja.querySelector("progress"), num = caja.querySelector("span");
  let hechos = 0, dentro = 0;
  const pintar = () => { prog.value = Math.floor(100 * (hechos + dentro) / pasos); num.textContent = prog.value + " %"; };
  clearTimeout(caja._ocultar);
  pintar();
  caja.classList.remove("hidden");
  const reloj = setInterval(() => { dentro += (0.9 - dentro) * 0.05; pintar(); }, 300);
  return {
    paso() { hechos = Math.min(pasos, hechos + 1); dentro = 0; pintar(); },
    // Si terminó bien se deja ver el 100 % un momento.
    fin() { clearInterval(reloj); caja._ocultar = setTimeout(() => caja.classList.add("hidden"), hechos >= pasos ? 1200 : 0); }
  };
}
