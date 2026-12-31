// Comunicación con el Google Sheet (Apps Script).
import { CONFIG } from "../config.js";
import { NOM } from "./nombres.js";

const API = String(CONFIG.fiscalizacionApi || "");

export function apiConfigurada() {
  return /^https:\/\/script\.google\.com\/.+\/exec$/.test(API);
}

export async function apiGet(params) {
  const url = new URL(API);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));
  url.searchParams.set("t", Date.now());
  const r = await fetch(url.toString(), { cache: "no-store" });
  if (!r.ok) throw new Error("El servidor respondió HTTP " + r.status);
  const d = await r.json();
  if (!d || !d.ok) throw new Error((d && d.error) || "Respuesta no válida.");
  return NOM.aplicar(d);
}

export async function apiPost(cuerpo) {
  const r = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(cuerpo)
  });
  if (!r.ok) throw new Error("El servidor respondió HTTP " + r.status);
  const d = await r.json();
  if (!d || !d.ok) throw new Error((d && d.error) || "Respuesta no válida.");
  return NOM.aplicar(d);
}
