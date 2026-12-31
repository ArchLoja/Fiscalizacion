// Revisión de lo leído: correcciones del usuario y guardado en el Google Sheet.
import { aprender, destinosDelDia, registro, seccionesActivas } from "../modelo/datos.js";
import { lectura } from "../modelo/estado.js";
import { fechaCorta } from "../modelo/fechas.js";
import * as modelo from "../modelo/revision.js";
import { $, aviso, confirmar } from "../vista/comun.js";
import * as vista from "../vista/revision.js";
import { estado, subirAlPanel } from "../vista/visor.js";
import { irA } from "./navegacion.js";
import { guardarDespachos, guardarSeccion } from "./registro.js";
import { pendiente, quitar, verEnDocumento, verGrupo } from "./visor.js";

/** Pone al día sumas, avisos, resumen y veredicto con lo que hay en pantalla. */
function actualizar() {
  const { informe } = lectura, pan = vista.leerPantalla(informe);
  if (informe.despachos) {
    vista.pintarSumas(modelo.sumasDespachos(informe, pan));
    vista.pintarRepaso(modelo.repasar(informe, pan));
    vista.pintarResumen(modelo.resumenVentas(informe, pan));
  }
  vista.pintarVeredicto(informe, modelo.veredicto(informe, pan));
}

/** Muestra el informe leído y se ubica en lo primero que hay que revisar. */
export function mostrarInforme(r) {
  r.items = modelo.armarCasillas(r);
  lectura.informe = r;
  vista.pintarInforme(r, { secciones: seccionesActivas(), registro, abierto: modelo.diaAbierto });
  actualizar();
  const toque = " Toque una casilla para verla en el documento.";
  if (!r.valores.length) {
    const gs = r.despachos.grupos, viajes = gs.reduce((s, g) => s + g.viajes.ECOPAIS.length + g.viajes.DIESEL.length, 0);
    const rev = gs.filter((g) => !g.seguro || modelo.PRODS.some(([p]) => g.ok[p] === false || g.deducido[p]));
    estado("Despachos del " + fechaCorta(r.fecha) + ": " + viajes + " viajes de " + gs.length + " clientes, " + (rev.length ? rev.length + " por revisar." : r.despachos.avisos.length ? "revise los avisos." : "todos comprobados.") + toque);
    verGrupo(rev[0] || gs[0]);
    return;
  }
  const dudas = r.valores.filter((v) => !v.ok).length;
  estado("Informe del " + fechaCorta(r.fecha) + ": " + r.valores.length + " valores leídos, " + (dudas ? dudas + " por revisar." : "todos comprobados.") + toque);
  verEnDocumento(r.valores.find((v) => !v.ok) || r.valores[0]);
}

/** Lo que falta por enviar, o null si algo impide guardar (ya se avisó) o el usuario no confirma. */
function prepararEnvio(informe) {
  const pan = vista.leerPantalla(informe), diario = modelo.cambiosDiario(informe, pan);
  if (diario.mal) { estado("Hay un número no válido.", true); return null; }
  const vacias = modelo.obligatoriasVacias(informe, pan);
  vista.marcarObligatorias(informe, vacias);
  if (vacias.length) {
    estado("No se guardó. Falta escribir: " + modelo.nombresDe(informe, vacias) + ". Si no hay, escriba 0.", true);
    vista.irACasilla(vacias[0]);
    return null;
  }
  const lista = diario.lista;
  let { dudas, reemplaza } = diario;
  if (informe.despachos) {
    const c = modelo.cambiosDespachos(informe, pan);
    if (c.error) { estado(c.error, true); subirAlPanel(); return null; }
    dudas += c.dudas;
    reemplaza += c.reemplaza;
    ["gasolineras", "industriales"].forEach((t) => { if (c[t].length) lista.push({ fecha: informe.fecha, despachos: t, cambios: c[t] }); });
  }
  if (!lista.length) { estado("No hay cambios para guardar: todo ya está registrado."); return null; }
  const avisos = [];
  if (dudas) avisos.push(dudas + " valor(es) no se pudieron comprobar. ¿Ya los comparó con el documento?");
  if (reemplaza) avisos.push("Se reemplazarán " + reemplaza + " valor(es) ya guardados.");
  return !avisos.length || confirmar(avisos.join("\n") + "\n\n¿Guardar?") ? lista : null;
}

async function guardarInforme() {
  const mio = lectura.informe, lista = prepararEnvio(mio);
  if (!lista) return;
  vista.bloquearGuardar(true);
  for (let i = 0; i < lista.length; i++) {
    estado("Guardando… " + (i + 1) + " de " + lista.length);
    const e = lista[i];
    const ok = e.despachos ? await guardarDespachos(e.fecha, e.despachos, e.cambios) : await guardarSeccion(e);
    if (lectura.informe !== mio) return;
    if (!ok) {
      vista.bloquearGuardar(false);
      estado(i ? "Se guardó una parte. Pulse Guardar todo para reintentar lo que falta." : "No se guardó. Revise el mensaje e intente otra vez.", true);
      if (mio.despachos) { // lo ya guardado se compara de nuevo con la hoja
        const frescos = destinosDelDia(mio.fecha);
        mio.destinos.forEach((x) => { const n = frescos.find((y) => y.clave === x.clave); if (n) x.dia = n.dia; });
      }
      modelo.marcarEnviados(mio, vista.leerPantalla(mio), lista.slice(0, i));
      return;
    }
  }
  quitar();
  irA("home");
  aviso("Documento del " + fechaCorta(mio.fecha) + " guardado en el Google Sheet.");
}

/** El usuario eligió o confirmó el cliente: se recuerda para el próximo documento. */
function confirmarCliente(i) {
  const g = lectura.informe.despachos.grupos[i], clave = vista.confirmarCliente(i);
  g.visto = true;
  if (clave) aprender(g.id, clave);
  actualizar();
}

export function iniciarRevision() {
  const caja = $("escInforme");
  const grupo = (i) => lectura.informe && lectura.informe.despachos && lectura.informe.despachos.grupos[i];
  caja.addEventListener("focusin", (e) => {
    const { item, desp, cliente, prod } = e.target.dataset;
    if (pendiente() && item) verEnDocumento(lectura.informe.items[item]);
    const g = grupo(desp || cliente);
    if (g) verGrupo(g, prod);
  });
  caja.addEventListener("input", () => { if (pendiente()) actualizar(); });
  caja.addEventListener("change", (e) => { if (e.target.dataset.cliente && grupo(e.target.dataset.cliente)) confirmarCliente(e.target.dataset.cliente); });
  caja.addEventListener("click", (e) => {
    const bien = e.target.closest("[data-bien]");
    if (bien) {
      const { bien: i, de: p } = bien.dataset;
      e.preventDefault();
      if (!p) { confirmarCliente(i); return; }
      const g = grupo(i);
      (g.comprobado = g.comprobado || {})[p] = true;
      actualizar();
      return;
    }
    if (e.target.id === "infGuardar") guardarInforme();
    if (e.target.id === "infCancelar") quitar();
  });
}
