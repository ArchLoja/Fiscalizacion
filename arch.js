/*
 * LISTAS PARA LA ARCH
 * Arma, entre dos fechas, los Excel de las listas D_LOJA_REC (recepciones) y
 * D_LOJA_EX2 (existencias y despachos) con lo registrado en el Google Sheet.
 * Solo lee datos: no cambia nada en el Google Sheet.
 */
(() => {
  "use strict";

  const DEPOSITO = "Depósito La Toma";
  const DP = "Diésel Premium", PM = "Gasolina Premezcla Eco País", ET = "Etanol Anhidro Eco País";
  const PRODUCTOS = [DP, PM, ET];
  // Terminal y sus columnas de (1) Existencias: recepciones a 60 °F.
  const TERMINALES = [["Terminal Pascuales", "L", "Q"], ["Terminal La Troncal", "M", "R"], ["Refinería La Libertad", "N", "S"], ["Terminal Cuenca", "O", "T"]];

  const SIN_REC = "Sin recepciones registradas";

  // [encabezado, tipo, ancho]
  const COL_REC = [["Fecha", "fecha", 11], ["Origen", "texto", 22], ["Destino", "texto", 18], ["Producto", "texto", 20], ["VolumenNominal_gal", "numero", 23]];
  const COL_EXI = [["Fecha", "fecha", 11], ["Infraestructura", "texto", 17], ["Producto", "texto", 27], ["Unidad", "texto", 10],
    ["Existencia Operativa (gal)", "numero", 27], ["Existencia en Proceso (gal)", "numero", 28], ["Volumen Transferencia Interna (gal)", "numero", 36],
    ["Destino Transferencia Interna", "texto", 31], ["Despacho Poliductos (gal)", "numero", 27], ["Despacho Autotanque (gal)", "numero", 28],
    ["Despacho Consumo Interno (gal)", "numero", 33], ["Observación", "texto", 20], ["Creado por", "texto", 30], ["Modified", "hora", 17],
    ["Modificado por", "texto", 30], ["Item Type", "texto", 12], ["Path", "texto", 64]];
  const RUTA = "CTRCH/UCMCH/ADMINFO/Desconcentradas/Zona7/Lists/D_LOJA_EX2";

  /* ---------------- datos ---------------- */

  const esNum = (v) => typeof v === "number" && isFinite(v);
  const red = (n) => Math.round(n * 100) / 100;
  const corta = (f) => f.split("-").reverse().join("-");

  function diasEntre(desde, hasta) {
    const out = [], [y, m, d] = desde.split("-").map(Number);
    for (let i = 0; ; i++) {
      const f = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
      if (f > hasta) return out;
      out.push(f);
    }
  }

  /** Número de serie de Excel de una fecha AAAA-MM-DD. */
  function serie(f) {
    const [y, m, d] = f.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86400000 + 25569;
  }

  /**
   * meses: { "2026-12": datos del mes }. Devuelve las filas (lo más reciente primero, como en la ARCH),
   * el consumo interno registrado y los avisos con sus días.
   */
  function preparar(meses, desde, hasta) {
    const rec = [], exi = [], consumo = [], avisos = {};
    const avisar = (texto, f) => (avisos[texto] = avisos[texto] || []).push(f);
    diasEntre(desde, hasta).reverse().forEach((f) => {
      const mes = meses[f.slice(0, 7)];
      if (!mes) return; // el mes completo se avisa aparte
      const de = (s) => (mes.registros[s] && mes.registros[s][f]) || {};
      const ex = de("existencias"), ing = de("ingresos"), eco = de("ecopais");

      const antes = rec.length;
      [["Diésel Premium", 1], ["Gasolina Premezcla", 2]].forEach(([prod, i]) => TERMINALES.forEach((t) => {
        const v = ex[t[i]];
        if (esNum(v) && v > 0) rec.push({ fecha: f, origen: t[0], producto: prod, volumen: red(v) });
      }));
      if (rec.length === antes) avisar(SIN_REC, f);

      const stock = {
        [DP]: esNum(ex.B) ? ex.B + (esNum(ex.H) ? ex.H : 0) : null,
        [PM]: esNum(ex.D) ? ex.D + (esNum(ex.J) ? ex.J : 0) : null,
        [ET]: esNum(ex.F) ? ex.F : null
      };
      // El despacho de premezcla es un cálculo que da 0 si falta el Ecopaís: se exige que esté su dato.
      const salida = {
        [DP]: esNum(ing.O) ? ing.O : null,
        [PM]: esNum(eco.M) && esNum(ing.V) && esNum(eco.O) ? eco.M : null,
        [ET]: esNum(eco.O) ? eco.O : null
      };
      if (PRODUCTOS.every((p) => stock[p] === null && salida[p] === null)) { avisar("Sin existencias ni despachos: el día no sale en el Excel", f); return; }
      if (esNum(ex.B) && !esNum(ex.H)) avisar("Sin flotante de diésel: la existencia lleva solo los tanques", f);
      if (esNum(ex.D) && !esNum(ex.J)) avisar("Sin flotante de premezcla: la existencia lleva solo los tanques", f);
      PRODUCTOS.forEach((p) => {
        if (stock[p] === null) avisar("Falta la existencia de " + p + ": la casilla sale vacía", f);
        if (salida[p] === null) avisar("Falta el despacho de " + p + ": sale 0", f);
        exi.push({ fecha: f, producto: p, existencia: stock[p] === null ? null : red(stock[p]), despacho: red(salida[p] || 0) });
      });
      if (esNum(ex.AA) && ex.AA > 0) consumo.push({ fecha: f, producto: DP, gal: red(ex.AA) });
      if (esNum(ex.Y) && ex.Y > 0) {
        consumo.push({ fecha: f, producto: PM, gal: red(ex.Y) });
        avisar("Consumo interno de Ecopaís puesto todo en premezcla: revise si parte va en etanol", f);
      }
    });
    return { rec, exi, consumo, avisos: Object.entries(avisos).map(([texto, dias]) => ({ texto, dias: dias.reverse(), lista: texto === SIN_REC ? "rec" : "exi" })) };
  }

  const filasRec = (rec) => rec.map((r) => [serie(r.fecha), r.origen, DEPOSITO, r.producto, r.volumen]);

  function filasExi(exi, consumo, nombre, ahora) {
    const gal = {};
    consumo.forEach((c) => { const k = c.fecha + c.producto; gal[k] = red((gal[k] || 0) + c.gal); });
    const hora = (ahora.getTime() - ahora.getTimezoneOffset() * 60000) / 86400000 + 25569;
    return exi.map((r) => [serie(r.fecha), DEPOSITO, r.producto, "gal", r.existencia, 0, 0, "NA", 0, r.despacho,
      gal[r.fecha + r.producto] || 0, "Ninguna", nombre, hora, nombre, "Elemento", RUTA]);
  }

  /* ---------------- archivo .xlsx ---------------- */

  const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const letra = (i) => String.fromCharCode(65 + i); // hasta 26 columnas

  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /** ZIP sin comprimir: es todo lo que necesita un .xlsx. */
  function zip(archivos) {
    const partes = [], indice = [], cod = new TextEncoder();
    let pos = 0;
    const cab = (firma, campos) => {
      const v = new DataView(new ArrayBuffer(4 + campos.reduce((a, c) => a + c[1], 0)));
      v.setUint32(0, firma, true);
      let p = 4;
      campos.forEach(([n, t]) => { if (t === 2) v.setUint16(p, n, true); else v.setUint32(p, n, true); p += t; });
      return new Uint8Array(v.buffer);
    };
    archivos.forEach(([nombre, texto]) => {
      const n = cod.encode(nombre), d = cod.encode(texto);
      const comun = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
      const local = cab(0x04034b50, comun);
      indice.push(cab(0x02014b50, [[20, 2], ...comun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]]), n);
      partes.push(local, n, d);
      pos += local.length + n.length + d.length;
    });
    const largo = indice.reduce((a, b) => a + b.length, 0);
    const todo = partes.concat(indice, cab(0x06054b50, [[0, 2], [0, 2], [archivos.length, 2], [archivos.length, 2], [largo, 4], [pos, 4], [0, 2]]));
    const out = new Uint8Array(todo.reduce((a, b) => a + b.length, 0));
    let p = 0;
    todo.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  }

  /** Una hoja con formato de tabla. columnas: [encabezado, tipo, ancho]; filas: valores en ese orden. */
  function xlsx(hoja, columnas, filas) {
    const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const PAQ = "http://schemas.openxmlformats.org/package/2006/", TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    const ESTILO = { fecha: 1, texto: 2, numero: 0, hora: 3 };
    const textos = new Map();
    let usos = 0;
    const idx = (s) => { usos++; if (!textos.has(s)) textos.set(s, textos.size); return textos.get(s); };
    const celda = (v, c, r, s) => v === null || v === "" ? ""
      : typeof v === "number" ? `<c r="${letra(c)}${r}" s="${s}"><v>${v}</v></c>`
      : `<c r="${letra(c)}${r}" s="${s}" t="s"><v>${idx(v)}</v></c>`;
    const ref = "A1:" + letra(columnas.length - 1) + (filas.length + 1);
    const datos = `<row r="1">${columnas.map((c, i) => celda(c[0], i, 1, 0)).join("")}</row>` +
      filas.map((f, n) => `<row r="${n + 2}">${f.map((v, i) => celda(v, i, n + 2, ESTILO[columnas[i][1]])).join("")}</row>`).join("");
    return zip([
      ["[Content_Types].xml", CAB + `<Types xmlns="${PAQ}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TIPO}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${TIPO}sharedStrings+xml"/><Override PartName="/xl/tables/table1.xml" ContentType="${TIPO}table+xml"/></Types>`],
      ["_rels/.rels", CAB + `<Relationships xmlns="${PAQ}relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", CAB + `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="${xml(hoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", CAB + `<Relationships xmlns="${PAQ}relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
      ["xl/worksheets/sheet1.xml", CAB + `<worksheet xmlns="${NS}" xmlns:r="${REL}"><dimension ref="${ref}"/><sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[2]}" customWidth="1"/>`).join("")}</cols><sheetData>${datos}</sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>`],
      ["xl/worksheets/_rels/sheet1.xml.rels", CAB + `<Relationships xmlns="${PAQ}relationships"><Relationship Id="rId1" Type="${REL}/table" Target="../tables/table1.xml"/></Relationships>`],
      ["xl/tables/table1.xml", CAB + `<table xmlns="${NS}" id="1" name="Tabla1" displayName="Tabla1" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${columnas.length}">${columnas.map((c, i) => `<tableColumn id="${i + 1}" name="${xml(c[0])}"/>`).join("")}</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`],
      ["xl/styles.xml", CAB + `<styleSheet xmlns="${NS}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">${[0, 14, 49, 22].map((n) => `<xf numFmtId="${n}" fontId="0" fillId="0" borderId="0" xfId="0"${n ? ' applyNumberFormat="1"' : ""}/>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ["xl/sharedStrings.xml", CAB + `<sst xmlns="${NS}" count="${usos}" uniqueCount="${textos.size}">${[...textos.keys()].map((s) => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join("")}</sst>`]
    ]);
  }

  window.APP_ARCH = { preparar, filasRec, filasExi, xlsx, COL_REC, COL_EXI };

  /* ---------------- pantalla ---------------- */

  const $ = (id) => document.getElementById(id);
  const FISC = window.APP_FISC;
  if (!FISC || !$("archForm")) return;

  const NOMBRE = "enviarInfo:fisc:archNombre";
  const esc = (s) => xml(s).replace(/'/g, "&#39;");
  let listo = null, turno = 0; // los datos leídos, y el número de lectura vigente

  function limpiar() {
    turno++;
    listo = null;
    $("archResumen").innerHTML = "";
    $("archEstado").textContent = "";
  }

  const textoDias = (dias) => dias.slice(0, 12).map(corta).join(", ") + (dias.length > 12 ? " y " + (dias.length - 12) + " más" : "");

  /** Lo que falta en los datos, con la opción de descargar igual. */
  function pintarAvisos() {
    $("archResumen").innerHTML = `<div class="notice"><strong>Faltan datos en estas fechas:</strong><ul>${listo.avisos.map((a) =>
      `<li>${esc(a.texto)}${a.dias ? ": " + esc(textoDias(a.dias)) : ""}.</li>`).join("")}</ul></div>` +
      (listo.rec.length || listo.exi.length ? '<button id="archIgual" class="button button-light" type="button">Descargar de todas formas</button>' : "");
  }

  function elegido() {
    const conRec = $("archRec").checked, conExi = $("archExi").checked, nombre = $("archNombre").value.trim();
    if (!conRec && !conExi) { FISC.aviso("Elija al menos un archivo.", true); return null; }
    if (conExi && !nombre) { FISC.aviso("Escriba el nombre para «Creado por».", true); $("archNombre").focus(); return null; }
    return { conRec, conExi, nombre };
  }

  async function descargar() {
    const desde = $("archDesde").value, hasta = $("archHasta").value;
    if (!desde || !hasta) return;
    if (desde > hasta) { FISC.aviso("La fecha «Desde» debe ser anterior o igual a «Hasta».", true); return; }
    const que = elegido();
    if (!que) return;
    if (!navigator.onLine) { FISC.aviso("Sin conexión: no se pueden leer los datos ahora.", true); return; }
    const disponibles = FISC.meses();
    if (!disponibles.length) { FISC.aviso("Todavía no se cargan los datos. Intente de nuevo.", true); return; }
    limpiar();
    const mio = turno, claves = [...new Set(diasEntre(desde, hasta).map((f) => f.slice(0, 7)))];
    const meses = {}, fallos = [], avance = FISC.barra("archProgreso", claves.length);
    $("archBoton").disabled = true;
    try {
      let n = 0;
      for (const c of claves) {
        $("archEstado").textContent = "Leyendo " + c.slice(5) + "-" + c.slice(0, 4) + "… (" + (++n) + " de " + claves.length + ")";
        if (!disponibles.some((m) => m.clave === c)) fallos.push({ texto: "El mes " + c + " no está en el Google Sheet: no sale en el Excel" });
        else {
          try { meses[c] = await FISC.datosMes(c); }
          catch (err) { fallos.push({ texto: "No se pudo leer el mes " + c + ": no sale en el Excel" }); }
        }
        if (mio !== turno) return; // cambiaron las fechas mientras se leía
        avance.paso();
      }
      const datos = preparar(meses, desde, hasta);
      listo = Object.assign(datos, { desde, hasta,
        avisos: fallos.concat(datos.avisos.filter((a) => (a.lista === "rec" ? que.conRec : que.conExi))) });
      if (listo.avisos.length) {
        $("archEstado").textContent = "Todavía no se descargó: revise lo que falta.";
        pintarAvisos();
      } else bajar();
    } finally {
      avance.fin();
      $("archBoton").disabled = false;
    }
  }

  function bajar() {
    const que = listo && elegido();
    if (!que) return;
    if (que.nombre) try { localStorage.setItem(NOMBRE, que.nombre); } catch (e) { /* sin espacio */ }
    const rango = " " + corta(listo.desde) + " al " + corta(listo.hasta) + ".xlsx", hechos = [], vacios = [];
    const sacar = (titulo, hoja, cols, filas) => {
      if (!filas.length) { vacios.push(titulo); return; }
      FISC.descargar(titulo + rango, xlsx(hoja, cols, filas));
      hechos.push(titulo + rango + " (" + filas.length + " filas)");
    };
    if (que.conRec) sacar("RECEPCIONES", "Recepciones", COL_REC, filasRec(listo.rec));
    if (que.conExi) sacar("EXISTENCIAS Y DESPACHOS", "Existencias y despachos", COL_EXI, filasExi(listo.exi, listo.consumo, que.nombre, new Date()));
    $("archEstado").textContent = (hechos.length ? "Descargado: " + hechos.join(", ") + "." : "") + (vacios.length ? " Sin datos: " + vacios.join(", ") + "." : "");
  }

  // Por defecto, desde el inicio del mes de ayer hasta ayer: hoy todavía no tiene despachos.
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  const ymd = [ayer.getFullYear(), String(ayer.getMonth() + 1).padStart(2, "0"), String(ayer.getDate()).padStart(2, "0")].join("-");
  $("archDesde").value = ymd.slice(0, 8) + "01";
  $("archHasta").value = ymd;
  try { $("archNombre").value = localStorage.getItem(NOMBRE) || ""; } catch (e) { /* nada */ }

  ["archDesde", "archHasta", "archRec", "archExi"].forEach((id) => $(id).addEventListener("change", limpiar));
  $("archForm").addEventListener("submit", (e) => { e.preventDefault(); descargar(); });
  $("archResumen").addEventListener("click", (e) => { if (e.target.id === "archIgual") bajar(); });
})();
