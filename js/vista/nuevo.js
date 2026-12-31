// Formulario de gasolinera o industria nueva.
import { NUEVO, TRANSF } from "../modelo/catalogos.js";
import { distintos } from "../modelo/numeros.js";
import { $, esc } from "./comun.js";

export const tipoElegido = () => $("nuevoTipo").value;
export const estaAbierto = () => $("nuevoCampos").childElementCount > 0;
export const limpiarNuevo = () => { $("nuevoCampos").innerHTML = ""; };
export const comercializadoraElegida = () => $("nuevoForm").elements.comercializadora.value;
export const enfocarRuc = () => $("nuevoForm").elements.ruc.focus();

export function leerCliente() {
  const cliente = { tipo: tipoElegido() };
  new FormData($("nuevoForm")).forEach((v, k) => { cliente[k] = String(v).trim().replace(/\s+/g, " ").toUpperCase(); });
  return cliente;
}

/** lista: clientes de ese tipo que ya están en la hoja, para sugerir los lugares. */
export function pintarNuevo(tipo, lista, comercializadoras) {
  const gas = tipo === "gasolineras";
  const opcion = (v, t) => `<option value="${esc(v)}">${esc(t || v)}</option>`;
  const campo = ([id, etiqueta, oblig, ayuda]) => {
    const lugares = ["provincia", "canton", "parroquia"].includes(id);
    return `<label class="field"><span>${etiqueta}${oblig ? " *" : ""}</span>
        <input name="${id}" type="text" maxlength="150" ${oblig ? "required" : ""} ${id === "ruc" ? 'inputmode="numeric"' : ""} ${lugares ? `list="nue-${id}"` : ""}>
        ${lugares ? `<datalist id="nue-${id}">${distintos(lista.map((e) => e[id])).map((v) => opcion(v)).join("")}</datalist>` : ""}
        ${ayuda ? `<small>${ayuda}</small>` : ""}</label>`;
  };
  $("nuevoCampos").innerHTML = `
      <label class="field"><span>COMERCIALIZADORA *</span><select name="comercializadora" required>${opcion("", "— Elija —")}${comercializadoras.map((v) => opcion(v)).join("")}${gas ? opcion(TRANSF, "Transferencias EP Petroecuador") : ""}</select></label>
      ${gas ? "" : `<label class="field"><span>SEGMENTO *</span><select name="segmento" required></select></label>`}
      ${NUEVO[tipo].map(campo).join("")}`;
}

export function pintarSegmentos(segs) {
  $("nuevoForm").elements.segmento.innerHTML = (segs.length === 1 ? "" : '<option value="">— Elija —</option>') + segs.map((s) => `<option>${esc(s)}</option>`).join("");
}
