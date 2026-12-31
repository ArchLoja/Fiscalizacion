import { norm } from "./numeros.js";

// Une las filas de la hoja en "destinos" con sus dos productos.
export function destinos(tipo, datos) {
  const lista = [];
  if (tipo === "gasolineras") {
    const mapa = {};
    datos.gasolineras.forEach((e) => {
      const k = [e.nombre, e.comercializadora, e.codigo, e.grupo].join("|");
      if (!mapa[k]) {
        mapa[k] = {
          key: "g" + e.fila, nombre: e.nombre, com: e.comercializadora, transferencia: /TRANSF/i.test(e.grupo),
          sub: [e.comercializadora, e.codigo && "ARCH " + e.codigo, e.canton, e.provincia, e.grupo !== "Comercializadoras" ? e.grupo : ""].filter(Boolean).join(" · "),
          buscar: norm([e.nombre, e.comercializadora, e.codigo, e.canton, e.provincia, e.parroquia].join(" ")),
          filas: {}, dias: {}
        };
        lista.push(mapa[k]);
      }
      mapa[k].filas[e.producto] = e.fila;
      Object.entries(e.dias).forEach(([f, v]) => {
        mapa[k].dias[f] = mapa[k].dias[f] || { ECOPAIS: [], DIESEL: [] };
        mapa[k].dias[f][e.producto] = v;
      });
    });
  } else {
    datos.industriales.forEach((e) => {
      lista.push({
        key: "i" + e.fila, nombre: e.nombre, com: e.comercializadora, segmento: e.segmento, transferencia: false,
        sub: [e.ruc && "RUC " + e.ruc, e.comercializadora, e.segmento, e.canton].filter(Boolean).join(" · "),
        buscar: norm([e.nombre, e.ruc, e.comercializadora, e.segmento, e.canton, e.provincia, e.autorizacion].join(" ")),
        filas: { ECOPAIS: e.fila, DIESEL: e.fila }, dias: e.dias
      });
    });
  }
  const vistos = {};
  lista.forEach((d) => {
    let et = d.nombre + (d.sub ? " — " + d.sub.split(" · ")[0] : "");
    while (vistos[et]) et += " ·";
    vistos[et] = true;
    d.etiqueta = et;
  });
  return lista;
}
