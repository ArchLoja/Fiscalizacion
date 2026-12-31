// Textos y números, sin nada de pantalla.

export const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
export const suma = (lista) => (lista || []).reduce((a, b) => a + (Number(b) || 0), 0);

export function tieneValor(v) {
  return Array.isArray(v) ? v.length > 0 : v !== "" && v != null;
}

export function leerSuma(texto) {
  const partes = String(texto || "").split(/[+;\n]/).map((s) => s.trim()).filter(Boolean);
  const nums = partes.map((p) => Number(p.replace(/\s/g, "").replace(",", ".")));
  if (nums.some((n) => !isFinite(n))) return null;
  return nums;
}

export function distintos(lista) {
  return Array.from(new Set(lista.filter(Boolean))).sort((x, y) => x.localeCompare(y, "es"));
}
