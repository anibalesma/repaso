# Repaso: estado de lanzamiento (15-12-2026)

## Veredicto
Repaso está lista para una **prueba cerrada con compañeros dentro de Claude** (enlace compartido del Artifact). **No está lista para abrirse al público general** ni para un dominio propio.

## Arquitectura real
- Es un Artifact HTML de Claude. Usa `window.claude.use('sample'|'db'|'user')`: IA, base de datos privada por usuario e identidad los pone Claude.
- No existe backend propio, ni login propio, ni almacenamiento de archivos propio. Nada de eso se ha simulado.
- Si no hay `db`/`user`, la app guarda en el navegador (localStorage) y lo dice en la etiqueta de guardado. Si no hay IA, desactiva la IA y lo dice.
- Para una web independiente haría falta (decisión de bubu): hosting, proveedor de autenticación, base de datos con reglas por usuario, almacenamiento de documentos y un servidor que llame a la API de IA con la clave en variables de entorno. Hay que reescribir `AI` y `ST` como adaptadores. Eso no está hecho.

## Arreglado en esta ronda
| Punto | Qué pasaba | Arreglo |
|---|---|---|
| E | `validTest` aceptaba el 60 % de las preguntas pedidas | Pide 2 de más y exige las pedidas; si no, error y reintento |
| F | `finishQuiz` no esperaba al guardado | Devuelve la promesa del guardado |
| A | Al cerrar la pestaña la comprobación de guardado pendiente se hacía antes de que empezase la escritura | Escritura síncrona en modo local, aviso si hay cambios en vuelo y vaciado al ocultar la pestaña |
| B | Si la nube tardaba más de 10 s se ignoraba para siempre | 15 s y aviso cuando responde tarde |
| D | Material con partes sin guardar parecía completo | Etiqueta "Texto incompleto" al cargar |
| G | "No lo sé" podía repetirse sin fin | Máximo 2 repeticiones por tarjeta y sesión |
| I | `window.RepasoCore` siempre expuesto | Solo con `?repasotest` o `localStorage['repaso-test']='1'` |

## Pendiente (clasificado)
- **P0 para web pública:** sin cuentas, backend ni reglas de acceso propias. Bloquea publicar fuera de Claude.
- **P0 para web pública:** sin política de privacidad, términos ni base legal para menores (RGPD/LOPDGDD). Requiere asesoría jurídica; no se ha comprobado cumplimiento.
- **P1:** carga real de PDF.js desde cdnjs no probada en el navegador final (el sandbox bloquea cdnjs; las pruebas usan copia local). Si falla, tras ~20 s sale un error claro.
- **P1:** calidad real de las respuestas de Claude (tutor, corrección, planes) no medida; las pruebas usan IA simulada.
- **P1:** no se ha probado en Safari ni Firefox; solo Chromium.
- **P2:** idempotencia de la importación desde `repaso-v1` revisada por lectura, con pocas pruebas dedicadas.
- **P2:** auditoría WCAG 2.2 AA completa no hecha (hay foco visible, etiquetas, teclado y movimiento reducido, sin lector de pantalla probado).
- **P2:** no hay exportación de datos ni borrado de cuenta; "Borrar todo" elimina los datos de la app.
- **P3:** sin landing pública, SEO ni analítica.

## Antes de abrirla a más gente
1. Probar con 2 o 3 compañeros en su propio navegador y Claude.
2. Mirar si los resultados de IA (plan, test, corrección) tienen sentido en sus materiales.
3. Decidir Artifact o web propia.
4. Si es web propia: elegir proveedor, crear cuentas externas, reescribir adaptadores, redactar privacidad/términos con asesoría.

## Borrador de contenidos legales (a revisar por un jurista)
- Datos tratados: nombre, curso, notas, objetivos, fechas, documentos, chats, resultados.
- La IA procesa el contenido que subes; la corrección es orientativa, no una nota oficial.
- Menores: puede requerir consentimiento de madre/padre/tutor según edad y base legal.
- Conservación: hasta que el usuario borre; derecho de acceso, exportación y supresión.
