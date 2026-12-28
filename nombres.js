/*
 * NOMBRES DEL EXCEL
 * Textos tal como están en "FISCALIZACIÓN PETRO", por hoja y columna.
 * Si se cambia un encabezado en el Excel, cámbielo también aquí.
 * Columnas de "Dif actas": la primera fila del día es Ecopaís y la segunda (@1) Diésel P.
 */
window.APP_NOMBRES = (() => {
  "use strict";

  const REC = "RECEPCIONES DESDE TERMINALES 60ºF · ";
  const ING = "INGRESOS DEPÓSITO LA TOMA ", DES = "DESPACHOS DESDE EL DEPÓSITO LA TOMA ";
  const ING_PM = "INGRESOS GASOLINA PRE-MEZCLA", DES_PM = "DESPACHOS DE GASOLINA PRE-MEZCLA";
  const ACC = "Vol. Despachado por Accuload [gal]", FAC = "Total Facturado", AJU = "Diferencia [gal]", DIF = "Accuload − facturado", CON = "Concuerda?";

  // En (2) Ingreso-depacho cada producto es una tarjeta con sus ingresos y despachos.
  const producto = (grupo) => /PRE-MEZCLA/.test(grupo) ? "PREMEZCLA" : /ETANOL$/.test(grupo) ? "ETANOL" : /DIESEL$/.test(grupo) ? "DIESEL P." : "ECOPAIS";
  const INI = "STOCK INICIAL VOLUMEN POR AFORO OPERATIVO (GLN)", AFO = "VOLUMEN DE PRODUCTO INGRESADO AL DEPOSITO LA TOMA VOLUMEN AFORADO DE TANQUES";
  const EXI = "VOLUMEN TOTAL DE PRODUCTO EN EXISTENCIA (GLN)", DAF = "DESPACHO AFORADO DE TANQUES", FIN = "STOCK FINAL (GLN)";
  const TI = "Temperatura inicial °F", TF = "Temperatura Final °F", RES = "RESPONSABLES x TURNO";
  const PI = "Temperatura inicial Promedio °F", PF = "Temperatura Final Promedio °F", DT = "Diferencia Temperatura Promedio °F";
  const CAL = "Cálculos del día";

  // Las columnas van en el orden del Excel: así se muestran.
  // columna: [encabezado de grupo, encabezado de columna]
  const HOJAS = {
    existencias: { titulo: "(1) Existencias", columnas: {
      B: ["STOCK DIARIO TANQUES", "DIESEL"], D: ["STOCK DIARIO TANQUES", "PREMEZCLA"], F: ["STOCK DIARIO TANQUES", "ETANOL"],
      H: ["FLOTANTE", "DIESEL"], J: ["FLOTANTE", "PREMEZCLA"],
      L: [REC + "DIESEL PREMIUM", "Pascuales (PT)"], M: [REC + "DIESEL PREMIUM", "La Troncal (LT)"],
      N: [REC + "DIESEL PREMIUM", "La Libertad (LI)"], O: [REC + "DIESEL PREMIUM", "TERMINAL CUENCA (TCU)"],
      P: [REC + "DIESEL PREMIUM", "TOTAL"],
      Q: [REC + "PREMEZCLA", "Pascuales (PT)"], R: [REC + "PREMEZCLA", "La Troncal (LT)"],
      S: [REC + "PREMEZCLA", "La Libertad (LI)"], T: [REC + "PREMEZCLA", "TERMINAL CUENCA (TCU)"],
      U: [REC + "PREMEZCLA", "TOTAL"],
      Y: ["CONSUMO INTERNO", "Ecopais"], AA: ["CONSUMO INTERNO", "Diesel"]
    } },
    ingresos: { titulo: "(2) Ingreso-depacho", tarjeta: producto, columnas: {
      B: [ING + "ETANOL", "Volumen Medidores"], C: [ING + "ETANOL", "Volumen med.20ºF"], D: [ING + "ETANOL", "Volumen Aforado"],
      E: [DES + "ETANOL", "Volumen Aforado"], F: [DES + "ETANOL", "Volumen Medidores"], G: [DES + "ETANOL", "Volumen Med. 20ºF"],
      I: [ING + "DIESEL", "Volumen Medidores"], J: [ING + "DIESEL", "Volumen med.60ºF"], K: [ING + "DIESEL", "Volumen Aforado"],
      L: [DES + "DIESEL", "Volumen Aforado"], M: [DES + "DIESEL", "Volumen Medidores"], O: [DES + "DIESEL", "Volumen Med. 60ºF"],
      Q: [ING + "ECOPAIS", "Volumen Medidores"], R: [ING + "ECOPAIS", "Volumen med.60ºF"], S: [ING + "ECOPAIS", "Volumen Aforado"],
      T: [DES + "ECOPAIS", "Volumen Aforado"], U: [DES + "ECOPAIS", "Volumen Medidores"], V: [DES + "ECOPAIS", "Volumen Med. 60ºF"],
      X: [ING_PM, "Volumen Medidores"], Y: [ING_PM, "Volumen med.60ºF"], Z: [ING_PM, "Volumen Aforado"],
      AA: [DES_PM, "Volumen Aforado"], AB: [DES_PM, "Volumen Medidores"], AC: [DES_PM, "Volumen Med. 60ºF"]
    } },
    mopro: { titulo: "(3) Mopro", columnas: {
      B: [INI, "PREMEZCLA"], C: [INI, "ETANOL"], D: [INI, "DIESEL P"], E: [AFO, "PREMEZCLA"], F: [AFO, "ETANOL"], G: [AFO, "DIESEL P"],
      H: [EXI, "PREMEZCLA"], I: [EXI, "ETANOL"], J: [EXI, "DIESEL P"],
      K: [DAF, "ECOPAIS"], L: [DAF, "PREMEZCLA"], M: [DAF, "DIESEL P"], N: [DAF, "ETANOL"],
      O: [FIN, "PREMEZCLA"], P: [FIN, "DIESEL P"], Q: [FIN, "ETANOL"],
      R: ["DIFERENCIAS", "PREMEZCLA"], S: ["DIFERENCIAS", "DIESEL P"], T: ["DIFERENCIAS", "ETANOL"],
      V: [TI, "TQ1"], W: [TI, "TQ2"], X: [TI, "TQ3"], Y: [TI, "TQ4"], Z: [TF, "TQ1"], AA: [TF, "TQ2"], AB: [TF, "TQ3"], AC: [TF, "TQ4"],
      AD: [PI, "PREMEZCLA"], AE: [PI, "DIESEL"], AF: [PF, "PREMEZCLA"], AG: [PF, "DIESEL"], AH: [DT, "PREMEZCLA"], AI: [DT, "DIESEL"],
      AJ: [RES, "RECEPCION"], AK: [RES, "DESPACHO"], AL: [RES, "MOPRO"]
    } },
    // La columna P no tiene encabezado en el Excel: conserva el nombre del programa, igual que la tarjeta "Cálculos del día".
    ecopais: { titulo: "(4) Mov.Ecopais", columnas: {
      C: ["PREMEZCLA (1)", "STOCK INICIAL 60°"], D: ["PREMEZCLA (1)", "RECEPCIONES"], E: ["PREMEZCLA (1)", "SALIDA A PREMEZCLA (6)"], F: ["PREMEZCLA (1)", "DISPONIBLE"],
      G: ["ETANOL (2)", "STOCK INICIAL (20ºC)"], H: ["ETANOL (2)", "RECEPCIONES"], I: ["ETANOL (2)", "SALIDA A ECOPAIS (6)"], J: ["ETANOL (2)", "DISPONIBLE"],
      M: ["VOLUMEN ACCULOAD (3)", "PREMEZCLA"], O: ["VOLUMEN ACCULOAD (3)", "ETANOL"], 
      K: [CAL, "VENTAS A CLIENTES CORREGIDO A 60°F (ACCULOAD) (3)"], P: [CAL, "% etanol"], Q: [CAL, "Barriles"],
      R: [CAL, "%Variacion Premezcla"], S: [CAL, "%Variacion Etanol"]
    } },
    // La columna G tampoco tiene encabezado. No es "Diferencia [gal]" (columna D, el ajuste que se suma al facturado).
    actas: { titulo: "(5) Dif actas", columnas: {
      C: ["Ecopaís", ACC], D: ["Ecopaís", AJU], E: ["Ecopaís", FAC], G: ["Ecopaís", DIF], F: ["Ecopaís", CON],
      "C@1": ["Diésel P.", ACC], "D@1": ["Diésel P.", AJU], "E@1": ["Diésel P.", FAC], "G@1": ["Diésel P.", DIF], "F@1": ["Diésel P.", CON]
    } }
  };

  const completo = ([grupo, etiqueta]) => (grupo ? grupo + " · " : "") + etiqueta;

  return {
    productos: { ECOPAIS: "ECOPAIS", DIESEL: "DIESEL P." },
    columna: (hoja, id) => HOJAS[hoja].columnas[id],
    completo: (hoja, id) => completo(HOJAS[hoja].columnas[id]),
    /** Todas las columnas de la sección, en el orden del Excel: [{ titulo, grupos: [{ titulo, columnas }] }]. */
    tarjetas(sec) {
      const hoja = HOJAS[sec.id], salida = [];
      if (!hoja) return salida;
      const porId = {};
      sec.campos.forEach((c) => { porId[c.id] = c; });
      sec.calculados.forEach((c) => { porId[c.id] = Object.assign({ calculado: true }, c); });
      const en = (lista, titulo, nuevo) => lista.find((x) => x.titulo === titulo) || (lista.push(nuevo), nuevo);
      Object.keys(hoja.columnas).forEach((id) => {
        if (!porId[id]) return;
        const g = hoja.columnas[id][0], t = hoja.tarjeta ? hoja.tarjeta(g) : g;
        const tarjeta = en(salida, t, { titulo: t, grupos: [] });
        en(tarjeta.grupos, g, { titulo: g, columnas: [] }).columnas.push(porId[id]);
      });
      return salida;
    },
    /** Secciones en el orden de las hojas del Excel. */
    secciones: (datos) => datos.esquema.filter((s) => HOJAS[s.id]).sort((a, b) => a.titulo.localeCompare(b.titulo)),
    /** Pone los nombres del Excel en el esquema que entrega Apps Script. */
    aplicar(datos) {
      ((datos && datos.esquema) || []).forEach((sec) => {
        const hoja = HOJAS[sec.id];
        if (!hoja) return;
        sec.titulo = hoja.titulo;
        sec.campos.forEach((c) => { const n = hoja.columnas[c.id]; if (n) [c.grupo, c.etiqueta] = n; });
        sec.calculados.forEach((c) => { const n = hoja.columnas[c.id]; if (n) [c.grupo, c.etiqueta] = n; });
      });
      return datos;
    }
  };
})();
