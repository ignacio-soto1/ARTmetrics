# Artmetrics · prototipo de perfil de impacto

Prototipo funcional del modelo descrito en «La creación artística y sus mediaciones: fundamentos para una medición del impacto». A partir de un nombre, sugiere obras, busca sus mediaciones en la web, aplica las reglas de validez y calcula el índice de mediación (α), las obras autonomizadas (total y últimos cinco años) y el perfil descriptivo.

Es una página estática: funciona en GitHub Pages sin servidor propio.

## Cómo funciona

1. **Perfil.** Nombre, variantes, institución, unidad, disciplina y país. La institución y la unidad sirven para excluir mediaciones internas.
2. **Obras.** «Sugerir obras» busca en la web y propone un catálogo; la persona confirma, corrige o agrega.
3. **Mediaciones.** Por cada obra, el sistema busca encargos, interpretaciones, montajes, exposiciones, grabaciones, reseñas, estudios, premios y derivaciones. También busca reconocimientos de trayectoria (obra completa) y extrae mediaciones de documentos que la persona aporta como evidencia. Cada relación queda con su fuente, su capa, su tipo y su procedencia, y se puede corregir o forzar.
4. **Indicadores.** α total y de la ventana, obras autonomizadas, rango por procedencia, perfil descriptivo y descomposición por unidad.

## Calibración

Las reglas están en `rules.json`: capas que cuentan, exclusiones por relación con la persona y por tipo de decisión, procedencias contadas, regla del conjunto, conteo lineal de la obra completa, ventana, umbral de autonomía y número de búsquedas. En la sección «Reglas» de la página se pueden cambiar y ver el efecto de inmediato. Para fijar una calibración como la del sitio, use «Exportar rules.json» y reemplace el archivo en el repositorio.

El cálculo está en `engine.js` (funciones puras). Las instrucciones que recibe el modelo de lenguaje están en `api.js` (constante `MARCO` y funciones de búsqueda): ahí se calibra qué entiende el sistema por cada capa y cómo clasifica.

## Clave de la API

La búsqueda usa la API de Claude con la herramienta de búsqueda web, llamada directamente desde el navegador. Cada persona escribe su propia clave en «Configuración»; se guarda solo en su navegador y nunca se sube al repositorio. Cada búsqueda tiene costo en la cuenta de la API (tokens más un cargo por búsqueda web). No publique una clave en el código.

## Publicar en GitHub Pages

1. Suba estos archivos a la raíz de un repositorio público llamado `artmetrics`.
2. En el repositorio: Settings → Pages → Build and deployment → Source: «Deploy from a branch»; rama `main`, carpeta `/ (root)`.
3. La página queda en `https://ignacio-soto1.github.io/ARTmetrics/`.

Para probar en local: `python3 -m http.server` en esta carpeta y abrir `http://localhost:8000`.

## Datos

Todo se guarda en el navegador. «Exportar perfil (JSON)» e «Importar perfil (JSON)» permiten respaldar y compartir perfiles; «Exportar mediaciones (CSV)» abre el detalle en una planilla. `casos/ejemplo-otondo.json` es un perfil de ejemplo construido a mano.

## Límites conocidos

- La búsqueda web encuentra bien la actividad reciente y mal la anterior a internet; por eso existe la carga de evidencia.
- Los homónimos se resuelven con la ayuda de la persona; conviene completar variantes, institución e identificadores.
- La clasificación automática de capas, decisiones y externalidad puede equivocarse: cada relación muestra el motivo por el que cuenta o no y puede corregirse.
