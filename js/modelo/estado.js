// Lo que la aplicación tiene en memoria. Aquí no hay nada de pantalla.
export const state = {
  activo: null,      // datos del mes en curso (para registrar)
  anterior: null,    // datos del mes anterior mientras se puede completar
  datos: null,       // datos del mes que se está consultando
  mesSel: "",
  vista: "home",
  doc: "movimientos",
  rangos: {},        // bloque de fechas elegido en cada consulta
  buscarTipo: "gasolineras",
  listarTodos: false,
  ocupado: false
};

// El documento escaneado que está abierto.
export const lectura = {
  doc: null,         // { paginas, cerrar(), dibujar(n, giro) }
  pagina: 1,
  giro: 0,
  zoom: 1,
  turno: 0,          // cambia con cada acción: lo que empezó en un turno anterior se descarta
  informe: null,     // informe de EP Petroecuador que se está leyendo o revisando
  marcados: [],      // lo marcado en el documento: una casilla puede sumar varios despachos, incluso de páginas distintas
  alQuitar: () => {} // libera la espera de la fecha si se quita el documento
};
