# Repaso

App de estudio con IA para estudiantes: sube apuntes, y Repaso organiza el material, crea planes de estudio, tests, exámenes redactados, flashcards y apuntes, y tiene un tutor de IA. Castellano, catalán e inglés.

## Cómo funciona
Es un único `index.html` pensado para ejecutarse como **Artifact de Claude**. Usa `window.claude.use('sample' | 'db' | 'user')` para IA, base de datos privada por usuario e identidad. Sin esos servicios cae a localStorage y sin IA, y lo indica en pantalla.

No tiene servidor, login ni almacenamiento propios. Para publicarlo en un dominio propio hay que sustituir los adaptadores `AI` y `ST` por un backend real. Estado y pendientes: `docs/LANZAMIENTO.md`.

## Pruebas (`qa/`)
Playwright con una IA y base de datos simuladas (`mock.js`):
- `unit.js` y `extra.js`: funciones puras (SRS, validación de tests, fechas, planes).
- `e2e.js`: recorridos completos en escritorio y móvil.

Las funciones internas solo se exponen con `?repasotest` o `localStorage['repaso-test']='1'`. `e2e.js` necesita `pdfjs-dist@3.11.174` descomprimido en `qa/package/` y rutas locales en `/tmp`; ajusta las constantes del principio.
