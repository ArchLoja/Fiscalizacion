// Pantallas de consulta. Reciben los cálculos hechos en modelo/consultas.js.
import { despachosPorDia } from "../modelo/consultas.js";
import { fechaLarga } from "../modelo/fechas.js";
import { NOM } from "../modelo/nombres.js";
import { $, AVISO_RANGO, celda, celdaViajes, esc, fmt, kv, nf } from "./comun.js";

const PROD = NOM.productos;

/* ---------------- resumen por fechas ---------------- */

export const pintarDiaInvalido = () => { $("diaContent").innerHTML = AVISO_RANGO; };

/** r: { texto, dias, conDatos, secciones, registros, despachos: [{ titulo, filas, total }] } */
export function pintarDia(r) {
  const f = r.dias[0], varios = r.dias.length > 1;
  const tarjetas = !r.conDatos.length ? "" : r.secciones.map((sec) => {
    const regs = r.registros[sec.id] || {}, val = (x, c) => (regs[x] || {})[c.id];
    const cuerpoGrupo = (g) => varios
      ? `<div class="table-wrap"><table class="tabla-dias"><thead><tr><th>Día</th>${g.columnas.map((c) => `<th>${esc(c.etiqueta)}</th>`).join("")}</tr></thead>
          <tbody>${r.conDatos.map((x) => `<tr><td>${esc(x.slice(8))}</td>${g.columnas.map((c) => celda(val(x, c), c.formato)).join("")}</tr>`).join("")}</tbody></table></div>`
      : g.columnas.map((c) => kv(c.etiqueta, val(f, c), c.formato)).join("");
    return `<h3 class="hoja-titulo">${esc(sec.titulo)}</h3><div class="tarjetas${varios ? " anchas" : ""}">${NOM.tarjetas(sec).map((t) =>
      `<article class="tarjeta"><h4>${esc(t.titulo)}</h4>${t.grupos.map((g) =>
        (g.titulo === t.titulo ? "" : `<h5>${esc(g.titulo)}</h5>`) + cuerpoGrupo(g)).join("")}</article>`).join("")}</div>`;
  }).join("");

  const despacho = ({ titulo, filas, total }) => !filas.length ? "" : `<div class="result-card"><div class="result-head"><div class="result-title">${titulo}</div>
        <div class="result-subtitle">${filas.length} con despachos · ${PROD.ECOPAIS} ${nf.format(total.ECOPAIS)} gal · ${PROD.DIESEL} ${nf.format(total.DIESEL)} gal</div></div>
        <div class="result-body"><div class="table-wrap"><table><thead><tr><th>Destino</th><th>${PROD.ECOPAIS}</th><th>${PROD.DIESEL}</th></tr></thead><tbody>${filas.map((x) =>
          `<tr><td>${esc(x.nombre)}<br><small>${esc(x.sub)}</small></td><td>${varios ? fmt(x.ECOPAIS) : celdaViajes(x.ECOPAIS)}</td><td>${varios ? fmt(x.DIESEL) : celdaViajes(x.DIESEL)}</td></tr>`).join("")}
        <tr class="total"><td>Total</td><td>${nf.format(total.ECOPAIS)}</td><td>${nf.format(total.DIESEL)}</td></tr></tbody></table></div></div></div>`;

  const cuerpo = tarjetas + r.despachos.map(despacho).join("");
  $("diaContent").innerHTML = `<p class="muted"><strong>${esc(r.texto)}</strong></p>` +
    (cuerpo || `<div class="empty-state">No hay datos registrados: ${esc(r.texto)}.</div>`);
}

/* ---------------- gasolineras e industriales ---------------- */

export const textoBuscado = () => $("searchInput").value;

export function limpiarBusqueda() {
  $("searchInput").value = "";
  pedirTexto();
}

export function pedirTexto() {
  $("buscarResults").innerHTML = "";
  $("resultCount").textContent = "Escriba un dato y pulse Buscar.";
}

export function pintarBuscarInvalido() {
  $("resultCount").textContent = "";
  $("buscarResults").innerHTML = AVISO_RANGO;
}

export function pintarCabeceraBuscar(tipo, mes) {
  const g = tipo === "gasolineras";
  $("buscarEyebrow").textContent = "CONSULTA · " + mes.toUpperCase();
  $("buscarTitle").textContent = g ? "(6) Dato diario" : "(7) Industrial";
  $("buscarDescription").textContent = g
    ? "Busque por nombre de la estación, comercializadora, código ARCH, cantón o provincia."
    : "Busque por nombre del cliente, RUC, comercializadora, segmento o cantón.";
  $("searchInput").placeholder = g ? "Ej.: Central, Primax o 09AU11005" : "Ej.: Municipio de Loja o 1160000240001";
}

export function pintarResultados(res, texto) {
  $("resultCount").textContent = res.length + " resultado" + (res.length === 1 ? "" : "s") + " · " + texto;
  $("buscarResults").innerHTML = res.length ? res.slice(0, 80).map(tarjetaConsulta).join("") +
    (res.length > 80 ? `<div class="empty-state">Se muestran 80 de ${res.length}. Escriba un dato más preciso.</div>` : "")
    : `<div class="empty-state">No se encontraron resultados.</div>`;
}

function tarjetaConsulta(d) {
  const { filas, total } = despachosPorDia(d), n = filas.length;
  return `<div class="result-card"><div class="result-head"><div class="result-title">${esc(d.nombre)}</div>
      <div class="result-subtitle">${esc(d.sub)}</div>
      <div class="result-subtitle"><strong>${n}</strong> día${n === 1 ? "" : "s"} con despacho · ${PROD.ECOPAIS} <strong>${nf.format(total.ECOPAIS)}</strong> gal · ${PROD.DIESEL} <strong>${nf.format(total.DIESEL)}</strong> gal</div></div>
      ${n ? `<div class="result-body"><div class="table-wrap"><table><thead><tr><th>Día</th><th>${PROD.ECOPAIS}</th><th>${PROD.DIESEL}</th></tr></thead>
      <tbody>${filas.map((x) => `<tr><td>${esc(x.fecha.slice(8))} ${esc(fechaLarga(x.fecha).split(",")[0])}</td><td>${celdaViajes(x.ECOPAIS)}</td><td>${celdaViajes(x.DIESEL)}</td></tr>`).join("")}<tr class="total"><td>Total</td><td>${nf.format(total.ECOPAIS)}</td><td>${nf.format(total.DIESEL)}</td></tr></tbody></table></div></div>`
      : '<div class="result-body"><span class="muted-small">Sin despachos en estas fechas.</span></div>'}</div>`;
}

/* ---------------- diferencia de actas ---------------- */

/** r: resumenActas(), o null si las fechas elegidas no son válidas. */
export function pintarActas(mes, r, texto) {
  $("actasTitle").textContent = "(5) Dif actas · " + mes;
  if (!r) { $("actasContent").innerHTML = AVISO_RANGO; return; }
  const { registros: reg, columnas: cols, dias, malos } = r;
  if (!dias.length) { $("actasContent").innerHTML = `<div class="empty-state">No hay datos para comparar: ${esc(texto)}.</div>`; return; }
  $("actasContent").innerHTML = `
      <p class="muted"><strong>${esc(texto)}</strong> · ${dias.length} día${dias.length === 1 ? "" : "s"} con datos · ${malos.length
        ? `<span class="bad-text">Revisar: día ${malos.map((f) => Number(f.slice(8))).join(", ")}</span>`
        : '<span class="ok-text">Todo concuerda</span>'}</p>
      <div class="table-wrap"><table><thead><tr><th>Día</th>${cols.map((c) => `<th>${esc(NOM.completo("actas", c))}</th>`).join("")}</tr></thead>
      <tbody>${dias.map((f) => `<tr><td>${esc(f.slice(8))}</td>${cols.map((c) => celda(reg[f][c])).join("")}</tr>`).join("")}</tbody></table></div>`;
}

/* ---------------- resumen del mes ---------------- */

/** r: valoresDiarios(), o null si las fechas elegidas no son válidas. */
export function pintarMes(d, r, texto) {
  $("mesTitle").textContent = "Resumen del mes · " + d.titulo;
  const diaria = !r ? AVISO_RANGO : r.filas.length
    ? `<h3>Valores diarios · ${esc(texto)}</h3><div class="table-wrap"><table><thead><tr><th>Día</th>${r.titulos.map((t) => `<th>${esc(t)}</th>`).join("")}</tr></thead><tbody>${r.filas.map((x) =>
      `<tr><td>${esc(x.fecha.slice(8))}</td>${x.valores.map((v) => `<td class="${v === "NO" ? "bad" : ""}">${esc(fmt(v))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<div class="empty-state">No hay días con existencias registradas en estas fechas.</div>`;
  $("mesContent").innerHTML = diaria + tabla("Balance (todo el mes)", d.balance) + tabla("Res. consumo (todo el mes)", d.consumo);
}

function tabla(titulo, filas) {
  if (!filas || !filas.length) return "";
  const [cab, ...resto] = filas;
  return `<h3>${esc(titulo)}</h3><div class="table-wrap"><table><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${resto.map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
