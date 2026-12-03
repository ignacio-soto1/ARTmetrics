/* Llamadas a la API de Claude desde el navegador, con búsqueda web.
   La clave se guarda solo en el navegador de quien usa la página (localStorage). */
(function (root) {
  'use strict';

  const API_URL = 'https://api.anthropic.com/v1/messages';

  const ESQUEMA_RELACION = `{
  "obras": ["<id de obra o ids si el acontecimiento abarcó varias obras; usar \\"OC\\" para reconocimientos de toda la trayectoria>"],
  "conjunto": "<nombre del disco, exposición, libro o programa si el acontecimiento abarcó varias obras; si no, vacío>",
  "mediador": "<persona, conjunto, institución, festival, sello, jurado o medio que tomó la decisión o realizó la obra>",
  "tipo_mediador": "<intérprete | conjunto | orquesta | director | curador | museo | galería | festival | sala | sello | editorial | fondo | jurado | crítico | revista | investigador | traductor | compañía | otro>",
  "capa": "<presencia | ex_ante | activacion | recepcion | derivacion>",
  "tipo": "<seleccion | realizacion>",
  "decision": "<jurado_externo | encargo_externo | curaduria_externa | mandato | curaduria_interna | autoprogramacion | desconocida>",
  "relacion_autor": "<externo | institucion_propia | unidad_propia | propio>",
  "pais": "<país del mediador o del acontecimiento>",
  "fecha": "<AAAA o AAAA-MM-DD; vacío si no se sabe>",
  "fuente": "<URL exacta donde consta>",
  "cita": "<frase breve de la fuente que respalda la relación, máximo 25 palabras>",
  "confianza": "<alta | media | baja>",
  "nota": "<duda o aclaración, si la hay>"
}`;

  const MARCO = `Usted asiste en la construcción del catálogo de mediaciones de una persona creadora (artes, arquitectura, diseño), según este modelo:
- Una mediación es una operación de OTRO agente sobre una obra que la transforma o la hace existir de nuevo (Hennion). Circular o figurar no basta.
- Capas: presencia (publicación, exhibición o difusión por iniciativa propia o de intermediarios; NO es impacto), ex_ante (encargo o fondo concursable decidido por un agente externo antes de la obra), activacion (interpretación, montaje, exhibición curada, programación, edición, adquisición, construcción por otros), recepcion (crítica, estudio académico, premio, enseñanza), derivacion (obras de otros que retoman, adaptan, traducen o citan la obra).
- tipo "seleccion": curar, programar, editar, financiar, reseñar, premiar. tipo "realizacion": interpretar, montar, traducir, grabar una obra ajena.
- relacion_autor: "propio" si el mediador es la misma persona o su conjunto, compañía o estudio; "unidad_propia" si pertenece a su departamento o escuela; "institucion_propia" si pertenece a su universidad o institución de trabajo (incluye su editorial universitaria, su sala o teatro universitario y su premio interno); "externo" en otro caso.
- decision: autoprogramacion si la persona se programa a sí misma; curaduria_interna si decide su propia institución; mandato si la relación es obligación institucional.
- Notas de prensa sobre la persona, entrevistas, páginas de venta y perfiles en redes son presencia.
- Roles. La persona puede participar en una obra como autora (compone, escribe, diseña, proyecta, crea la pieza) o como intérprete de una obra ajena o colectiva (actriz o actor, bailarina o bailarín, músico intérprete, cantante, director o directora de escena o de orquesta, coreógrafa o coreógrafo, curadora o curador). Para quien interpreta, la unidad es su interpretación: un montaje, un papel, un concierto, una grabación o una coreografía. Sus mediaciones son las decisiones de otros sobre esa interpretación: un elenco o audición decidido por una dirección o compañía externa, una invitación o programación de un festival o sala, una grabación editada por un sello, una crítica que comenta su desempeño, un premio a la interpretación, una beca o residencia. Cuando la persona se programa a sí misma o actúa en su propia compañía, la decisión es autoprogramación. Que la persona interprete obras ajenas es una mediación de esas obras, no un impacto propio.
- Intérpretes musicales. La unidad es la interpretación: un recital o programa, una actuación como solista, una grabación, un estreno. Son mediaciones de su trabajo: la invitación como solista de una orquesta o conjunto externo, la selección en un concurso o la obtención de un premio decidido por un jurado externo, la programación en una temporada o festival, la edición de una grabación por un sello o su emisión decidida por una radio, la crítica que comenta su interpretación, y las obras que otros compositores le escriben, le dedican o le confían en estreno (esto último es una derivación de mucho peso). Un recital o un disco con varias obras cuenta como un conjunto: la decisión del festival o del sello vale una vez. Los conciertos con el propio conjunto, en la propia universidad o autoorganizados son autoprogramación o internos.
- No invente. Registre solo lo que consta en una fuente que usted consultó, con su URL. Si duda de que la fuente se refiera a la misma persona o a la misma obra, inclúyala igual con "confianza": "baja" y explique la duda en "nota": la persona revisará cada relación.
- Haga varias búsquedas antes de concluir que no hay resultados: combine el título de la obra con el apellido, pruebe variantes del título y del nombre, y busque en fuentes especializadas (programas de conciertos y festivales, temporadas de orquestas y teatros, catálogos de sellos y editoriales, Revista Musical Chilena y otras revistas, prensa cultural, repositorios universitarios, YouTube y Bandcamp de conjuntos, bases como MusicBrainz o Discogs). Una lista vacía solo es aceptable después de al menos cinco búsquedas distintas, que debe listar en "busquedas_realizadas".`;

  let ultimaRespuesta = '';
  function extraerJSON(texto) {
    ultimaRespuesta = texto || '';
    try { localStorage.setItem('artmetrics.ultimaRespuesta', ultimaRespuesta.slice(0, 60000)); } catch (e) { /* */ }
    const limpio = String(texto || '').replace(/\[\d+(?:,\s*\d+)*\]/g, '');
    const candidatos = [];
    const re = /```(?:json|JSON)?\s*([\s\S]*?)```/g; let m;
    while ((m = re.exec(limpio))) candidatos.push(m[1]);
    candidatos.push(limpio);
    const intentos = [];
    for (const c of candidatos) {
      const ordenados = ['{', '['].sort((x, y) => { const ix = c.indexOf(x), iy = c.indexOf(y); return (ix < 0 ? 1e9 : ix) - (iy < 0 ? 1e9 : iy); });
      for (const abre of ordenados) {
        const cierra = abre === '{' ? '}' : ']';
        let ini = c.indexOf(abre);
        while (ini >= 0) {
          let fin = c.lastIndexOf(cierra);
          while (fin > ini) {
            try { intentos.push(JSON.parse(c.slice(ini, fin + 1))); break; } catch (e) { fin = c.lastIndexOf(cierra, fin - 1); }
          }
          if (intentos.length) break;
          ini = c.indexOf(abre, ini + 1);
        }
        if (intentos.length) break;
      }
      if (intentos.length) break;
    }
    if (!intentos.length) throw new Error('La respuesta no contiene datos legibles. Puede verla en Configuración, «Última respuesta del asistente».');
    const d = intentos[0];
    return Array.isArray(d) ? { obras: d, relaciones: d, personas: d } : d;
  }

  /* Modo manual: la instrucción se copia a claude.ai (u otro asistente con búsqueda web)
     y la respuesta se pega de vuelta. No requiere clave ni tiene costo adicional. */
  function manual(sistema, usuario, maxBusquedas, etiqueta) {
    return new Promise((resolve, reject) => {
      const texto = sistema + '\n\n' + usuario + (maxBusquedas > 0 ? '\n\nUse la búsqueda web para responder.' : '');
      const d = document.createElement('dialog');
      d.className = 'manual';
      d.innerHTML = `<h2>Búsqueda manual</h2>${etiqueta ? `<p class="etiqueta-manual">${etiqueta.replace(/[<>&]/g, '')}</p>` : ''}
        <ol>
          <li>Copie la instrucción y péguela en un chat nuevo de Claude o de Kimi, con la búsqueda web activada.</li>
          <li>Cuando el asistente responda, copie la respuesta completa y péguela abajo.</li>
        </ol>
        <textarea class="instruccion" rows="6" readonly></textarea>
        <div class="fila-botones"><button type="button" data-a="copiar">Copiar instrucción</button>
          <a class="boton sec" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir Claude</a>
          <a class="boton sec" href="https://www.kimi.com/" target="_blank" rel="noopener">Abrir Kimi</a></div>
        <label>Respuesta del asistente<textarea class="respuesta" rows="8" placeholder="Pegue aquí la respuesta, con el bloque JSON"></textarea></label>
        <p class="nota error-manual" hidden></p>
        <div class="fila-botones"><button type="button" data-a="procesar">Procesar respuesta</button>
          <button type="button" class="sec" data-a="cancelar">Cancelar</button></div>`;
      d.querySelector('.instruccion').value = texto; d.querySelector('.instruccion').scrollTop = 0;
      document.body.appendChild(d);
      const cerrar = () => { d.close(); d.remove(); };
      d.addEventListener('click', async ev => {
        const a = ev.target.closest('[data-a]'); if (!a) return;
        if (a.dataset.a === 'copiar') {
          try { await navigator.clipboard.writeText(texto); a.textContent = 'Instrucción copiada'; }
          catch (e) { d.querySelector('.instruccion').select(); a.textContent = 'Seleccionada: copie con Ctrl+C o ⌘C'; }
        }
        if (a.dataset.a === 'cancelar') { cerrar(); const e = new Error('Búsqueda manual cancelada.'); e.cancelado = true; reject(e); }
        if (a.dataset.a === 'procesar') {
          const r = d.querySelector('.respuesta').value;
          if (!r.trim()) { const p = d.querySelector('.error-manual'); p.hidden = false; p.textContent = 'Pegue primero la respuesta del asistente.'; return; }
          try { const datos = extraerJSON(r); cerrar(); resolve({ datos, busquedas: 0 }); }
          catch (e) { const p = d.querySelector('.error-manual'); p.hidden = false; p.textContent = 'No encontré un bloque JSON válido en la respuesta. Pídale al asistente que entregue solo el bloque JSON y péguelo de nuevo.'; p.scrollIntoView({ block: 'center' }); }
        }
      });
      d.addEventListener('cancel', ev => { ev.preventDefault(); });
      d.showModal();
      d.querySelectorAll('button').forEach(b => { b.disabled = false; });
    });
  }

  /* Google Gemini con búsqueda en Google (grounding). La clave se obtiene gratis en Google AI Studio;
     si el nivel gratuito no admite la búsqueda, la API responde con un error y no hay cobro. */
  async function llamarGemini({ claveGemini, modeloGemini, sistema, usuario, maxBusquedas, alProgreso }) {
    if (!claveGemini) throw new Error('Falta la clave de Gemini. Obténgala gratis en aistudio.google.com y agréguela en Configuración.');
    const modelo = (modeloGemini || 'gemini-flash-latest').replace(/^models\//, '');
    const cuerpo = {
      systemInstruction: { parts: [{ text: sistema }] },
      contents: [{ role: 'user', parts: [{ text: usuario + (maxBusquedas > 0 ? '\n\nUse la búsqueda en Google para responder y entregue el bloque JSON al final.' : '') }] }]
    };
    if (maxBusquedas > 0) cuerpo.tools = [{ google_search: {} }];
    if (alProgreso) alProgreso('consultando Gemini' + (maxBusquedas > 0 ? ' con búsqueda en Google' : ''));
    let resp;
    try {
      resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': claveGemini }, body: JSON.stringify(cuerpo)
      });
    } catch (e) { throw new Error('No se pudo conectar con Gemini desde esta página.'); }
    const datos = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = (datos.error && datos.error.message) || ('HTTP ' + resp.status);
      if (resp.status === 429) throw new Error('Gemini rechazó la solicitud por límite de uso (429). Si ocurre en la primera búsqueda, lo más probable es que su nivel gratuito no incluya la búsqueda en Google. Use el modo manual. Detalle: ' + msg.slice(0, 200));
      if (resp.status === 404) throw new Error('El modelo «' + modelo + '» no existe para su clave. Use «Cargar modelos» en Configuración y elija otro. Detalle: ' + msg.slice(0, 200));
      throw new Error('Error de Gemini (' + resp.status + '): ' + msg.slice(0, 300));
    }
    const cand = (datos.candidates || [])[0] || {};
    const texto = ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('');
    const consultas = (cand.groundingMetadata && cand.groundingMetadata.webSearchQueries) || [];
    if (!texto) throw new Error('Gemini no devolvió texto' + (cand.finishReason ? ' (motivo: ' + cand.finishReason + ')' : '') + '.');
    return { datos: extraerJSON(texto), busquedas: consultas.length };
  }

  async function modelosGemini(clave) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': clave } });
    const d = await r.json();
    if (!r.ok) throw new Error((d.error && d.error.message) || ('HTTP ' + r.status));
    return (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name) && !/embedding|tts|image|audio|live/i.test(m.name)).map(m => ({ id: m.name.replace(/^models\//, ''), nombre: m.displayName || m.name }));
  }

  async function llamar({ clave, modelo, modo, claveGemini, modeloGemini, etiquetaManual, sistema, usuario, maxBusquedas, alProgreso }) {
    if (modo === 'gemini') return llamarGemini({ claveGemini, modeloGemini, sistema, usuario, maxBusquedas, alProgreso });
    if (modo === 'manual') { if (alProgreso) alProgreso('esperando la respuesta pegada desde Claude'); return manual(sistema, usuario, maxBusquedas, etiquetaManual); }
    if (!clave) throw new Error('Falta la clave de la API. Agréguela en Configuración o elija el modo manual, que es gratuito.');
    let mensajes = [{ role: 'user', content: usuario }];
    const herramientas = maxBusquedas > 0 ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxBusquedas }] : undefined;
    let textoFinal = '';
    let busquedas = 0;
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      const cuerpo = { model: modelo, max_tokens: 16000, system: sistema, messages: mensajes };
      if (herramientas) cuerpo.tools = herramientas;
      let resp;
      try { resp = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': clave,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(cuerpo)
      }); } catch (e) {
        throw new Error('No se pudo conectar con la API de Claude desde esta página. Si la está viendo dentro de claude.ai, la búsqueda está bloqueada por seguridad: use la versión publicada en GitHub Pages.');
      }
      if (!resp.ok) {
        const t = await resp.text();
        throw new Error('Error de la API (' + resp.status + '): ' + t.slice(0, 400));
      }
      const datos = await resp.json();
      (datos.content || []).forEach(b => {
        if (b.type === 'server_tool_use') { busquedas++; if (alProgreso) alProgreso('Buscando: ' + (b.input && b.input.query || '')); }
      });
      const textos = (datos.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      textoFinal += textos;
      if (datos.stop_reason === 'pause_turn') {
        mensajes = mensajes.concat([{ role: 'assistant', content: datos.content }]);
        continue;
      }
      break;
    }
    return { datos: extraerJSON(textoFinal), busquedas };
  }

  function describirPerfil(p) {
    return `Persona: ${p.nombre}
Variantes del nombre: ${p.variantes || '(ninguna)'}
Institución: ${p.institucion || '(sin datos)'}; unidad: ${p.unidad || '(sin datos)'}
Disciplina: ${p.disciplina || '(sin datos)'}; país: ${p.pais || '(sin datos)'}
Sitio web o catálogo en línea: ${p.sitio || '(ninguno)'}${p.sitio ? ' (úselo como fuente principal del catálogo de obras, pero busque las mediaciones en fuentes externas)' : ''}
ORCID u otro identificador: ${p.orcid || '(ninguno)'}`;
  }

  async function buscarObras(cfg, perfil, alProgreso) {
    const usuario = `${describirPerfil(perfil)}

Tarea: identifique las obras creativas de esta persona y sus interpretaciones (papeles, montajes, conciertos, grabaciones, coreografías en que participa como intérprete), no sus artículos ni libros académicos, salvo que sean creación. Busque en la web, catálogos, sellos, editoriales, festivales, prensa y repositorios.
Primero verifique la identidad: si hay homónimos, descríbalos para que la persona los descarte.
Devuelva SOLO un bloque JSON con esta forma:
{"identidad": "<breve nota sobre la identificación y los homónimos encontrados>",
 "obras": [{"titulo": "", "anio": "", "tipo": "<composición, obra escénica, exposición, edificio, película, libro de poemas, etc.>", "modo": "<alografica | autografica | construida | audiovisual>", "rol": "<autoria | interpretacion | direccion | coreografia | curaduria | diseno>", "detalle_rol": "<papel, instrumento o función concreta; para interpretaciones, autor de la obra interpretada>", "fuente": "<URL>", "confianza": "<alta | media | baja>"}]}`;
    return llamar({ ...cfg, sistema: MARCO, usuario, maxBusquedas: cfg.reglas.busqueda.max_busquedas_obras, alProgreso });
  }

  async function buscarMediaciones(cfg, perfil, obra, todasLasObras, alProgreso) {
    const lista = todasLasObras.map(o => `${o.id}: ${o.titulo} (${o.anio || 's/f'})`).join('\n');
    const usuario = `${describirPerfil(perfil)}

Obras confirmadas de la persona (id: título):
${lista}

Tarea: busque las mediaciones de la obra ${obra.id}: "${obra.titulo}" (${obra.anio || 's/f'}, ${obra.tipo || ''}). Rol de la persona en ella: ${obra.rol || 'autoria'}${obra.detalle_rol ? ' (' + obra.detalle_rol + ')' : ''}. Si el rol es de interpretación, dirección o coreografía, busque las mediaciones de su desempeño en esa obra (elenco o invitación externa, programación, grabación, crítica de su trabajo, premios a la interpretación) y no las de la obra ajena. Incluya encargos, fondos, interpretaciones o montajes por otros, exposiciones curadas, programación en festivales y salas, grabaciones, ediciones, adquisiciones, reseñas, estudios, premios, traducciones y obras derivadas.
Si un acontecimiento abarcó varias obras de la lista (un disco, una exposición, un libro, un concierto monográfico), indique todos los ids en "obras" y el nombre en "conjunto".
Registre también las relaciones de presencia y las internas que encuentre, clasificadas como tales: el sistema decide después cuáles cuentan.
Devuelva SOLO un bloque JSON: {"busquedas_realizadas": ["<consulta 1>", "<consulta 2>", "..."], "relaciones": [${ESQUEMA_RELACION}]}`;
    return llamar({ ...cfg, sistema: MARCO, usuario, maxBusquedas: Math.max(5, cfg.reglas.busqueda.max_busquedas_mediaciones), alProgreso });
  }

  async function buscarMediacionesLote(cfg, perfil, lote, todasLasObras, alProgreso) {
    const lista = todasLasObras.map(o => `${o.id}: ${o.titulo} (${o.anio || 's/f'})`).join('\n');
    const objetivo = lote.map(o => `- ${o.id}: "${o.titulo}" (${o.anio || 's/f'}, ${o.tipo || ''}; rol de la persona: ${o.rol || 'autoria'}${o.detalle_rol ? ', ' + o.detalle_rol : ''})`).join('\n');
    const usuario = `${describirPerfil(perfil)}

Obras confirmadas de la persona (id: título):
${lista}

Tarea: busque en la web las mediaciones de cada una de estas ${lote.length} obras, una por una:
${objetivo}

Para cada obra haga al menos dos búsquedas (título con apellido, y título con palabras como estreno, interpretación, concierto, festival, grabación, reseña o premio). Incluya encargos, fondos, interpretaciones o montajes por otros, programación en festivales y salas, grabaciones, ediciones, adquisiciones, reseñas, estudios, premios, traducciones y obras derivadas. Si el rol es de interpretación, dirección o coreografía, busque las mediaciones de su desempeño.
En "obras" use SIEMPRE los ids de la lista (por ejemplo "${lote[0].id}"). Si un acontecimiento abarcó varias obras (un disco, una exposición, un concierto monográfico), ponga todos sus ids y el nombre en "conjunto".
Registre también las relaciones de presencia y las internas, clasificadas como tales: el sistema decide después cuáles cuentan.
Devuelva SOLO un bloque JSON: {"busquedas_realizadas": ["<consulta>", "..."], "relaciones": [${ESQUEMA_RELACION}]}`;
    return llamar({ ...cfg, sistema: MARCO, usuario, maxBusquedas: Math.max(8, cfg.reglas.busqueda.max_busquedas_mediaciones), alProgreso });
  }

  async function buscarObraCompleta(cfg, perfil, todasLasObras, alProgreso) {
    const lista = todasLasObras.map(o => `${o.id}: ${o.titulo} (${o.anio || 's/f'})`).join('\n');
    const usuario = `${describirPerfil(perfil)}

Obras confirmadas (id: título):
${lista}

Tarea: busque los reconocimientos que se refieren a la trayectoria o a la obra en su conjunto, sin una obra específica: premios de trayectoria, membresías por elección en academias, estudios monográficos, tesis sobre su obra, retrospectivas, adquisiciones de archivos, catálogos razonados, homenajes. Use "OC" en "obras". Si un reconocimiento corresponde a una obra de la lista, use su id.
Devuelva SOLO un bloque JSON: {"relaciones": [${ESQUEMA_RELACION}]}`;
    return llamar({ ...cfg, sistema: MARCO, usuario, maxBusquedas: cfg.reglas.busqueda.max_busquedas_obra_completa, alProgreso });
  }

  async function analizarEvidencia(cfg, perfil, todasLasObras, texto, urlOrigen) {
    const lista = todasLasObras.map(o => `${o.id}: ${o.titulo} (${o.anio || 's/f'})`).join('\n');
    const usuario = `${describirPerfil(perfil)}

Obras confirmadas (id: título):
${lista}

La persona aportó el siguiente documento como evidencia (programa de mano, recorte, acta, catálogo)${urlOrigen ? ', procedente de ' + urlOrigen : ''}:
"""
${texto.slice(0, 30000)}
"""
Tarea: extraiga del documento las mediaciones de obras de la lista. Use en "fuente" el texto "evidencia aportada"${urlOrigen ? ' o la URL indicada' : ''}.
Devuelva SOLO un bloque JSON: {"relaciones": [${ESQUEMA_RELACION}]}`;
    return llamar({ ...cfg, sistema: MARCO, usuario, maxBusquedas: 0 });
  }

  async function buscarPersonas(cfg, consulta, alProgreso) {
    const usuario = `Búsqueda de personas creadoras (artes, arquitectura, diseño, interpretación).
Apellidos: ${consulta.apellidos || '(sin dato)'}
Nombre: ${consulta.nombre || '(sin dato)'}
Institución: ${consulta.institucion || '(sin dato)'}
Sitio web o catálogo en línea: ${consulta.sitio || '(sin dato)'}${consulta.sitio ? ' (identifique a quién pertenece este sitio o catálogo y use su contenido como fuente principal)' : ''}
${consulta.exacta ? 'Devuelva solo personas cuyo nombre coincida exactamente.' : 'Incluya variantes del nombre y homónimos posibles.'}

Tarea: identifique las personas reales que corresponden a esta búsqueda y distinga los homónimos. Para cada una, indique lo que permite reconocerla.
En "institucion" y "unidad" escriba solo el nombre oficial de la institución y de la unidad académica donde trabaja hoy (por ejemplo, "Universidad de Chile" y "Departamento de Música y Sonología"), sin cargos, funciones, fechas ni comentarios entre paréntesis. Los cargos y la trayectoria van en "descripcion".
Devuelva SOLO un bloque JSON: {"personas": [{"nombre": "", "variantes": "", "institucion": "", "unidad": "", "ciudad": "", "pais": "", "disciplina": "", "roles": "<autoria, interpretacion, direccion, etc.>", "descripcion": "<una línea que la distinga de homónimos>", "orcid": "", "sitio": "<sitio personal o catálogo de obras, si existe>", "fuente": "<URL>"}]}`;
    return llamar({ ...cfg, sistema: MARCO, usuario, maxBusquedas: Math.min(6, cfg.reglas.busqueda.max_busquedas_obras), alProgreso });
  }

  const Api = { buscarMediacionesLote, modelosGemini, buscarPersonas, buscarObras, buscarMediaciones, buscarObraCompleta, analizarEvidencia, extraerJSON };
  if (typeof module !== 'undefined' && module.exports) module.exports = Api;
  else root.Api = Api;
})(typeof window !== 'undefined' ? window : globalThis);
