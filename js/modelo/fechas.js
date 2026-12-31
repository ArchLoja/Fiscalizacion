// Fechas en formato AAAA-MM-DD.

function hoyYmd() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Los datos se registran al día siguiente: por defecto se propone la fecha de ayer.
export function ayerYmd() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function fechaLarga(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function diasDelMes(datos) {
  const out = [];
  for (let d = 1; d <= datos.diasMes; d++) out.push(datos.clave + "-" + String(d).padStart(2, "0"));
  return out;
}

export function limitarFecha(ymd, datos) {
  const dias = diasDelMes(datos);
  if (dias.includes(ymd)) return ymd;
  return ymd > dias[dias.length - 1] ? dias[dias.length - 1] : dias[0];
}

export const fechaCorta = (f) => f.split("-").reverse().join("/");
