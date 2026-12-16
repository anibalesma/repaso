# Repaso

App de estudio con IA para estudiantes: sube apuntes, y Repaso organiza el material, crea planes de estudio, tests, exámenes redactados, flashcards y apuntes, y tiene un tutor de IA. Castellano, catalán e inglés.

## Cómo funciona
Es un único `index.html` pensado para ejecutarse como **Artifact de Claude**. Usa `window.claude.use('sample' | 'db' | 'user')` para IA, base de datos privada por usuario e identidad. Sin esos servicios cae a localStorage y sin IA, y lo indica en pantalla.

No tiene servidor, login ni almacenamiento propios. Para publicarlo en un dominio propio hay que sustituir los adaptadores `AI` y `ST` por un backend real. Estado y pendientes: `docs/LANZAMIENTO.md`.

## Modo Matemáticas
Pestaña «Mates». La IA propone ejercicios en JSON y un motor matemático propio (`ME` en `index.html`) los verifica antes de enseñarlos: resultado, todas las soluciones de las ecuaciones, sistemas, derivadas, primitivas, integrales, límites, opciones de test y cada operación de la solución. Lo que no cuadra se descarta. Las respuestas del alumno se corrigen por equivalencia numérica, no comparando texto. Sesiones guardadas como documentos `mx-<id>`; al terminar se guarda un resultado `res-<id>` (kind `math`) que alimenta los puntos débiles.

## Pruebas (`qa/`)
Playwright con una IA y base de datos simuladas (`mock.js`):
- `unit.js` y `extra.js`: funciones puras (SRS, validación de tests, fechas, planes).
- `e2e.js`: recorridos completos en escritorio y móvil.
- `mates.js`: Modo Matemáticas (motor, verificación de ejercicios, práctica, examen, historial, calculadora; escritorio y móvil). `node qa/mates.js`.

Las funciones internas solo se exponen con `?repasotest` o `localStorage['repaso-test']='1'`. `e2e.js` necesita `pdfjs-dist@3.11.174` descomprimido en `qa/package/` y rutas locales en `/tmp`; ajusta las constantes del principio.

## Web independiente y gratuita (sin claude.ai)
`shim-gemini.js` da a la app un `window.claude` con solo IA, usando la API gratuita de Google Gemini. Cada alumno pega su propia clave gratuita (aistudio.google.com/apikey); se guarda solo en su navegador. No hay servidor ni coste para nadie. Los datos también quedan solo en el navegador (sin cuentas ni nube).

`sh build.sh` genera `docs/` (index.html + shim.js). Para publicarla gratis: Settings > Pages > Source `main` carpeta `/docs`.

Límites: la IA es Gemini, no Claude: calidad distinta, sobre todo en corrección y planes, y cuotas diarias gratuitas bajas que pueden agotarse. Los datos que sube el alumno van a Google; hay que revisar sus condiciones de la capa gratuita (uso de datos, menores, UE) antes de usarla con alumnos. Los nombres de modelo se descubren al vuelo con la clave. Prueba: `node qa/web.js` (Google simulado; no probada contra la API real).
