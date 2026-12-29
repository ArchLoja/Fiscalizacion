/*
 * INFORME DIARIO DE EP PETROECUADOR (escaneado)
 * Entiende las hojas CMP-011 (transferencias), CMP-012 (existencias) y CMP-014
 * (ingresos y egresos) y saca los valores del registro.
 * El informe del día D llena los movimientos de D y el stock inicial de D+1.
 * Un valor queda "ok" solo si se pudo comprobar contra otro dato del mismo informe.
 */
(() => {
  "use strict";

  const limpio = (t) => t.replace(/[^\dA-Za-z.,-]/g, "").replace(/^[.,]+|[.,-]+$/g, "");

  /** Entero con miles: "217.840" → 217840. Tolera letras que el lector confunde con dígitos. */
  function entero(t) {
    let s = limpio(t);
    if (!/\d/.test(s) && !/^[oO]$/.test(s)) return null;
    s = s.replace(/[oOQ]/g, "0").replace(/[lI]/g, "1");
    if (!/^-?(\d{1,3}([.,]\d{3})+|\d{1,4})$/.test(s)) return null;
    return Number(s.replace(/[.,]/g, ""));
  }

  const nums = (l) => l.palabras.map((p) => ({ n: entero(p.t), der: p.x + p.w, caja: p })).filter((x) => x.n !== null);
  const mediana = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const suma = (a) => a.reduce((s, x) => s + x, 0);

  function tipoHoja(texto) {
    const t = texto.toUpperCase();
    if (/CMP.?010|DESPACHOS\s+POR\s+AUTO/.test(t)) return "despachos";
    if (/CONSOLIDADO\s+DE\s+DESPACHOS/.test(t)) return "consolidado";
    // Antes que las ventas: sus filas también traen dos números de 8 dígitos.
    if (/TRANSFERENCIAS\s*TERR|T\s?R\s?A\s?N\s?S\s?F\s?E\s?R\s?E\s?N\s?C\s?I\s?A\s?S\s+T|CMP.?011|SOLIC\W+N?\W*COMPROB/.test(t) && !/ASUNTO/.test(t)) return "transferencias";
    // Lista de ventas: filas con código de cliente y número de control (8 dígitos cada uno).
    if (/NOMBRE\s+DEL\s+CLIENTE/.test(t) || (t.match(/\d{8}\D.*\d{8}/g) || []).length > 4) return "ventas";
    if (/ENTREGAS\s+DIARIAS|DESPACHOS\s+TRANSF|NO\s+HAN\s+SIDO/.test(t)) return "otra";
    // Con el encabezado borroso el título sale con letras cambiadas: también valen otras palabras de la hoja.
    if (/EXISTENCIAS\s+DIARIAS|CMP.?012|TANQUE\s+NUM|DIAR\S{1,4}\s+EN\s+TANQUES/.test(t)) return "existencias";
    if (/REPORTE\s+MENSUAL|CMP.?014|MENSUAL\s+INGRESOS|INGRESOS\s+Y\s+EGRESOS/.test(t)) return "movimiento";
    if (/MEDTRA|MOVIMIENTO\s+DIARIO|CMP.?004/.test(t)) return "otra";
    return "";
  }

  function fechasEn(texto) {
    return Array.from(texto.matchAll(/(?<!\d)(20\d\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g), (m) => m[1] + "-" + m[2] + "-" + m[3]);
  }

  function siguiente(ymd) {
    const d = new Date(ymd + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  /** CMP-014: ingresos (medidores, 60 °F, aforado) y egresos (aforado, medidores, 60 °F). */
  function leerMovimiento(hoja) {
    const texto = hoja.lineas.map((l) => l.texto).join("\n");
    const m = texto.toUpperCase().match(/PRODUCTO\W+(ET|DP|EP|PM)\b/);
    const prod = m ? m[1] : /ETANOL/i.test(texto) ? "ET" : /DIESEL/i.test(texto) ? "DP" : /PREMEZ/i.test(texto) ? "PM" : /ECO/i.test(texto) ? "EP" : "";
    const iTot = hoja.lineas.findIndex((l) => /TOTALE/i.test(l.texto));
    if (!prod || iTot < 0) return null;
    const lt = hoja.lineas[iTot];
    // Inicio de la palabra TOTALES. Una mancha a su izquierda no debe contar, porque correría todas
    // las columnas: se compara con el final de esa palabra y con la fecha del detalle.
    const pt = lt.palabras.find((p) => /TOTA/i.test(p.t)) || lt.palabras[0];
    const pf = hoja.lineas.slice(0, iTot).flatMap((l) => (/PERIODO/i.test(l.texto) ? [] : l.palabras)).find((p) => p.x > 35 && /20\d{6}\W*$/.test(p.t));
    const base = mediana([pt.x, pt.x + pt.w - 4.4].concat(pf ? [pf.x + pf.w - 41.4] : []));
    // Borde derecho de cada columna, en % del ancho, contado desde la palabra TOTALES.
    const COL = [19.5, 27.3, 35, 60.7, 68.6, 76.4];
    const ubicar = (l) => {
      const out = {};
      nums(l).forEach((x) => { const i = COL.findIndex((c) => Math.abs(x.der - base - c) < 2.6); if (i >= 0) out[i] = x; });
      return out;
    };
    const tot = ubicar(lt);
    // El detalle puede tener varias filas (PI, TR…) y solo la primera trae la fecha.
    const iCab = hoja.lineas.findIndex((l) => /PARTIDA|N[UÚ]MERO|MEDIDORES/i.test(l.texto));
    const detalle = hoja.lineas.slice(iCab + 1, iTot).filter((l) => !/[A-Z]{4}/i.test(l.texto)).map(ubicar);
    const cols = COL.map((_, i) => {
      const d = detalle.filter((r) => r[i]).map((r) => r[i].n);
      if (!tot[i]) return d.length === 1 ? { n: d[0], ok: false, caja: detalle.find((r) => r[i])[i].caja } : null;
      return { n: tot[i].n, ok: d.length > 0 && suma(d) === tot[i].n, caja: tot[i].caja };
    });
    return { prod, cols };
  }

  /** CMP-011: volumen a 60 °F recibido, por producto y terminal de origen. */
  function leerTransferencias(hojas) {
    const grupos = [], totales = {};
    let filas = [];
    hojas.forEach((h) => h.lineas.forEach((l) => {
      const t = l.texto.toUpperCase();
      const miles = nums(l).filter((x) => /[.,]\d{3}\D*$/.test(x.caja.t) || x.n >= 1000);
      if (/TOTA/.test(t)) {
        const prod = /PM\b|PREMEZ/.test(t) ? "PM" : "DP";
        const v = nums(l).filter((x) => x.n >= 1000);
        if (v.length < 3) { if (/SUB/.test(t)) filas = []; return; }
        const rec = { n: v[2].n, caja: v[2].caja, pag: h.pag };
        if (/SUB|5UB/.test(t)) {
          const votos = {};
          filas.forEach((f) => { votos[f.cod] = (votos[f.cod] || 0) + 1; });
          const cod = Object.keys(votos).sort((a, b) => votos[b] - votos[a])[0] || "";
          grupos.push({ prod, cod, rec, okFilas: filas.length > 0 && suma(filas.map((f) => f.n)) === rec.n });
          filas = [];
        } else {
          totales[prod] = rec.n;
          // Un solo terminal: la hoja no imprime SUB-TOTAL, el TOTAL es la recepción.
          const cods = [...new Set(filas.map((f) => f.cod))];
          if (cods.length === 1 && !grupos.some((g) => g.prod === prod)) grupos.push({ prod, cod: cods[0], rec, okFilas: suma(filas.map((f) => f.n)) === rec.n });
          filas = [];
        }
        return;
      }
      // El terminal es la última sigla: antes puede estar el "LT" de "DICOSIL CIA. LT".
      const i = l.palabras.map((p) => /^(CU|LT|PT|LI)$/.test(limpio(p.t).toUpperCase())).lastIndexOf(true);
      if (i < 0 || !/20\d{6}/.test(t)) return;
      const corte = l.palabras[i].x;
      const v = miles.filter((x) => x.caja.x > corte && x.n >= 1000);
      filas.push({ cod: limpio(l.palabras[i].t).toUpperCase(), n: v.length >= 3 ? v[2].n : NaN });
    }));
    return { grupos, totales };
  }

  /** CMP-012: totales operativos y el último stock de cada tanque. */
  function leerExistencias(hoja) {
    const L = hoja.lineas;
    const texto = L.map((l) => l.texto).join("\n");
    const etanol = /ETANOL/i.test(texto);
    const op = L.find((l) => /VOLUMEN\s+OPERATIVO/i.test(l.texto));
    const total = L.find((l) => /(STOCK|VOL\S*)\s+TOTAL\s+A/i.test(l.texto));
    const horas = L.map((l) => l.texto).find((t) => /^\W*H\s?O\s?R\s?A/i.test(t)) || "";
    const res = { etanol, soloSeis: (horas.match(/0600/g) || []).length > 3 && !/0[789]\d\d|1\d{3}/.test(horas), fecha: fechasEn(texto)[0] || "", op: op ? nums(op).filter((x) => x.caja.x > 18) : [], total: total ? nums(total).filter((x) => x.caja.x > 18) : [] };
    const pie = L.slice(op ? L.indexOf(op) + 1 : 0);
    const tras = (sigla) => {
      for (const l of pie) {
        const i = l.palabras.findIndex((p) => limpio(p.t).toUpperCase() === sigla);
        if (i < 0) continue;
        const x = nums({ palabras: l.palabras.slice(i + 1, i + 3) })[0];
        if (x) return x;
      }
      return null;
    };
    res.stock = etanol ? { ET: tras("ET") } : { DP: tras("DP"), PM: tras("PM") };
    // "PM" borroso: es el segundo número de la línea del DP.
    if (res.stock.DP && !res.stock.PM) {
      const l = pie.find((q) => q.palabras.includes(res.stock.DP.caja));
      res.stock.PM = (l && nums(l).filter((x) => x.caja.x > res.stock.DP.caja.x && x.n >= 1000)[0]) || null;
    }
    return res;
  }

  /** Dos tanques cuyo volumen operativo suma el total impreso; devuelve su volumen total. */
  function parejaTanques(ex, objetivo, fondo) {
    const n = ex.op.length;
    if (!objetivo) return null;
    for (let i = n - 2; i >= 0; i--) {
      if (ex.op[i].n + ex.op[n - 1].n !== objetivo) continue;
      const par = [ex.op[i], ex.op[n - 1]].map((o) => ex.total.find((t) => Math.abs(t.der - o.der) < 2));
      if (par[0] && par[1]) return par;
    }
    // Si el volumen operativo se leyó mal, vale la pareja de volúmenes totales que suma lo impreso más el fondo.
    const t = ex.total, m = t.length;
    for (let i = m - 2; fondo && i >= 0; i--) if (t[i].n + t[m - 1].n === objetivo + fondo) return [t[i], t[m - 1]];
    return null;
  }

  /** hojas: [{ pag, tipo, lineas: [{ texto, palabras: [{ t, x, y, w, h }] }] }] → { fecha, valores } */
  function interpretar(hojas, fondos) {
    const votos = {};
    hojas.forEach((h) => { if (h.tipo !== "existencias") h.lineas.forEach((l) => fechasEn(l.texto).forEach((f) => { votos[f] = (votos[f] || 0) + 1; })); });
    const orden = Object.keys(votos).sort((a, b) => votos[b] - votos[a]);
    if (!orden.length) return null;
    const fecha = orden[0], manana = siguiente(fecha);
    const avisos = [], valores = [];
    if (orden.some((f) => f !== fecha && votos[f] > 2)) avisos.push("El informe parece traer más de un día. Revise la fecha de cada valor.");
    const pon = (f, seccion, campo, v, pag, ok, parte) => valores.push({ fecha: f, seccion, campo, parte, valor: v.n, caja: v.caja, pag, ok: !!ok });

    const mov = {};
    hojas.filter((h) => h.tipo === "movimiento").forEach((h) => {
      const m = leerMovimiento(h);
      if (m) mov[m.prod] = Object.assign(m, { pag: h.pag });
    });
    const MAPA = {
      ET: ["B", "C", null, "E", "F", null], DP: ["I", null, "K", "L", "M", "O"],
      EP: ["Q", null, null, null, "U", "V"], PM: ["X", null, "Z", "AA", "AB", null]
    };
    Object.keys(MAPA).forEach((p) => MAPA[p].forEach((campo, i) => {
      const v = campo && mov[p] && mov[p].cols[i];
      if (v) pon(fecha, "ingresos", campo, v, mov[p].pag, v.ok);
    }));

    const tr = leerTransferencias(hojas.filter((h) => h.tipo === "transferencias"));
    const REC = { DP: { PT: "L", LT: "M", LI: "N", CU: "O" }, PM: { PT: "Q", LT: "R", LI: "S", CU: "T" } };
    ["DP", "PM"].forEach((p) => {
      const g = tr.grupos.filter((x) => x.prod === p);
      if (!g.length) return;
      const m60 = mov[p] && mov[p].cols[1] && mov[p].cols[1].n;
      let total = suma(g.map((x) => x.rec.n));
      // Un dígito mal leído en un subtotal: lo corrige el total, si las dos hojas lo confirman.
      if (tr.totales[p] && tr.totales[p] === m60 && total !== m60) {
        const mal = g.filter((x) => !x.okFilas && cambios(String(m60 - (total - x.rec.n)), String(x.rec.n)) <= 1);
        if (mal.length === 1) { mal[0].rec.n = m60 - (total - mal[0].rec.n); total = m60; }
      }
      const cuadra = total === tr.totales[p] || total === m60;
      if (!cuadra) avisos.push("Las recepciones de " + (p === "DP" ? "diésel" : "premezcla") + " no suman el total del informe: revise esas casillas.");
      const porCampo = {};
      g.forEach((x) => {
        const campo = REC[p][x.cod];
        if (!campo) { avisos.push("No se reconoció el terminal de una recepción de " + x.rec.n + " gal (página " + x.rec.pag + ")."); return; }
        const a = porCampo[campo];
        if (a) { a.n += x.rec.n; a.ok = a.ok && (x.okFilas || cuadra); }
        else porCampo[campo] = { n: x.rec.n, caja: x.rec.caja, pag: x.rec.pag, ok: x.okFilas || cuadra };
      });
      Object.entries(porCampo).forEach(([c, v]) => pon(fecha, "existencias", c, v, v.pag, v.ok));
    });

    const ex = hojas.filter((h) => h.tipo === "existencias").map((h) => Object.assign(leerExistencias(h), { pag: h.pag }));
    const fondoPM = (fondos && fondos.premezcla) || 6540, fondoET = (fondos && fondos.etanol) || 150;
    const eta = ex.filter((e) => e.etanol).pop();
    const comb = ex.filter((e) => !e.etanol && e.fecha === manana)[0]
      // Fecha ilegible: la del día siguiente es la única con todas las lecturas a las 06:00.
      || ex.filter((e) => !e.etanol && !e.fecha && e.soloSeis)[0];
    if (comb) {
      const { DP, PM } = comb.stock;
      const o = comb.op.map((x) => x.n);
      // Un dígito mal leído en el total de PM: lo corrigen los dos tanques si sus dos filas concuerdan.
      const ult = (a) => (a.length > 1 ? a[a.length - 2].n + a[a.length - 1].n : NaN);
      const s2 = ult(comb.op);
      if (PM && s2 !== PM.n && s2 + fondoPM === ult(comb.total) && cambios(String(s2), String(PM.n)) <= 1) PM.n = s2;
      if (DP) pon(manana, "existencias", "B", DP, comb.pag, o.length > 2 && o[0] + o[1] === DP.n);
      const par = PM && parejaTanques(comb, PM.n, fondoPM);
      const okC = par && par[0].n + par[1].n === PM.n + fondoPM;
      if (PM) pon(manana, "existencias", "D", PM, comb.pag, !!par);
      if (par) par.forEach((v, i) => pon(manana, "ecopais", "C", v, comb.pag, okC, i));
    } else avisos.push("No se encontró la hoja de existencias del día siguiente (diésel y premezcla).");
    if (eta) {
      const ET = eta.stock.ET, par = ET && parejaTanques(eta, ET.n, fondoET);
      const okG = par && par[0].n + par[1].n === ET.n + fondoET;
      if (ET) pon(manana, "existencias", "F", ET, eta.pag, !!par);
      if (par) par.forEach((v, i) => pon(manana, "ecopais", "G", v, eta.pag, okG, i));
    } else avisos.push("No se encontró la hoja de existencias de etanol.");
    // Lo que el informe siempre trae y no se pudo leer.
    const faltan = [];
    const falta = (f, seccion, campo, parte) => {
      if (!valores.some((v) => v.fecha === f && v.seccion === seccion && v.campo === campo && v.parte === parte)) faltan.push({ fecha: f, seccion, campo, parte });
    };
    Object.values(MAPA).forEach((cs) => cs.forEach((c) => c && falta(fecha, "ingresos", c)));
    ["B", "D", "F"].forEach((c) => falta(manana, "existencias", c));
    ["C", "G"].forEach((c) => [0, 1].forEach((i) => falta(manana, "ecopais", c, i)));
    ["DP", "PM"].forEach((p) => {
      if (!tr.grupos.some((g) => g.prod === p)) avisos.push("No se leyeron las recepciones de " + (p === "DP" ? "diésel" : "premezcla") + ". Si hubo, escríbalas en su pestaña.");
    });
    if (faltan.length) avisos.push(faltan.length + " casilla(s) no se pudieron leer: salen vacías para que las escriba.");
    return { fecha, manana, valores, avisos, faltan };
  }

  /* ---------------- despachos a clientes ---------------- */

  const lineaMedia = (l) => l.palabras.reduce((s, p) => s + p.y + p.h / 2, 0) / (l.palabras.length || 1);

  /** Los despachos salen por compartimentos: diésel en múltiplos de 495 y Ecopaís de ~493,15 galones a 60 °F. */
  const posible = (n, prod) => n > 0 && (prod === "DIESEL" ? n % 495 === 0 : Math.abs(n / 493.15 - Math.round(n / 493.15)) * 493.15 < 3);

  /** Si ninguna lectura es posible, busca el valor posible que difiere en un solo dígito. */
  function reparar(n, prod) {
    const s = String(n), out = new Set();
    for (let i = 0; i < s.length; i++) {
      for (let d = 0; d < 10; d++) out.add(Number(s.slice(0, i) + d + s.slice(i + 1)));
      out.add(Number(s.slice(0, i) + s.slice(i + 1)));
    }
    return Array.from(out).filter((x) => x !== n && String(x).length >= 3 && posible(x, prod));
  }

  /** Elige una lectura por fila para que la suma dé el total impreso. */
  function cuadrar(filas, prod, totales) {
    const lote = filas.filter((f) => f.prod === prod);
    lote.forEach((f) => {
      const buenas = f.lecturas.filter((n) => posible(n, prod));
      f.opciones = Array.from(new Set(buenas.length ? buenas : f.lecturas.flatMap((n) => reparar(n, prod)).concat(f.lecturas)));
      f.gal = f.opciones[0];
      f.duda = !buenas.length || buenas.length > 1;
    });
    if (!lote.length) return true;
    const da = () => totales.includes(suma(lote.map((f) => f.gal)));
    if (da()) return true;
    const dudosas = lote.filter((f) => f.opciones.length > 1).slice(0, 8);
    const probar = (i) => {
      if (i === dudosas.length) return da();
      for (const n of dudosas[i].opciones.slice(0, 5)) { dudosas[i].gal = n; if (probar(i + 1)) return true; }
      dudosas[i].gal = dudosas[i].opciones[0];
      return false;
    };
    return probar(0);
  }

  /** Filas de la lista de ventas cuyos galones no se distinguieron: el lector las vuelve a leer ampliadas. */
  function filasDudosas(hoja) {
    return leerVentas([hoja]).filas.filter((f) => f.cod && !f.lecturas.some((n) => posible(n, f.prod)));
  }

  function leerVentas(hojas) {
    const filas = [], totales = { ECOPAIS: [], DIESEL: [] };
    const control = (t) => (limpio(t).match(/(?:^|\D)(\d{8})$/) || limpio(t).match(/^(\d{8})/) || [])[1];
    // Una fila: código de cliente · galones (Extra o Diésel, según la columna) · control
    const partir = (l) => {
      const ps = l.palabras.filter((p) => /\d/.test(p.t));
      const ic = ps.findIndex((p, i) => p.x > 30 && control(p.t));
      if (ic < 0) return null;
      const g = ps.slice(0, ic).filter((p) => p.x > 15).map((p) => ({ p, n: entero(p.t.replace(/[^\d.,]/g, "")) })).filter((x) => x.n >= 100).pop();
      const cod = ps.find((p) => p.x < 12 && /\d{8}/.test(p.t));
      return { ctrl: Number(control(ps[ic].t)), ic: ps[ic], cod: cod ? cod.t.match(/\d{8}/)[0] : "", g: g || null, y: lineaMedia(l) };
    };
    hojas.forEach((h) => {
      const deTira = h.tira.map(partir).filter(Boolean), deTexto = h.lineas.map((l) => Object.assign(partir(l) || {}, { l, y: lineaMedia(l) }));
      // Segunda lectura de las filas dudosas.
      deTira.concat(deTexto).forEach((x) => {
        const e = x.ic && (h.extra || []).find((q) => Math.abs(q.y - x.y) < 0.6);
        if (e) x.g = { p: e.caja, n: e.n };
      });
      const usadas = new Set();
      // Las columnas de texto se ubican desde donde empieza el código de control (mide 5,4 % del ancho): la hoja puede venir corrida.
      const inicios = deTira.concat(deTexto.filter((x) => x.ic)).map((x) => x.ic.x);
      const borde = (inicios.length ? mediana(inicios) : 38.1) + 5.4;
      const textos = (l) => l.palabras.map((p) => {
        // El lector a veces pega el código con el nombre: "16631135LOS".
        const m = p.x < borde - 1 && p.x + p.w > borde + 0.5 && p.t.match(/^\W*\d{8}\W*([^\d\W].*)$/);
        return m ? { t: m[1], x: borde } : p;
      }).filter((p) => p.x >= borde - 1);
      const fila = (a, b) => {
        const base = a || b, g = (a && a.g) || (b && b.g);
        const nombre = b ? textos(b.l).filter((p) => p.x < borde + 28).map((p) => p.t).join(" ") : "";
        const com = b ? textos(b.l).filter((p) => p.x >= borde + 28).map((p) => p.t).join(" ") : "";
        if (!g && !base.cod) return; // filas vacías del final (#N/D)
        const der = g ? g.p.x + g.p.w : 0;
        filas.push({
          y: base.y, alto: base.ic.h, fin: base.ic.x,
          pag: h.pag, ctrl: base.ctrl, cod: (a && a.cod) || (b && b.cod) || "", nombre, com, caja: g ? g.p : base.ic,
          prod: g ? (base.ic.x - der > 10 ? "ECOPAIS" : "DIESEL") : "",
          lecturas: Array.from(new Set([a && a.g && a.g.n, b && b.g && b.g.n].filter(Boolean)))
        });
      };
      deTira.forEach((a) => {
        const b = deTexto.filter((x) => Math.abs(x.y - a.y) < 0.6).sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y))[0];
        if (b) usadas.add(b);
        fila(a, b);
      });
      deTexto.forEach((b) => { if (b.ctrl && !usadas.has(b)) fila(null, b); });
      [h.lineas, h.tira].forEach((L) => L.forEach((l) => {
        const v = nums(l).filter((x) => x.n >= 1000);
        const esTotal = /^\W*TOTAL/i.test(l.texto) || (L === h.tira && v.length === 2 && l.palabras.length <= 3 && v[1].der < 38 && v[0].caja.x > 12);
        if (esTotal && v.length >= 2) { totales.ECOPAIS.push(v[0].n); totales.DIESEL.push(v[1].n); }
      }));
    });
    // Un control mal leído queda lejos de los demás: no sirve para buscar saltos.
    const medio = filas.map((f) => f.ctrl).sort((a, b) => a - b)[Math.floor(filas.length / 2)];
    filas.forEach((f) => { if (Math.abs(f.ctrl - medio) > 300) f.ctrl = 0; });
    return { filas, totales };
  }

  /** CMP-010: transferencias a estaciones propias, con total por producto al final. */
  function leerDespachos(hojas) {
    const filas = [], totales = { ECOPAIS: [], DIESEL: [] };
    let destino = "", resumen = false;
    hojas.forEach((h) => h.lineas.forEach((l) => {
      const t = l.texto.toUpperCase();
      const r = t.match(/RECEPTOR\W*(?:[A-Z0-9]{1,3}\s+)?(.*)$/);
      if (r) { destino = r[1].trim(); return; }
      if (/TOTAL\s+DESPACHOS/.test(t)) { resumen = true; return; }
      const v = nums(l).filter((x) => x.n >= 100 && /[.,]\d{3}/.test(x.caja.t) || (x.n >= 100 && x.caja.x > 85));
      const prod = /\bEP\b|ECO\s?PA/.test(t) ? "ECOPAIS" : /\bDP\b|DIESEL|^\W*20\d{7}\W+D\w\b/.test(t) ? "DIESEL" : "";
      if (resumen) { if (prod && v.length) totales[prod].push(v[v.length - 1].n); return; }
      if (!prod || !/20\d{6}/.test(t) || !/20\d{7}/.test(t.slice(0, 16)) || !v.length) return;
      const fin = v[v.length - 1];
      filas.push({ pag: h.pag, ctrl: 0, cod: "", nombre: destino, com: "EP PETROECUADOR", transferencia: true, prod, caja: fin.caja, lecturas: Array.from(new Set([fin.n, v[0].n])) });
    }));
    return { filas, totales };
  }

  /* Parecido entre el nombre del documento y el de la hoja */
  const RUIDO = new Set("ESTACION ESTCION EST SERVICIO SERVIC SERV SER SE ES EDS E S DE DEL LA LAS LOS EL Y PROF CANTON GASOLINERA PETROCOMERCIAL PCO CIA LTDA SA SAS A C N GNRAL".split(" "));
  const COMS = [["PYS", /PETROLEOS\s*Y|PYS|P\s?&\s?S|P\s?Y\s?S/], ["EP", /EP\s*PETROEC|PETROECUADOR/], ["PRIMAX", /PRI\w?AX/], ["TERPEL", /TERPEL/], ["PDV", /PDV/], ["MASGAS", /MASGAS/],
    ["PETROLRIOS", /PETROLR/], ["VEPAMIL", /VEPAMIL/], ["SECSA", /SECSA/], ["CLYAN", /CLYAN/], ["PETROCEANO", /PETROC[EO]/], ["PARCESHI", /PARCESHI/], ["FUEL", /FUEL/], ["SERVIOIL", /SERVIOIL/], ["CORPETROLSA", /PETROLSA/]];
  const plano = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const comercial = (t) => (COMS.find((c) => c[1].test(plano(t))) || [""])[0];

  function piezas(nombre) {
    const t = plano(nombre).replace(/\bG\W?A\W?D\b\.?|\bGOB\w*\W+AUT\w*\W+DES\w*\W+(MUN\w*)?/g, " MUNICIPIO ").replace(/(&|\b8\b)?\W*COMPA\S*/g, " ").replace(/\bIII\b/g, "3").replace(/\b(II|IL|LL)\b/g, "2").replace(/SINDICATO|\bSIN\b/g, " SINDICATO ");
    return Array.from(new Set(t.split(/[^A-Z0-9]+/).filter((x) => x && !RUIDO.has(x))));
  }

  function cambios(a, b) { // letras distintas entre dos palabras (Levenshtein)
    let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const sig = [i];
      for (let j = 1; j <= b.length; j++) sig[j] = Math.min(fila[j] + 1, sig[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      fila = sig;
    }
    return fila[b.length];
  }

  /** "PLAZA GAS / LAS PITAS": basta con que coincida uno de los dos nombres. */
  function parecidoNombre(a, nombre) {
    const partes = nombre.split("/").map(piezas).filter((p) => p.join("").length > 3);
    return Math.max(parecido(a, piezas(nombre)), ...(partes.length > 1 ? partes.map((p) => parecido(a, p) * 0.97) : [0]));
  }

  function parecido(a, b) {
    if (!a.length || !b.length) return 0;
    // Nombre pegado por el lector: "SANISIDRO" = "SAN ISIDRO"
    if (a.join("") === b.join("")) return 1;
    let pts = 0;
    const libres = b.slice();
    a.forEach((x) => {
      let mejor = 0, k = -1;
      libres.forEach((y, i) => {
        const corto = Math.min(x.length, y.length);
        const v = x === y ? 1 : corto >= 4 && (x.startsWith(y) || y.startsWith(x)) ? 0.92 : corto >= 6 && cambios(x, y) === 1 ? 0.75 : corto >= 7 && cambios(x, y) === 2 ? 0.65 : corto >= 6 && (x.includes(y) || y.includes(x)) ? 0.7 : 0;
        if (v > mejor) { mejor = v; k = i; }
      });
      if (k >= 0) { pts += mejor; libres.splice(k, 1); }
    });
    return 2 * pts / (a.length + b.length);
  }

  /** Busca el destino de la hoja; seguro = coincide bien y no hay otro parecido. */
  function buscarDestino(f, destinos) {
    const a = piezas(f.nombre), com = comercial(f.com);
    const notas = destinos.filter((d) => (f.transferencia ? d.transferencia : !d.transferencia) && (!com || comercial(d.com) === com))
      .map((d) => ({ d, n: parecidoNombre(a, d.nombre) - (d.tipo === "industriales" ? 0.02 : 0) })).sort((x, y) => y.n - x.n);
    const [m, s] = notas;
    if (!m || m.n < 0.45) return { d: null, seguro: false };
    // Una estación y un cliente industrial pueden llamarse igual: manda la estación.
    const rival = s && !(s.d.tipo !== m.d.tipo && Math.abs(s.n - m.n) < 0.03) ? s.n : 0;
    return { d: m.d, seguro: m.n >= 0.62 && m.n - rival >= 0.1 };
  }

  /** destinos: [{ clave, tipo, nombre, com, transferencia, filas }] */
  // Clientes cuyo nombre solo cambia en un palito ("II" / "III"): los distingue el código impreso.
  const CODIGOS = { 13010056: "REINA DEL CISNE 2", 13010421: "REINA DEL CISNE III" };

  /** A qué cliente va cada código. El código manda; si sus filas traen nombres distintos, queda por confirmar. */
  function porCodigoCliente(xs, id, destinos, aprendidos) {
    const fijo = (aprendidos && aprendidos[id] && destinos.find((d) => d.clave === aprendidos[id])) || (CODIGOS[id] && destinos.find((d) => d.nombre.trim().toUpperCase() === CODIGOS[id]));
    if (fijo) return { d: fijo, seguro: true, fijo: true };
    const votos = {};
    xs.forEach(({ r }) => { if (r.d) { const v = votos[r.d.clave] = votos[r.d.clave] || { r, n: 0 }; v.n += r.seguro ? 1 : 0.4; if (r.seguro) v.r = r; } });
    const orden = Object.values(votos).sort((a, b) => b.n - a.n);
    if (!orden.length) return { d: null, seguro: false };
    const choca = orden.filter((v) => v.r.seguro).length > 1;
    return { d: orden[0].r.d, seguro: orden[0].r.seguro && !choca, motivo: choca ? "El mismo código sale con dos nombres: revise el cliente" : "" };
  }

  function interpretarDespachos(hojas, destinos, aprendidos) {
    const de = (t) => hojas.filter((h) => h.tipo === t);
    if (!de("ventas").length && !de("despachos").length) return null;
    const votos = {};
    de("consolidado").concat(de("despachos")).forEach((h) => h.lineas.forEach((l) => fechasEn(l.texto).forEach((f) => { votos[f] = (votos[f] || 0) + 1; })));
    const fecha = Object.keys(votos).sort((a, b) => votos[b] - votos[a])[0] || "";
    const avisos = [];
    const v = leerVentas(de("ventas")), t = leerDespachos(de("despachos"));

    // El consolidado repite los totales y separa el diésel industrial.
    const cons = {};
    de("consolidado").forEach((h) => h.lineas.forEach((l) => {
      const xs = nums(l).filter((q) => q.n >= 1000 && /[.,]\d{3}$/.test(limpio(q.caja.t)));
      const m = l.texto.toUpperCase();
      // El volumen viene impreso dos veces: vale la lectura que sea un despacho posible.
      const x = xs.find((q) => posible(q.n, /ETANOL|EXTRA/.test(m) ? "ECOPAIS" : "DIESEL")) || xs[0];
      if (!x || !/GALS|DOLARES/.test(m)) return;
      const k = (/ETANOL|EXTRA/.test(m) ? "ECOPAIS" : "DIESEL") + (/INDU|PETR|ELEC/.test(m) ? "_IND" : "");
      cons[k] = (cons[k] || 0) + x.n;
    }));
    const impreso = v.totales.DIESEL.slice();
    ["ECOPAIS", "DIESEL"].forEach((p) => { if (cons[p]) v.totales[p].push(cons[p] + (cons[p + "_IND"] || 0)); });

    const cuadra = {};
    const NOMBRE = { ECOPAIS: "Ecopaís", DIESEL: "diésel" };
    const avisar = (tipo, t, prod) => avisos.push({ tipo, t, prod });
    const quien = (f) => (f.ctrl || "?") + (f.nombre ? " (" + f.nombre.replace(/[^\p{L}\d)]+$/u, "") + ")" : "");
    [["v", v, "ventas"], ["t", t, "transferencias"]].forEach(([k, lote, que]) => ["ECOPAIS", "DIESEL"].forEach((p) => {
      cuadra[k + p] = cuadrar(lote.filas, p, lote.totales[p]);
    }));
    // Una sola fila sin galones y un solo producto que no suma: lo que falta para el total es esa fila.
    const sin = v.filas.filter((f) => !f.prod);
    const cojos = ["ECOPAIS", "DIESEL"].filter((p) => !cuadra["v" + p]);
    if (sin.length === 1 && cojos.length === 1) {
      const p = cojos[0], s = suma(v.filas.filter((f) => f.prod === p).map((f) => f.gal));
      const falta = v.totales[p].map((x) => x - s).find((x) => x < 20000 && posible(x, p));
      if (falta) {
        Object.assign(sin[0], { prod: p, gal: falta, duda: true, deducido: true });
        cuadra["v" + p] = true;
        avisar("deducido", "No se distinguieron los galones del control n.º " + quien(sin[0]) + ". Por el total del documento serían " + falta + " de " + NOMBRE[p] + ": compruébelo en el papel.");
      }
    }
    [["v", v, "ventas"], ["t", t, "transferencias"]].forEach(([k, lote, que]) => ["ECOPAIS", "DIESEL"].forEach((p) => {
      const s = suma(lote.filas.filter((f) => f.prod === p).map((f) => f.gal));
      if (!cuadra[k + p]) avisar("suma", "Las " + que + " de " + NOMBRE[p] + " suman " + s + (lote.totales[p].length ? " y el total impreso es " + lote.totales[p][0] : " y no se pudo leer el total") + ": compare los galones con el papel.", p);
    }));
    const ilegibles = v.filas.filter((f) => !f.prod);
    if (ilegibles.length) avisar("control", "Sin galones legibles, control n.º " + ilegibles.map(quien).join(", ") + ".");
    const cs = v.filas.map((f) => f.ctrl).filter(Boolean), huecos = [];
    for (let n = Math.min(...cs); n < Math.max(...cs); n++) if (!cs.includes(n)) huecos.push(n);
    if (huecos.length > v.filas.length - cs.length) avisar("control", "No se leyó el control n.º " + huecos.slice(0, 10).join(", ") + ".");

    // Un viaje por fila, agrupado por cliente. El mismo código comparte destino.
    const grupos = [];
    const porCodigo = {};
    v.filas.concat(t.filas).filter((f) => f.prod || f.cod).forEach((f) => {
      const id = f.transferencia ? "t:" + piezas(f.nombre).join(" ") : f.cod || "n:" + piezas(f.nombre).join(" ");
      (porCodigo[id] = porCodigo[id] || []).push({ f, r: buscarDestino(f, destinos) });
    });
    const codigos = Object.entries(porCodigo).map(([id, xs]) => ({ id, xs, r: porCodigoCliente(xs, id, destinos, aprendidos) }));
    codigos.forEach(({ id, xs, r }) => {
      // Dos códigos claramente distintos no son el mismo cliente: se dejan aparte para que se confirmen.
      const otro = r.d && !r.fijo && codigos.find((c) => c.id !== id && c.r.d === r.d && /^\d{8}$/.test(c.id + "") && /^\d{8}$/.test(id) && (cambios(c.id, id) > 1 || (c.xs.length > 1 && xs.length > 1)));
      const clave = (r.d ? r.d.clave : "?" + id) + (otro ? "#" + id : "");
      const seguro = r.seguro && !otro;
      xs.forEach(({ f }) => {
        let g = grupos.find((x) => x.clave === clave);
        if (!g) grupos.push(g = { clave, id, destino: r.d, seguro: true, motivo: "", nombre: f.nombre, nombres: [], com: f.com, transferencia: !!f.transferencia, viajes: { ECOPAIS: [], DIESEL: [] }, ok: { ECOPAIS: true, DIESEL: true }, deducido: {}, ver: { ECOPAIS: [], DIESEL: [] } });
        g.seguro = g.seguro && seguro;
        g.nombres.push(f.nombre);
        if (!seguro) g.motivo = g.motivo || r.motivo || (otro ? "Otro código (" + otro.id + ") sale con este mismo nombre: revise el cliente" : "");
        const donde = { pag: f.pag, caja: f.caja, gal: f.gal || "" };
        if (!f.prod) { // fila sin galones: se marca donde falta
          ["ECOPAIS", "DIESEL"].forEach((p) => { if (!cuadra["v" + p]) { g.ok[p] = false; g.ver[p].push(donde); } });
          return;
        }
        g.viajes[f.prod].push(f.gal);
        g.ver[f.prod].push(donde);
        if (f.deducido) g.deducido[f.prod] = true;
        // Si no suma, se marcan las filas dudosas; si no hay ninguna, no se da por comprobada ninguna (null).
        if (!cuadra[(f.transferencia ? "t" : "v") + f.prod] && g.ok[f.prod] !== false) g.ok[f.prod] = f.duda ? false : null;
      });
    });
    // El nombre que se muestra es el de la fila mejor leída.
    grupos.forEach((g) => {
      if (!g.destino) return;
      const nota = (n) => parecidoNombre(piezas(n), g.destino.nombre);
      g.nombre = g.nombres.sort((x, y) => nota(y) - nota(x))[0];
    });
    // Comprobación del reparto: el diésel de clientes industriales tiene su propio total.
    if (cons.DIESEL_IND) {
      const ind = suma(grupos.filter((g) => g.destino && g.destino.tipo === "industriales").map((g) => suma(g.viajes.DIESEL)));
      // Si el consolidado se leyó mal, vale la diferencia entre el total impreso de ventas y el diésel no industrial.
      if (ind !== cons.DIESEL_IND && !impreso.some((x) => x - cons.DIESEL === ind)) avisar("industrial", "El diésel industrial suma " + ind + " y el consolidado dice " + cons.DIESEL_IND + ": revise a qué cliente se asignó cada despacho.");
    }
    return { fecha, grupos, avisos, sumas: { cons, v: v.totales, t: t.totales }, filas: v.filas.concat(t.filas) };
  }

  const api = { tipoHoja, filasDudosas, posible, interpretar, interpretarDespachos, comercial, entero };
  if (typeof module !== "undefined") module.exports = api; else window.INFORME = api;
})();
