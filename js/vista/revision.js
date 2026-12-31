// Revisión de lo leído en el documento: casillas, despachos, resumen y veredicto.
import { fechaCorta } from "../modelo/fechas.js";
import { nombresDe, plural, PRODS } from "../modelo/revision.js";
import { $, esc, fmt, nf } from "./comun.js";

const caja = () => $("escInforme");
const casillaDespacho = (i, p) => caja().querySelector(`[data-desp="${i}"][data-prod="${p}"]`);
const listaCliente = (i) => caja().querySelector(`[data-cliente="${i}"]`);
const casillaItem = (i) => caja().querySelector(`[data-item="${i}"]`);

/** Lo que hay escrito en pantalla, para pasárselo a modelo/revision.js. */
export function leerPantalla(informe) {
  return {
    casillas: Array.from(caja().querySelectorAll("input[data-item]"), (inp) => ({ i: Number(inp.dataset.item), texto: inp.value, inactiva: inp.disabled, mala: inp.validity.badInput })),
    despachos: !informe.despachos ? [] : informe.despachos.grupos.map((g, i) => {
      const fila = { cliente: listaCliente(i).value };
      PRODS.forEach(([p]) => { fila[p] = casillaDespacho(i, p).value; });
      return fila;
    })
  };
}

export function limpiarInforme() {
  caja().innerHTML = "";
  $("escPanel").classList.remove("informe");
}

/** Si la fecha del documento no se pudo leer, se pide antes de seguir. */
export function pintarPedirFecha(alEnviar) {
  caja().innerHTML = '<form id="escFecha" class="form-row"><label class="field"><span>Fecha del documento</span><input type="date" required></label><button class="button button-primary" type="submit">Continuar</button></form>';
  $("escFecha").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target.querySelector("input").value;
    caja().innerHTML = "";
    alEnviar(f);
  });
}

/* ---------------- informe completo ---------------- */

/** ctx: { secciones, registro(fecha, seccion), abierto(fecha) } */
export function pintarInforme(r, ctx) {
  caja().innerHTML = `
      <div id="infVeredicto" role="status"></div>
      ${r.avisos.map((a) => `<div class="notice">⚠️ ${esc(a)}</div>`).join("")}
      ${r.valores.length ? htmlDiario(r, ctx) : ""}
      ${r.despachos ? htmlDespachos(r, ctx.abierto(r.fecha)) : ""}
      <div class="form-actions">
        <button id="infGuardar" class="button button-primary" type="button" ${[r.fecha, r.manana].some((f) => f && ctx.abierto(f)) ? "" : "disabled"}>Guardar todo</button>
        <button id="infCancelar" class="button button-outline" type="button">Cancelar</button>
      </div>`;
  $("escPanel").classList.add("informe");
}

function notaCasilla(it) {
  if (it.falta) return "⚠ No se pudo leer: escríbalo";
  if (it.obligatorio) return it.prev === "" ? "Obligatorio: escríbalo para poder guardar" : "No viene impreso";
  if (it.recepcion) return "No salió en el informe: escríbalo solo si hubo";
  if (it.mano) return "No viene impreso: escríbalo";
  return it.ok ? "✓ Comprobado" : "⚠ Revise con el documento";
}

// Una tarjeta por grupo: el stock inicial es del día siguiente y lleva su fecha; lo demás es del día del informe.
function htmlDiario(r, ctx) {
  const casilla = (it, c, conFecha) => `<label class="field"><span>${esc(c.etiqueta)}${it.parte === undefined ? "" : " · tanque " + (it.parte + 1)}${conFecha && it.fecha !== r.fecha ? " · " + fechaCorta(it.fecha) : ""}</span>
          <input type="number" step="any" inputmode="decimal" data-item="${r.items.indexOf(it)}" class="${it.falta ? "inf-duda" : it.mano ? "" : it.ok ? "inf-ok" : "inf-duda"}" value="${esc(it.valor)}" ${ctx.abierto(it.fecha) ? "" : "disabled"}>
          <small>${notaCasilla(it)}${it.prev !== "" && it.prev !== it.valor ? " · Guardado: <strong>" + esc(it.prev) + "</strong>" : ""}</small></label>`;
  // Las fórmulas no se envían: las calcula la hoja al guardar, por eso no se muestra el valor de antes.
  const soloVer = (c, reg) => `<div class="field solo-ver"><span>${esc(c.etiqueta)}</span><output>${c.calculado ? "—" : esc(fmt(reg[c.id], c.formato))}</output>
          <small>${c.calculado ? "Se actualizará" : fmt(reg[c.id]) === "—" ? "Vacío en la hoja" : "Ya guardado en la hoja"}</small></div>`;
  const hojas = ctx.secciones.map((sec) => {
    const reg = ctx.registro(r.fecha, sec.id) || {};
    const de = (c) => r.items.filter((it) => it.seccion === sec.id && it.campo === c.id).sort((a, b) => (a.parte || 0) - (b.parte || 0));
    const tarjetas = sec.tarjetas.map((t) => {
      const otroDia = t.grupos.every((g) => g.columnas.every((c) => de(c).some((it) => it.fecha === r.manana)));
      const grupos = t.grupos.map((g) => (g.titulo === t.titulo ? "" : `<h5>${esc(g.titulo)}</h5>`) +
        `<div class="group-grid">${g.columnas.map((c) => de(c).map((it) => casilla(it, c, !otroDia)).join("") || soloVer(c, reg)).join("")}</div>`).join("");
      return `<article class="tarjeta"><h4>${esc(t.titulo)}${otroDia ? " · " + fechaCorta(r.manana) : ""}</h4>${grupos}</article>`;
    }).join("");
    return tarjetas && `<h4 class="hoja-titulo">${esc(sec.titulo)}</h4><div class="tarjetas">${tarjetas}</div>`;
  }).join("");
  const avisos = [r.fecha, r.manana].filter((f) => !ctx.abierto(f)).map((f) => `<div class="notice">El ${fechaCorta(f)} no está abierto para registrar en el Google Sheet: lo de ese día no se guardará.</div>`).join("");
  return `<h3>Informe · ${fechaCorta(r.fecha)}</h3><p class="muted-small">El stock inicial y el flotante son del ${fechaCorta(r.manana)}.</p>${avisos}${hojas}`;
}

function htmlDespachos(r, abierto) {
  const d = r.despachos;
  const opciones = (g) => {
    const grupo = (titulo, lista) => `<optgroup label="${titulo}">${lista.map((x) => `<option value="${esc(x.clave)}"${g.destino && g.destino.clave === x.clave ? " selected" : ""}>${esc(x.etiqueta)}</option>`).join("")}</optgroup>`;
    return `<option value="">— Elija el cliente —</option>` + (g.transferencia ? "" : grupo("Gasolineras", r.destinos.filter((x) => x.tipo === "gasolineras" && !x.transferencia))) +
      grupo("Transferencias", r.destinos.filter((x) => x.transferencia)) + (g.transferencia ? "" : grupo("Industriales", r.destinos.filter((x) => x.tipo === "industriales")));
  };
  const tarjeta = (g) => {
    const i = d.grupos.indexOf(g);
    const casilla = ([p, nombre]) => `<label class="field"><span>${nombre}</span>
          <input type="text" inputmode="decimal" data-desp="${i}" data-prod="${p}" value="${g.viajes[p].join(" + ")}" ${abierto ? "" : "readonly"}>
          <small></small></label>`;
    return `<div class="inf-desp${g.seguro ? "" : " dudoso"}">
        <label class="field"><span>${esc(g.nombre.replace(/[^\p{L}\d)]+$/u, ""))}</span>
          <select data-cliente="${i}" class="${g.seguro ? "" : "inf-duda"}">${opciones(g)}</select>
          <small>${g.seguro ? "" : "⚠ " + esc(g.motivo || "Revise que sea este cliente") + (g.destino ? ` <button type="button" class="enlace" data-bien="${i}">Sí, es este</button>` : "")}</small></label>
        ${PRODS.map(casilla).join("")}</div>`;
  };
  const tipoDe = (g) => g.transferencia ? "Transferencias" : g.destino && g.destino.tipo === "industriales" ? "Clientes industriales" : "Gasolineras";
  return `${d.avisos.map((a, i) => `<div class="notice" data-aviso="${i}">⚠️ ${esc(a.t)}</div>`).join("")}
      <h3>Despachos · ${fechaCorta(r.fecha)}</h3>
      ${abierto ? "" : '<div class="notice">Ese día no está abierto para registrar en el Google Sheet: puede revisarlo, pero no guardarlo.</div>'}
      <p id="infSumas" class="muted-small"></p>
      ${["Gasolineras", "Transferencias", "Clientes industriales"].map((t) => {
        const gs = d.grupos.filter((g) => tipoDe(g) === t).sort((a, b) => a.seguro - b.seguro);
        return gs.length ? `<fieldset class="group"><legend>${t} (${gs.length})</legend>${gs.map(tarjeta).join("")}</fieldset>` : "";
      }).join("")}
      <div id="infResumen"></div>`;
}

/* ---------------- lo que cambia mientras se corrige ---------------- */

export function pintarSumas(sumas) {
  $("infSumas").innerHTML = sumas.map(({ nombre, suma, total }) => `${nombre}: <strong>${nf.format(suma)}</strong> gal` +
    (isNaN(total) ? "" : Math.abs(total - suma) < 0.5 ? " ✓ igual al documento" : ` ⚠ el documento dice ${nf.format(total)}`)).join(" · ");
}

/** Pone al día las casillas marcadas y los avisos. */
export function pintarRepaso({ casillas, avisosListos }) {
  casillas.forEach(({ i, p, duda, bien, deducido, prev }) => {
    const inp = casillaDespacho(i, p);
    inp.classList.toggle("inf-duda", duda);
    inp.classList.toggle("inf-ok", bien);
    const nota = (prev.length ? "Guardado: <strong>" + prev.join(" + ") + "</strong> " : "") + (!duda ? "" : deducido ? `⚠ Calculado con el total: compruébelo en el papel <button type="button" class="enlace" data-bien="${i}" data-de="${p}">Está bien</button>` : "⚠ Revise");
    const small = inp.parentElement.querySelector("small");
    if (small.dataset.nota !== nota) { small.innerHTML = nota; small.dataset.nota = nota; }
  });
  avisosListos.forEach((listo, i) => caja().querySelector(`[data-aviso="${i}"]`).classList.toggle("hidden", listo));
}

/** Al final, lo vendido por cada comercializadora y el resumen de los despachos. */
export function pintarResumen({ comercializadoras, productos }) {
  const tarjetas = comercializadoras.map((c) => `<article class="tarjeta"><h4>${c.cod ? "(" + c.cod + ") " : ""}${esc(c.nombre)}</h4>${c.lineas.map((l) =>
    `<div class="kv"><span class="kv-label">${esc(l.etiqueta)}</span><span class="kv-value">${nf.format(l.gal)}</span></div>`).join("")}</article>`).join("");
  $("infResumen").innerHTML = `<h3>Resumen · vendido por comercializadora (galones)</h3><div class="tarjetas">${tarjetas}
      <article class="tarjeta"><h4>RESUMEN DE LOS DESPACHOS</h4><div class="tabla-resumen"><table>
        <thead><tr><th>Producto</th><th>Ventas</th><th>Transf.</th><th>Total</th></tr></thead>
        <tbody>${productos.map((x) => `<tr><td>${x.nombre}</td><td>${nf.format(x.ventas)}</td><td>${nf.format(x.transf)}</td><td><strong>${nf.format(x.ventas + x.transf)}</strong></td></tr>`).join("")}</tbody>
      </table></div></article></div>`;
}

/** Pinta de rojo las casillas obligatorias vacías y su tarjeta. */
export function marcarObligatorias(informe, vacias) {
  const todas = Array.from(caja().querySelectorAll("input[data-item]")).filter((inp) => informe.items[inp.dataset.item].obligatorio);
  const rojas = todas.filter((inp) => vacias.includes(Number(inp.dataset.item)));
  todas.forEach((inp) => {
    const tarjeta = inp.closest(".tarjeta");
    inp.classList.toggle("inf-falta", rojas.includes(inp));
    tarjeta.classList.toggle("obligatoria", rojas.some((v) => tarjeta.contains(v)));
  });
}

export function irACasilla(i) {
  const inp = casillaItem(i);
  inp.focus({ preventScroll: true });
  inp.closest(".tarjeta").scrollIntoView({ block: "center", behavior: "smooth" });
}

/** Dice arriba, en una frase, si lo que hay en pantalla cuadra con el escaneado o qué falta revisar. */
export function pintarVeredicto(informe, { mal, bien, tocadas, vacias }) {
  marcarObligatorias(informe, vacias);
  const el = $("infVeredicto"), ok = !mal.length, pendiente = vacias.length > 0;
  el.className = "veredicto " + (pendiente ? "falta" : ok && !tocadas ? "bien" : "revisar");
  el.innerHTML = (pendiente ? `<strong>⛔ No se puede guardar: ${vacias.length === 1 ? "falta 1 casilla" : "faltan " + vacias.length + " casillas"} por escribir</strong><span>En rojo: ${nombresDe(informe, vacias)}. Si no hay, escriba 0.</span>` : "") +
    (ok && !tocadas ? `<strong>${pendiente ? "Lo impreso sí cuadra con el escaneado" : "✅ Todo está bien: cuadra con el escaneado"}</strong><span>${bien.join(" y ")}, comprobados con los totales del mismo documento.</span>`
    : ok ? `<strong>✏️ Lo leído cuadra, pero usted cambió o escribió ${plural(tocadas, "casilla", "casillas")}</strong><span>Compare ${tocadas === 1 ? "esa casilla" : "esas casillas"} con el papel antes de guardar.</span>`
    : `<strong>⚠️ Todavía no guarde: falta revisar</strong><span>${mal.join(" · ")}.</span>`);
}

/** El usuario confirmó el cliente de ese grupo: se quita la duda. Devuelve el cliente elegido. */
export function confirmarCliente(i) {
  const sel = listaCliente(i);
  sel.classList.remove("inf-duda");
  sel.parentElement.querySelector("small").textContent = "";
  return sel.value;
}

export const bloquearGuardar = (si) => { $("infGuardar").disabled = si; };
