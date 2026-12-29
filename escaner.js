/*
 * DOCUMENTO ESCANEADO
 * Lee un PDF o una foto dentro del navegador (el archivo no se envía a ningún lado),
 * reconoce si es MOVIMIENTOS LA TOMA o DESPACHO DIARIO y muestra los valores para revisarlos.
 * Las librerías (pdf.js y tesseract.js) están en vendor/ y se cargan al primer uso.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const base = new URL("./vendor/", document.currentScript.src).href;
  const LADO_MAX = 2600; // píxeles del lado mayor al leer la página

  let doc = null;       // { paginas, dibujar(n, giro) }
  let pagina = 1, giro = 0, zoom = 1, turno = 0;
  let lector = null, pdfjs = null;
  let alQuitar = () => {}; // libera la espera de la fecha si se quita el documento
  let informe = null;   // informe de EP Petroecuador que se está leyendo o revisando

  /* ---------------- librerías ---------------- */

  function cargarScript(src) {
    return new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => { s.remove(); mal(new Error("No se pudo cargar el lector. Revise la conexión.")); };
      document.head.appendChild(s);
    });
  }

  async function obtenerPdfjs() {
    if (!pdfjs) {
      pdfjs = await import(base + "pdfjs/pdf.min.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = base + "pdfjs/pdf.worker.min.mjs";
    }
    return pdfjs;
  }

  async function crearLector() {
    if (!window.Tesseract) await cargarScript(base + "tesseract/tesseract.min.js");
    const w = await window.Tesseract.createWorker("spa", 1, {
      workerPath: base + "tesseract/worker.min.js",
      corePath: base + "tesseract",
      langPath: base + "tesseract",
      logger: alAvanzar
    });
    return w;
  }

  function obtenerLector() {
    if (!lector) lector = crearLector().catch((e) => { lector = null; throw e; });
    return lector;
  }

  /* ---------------- documento ---------------- */

  function lienzo(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.round(w);
    c.height = Math.round(h);
    return c;
  }

  async function abrirPdf(archivo) {
    const lib = await obtenerPdfjs();
    const pdf = await lib.getDocument({
      data: new Uint8Array(await archivo.arrayBuffer()),
      wasmUrl: base + "pdfjs/wasm/", standardFontDataUrl: base + "pdfjs/standard_fonts/", isEvalSupported: false
    }).promise;
    return {
      paginas: pdf.numPages,
      cerrar: () => pdf.loadingTask.destroy(),
      async dibujar(n, g, lado) {
        const pag = await pdf.getPage(n);
        const rot = (pag.rotate + g) % 360;
        const v1 = pag.getViewport({ scale: 1, rotation: rot });
        const v = pag.getViewport({ scale: (lado || LADO_MAX) / Math.max(v1.width, v1.height), rotation: rot });
        const canvas = lienzo(v.width, v.height);
        await pag.render({ canvas, canvasContext: canvas.getContext("2d"), viewport: v }).promise;
        return { canvas };
      }
    };
  }

  async function abrirImagen(archivo) {
    let img;
    try { img = await createImageBitmap(archivo); }
    catch (e) { throw new Error("No se pudo abrir la imagen. Use JPG, PNG o PDF."); }
    return {
      paginas: 1,
      cerrar: () => img.close(),
      async dibujar(n, g) {
        const k = Math.min(2, LADO_MAX / Math.max(img.width, img.height));
        const w = img.width * k, h = img.height * k, girada = g % 180 !== 0;
        const canvas = lienzo(girada ? h : w, girada ? w : h);
        const ctx = canvas.getContext("2d");
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(g * Math.PI / 180);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        return { canvas };
      }
    };
  }

  /** Borra guiones y signos "=" (manchas muy planas): las filas de rayas tapan la fila de al lado. */
  function quitarRayas(tinta, w, h) {
    const alto = Math.max(6, Math.round(Math.max(w, h) / 380)), visto = new Uint8Array(w * h), pila = [];
    for (let i = 0; i < tinta.length; i++) {
      if (!tinta[i] || visto[i]) continue;
      let x0 = w, x1 = 0, y0 = h, y1 = 0;
      const mancha = [];
      visto[i] = 1;
      pila.push(i);
      while (pila.length) {
        const k = pila.pop(), x = k % w, y = (k - x) / w;
        mancha.push(k);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, n = ny * w + nx;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && tinta[n] && !visto[n]) { visto[n] = 1; pila.push(n); }
        }
      }
      if (y1 - y0 < alto && x1 - x0 >= 2.2 * (y1 - y0 + 1) && x1 - x0 > alto) mancha.forEach((k) => { tinta[k] = 0; });
    }
  }

  /** Copia en blanco y negro sin las líneas de las tablas, que confunden al lector. */
  function limpiar(canvas, borde) {
    const w = canvas.width, h = canvas.height;
    const px = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const gris = new Uint8Array(w * h);
    for (let i = 0; i < gris.length; i++) gris[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
    // Umbral según el brillo de alrededor: tolera sombras y papel gris.
    const suma = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let fila = 0;
      for (let x = 0; x < w; x++) {
        fila += gris[y * w + x];
        suma[(y + 1) * (w + 1) + x + 1] = suma[y * (w + 1) + x + 1] + fila;
      }
    }
    const r = Math.round(Math.max(w, h) / 80), tinta = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const media = (suma[y1 * (w + 1) + x1] - suma[y0 * (w + 1) + x1] - suma[y1 * (w + 1) + x0] + suma[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        if (gris[y * w + x] < media * 0.86) tinta[y * w + x] = 1;
      }
    }
    quitarRayas(tinta, w, h);
    // Líneas: tramos rectos mucho más largos que un trazo de letra (algo torcidas también).
    const borrar = new Uint8Array(w * h), minimo = Math.round(Math.max(w, h) / 30);
    const tramos = (n, m, en) => {
      for (let a = 0; a < n; a++) {
        let ini = -1;
        for (let b = 0; b <= m; b++) {
          if (b < m && tinta[en(a, b)]) { if (ini < 0) ini = b; continue; }
          if (ini >= 0 && b - ini >= minimo) for (let k = ini; k < b; k++) borrar[en(a, k)] = 1;
          ini = -1;
        }
      }
    };
    tramos(h, w, (y, x) => y * w + x);
    tramos(w, h, (x, y) => y * w + x);
    if (borde) { // tablas: también el filo de la línea, que se pega a los números
      const filo = borrar.slice();
      for (let y = borde; y < h - borde; y++) for (let x = borde; x < w - borde; x++) {
        if (filo[y * w + x]) for (let d = -borde; d <= borde; d++) borrar[(y + d) * w + x] = borrar[y * w + x + d] = 1;
      }
    }
    const out = lienzo(w, h), ctx = out.getContext("2d"), img = ctx.createImageData(w, h);
    for (let i = 0; i < tinta.length; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = tinta[i] && !borrar[i] ? 0 : 255;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  /** Lee la imagen y devuelve sus líneas; cada palabra con su caja en % de la página. */
  async function leerLineas(canvas, modo, limpia) {
    return reconocer(limpia || limpiar(canvas), modo, "", 0, 1);
  }

  /** Lista de ventas: se lee entera y otra vez solo las columnas de números. */
  async function leerTabla(canvas, alMedio) {
    const limpia = limpiar(canvas, 3), a = 0.03, b = 0.45;
    const lineas = await leerLineas(canvas, "6", limpia);
    alMedio();
    const tira = lienzo(limpia.width * (b - a), limpia.height);
    tira.getContext("2d").drawImage(limpia, -limpia.width * a, 0);
    const hoja = { lineas, tira: await reconocer(tira, "6", "0123456789.", a, b - a), extra: [] };
    for (const f of INF.filasDudosas(hoja).slice(0, 12)) {
      const e = await releerFila(limpia, canvas, f);
      if (e) hoja.extra.push(e);
    }
    return hoja;
  }

  /** Lee otra vez, ampliada, la parte de los galones de una fila. Solo vale si sale un despacho posible. */
  async function releerFila(limpia, original, f) {
    const x0 = 0.13, x1 = f.fin / 100 - 0.004, alto = Math.max(f.alto, 0.8) * 1.7 / 100, y0 = Math.max(0, f.y / 100 - alto / 2);
    if (x1 <= x0) return null;
    for (const [origen, k] of [[limpia, 2], [original, 2], [limpia, 3]]) {
      const c = lienzo(origen.width * (x1 - x0) * k, origen.height * alto * k), ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(origen, origen.width * x0, origen.height * y0, origen.width * (x1 - x0), origen.height * alto, 0, 0, c.width, c.height);
      const ps = (await reconocer(c, "7", "0123456789.", x0, x1 - x0)).flatMap((l) => l.palabras);
      for (const p of ps.reverse()) {
        const n = INF.entero(p.t);
        if (n >= 100 && (INF.posible(n, "DIESEL") || INF.posible(n, "ECOPAIS"))) return { y: f.y, n, caja: Object.assign(p, { y: (y0 + p.y / 100 * alto) * 100, h: p.h * alto }) };
      }
    }
    return null;
  }

  async function reconocer(canvas, modo, permitidos, desde, parte) {
    const w = await obtenerLector();
    await w.setParameters({ tessedit_pageseg_mode: modo, tessedit_char_whitelist: permitidos });
    const r = await w.recognize(canvas, {}, { text: false, blocks: true });
    const lineas = [];
    (r.data.blocks || []).forEach((b) => b.paragraphs.forEach((p) => p.lines.forEach((l) => lineas.push({
      texto: l.text.trim(),
      palabras: l.words.map((x) => ({
        t: x.text, conf: x.confidence,
        x: (desde + x.bbox.x0 / canvas.width * parte) * 100, y: x.bbox.y0 / canvas.height * 100,
        w: (x.bbox.x1 - x.bbox.x0) / canvas.width * parte * 100, h: (x.bbox.y1 - x.bbox.y0) / canvas.height * 100
      }))
    }))));
    return lineas;
  }

  /** ¿El texto va de lado? Compara cuánto varía la tinta entre filas y entre columnas. */
  function textoDeLado(canvas) {
    const k = 700 / Math.max(canvas.width, canvas.height), c = lienzo(canvas.width * k, canvas.height * k);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(limpiar(canvas), 0, 0, c.width, c.height); // sin rayas ni bordes
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const filas = new Float64Array(c.height), cols = new Float64Array(c.width);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const v = 255 - px[(y * c.width + x) * 4]; filas[y] += v / c.width; cols[x] += v / c.height; }
    const cambio = (a) => { let s = 0; for (let i = 1; i < a.length; i++) s += (a[i] - a[i - 1]) ** 2; return s / a.length; };
    return cambio(cols) > cambio(filas);
  }

  function encabezado(canvas) {
    const c = lienzo(canvas.width, canvas.height * 0.27);
    c.getContext("2d").drawImage(canvas, 0, 0);
    return c;
  }

  const textoDe = (lineas) => lineas.map((l) => l.texto).join("\n");

  /* ---------------- pantalla ---------------- */

  function estado(texto, error) {
    $("escEstado").textContent = texto;
    $("escEstado").classList.toggle("bad-text", !!error);
    $("escProgreso").classList.add("hidden");
  }

  // Barra de progreso (0 a 1). El tramo es la parte de la barra que ocupa la lectura en curso.
  let avanzado = 0, tramo = [0, 0];

  function pintarAvance(p) {
    avanzado = Math.max(avanzado, Math.min(1, p)); // nunca retrocede
    const n = Math.round(avanzado * 100);
    $("escBarra").value = n;
    $("escPorcentaje").textContent = n + " %";
  }

  function avance(desde, hasta, texto) {
    if (texto) estado(texto);
    tramo = [desde, hasta];
    $("escProgreso").classList.remove("hidden");
    pintarAvance(desde);
  }

  /** Avisos de tesseract: carga del lector y lectura de cada imagen. */
  function alAvanzar(m) {
    if ($("escProgreso").classList.contains("hidden")) return;
    const partes = { "loading tesseract core": [0, 0.4], "loading language traineddata": [0.4, 0.9], "initializing api": [0.9, 1], "recognizing text": [0, 1] }[m.status];
    if (!partes) return;
    const k = partes[0] + (partes[1] - partes[0]) * (m.progress || 0);
    pintarAvance(tramo[0] + (tramo[1] - tramo[0]) * k);
  }

  async function mostrarPagina() {
    if (informe && informe.items) {
      const n = pagina;
      pagina = 0;
      await verEnDocumento({ pag: n, caja: { x: 0, y: 0, w: 0, h: 0 } });
      pintarMarcas(null);
      return;
    }
    const mio = ++turno;
    $("escPagina").textContent = "Página " + pagina + " de " + doc.paginas;
    $("escAnterior").disabled = pagina <= 1;
    $("escSiguiente").disabled = pagina >= doc.paginas;
    try {
      const { canvas } = await doc.dibujar(pagina, giro);
      if (mio !== turno) return;
      $("escHoja").innerHTML = "";
      $("escHoja").appendChild(canvas);
    } catch (e) {
      if (mio === turno) estado("No se pudo abrir la página: " + e.message, true);
    }
  }

  function ajustarZoom(z) {
    zoom = Math.min(4, Math.max(1, z));
    $("escHoja").style.width = zoom * 100 + "%";
  }

  async function abrir(archivo) {
    quitar();
    const mio = ++turno;
    $("escPanel").classList.remove("hidden");
    $("escNombre").textContent = archivo.name;
    avanzado = 0;
    avance(0, 0.02, "Abriendo el documento…");
    try {
      const nuevo = await (/pdf$/i.test(archivo.type) || /\.pdf$/i.test(archivo.name) ? abrirPdf(archivo) : abrirImagen(archivo));
      if (mio !== turno) { nuevo.cerrar(); return; }
      doc = nuevo;
      if (await leerInforme(mio) || mio !== turno) return;
      await mostrarPagina();
      estado("No se reconoció el documento. Suba el PDF escaneado completo de MOVIMIENTOS LA TOMA o de DESPACHO DIARIO.", true);
    } catch (e) {
      if (mio === turno) estado("No se pudo abrir: " + (e.name === "PasswordException" ? "el PDF tiene contraseña." : e.message), true);
    }
  }

  function quitar() {
    turno++;
    alQuitar();
    alQuitar = () => {};
    if (doc) doc.cerrar();
    doc = null;
    cerrarInforme();
    pagina = 1;
    giro = 0;
    ajustarZoom(1);
    $("escHoja").innerHTML = "";
    marcados = [];
    pintarValores(null);
    delete $("escHoja").dataset.lista;
    $("escPanel").classList.add("hidden");
  }

  /* ---------------- informe de EP Petroecuador ---------------- */

  const FISC = window.APP_FISC, INF = window.INFORME;
  const escH = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fechaCorta = (f) => f.split("-").reverse().join("/");

  function cerrarInforme() {
    informe = null;
    $("escInforme").innerHTML = "";
    $("escPanel").classList.remove("informe");
  }

  /** Si el documento es el informe diario, lo lee completo y muestra la revisión. */
  async function leerInforme(mio) {
    const vigente = () => mio === turno;
    const cancelable = () => { if (!vigente()) throw new Error("cancelado"); };
    try {
      informe = { leyendo: true };
      avance(0.02, 0.1, "Preparando el lector… la primera vez tarda un poco.");
      await obtenerLector();
      cancelable();
      const hojas = [], giros = {};
      let ultimo = 270, deLado = false;
      for (let n = 1; n <= doc.paginas; n++) {
        // La lectura va del 10 % al 95 %, en partes iguales por página.
        const enPagina = (k) => 0.1 + 0.85 * (n - 1 + k) / doc.paginas;
        avance(enPagina(0), enPagina(0), "Leyendo el documento… página " + n + " de " + doc.paginas);
        let { canvas } = await doc.dibujar(n, 0);
        cancelable();
        const lado = textoDeLado(canvas);
        if (n === 1) deLado = lado;
        // Cada hoja puede venir derecha o de lado: se prueba hasta reconocer el encabezado.
        const orden = lado ? [ultimo, (ultimo + 180) % 360] : [0, ultimo, (ultimo + 180) % 360];
        let tipo = "", cab = "";
        for (const [i, g] of orden.entries()) {
          if (g) canvas = (await doc.dibujar(n, g)).canvas;
          cancelable();
          $("escHoja").innerHTML = "";
          $("escHoja").appendChild(canvas);
          $("escPagina").textContent = "Página " + n + " de " + doc.paginas;
          avance(enPagina(0.1 + 0.1 * i), enPagina(0.2 + 0.1 * i));
          cab = textoDe(await leerLineas(encabezado(canvas), "6"));
          cancelable();
          tipo = INF.tipoHoja(cab);
          giros[n] = g;
          if (tipo) { if (g) ultimo = g; break; }
        }
        if (!tipo) giros[n] = lado ? ultimo : 0;
        if (n === 2 && !hojas.length && !tipo) { informe = null; giro = deLado ? ultimo : 0; return false; }
        if (!tipo || tipo === "otra") continue;
        // De las existencias de diésel y premezcla solo sirve la del día siguiente.
        const f = (cab.match(/PROCESO\D{0,6}(20\d{6})/i) || [])[1];
        if (tipo === "existencias" && !/ETANOL/i.test(cab)) {
          const previas = hojas.filter((h) => h.tipo !== "existencias").map((h) => textoDe(h.lineas)).join("\n").match(/20\d{6}/g) || [];
          if (f && previas.includes(f)) continue;
        }
        const hoja = { pag: n, tipo };
        const ventas = tipo === "ventas";
        avance(enPagina(0.4), enPagina(ventas ? 0.7 : 1));
        if (ventas) {
          const grande = (await doc.dibujar(n, giros[n], 3507)).canvas;
          cancelable();
          Object.assign(hoja, await leerTabla(grande, () => { if (vigente()) avance(enPagina(0.7), enPagina(1)); }));
        } else hoja.lineas = await leerLineas(canvas, "6");
        cancelable();
        hojas.push(hoja);
      }
      giro = 0;
      let r = INF.interpretar(hojas, FISC.fondos());
      if (!r || !r.valores.length) r = null;
      const previo = INF.interpretarDespachos(hojas, [], {});
      const fecha = (r && r.fecha) || (previo && previo.grupos.length ? previo.fecha || await pedirFecha(mio) : "");
      if (!fecha) { if (!vigente()) return true; informe = null; return false; }
      if (!vigente()) return true;
      avance(0.96, 1, "Comparando con el Google Sheet…");
      await FISC.preparar(fecha);
      cancelable();
      const destinos = FISC.destinos(fecha), d = INF.interpretarDespachos(hojas, destinos, FISC.aprendidos());
      if (d && d.grupos.length) {
        r = r || { fecha, valores: [], avisos: [], faltan: [] };
        r.despachos = d;
        r.destinos = destinos;
      }
      if (!r) { informe = null; return false; }
      if (!r.despachos || !r.valores.length) FISC.documento(r.despachos ? "despachos" : "movimientos");
      r.giros = giros;
      informe = r;
      pintarInforme();
      return true;
    } catch (e) {
      if (!vigente()) return true;
      informe = null;
      throw e;
    }
  }

  /** Si la fecha del documento no se pudo leer, se pide antes de seguir. */
  function pedirFecha(mio) {
    estado("No se pudo leer la fecha del documento.", true);
    $("escInforme").innerHTML = '<form id="escFecha" class="form-row"><label class="field"><span>Fecha del documento</span><input type="date" required></label><button class="button button-primary" type="submit">Continuar</button></form>';
    return new Promise((ok) => {
      alQuitar = () => ok("");
      $("escFecha").addEventListener("submit", (e) => {
        e.preventDefault();
        const f = mio === turno ? e.target.querySelector("input").value : "";
        $("escInforme").innerHTML = "";
        ok(f);
      });
    });
  }

  // Lo que el informe no trae impreso: se deja la casilla para escribirlo.
  const A_MANO = (r) => [
    { fecha: r.manana, seccion: "existencias", campo: "H", obligatorio: "FLOTANTE DIESEL" }, { fecha: r.manana, seccion: "existencias", campo: "J", obligatorio: "FLOTANTE PREMEZCLA" },
    { fecha: r.fecha, seccion: "ecopais", campo: "O", obligatorio: "ETANOL de VOLUMEN ACCULOAD" }
  ].concat(["L", "M", "N", "O", "Q", "R", "S", "T"]
    .filter((c) => !r.valores.some((v) => v.fecha === r.fecha && v.seccion === "existencias" && v.campo === c))
    .map((campo) => ({ fecha: r.fecha, seccion: "existencias", campo, recepcion: true })));

  function pintarInforme() {
    const r = informe;
    const diario = r.valores.length > 0;
    const items = !diario ? [] : r.valores.concat(r.faltan.map((x) => Object.assign({ mano: true, falta: true, valor: "" }, x)), A_MANO(r).map((x) => Object.assign({ mano: true, valor: "" }, x)));
    r.items = items;
    const cerrado = (f) => !FISC.registro(f, "existencias");
    const casilla = (it, c, conFecha) => {
      const reg = FISC.registro(it.fecha, it.seccion) || {};
      let prev = reg[it.campo];
      if (it.parte !== undefined) prev = Array.isArray(prev) ? prev[it.parte] : "";
      it.prev = prev === "" || prev == null ? "" : Number(prev);
      const nota = it.falta ? "⚠ No se pudo leer: escríbalo" : it.obligatorio ? (it.prev === "" ? "Obligatorio: escríbalo para poder guardar" : "No viene impreso") : it.recepcion ? "No salió en el informe: escríbalo solo si hubo" : it.mano ? "No viene impreso: escríbalo" : it.ok ? "✓ Comprobado" : "⚠ Revise con el documento";
      return `<label class="field"><span>${escH(c.etiqueta)}${it.parte === undefined ? "" : " · tanque " + (it.parte + 1)}${conFecha && it.fecha !== r.fecha ? " · " + fechaCorta(it.fecha) : ""}</span>
          <input type="number" step="any" inputmode="decimal" data-item="${items.indexOf(it)}" class="${it.falta ? "inf-duda" : it.mano ? "" : it.ok ? "inf-ok" : "inf-duda"}" value="${escH(it.valor)}" ${cerrado(it.fecha) ? "disabled" : ""}>
          <small>${nota}${it.prev !== "" && it.prev !== it.valor ? " · Guardado: <strong>" + escH(it.prev) + "</strong>" : ""}</small></label>`;
    };
    // Las fórmulas no se envían: las calcula la hoja al guardar, por eso no se muestra el valor de antes.
    const soloVer = (c, reg) => `<div class="field solo-ver"><span>${escH(c.etiqueta)}</span><output>${c.calculado ? "—" : escH(FISC.formato(reg[c.id], c.formato))}</output>
          <small>${c.calculado ? "Se actualizará" : FISC.formato(reg[c.id]) === "—" ? "Vacío en la hoja" : "Ya guardado en la hoja"}</small></div>`;
    // Una tarjeta por grupo: el stock inicial es del día siguiente y lleva su fecha; lo demás es del día del informe.
    const hojasInforme = () => {
      const hojas = FISC.secciones().map((sec) => {
        const reg = FISC.registro(r.fecha, sec.id) || {};
        const de = (c) => items.filter((it) => it.seccion === sec.id && it.campo === c.id).sort((a, b) => (a.parte || 0) - (b.parte || 0));
        const tarjetas = sec.tarjetas.map((t) => {
          const otroDia = t.grupos.every((g) => g.columnas.every((c) => de(c).some((it) => it.fecha === r.manana)));
          const grupos = t.grupos.map((g) => (g.titulo === t.titulo ? "" : `<h5>${escH(g.titulo)}</h5>`) +
            `<div class="group-grid">${g.columnas.map((c) => de(c).map((it) => casilla(it, c, !otroDia)).join("") || soloVer(c, reg)).join("")}</div>`).join("");
          return `<article class="tarjeta"><h4>${escH(t.titulo)}${otroDia ? " · " + fechaCorta(r.manana) : ""}</h4>${grupos}</article>`;
        }).join("");
        return tarjetas && `<h4 class="hoja-titulo">${escH(sec.titulo)}</h4><div class="tarjetas">${tarjetas}</div>`;
      }).join("");
      const avisos = [r.fecha, r.manana].filter(cerrado).map((f) => `<div class="notice">El ${fechaCorta(f)} no está abierto para registrar en el Google Sheet: lo de ese día no se guardará.</div>`).join("");
      return `<h3>Informe · ${fechaCorta(r.fecha)}</h3><p class="muted-small">El stock inicial y el flotante son del ${fechaCorta(r.manana)}.</p>${avisos}${hojas}`;
    };
    const dudas = r.valores.filter((v) => !v.ok).length;
    $("escInforme").innerHTML = `
      <div id="infVeredicto" role="status"></div>
      ${r.avisos.map((a) => `<div class="notice">⚠️ ${escH(a)}</div>`).join("")}
      ${diario ? hojasInforme() : ""}
      ${r.despachos ? htmlDespachos(r) : ""}
      <div class="form-actions">
        <button id="infGuardar" class="button button-primary" type="button" ${[r.fecha, r.manana].some((f) => f && FISC.registro(f, "existencias")) ? "" : "disabled"}>Guardar todo</button>
        <button id="infCancelar" class="button button-outline" type="button">Cancelar</button>
      </div>`;
    $("escPanel").classList.add("informe");
    if (r.despachos) sumarDespachos();
    pintarVeredicto();
    if (!diario) {
      const gs = r.despachos.grupos, viajes = gs.reduce((s, g) => s + g.viajes.ECOPAIS.length + g.viajes.DIESEL.length, 0);
      const rev = gs.filter((g) => !g.seguro || PRODS.some(([p]) => g.ok[p] === false || g.deducido[p]));
      estado("Despachos del " + fechaCorta(r.fecha) + ": " + viajes + " viajes de " + gs.length + " clientes, " + (rev.length ? rev.length + " por revisar." : r.despachos.avisos.length ? "revise los avisos." : "todos comprobados.") + " Toque una casilla para verla en el documento.");
      const g = rev[0] || gs[0];
      verGrupo(g);
      return;
    }
    estado("Informe del " + fechaCorta(r.fecha) + ": " + r.valores.length + " valores leídos, " + (dudas ? dudas + " por revisar." : "todos comprobados.") + " Toque una casilla para verla en el documento.");
    const primero = r.valores.find((v) => !v.ok) || r.valores[0];
    verEnDocumento(primero);
  }

  const PRODS = Object.entries(window.APP_NOMBRES.productos);
  const miles = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 });

  function htmlDespachos(r) {
    const d = r.despachos, abierto = !!FISC.registro(r.fecha, "existencias");
    const opciones = (g) => {
      const grupo = (titulo, lista) => `<optgroup label="${titulo}">${lista.map((x) => `<option value="${escH(x.clave)}"${g.destino && g.destino.clave === x.clave ? " selected" : ""}>${escH(x.etiqueta)}</option>`).join("")}</optgroup>`;
      return `<option value="">— Elija el cliente —</option>` + (g.transferencia ? "" : grupo("Gasolineras", r.destinos.filter((x) => x.tipo === "gasolineras" && !x.transferencia))) +
        grupo("Transferencias", r.destinos.filter((x) => x.transferencia)) + (g.transferencia ? "" : grupo("Industriales", r.destinos.filter((x) => x.tipo === "industriales")));
    };
    const tarjeta = (g) => {
      const i = d.grupos.indexOf(g);
      const casilla = ([p, nombre]) => {
        const v = g.viajes[p];
        return `<label class="field"><span>${nombre}</span>
          <input type="text" inputmode="decimal" data-desp="${i}" data-prod="${p}" value="${v.join(" + ")}" ${abierto ? "" : "readonly"}>
          <small></small></label>`;
      };
      return `<div class="inf-desp${g.seguro ? "" : " dudoso"}">
        <label class="field"><span>${escH(g.nombre.replace(/[^\p{L}\d)]+$/u, ""))}</span>
          <select data-cliente="${i}" class="${g.seguro ? "" : "inf-duda"}">${opciones(g)}</select>
          <small>${g.seguro ? "" : "⚠ " + escH(g.motivo || "Revise que sea este cliente") + (g.destino ? ` <button type="button" class="enlace" data-bien="${i}">Sí, es este</button>` : "")}</small></label>
        ${PRODS.map(casilla).join("")}</div>`;
    };
    const tipoDe = (g) => g.transferencia ? "Transferencias" : g.destino && g.destino.tipo === "industriales" ? "Clientes industriales" : "Gasolineras";
    return `${d.avisos.map((a, i) => `<div class="notice" data-aviso="${i}">⚠️ ${escH(a.t)}</div>`).join("")}
      <h3>Despachos · ${fechaCorta(r.fecha)}</h3>
      ${abierto ? "" : '<div class="notice">Ese día no está abierto para registrar en el Google Sheet: puede revisarlo, pero no guardarlo.</div>'}
      <p id="infSumas" class="muted-small"></p>
      ${["Gasolineras", "Transferencias", "Clientes industriales"].map((t) => {
        const gs = d.grupos.filter((g) => tipoDe(g) === t).sort((a, b) => a.seguro - b.seguro);
        return gs.length ? `<fieldset class="group"><legend>${t} (${gs.length})</legend>${gs.map(tarjeta).join("")}</fieldset>` : "";
      }).join("")}
      <div id="infResumen"></div>`;
  }

  // Código y nombre de cada comercializadora, como salen impresos en el documento.
  const COMERCIALIZADORAS = { EP: ["01", "PETROECUADOR"], PYS: ["02", "PETRÓLEOS Y SERVICIOS"], PETROLRIOS: ["08", "PETROLRIOS"], PRIMAX: ["19", "PRIMAX"], SERVIOIL: ["20", "SERVIOIL"], PDV: ["22", "PDV"], VEPAMIL: ["30", "VEPAMIL"],
    PETROCEANO: ["35", "PETROCEANO"], MASGAS: ["53", "MASGAS"], SECSA: ["61", "SECSA"], CORPETROLSA: ["72", "CORPETROLSA"], PARCESHI: ["83", "PARCESHI"], CLYAN: ["91", "CLYAN WORLD"], TERPEL: ["96", "TERPEL"], FUEL: ["7009", "FUEL POWER"] };

  /** Al final, lo vendido por cada comercializadora y el resumen de los despachos, con lo que hay en pantalla. */
  function pintarResumen() {
    const caja = $("escInforme"), coms = {}, ventas = {}, transf = {};
    PRODS.forEach(([p]) => { ventas[p] = transf[p] = 0; });
    informe.despachos.grupos.forEach((g, i) => {
      const dest = informe.destinos.find((x) => x.clave === caja.querySelector(`[data-cliente="${i}"]`).value);
      PRODS.forEach(([p, nombre], orden) => {
        const gal = (FISC.leerSuma(caja.querySelector(`[data-desp="${i}"][data-prod="${p}"]`).value) || []).reduce((a, x) => a + x, 0);
        if (!gal) return;
        // Las transferencias no son ventas: van aparte, igual que en el papel.
        if (dest ? dest.transferencia : g.transferencia) { transf[p] += gal; return; }
        ventas[p] += gal;
        const com = (dest && dest.com) || g.com, id = INF.comercial(com) || com.trim().toUpperCase() || "SIN COMERCIALIZADORA";
        const c = coms[id] = coms[id] || { cod: "", nombre: id, lineas: {} };
        if (COMERCIALIZADORAS[id]) [c.cod, c.nombre] = COMERCIALIZADORAS[id];
        const seg = dest && dest.tipo === "industriales" ? dest.segmento || "INDUSTRIAL" : "";
        const l = c.lineas[orden + seg] = c.lineas[orden + seg] || { etiqueta: nombre + (seg ? " · " + seg : ""), gal: 0 };
        l.gal += gal;
      });
    });
    const tarjetas = Object.values(coms).sort((a, b) => (Number(a.cod) || Infinity) - (Number(b.cod) || Infinity) || a.nombre.localeCompare(b.nombre)).map((c) =>
      `<article class="tarjeta"><h4>${c.cod ? "(" + c.cod + ") " : ""}${escH(c.nombre)}</h4>${Object.keys(c.lineas).sort().map((k) =>
        `<div class="kv"><span class="kv-label">${escH(c.lineas[k].etiqueta)}</span><span class="kv-value">${miles.format(c.lineas[k].gal)}</span></div>`).join("")}</article>`).join("");
    $("infResumen").innerHTML = `<h3>Resumen · vendido por comercializadora (galones)</h3><div class="tarjetas">${tarjetas}
      <article class="tarjeta"><h4>RESUMEN DE LOS DESPACHOS</h4><div class="tabla-resumen"><table>
        <thead><tr><th>Producto</th><th>Ventas</th><th>Transf.</th><th>Total</th></tr></thead>
        <tbody>${PRODS.map(([p, nombre]) => `<tr><td>${nombre}</td><td>${miles.format(ventas[p])}</td><td>${miles.format(transf[p])}</td><td><strong>${miles.format(ventas[p] + transf[p])}</strong></td></tr>`).join("")}</tbody>
      </table></div></article></div>`;
  }

  /** ¿Lo que hay en pantalla de ese producto da el total impreso? */
  function cuadraEnPantalla(p) {
    const d = informe.despachos, de = (k) => (d.sumas[k][p].length ? d.sumas[k][p] : [0]);
    let s = 0;
    $("escInforme").querySelectorAll(`[data-prod="${p}"]`).forEach((i) => { s += (FISC.leerSuma(i.value) || []).reduce((a, x) => a + x, 0); });
    return de("v").some((a) => de("t").some((b) => Math.abs(a + b - s) < 0.5));
  }

  /** ¿Esa casilla sigue por revisar? Deja de estarlo cuando se corrige y la suma da el total. */
  function casillaDudosa(g, i, p) {
    const inp = $("escInforme").querySelector(`[data-desp="${i}"][data-prod="${p}"]`);
    if (g.deducido[p]) return !(g.comprobado || {})[p] && inp.value.trim() === g.viajes[p].join(" + ");
    return g.ok[p] === false && !cuadraEnPantalla(p);
  }

  /** Pone al día las casillas marcadas y los avisos con lo que hay en pantalla. */
  function repasarDespachos() {
    const d = informe.despachos, caja = $("escInforme"), cuadra = {};
    PRODS.forEach(([p]) => { cuadra[p] = cuadraEnPantalla(p); });
    d.grupos.forEach((g, i) => PRODS.forEach(([p]) => {
      const inp = caja.querySelector(`[data-desp="${i}"][data-prod="${p}"]`), duda = casillaDudosa(g, i, p);
      const prev = g.destino ? (g.destino.dia[p] || []).filter((x) => x !== 0) : [];
      inp.classList.toggle("inf-duda", duda);
      inp.classList.toggle("inf-ok", !duda && cuadra[p] && inp.value.trim() !== "");
      const nota = (prev.length ? "Guardado: <strong>" + prev.join(" + ") + "</strong> " : "") + (!duda ? "" : g.deducido[p] ? `⚠ Calculado con el total: compruébelo en el papel <button type="button" class="enlace" data-bien="${i}" data-de="${p}">Está bien</button>` : "⚠ Revise");
      const small = inp.parentElement.querySelector("small");
      if (small.dataset.nota !== nota) { small.innerHTML = nota; small.dataset.nota = nota; }
    }));
    const ind = d.grupos.reduce((s, g, i) => {
      const dest = informe.destinos.find((x) => x.clave === caja.querySelector(`[data-cliente="${i}"]`).value);
      return s + (dest && dest.tipo === "industriales" ? (FISC.leerSuma(caja.querySelector(`[data-desp="${i}"][data-prod="DIESEL"]`).value) || []).reduce((a, x) => a + x, 0) : 0);
    }, 0);
    d.pendientes = d.avisos.filter((a, i) => {
      const listo = a.tipo === "suma" ? cuadra[a.prod] : a.tipo === "control" ? PRODS.every(([p]) => cuadra[p]) : a.tipo === "industrial" ? ind === d.sumas.cons.DIESEL_IND
        : !d.grupos.some((g, k) => PRODS.some(([p]) => g.deducido[p] && casillaDudosa(g, k, p)));
      caja.querySelector(`[data-aviso="${i}"]`).classList.toggle("hidden", listo);
      return !listo;
    }).length;
    pintarResumen();
  }

  /** Suma lo que hay en pantalla y lo compara con los totales impresos. */
  function sumarDespachos() {
    const d = informe.despachos, partes = [];
    PRODS.forEach(([p, nombre]) => {
      let s = 0;
      $("escInforme").querySelectorAll(`[data-prod="${p}"]`).forEach((i) => { s += (FISC.leerSuma(i.value) || []).reduce((a, x) => a + x, 0); });
      const hay = (k) => d.filas.some((f) => !!f.transferencia === (k === "t"));
      const total = ["v", "t"].filter(hay).reduce((a, k) => a + (d.sumas[k][p][0] || NaN), 0);
      partes.push(`${nombre}: <strong>${miles.format(s)}</strong> gal` + (isNaN(total) ? "" : Math.abs(total - s) < 0.5 ? " ✓ igual al documento" : ` ⚠ el documento dice ${miles.format(total)}`));
    });
    $("infSumas").innerHTML = partes.join(" · ");
    repasarDespachos();
  }

  /** Casillas obligatorias (FLOTANTE y ETANOL Accuload) sin escribir y que tampoco están ya en la hoja. Pinta su tarjeta de rojo. */
  function obligatoriasVacias() {
    const todas = Array.from($("escInforme").querySelectorAll("input[data-item]")).filter((inp) => informe.items[inp.dataset.item].obligatorio);
    const vacias = todas.filter((inp) => !inp.disabled && inp.value.trim() === "" && informe.items[inp.dataset.item].prev === "");
    todas.forEach((inp) => {
      inp.classList.toggle("inf-falta", vacias.includes(inp));
      const tarjeta = inp.closest(".tarjeta");
      tarjeta.classList.toggle("obligatoria", vacias.some((v) => tarjeta.contains(v)));
    });
    return vacias;
  }

  const nombresDe = (vacias) => vacias.map((inp) => { const it = informe.items[inp.dataset.item]; return it.obligatorio + " del " + fechaCorta(it.fecha); }).join(", ");

  /** Dice arriba, en una frase, si lo que hay en pantalla cuadra con el escaneado o qué falta revisar. */
  function pintarVeredicto() {
    const r = informe, caja = $("escInforme"), mal = [], bien = [];
    const plural = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
    const vacias = obligatoriasVacias(), pendiente = vacias.length > 0;
    let tocadas = 0;
    if (r.valores.length) {
      let dudas = 0, sinLeer = 0;
      caja.querySelectorAll("input[data-item]").forEach((inp) => {
        const it = r.items[inp.dataset.item], vacia = inp.value.trim() === "";
        if (it.obligatorio) return;
        if (it.recepcion) { if (!vacia) tocadas++; return; }
        if (vacia) sinLeer++;
        else if (it.falta || Number(inp.value) !== it.valor) tocadas++;
        else if (!it.ok) dudas++;
      });
      if (sinLeer) mal.push(plural(sinLeer, "casilla vacía", "casillas vacías"));
      if (dudas) mal.push(plural(dudas, "valor sin comprobar", "valores sin comprobar"));
      bien.push(plural(r.valores.length, "valor leído", "valores leídos"));
    }
    if (r.despachos) {
      const d = r.despachos;
      let clientes = 0, viajes = 0;
      d.grupos.forEach((g, i) => {
        if (!caja.querySelector(`[data-cliente="${i}"]`).value || !(g.seguro || g.visto)) clientes++;
        PRODS.forEach(([p]) => {
          viajes += g.viajes[p].length;
          if (caja.querySelector(`[data-desp="${i}"][data-prod="${p}"]`).value.trim() !== g.viajes[p].join(" + ")) tocadas++;
        });
      });
      if (clientes) mal.push(plural(clientes, "cliente por confirmar", "clientes por confirmar"));
      PRODS.forEach(([p, nombre]) => {
        if (!cuadraEnPantalla(p)) mal.push("los galones de " + nombre + " no suman el total del documento");
      });
      bien.push(plural(viajes, "viaje", "viajes") + " de " + plural(d.grupos.length, "cliente", "clientes"));
    }
    const avisos = r.avisos.length + (r.despachos ? r.despachos.pendientes : 0);
    if (avisos) mal.push(plural(avisos, "aviso", "avisos") + " más abajo");
    const el = $("infVeredicto"), ok = !mal.length;
    el.className = "veredicto " + (pendiente ? "falta" : ok && !tocadas ? "bien" : "revisar");
    el.innerHTML = (pendiente ? `<strong>⛔ No se puede guardar: ${vacias.length === 1 ? "falta 1 casilla" : "faltan " + vacias.length + " casillas"} por escribir</strong><span>En rojo: ${nombresDe(vacias)}. Si no hay, escriba 0.</span>` : "") +
      (ok && !tocadas ? `<strong>${pendiente ? "Lo impreso sí cuadra con el escaneado" : "✅ Todo está bien: cuadra con el escaneado"}</strong><span>${bien.join(" y ")}, comprobados con los totales del mismo documento.</span>`
      : ok ? `<strong>✏️ Lo leído cuadra, pero usted cambió o escribió ${plural(tocadas, "casilla", "casillas")}</strong><span>Compare ${tocadas === 1 ? "esa casilla" : "esas casillas"} con el papel antes de guardar.</span>`
      : `<strong>⚠️ Todavía no guarde: falta revisar</strong><span>${mal.join(" · ")}.</span>`);
  }

  /** Arma los cambios por tipo, o devuelve un error para mostrar. */
  function cambiosDespachos() {
    const r = informe, porCelda = {}, res = { gasolineras: [], industriales: [], reemplaza: 0, dudas: 0, error: "" };
    if (!FISC.registro(r.fecha, "existencias")) return res;
    r.despachos.grupos.forEach((g, i) => {
      const dest = r.destinos.find((x) => x.clave === $("escInforme").querySelector(`[data-cliente="${i}"]`).value);
      let algo = false;
      PRODS.forEach(([p, nombre]) => {
        const inp = $("escInforme").querySelector(`[data-desp="${i}"][data-prod="${p}"]`);
        if (!inp.value.trim()) return;
        const v = FISC.leerSuma(inp.value);
        if (!v || v.some((x) => !(x > 0))) { res.error = res.error || "Revise los galones de " + g.nombre + "."; return; }
        if (!dest) { res.error = res.error || "Elija el cliente de " + g.nombre + "."; return; }
        if (!dest.filas[p]) { res.error = res.error || dest.nombre + " no tiene fila de " + nombre + " en la hoja."; return; }
        algo = true;
        if (casillaDudosa(g, i, p) && inp.value === g.viajes[p].join(" + ")) res.dudas++;
        const k = dest.clave + "|" + p;
        porCelda[k] = porCelda[k] || { dest, p, viajes: [] };
        porCelda[k].viajes.push(...v);
      });
      if (algo && dest && !g.seguro && !g.visto) res.dudas++;
    });
    if (!res.dudas) PRODS.forEach(([p]) => { if (!cuadraEnPantalla(p)) res.dudas++; });
    const igual = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    Object.values(porCelda).forEach(({ dest, p, viajes }) => {
      const prev = (dest.dia[p] || []).filter((x) => x !== 0);
      if (igual(prev, viajes)) return;
      if (prev.length) res.reemplaza++;
      res[dest.tipo].push({ fila: dest.filas[p], producto: p, viajes, cliente: dest.nombre + "|" + dest.com });
    });
    return res;
  }

  // Lo que está marcado en el documento: una casilla puede sumar varios despachos, incluso de páginas distintas.
  let marcados = [];

  /** Marca todos los despachos de un cliente (o de una de sus casillas) y se ubica en el primero. */
  function verGrupo(g, p) {
    // Una casilla sin valores muestra los del otro producto, para ubicar al cliente en el papel.
    const lista = p && g.ver[p].length ? g.ver[p] : g.ver.ECOPAIS.length && p !== "DIESEL" ? g.ver.ECOPAIS : g.ver.DIESEL.length ? g.ver.DIESEL : g.ver.ECOPAIS;
    if (lista.length) verEnDocumento(lista[0], lista);
  }

  /** Encima del documento, un botón por cada valor que se suma. */
  function pintarValores(actual) {
    const caja = $("escValores"), varios = marcados.length > 1;
    caja.classList.toggle("hidden", !varios);
    if (!varios) { caja.innerHTML = ""; return; }
    const total = marcados.reduce((s, x) => s + (Number(x.gal) || 0), 0);
    caja.innerHTML = `<span>${marcados.length} despachos · suman <strong>${miles.format(total)}</strong></span>` +
      marcados.map((x, i) => `<button type="button" data-valor="${i}" class="${x === actual ? "actual" : ""}">${x.gal ? miles.format(x.gal) : "sin leer"} · pág. ${x.pag}</button>`).join("");
  }

  function pintarMarcas(actual) {
    const hoja = $("escHoja");
    let foco = null;
    hoja.querySelectorAll(".esc-marca").forEach((m) => m.remove());
    marcados.filter((x) => x.pag === pagina).forEach((x) => {
      const m = document.createElement("div"), c = x.caja;
      m.className = "esc-marca" + (marcados.length > 1 && x === actual ? " actual" : "");
      Object.assign(m.style, { left: c.x - 0.4 + "%", top: c.y - 0.5 + "%", width: c.w + 0.8 + "%", height: c.h + 1 + "%" });
      hoja.appendChild(m);
      if (x === actual) foco = m;
    });
    pintarValores(actual);
    return foco;
  }

  async function verEnDocumento(it, lista) {
    if (!it || !it.caja || !doc) return;
    if (it.caja.w) marcados = lista || [it];
    const mio = ++turno, hoja = $("escHoja");
    if (pagina !== it.pag || hoja.dataset.lista !== String(it.pag)) {
      const { canvas } = await doc.dibujar(it.pag, (informe.giros[it.pag] + giro) % 360);
      if (mio !== turno) return;
      pagina = it.pag;
      hoja.innerHTML = "";
      hoja.appendChild(canvas);
      hoja.dataset.lista = String(it.pag);
      $("escPagina").textContent = "Página " + pagina + " de " + doc.paginas;
      $("escAnterior").disabled = pagina <= 1;
      $("escSiguiente").disabled = pagina >= doc.paginas;
    }
    if (zoom < 2) ajustarZoom(2);
    const m = pintarMarcas(it);
    if (!m) return;
    const visor = hoja.parentElement;
    visor.scrollTo({ left: m.offsetLeft - visor.clientWidth / 2, top: m.offsetTop - visor.clientHeight / 2 });
  }

  async function guardarInforme() {
    const envios = {};
    let cambia = 0, dudas = 0, mal = false;
    $("escInforme").querySelectorAll("input[data-item]").forEach((inp) => {
      if (inp.disabled) return;
      const it = informe.items[inp.dataset.item];
      if (inp.validity.badInput) { mal = true; return; }
      if (inp.value.trim() === "") return;
      const n = Number(inp.value), k = it.fecha + "|" + it.seccion;
      if (!it.ok && !it.mano && n === it.valor) dudas++;
      const e = envios[k] = envios[k] || { fecha: it.fecha, seccion: it.seccion, valores: {}, nuevo: false };
      if (it.prev !== n) { e.nuevo = true; if (it.prev !== "") cambia++; }
      if (it.parte === undefined) { if (it.prev !== n) e.valores[it.campo] = n; }
      else (e.valores[it.campo] = e.valores[it.campo] || []).push(n);
    });
    if (mal) { estado("Hay un número no válido.", true); return; }
    const vacias = obligatoriasVacias();
    if (vacias.length) {
      estado("No se guardó. Falta escribir: " + nombresDe(vacias) + ". Si no hay, escriba 0.", true);
      vacias[0].focus({ preventScroll: true });
      vacias[0].closest(".tarjeta").scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const lista = Object.values(envios).filter((e) => e.nuevo);
    if (informe.despachos) {
      const c = cambiosDespachos();
      if (c.error) { estado(c.error, true); window.scrollTo({ top: $("escPanel").offsetTop, behavior: "smooth" }); return; }
      dudas += c.dudas;
      cambia += c.reemplaza;
      ["gasolineras", "industriales"].forEach((t) => { if (c[t].length) lista.push({ fecha: informe.fecha, despachos: t, cambios: c[t] }); });
    }
    if (!lista.length) { estado("No hay cambios para guardar: todo ya está registrado."); return; }
    const avisos = [];
    if (dudas) avisos.push(dudas + " valor(es) no se pudieron comprobar. ¿Ya los comparó con el documento?");
    if (cambia) avisos.push("Se reemplazarán " + cambia + " valor(es) ya guardados.");
    if (avisos.length && !window.confirm(avisos.join("\n") + "\n\n¿Guardar?")) return;
    const boton = $("infGuardar"), mio = informe;
    boton.disabled = true;
    for (let i = 0; i < lista.length; i++) {
      estado("Guardando… " + (i + 1) + " de " + lista.length);
      const e = lista[i];
      const ok = e.despachos ? await FISC.guardarDespachos(e.fecha, e.despachos, e.cambios) : await FISC.guardar(e);
      if (informe !== mio) return;
      if (!ok) {
        boton.disabled = false;
        estado(i ? "Se guardó una parte. Pulse Guardar todo para reintentar lo que falta." : "No se guardó. Revise el mensaje e intente otra vez.", true);
        if (mio.despachos) { // lo ya guardado se compara de nuevo con la hoja
          const frescos = FISC.destinos(mio.fecha);
          mio.destinos.forEach((x) => { const n = frescos.find((y) => y.clave === x.clave); if (n) x.dia = n.dia; });
        }
        // Lo ya enviado queda como guardado para no repetirlo.
        mio.items.forEach((it) => {
          if (!lista.slice(0, i).some((e) => e.fecha === it.fecha && e.seccion === it.seccion)) return;
          const inp = $("escInforme").querySelector(`[data-item="${mio.items.indexOf(it)}"]`);
          if (inp && inp.value !== "") it.prev = Number(inp.value);
        });
        return;
      }
    }
    quitar();
    FISC.terminado("Documento del " + fechaCorta(mio.fecha) + " guardado en el Google Sheet.");
  }

  $("escInforme").addEventListener("focusin", (e) => { if (informe && informe.items && e.target.dataset.item) verEnDocumento(informe.items[e.target.dataset.item]);
    const g = informe && informe.despachos && informe.despachos.grupos[e.target.dataset.desp || e.target.dataset.cliente];
    if (g) verGrupo(g, e.target.dataset.prod);
  });
  // Sin quitar el cursor de la casilla que se está revisando.
  $("escValores").addEventListener("mousedown", (e) => e.preventDefault());
  $("escValores").addEventListener("click", (e) => {
    const b = e.target.closest("[data-valor]");
    if (b) verEnDocumento(marcados[b.dataset.valor], marcados);
  });
  $("escInforme").addEventListener("input", (e) => { if (e.target.dataset.desp) sumarDespachos(); if (informe && informe.items) pintarVeredicto(); });
  $("escInforme").addEventListener("change", (e) => {
    const g = informe && informe.despachos && e.target.dataset.cliente && informe.despachos.grupos[e.target.dataset.cliente];
    if (!g) return;
    g.visto = true;
    e.target.classList.remove("inf-duda");
    e.target.parentElement.querySelector("small").textContent = "";
    // Se recuerda la elección para el próximo documento.
    if (e.target.value) FISC.aprender(g.id, e.target.value);
    repasarDespachos();
    pintarVeredicto();
  });
  $("escInforme").addEventListener("click", (e) => {
    const bien = e.target.closest("[data-bien]");
    if (bien) {
      const g = informe.despachos.grupos[bien.dataset.bien], p = bien.dataset.de;
      e.preventDefault();
      if (p) (g.comprobado = g.comprobado || {})[p] = true;
      else {
        const sel = $("escInforme").querySelector(`[data-cliente="${bien.dataset.bien}"]`);
        g.visto = true;
        sel.classList.remove("inf-duda");
        if (sel.value) FISC.aprender(g.id, sel.value);
        bien.parentElement.textContent = "";
      }
      repasarDespachos();
      pintarVeredicto();
      return;
    }
    if (e.target.id === "infGuardar") guardarInforme();
    if (e.target.id === "infCancelar") quitar();
  });

  $("escArchivo").addEventListener("change", (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) abrir(f);
  });
  $("escAnterior").addEventListener("click", () => { if (doc && pagina > 1 && !(informe && informe.leyendo)) { pagina--; mostrarPagina(); } });
  $("escSiguiente").addEventListener("click", () => { if (doc && pagina < doc.paginas && !(informe && informe.leyendo)) { pagina++; mostrarPagina(); } });
  $("escGirar").addEventListener("click", () => { if (doc && !(informe && informe.leyendo)) { giro = (giro + 90) % 360; mostrarPagina(); } });
  $("escMas").addEventListener("click", () => ajustarZoom(zoom + 0.5));
  $("escMenos").addEventListener("click", () => ajustarZoom(zoom - 0.5));
  $("escQuitar").addEventListener("click", quitar);

  window.APP_ESC = { quitar, pendiente: () => !!(informe && informe.items) };
})();
