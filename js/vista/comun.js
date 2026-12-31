// Piezas que usan todas las pantallas.
import { suma } from "../modelo/numeros.js";

export const $ = (id) => document.getElementById(id);
export const nf = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 });
const nfPct = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 4 });
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function fmt(v, formato) {
  if (v === "" || v == null) return "—";
  if (Array.isArray(v)) return v.length ? nf.format(suma(v)) : "—";
  if (typeof v === "number") return formato === "porcentaje" ? nfPct.format(v * 100) + " %" : nf.format(v);
  return String(v);
}

let msgTimer = null;
export function aviso(texto, error) {
  const el = $("message");
  el.textContent = texto;
  el.classList.toggle("error", !!error);
  el.classList.remove("hidden");
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => el.classList.add("hidden"), error ? 9000 : 3500);
}

export const confirmar = (texto) => window.confirm(texto);

export const AVISO_RANGO = '<div class="notice">La fecha «Desde» debe ser anterior o igual a «Hasta».</div>';

export function kv(etiqueta, v, formato) {
  let clase = "";
  if (v === "NO") clase = "bad";
  else if (v === "SI") clase = "good";
  else if (typeof v === "string" && v.startsWith("#")) clase = "bad";
  return `<div class="kv"><span class="kv-label">${esc(etiqueta)}</span><span class="kv-value ${clase}">${esc(fmt(v, formato))}</span></div>`;
}

export function celda(v, formato) {
  const malo = v === "NO" || (typeof v === "string" && v.startsWith("#"));
  return `<td class="${malo ? "bad" : ""}">${esc(fmt(v, formato))}</td>`;
}

export function celdaViajes(v) {
  if (!v || !v.length) return "—";
  return nf.format(suma(v)) + (v.length > 1 ? `<br><small>${v.map((x) => nf.format(x)).join(" + ")}</small>` : "");
}
