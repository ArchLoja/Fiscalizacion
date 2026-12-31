# Fiscalizacion

Aplicación web de fiscalización del Depósito La Toma. Lee y guarda los datos en el Google Sheet mediante Apps Script.

## Estructura (MVC)

| Carpeta | Qué contiene |
|---|---|
| `js/modelo/` | Datos, cálculos y reglas. No toca la pantalla |
| `js/vista/` | Dibuja las pantallas y lee lo escrito en ellas |
| `js/controlador/` | Atiende los clics: pide datos al modelo y actualiza la vista |
| `js/servicios/` | Lectura del documento: abrir PDF o foto, limpiar la imagen y OCR |
| `js/main.js` | Punto de entrada |
| `js/config.js` | URL de Apps Script |

Al agregar o renombrar un archivo de `js/`, actualice la lista de `sw.js` y suba el número de `CACHE_NAME`.

## Probar en el computador

Los módulos de JavaScript no funcionan abriendo `index.html` con doble clic. Desde esta carpeta:

```
python3 -m http.server 5500
```

y abra <http://localhost:5500>.
