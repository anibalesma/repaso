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

## Web independiente (sin claude.ai)
`api/ai.js` (función de Vercel) llama a la API de Claude con la clave en el servidor. `public/shim.js` da a la app un `window.claude` con solo IA. Los datos se guardan **solo en el navegador de cada alumno** (no hay cuentas ni nube).

Publicar en Vercel:
1. Importa este repositorio en Vercel (el `vercel.json` ya indica el build).
2. En Settings > Environment Variables pon `ANTHROPIC_API_KEY` (de console.anthropic.com, de pago) y `ACCESS_CODE` (un código que daréis a los compañeros; sin él cualquiera gastaría tu crédito). Ver `.env.example`.
3. Despliega y comparte la URL y el código.

Límites conocidos: la IA no se muestra en streaming; el límite por minuto es por instancia y se reinicia al arrancar; sin cuentas, borrar los datos del navegador borra el trabajo. Prueba: `node qa/web.js`.
