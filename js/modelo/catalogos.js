// Listas fijas de la aplicación.

// Los dos documentos con los que se registra el día.
export const DOCS = {
  movimientos: { titulo: "MOVIMIENTOS LA TOMA", texto: "Suba el informe diario de movimientos escaneado. Llena (1) Existencias, (2) Ingreso-depacho y (4) Mov.Ecopais." },
  despachos: { titulo: "DESPACHO DIARIO", texto: "Suba el documento de despachos escaneado. Llena (6) Dato diario (EXTRA se guarda como ECOPAIS) y (7) Industrial." }
};

// Campos del formulario de cliente nuevo: [campo, etiqueta, obligatorio, ayuda]
export const NUEVO = {
  gasolineras: [["nombre", "NOMBRE DEL CENTRO DE DISTRIBUCIÓN (ARC)", true], ["provincia", "PROVINCIA", true], ["canton", "CANTÓN", true], ["parroquia", "PARROQUIA"],
    ["arch", "CÓDIGO ARCH"], ["stc", "CÓDIGO STC C/D"], ["epp", "CÓDIGO C/D EPP", false, "El de 8 números que sale en el DESPACHO DIARIO"], ["jurisdiccion", "JURISDICCIÓN ARCH"]],
  industriales: [["nombre", "Nombre de la empresa", true], ["ruc", "RUC"], ["provincia", "PROVINCIA", true], ["canton", "CANTON", true], ["parroquia", "PARROQUIA"],
    ["direccion", "DIRECCION"], ["autorizacion", "AUTORIZACION"]]
};
export const TRANSF = "TRANSFERENCIAS";

// Hojas que se pueden extraer: [id, título, nombre del archivo]
export const INFORMES = [["existencias", "(1) Existencias", "EXISTENCIAS"], ["ecopais", "(4) Mov.Ecopais", "MOV. ECOPAIS"],
  ["gasolineras", "(6) Dato diario", "DATO DIARIO"], ["industriales", "(7) Industrial", "DESPACHO INDUSTRIAL"]];

// Código y nombre de cada comercializadora, como salen impresos en el documento.
export const COMERCIALIZADORAS = { EP: ["01", "PETROECUADOR"], PYS: ["02", "PETRÓLEOS Y SERVICIOS"], PETROLRIOS: ["08", "PETROLRIOS"], PRIMAX: ["19", "PRIMAX"], SERVIOIL: ["20", "SERVIOIL"], PDV: ["22", "PDV"], VEPAMIL: ["30", "VEPAMIL"],
  PETROCEANO: ["35", "PETROCEANO"], MASGAS: ["53", "MASGAS"], SECSA: ["61", "SECSA"], CORPETROLSA: ["72", "CORPETROLSA"], PARCESHI: ["83", "PARCESHI"], CLYAN: ["91", "CLYAN WORLD"], TERPEL: ["96", "TERPEL"], FUEL: ["7009", "FUEL POWER"] };
