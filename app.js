/* Interfaz del prototipo: ficha de perfil al estilo de una base bibliográfica.
   Estado en localStorage; cálculo en engine.js; búsquedas en api.js. */
(function () {
  'use strict';

  const K_ESTADO = 'mediaciones.estado.v1';
  const K_PERFILES = 'artmetrics.perfiles.v1';
  const K_ACTUAL = 'artmetrics.actual';
  const K_REGLAS = 'mediaciones.reglas.v1';
  const K_CLAVE = 'mediaciones.clave';
  const K_MODELO = 'mediaciones.modelo';

  const CAPAS = ['presencia', 'ex_ante', 'activacion', 'recepcion', 'derivacion'];
  const TIPOS = ['seleccion', 'realizacion'];
  const DECISIONES = ['jurado_externo', 'encargo_externo', 'curaduria_externa', 'mandato', 'curaduria_interna', 'autoprogramacion', 'desconocida'];
  const RELACIONES = ['externo', 'institucion_propia', 'unidad_propia', 'propio'];
  const PROCEDENCIAS = ['descubierto', 'declarado', 'evidencia', 'verificado'];
  const MODOS = ['alografica', 'autografica', 'construida', 'audiovisual'];
  const ROLES = ['autoria', 'interpretacion', 'direccion', 'coreografia', 'curaduria', 'diseno'];
  const NOMBRES = {
    presencia: 'presencia', ex_ante: 'ex ante', activacion: 'activación', recepcion: 'recepción', derivacion: 'derivación',
    seleccion: 'selección', realizacion: 'realización',
    jurado_externo: 'jurado externo', encargo_externo: 'encargo externo', curaduria_externa: 'curaduría externa', mandato: 'mandato',
    curaduria_interna: 'curaduría interna', autoprogramacion: 'autoprogramación', desconocida: 'desconocida',
    externo: 'externo', institucion_propia: 'institución propia', unidad_propia: 'unidad propia', propio: 'propio',
    descubierto: 'descubierto', declarado: 'declarado', evidencia: 'con evidencia', verificado: 'verificado',
    autoria: 'autoría', interpretacion: 'interpretación', direccion: 'dirección', coreografia: 'coreografía', curaduria: 'curaduría', diseno: 'diseño',
    alografica: 'alográfica', autografica: 'autográfica', construida: 'construida', audiovisual: 'audiovisual'
  };
  const nom = k => NOMBRES[k] || k;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

  let reglasSitio = null, reglas = null, estado = vacio(), ocupado = false, filtro = 'todas';
  let perfiles = {}, actual = null, candidatos = [];

  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const clon = o => JSON.parse(JSON.stringify(o));
  const f1 = x => (Math.round(x * 10) / 10).toLocaleString('es-CL');
  const pct = x => x === null ? 'sin datos' : Math.round(x * 100) + ' %';

  function vacio() {
    return { perfil: { nombre: '', variantes: '', institucion: '', unidad: '', disciplina: '', pais: 'Chile', sitio: '', orcid: '' }, obras: [], relaciones: [], identidad: '' };
  }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function escribir(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* almacenamiento no disponible */ } }
  function guardar() {
    if (!actual) actual = uid('p');
    perfiles[actual] = estado;
    escribir(K_PERFILES, JSON.stringify(perfiles)); escribir(K_ACTUAL, actual);
  }
  function abrirPerfil(id) { actual = id; estado = Object.assign(vacio(), perfiles[id]); escribir(K_ACTUAL, id); render(); location.hash = '#perfil'; }
  function nuevoPerfil(datos) { actual = uid('p'); estado = vacio(); Object.assign(estado.perfil, datos || {}); guardar(); render(); }
  function guardarReglas() { escribir(K_REGLAS, JSON.stringify(reglas)); }

  let temporizador = null;
  function aviso(msg, error) {
    clearTimeout(temporizador);
    $('#estado').innerHTML = msg ? `<div class="${error ? 'error' : ''}">${esc(msg)}</div>` : '';
    if (msg && !error && !ocupado) temporizador = setTimeout(() => { $('#estado').innerHTML = ''; }, 7000);
  }
  function cfg() { return { clave: leer(K_CLAVE) || $('#clave').value.trim(), modelo: $('#modelo').value, modo: $('#modo').value, claveGemini: leer('artmetrics.claveGemini') || $('#claveGemini').value.trim(), modeloGemini: $('#modeloGemini').value, reglas }; }

  async function tarea(etiqueta, fn) {
    if (ocupado) return;
    ocupado = true;
    $$('button').forEach(b => { b.disabled = true; });
    aviso(etiqueta + '…');
    let ultimo = '';
    try {
      await fn(m => { ultimo = m; aviso(etiqueta + ': ' + m); });
      aviso('Listo. ' + etiqueta + (ultimo ? ': ' + ultimo : '') + '.');
    } catch (e) {
      aviso(e.message || String(e), true);
    } finally {
      ocupado = false;
      $$('button').forEach(b => { b.disabled = false; });
      guardar(); render();
    }
  }

  /* ---------- Vistas y pestañas ---------- */
  function mostrarVista() {
    const v = (location.hash || '').slice(1);
    const vistas = ['buscar', 'perfil', 'reglas', 'config'];
    const vista = vistas.includes(v) ? v : (estado.perfil.nombre ? 'perfil' : 'buscar');
    vistas.forEach(x => { $('#vista-' + x).hidden = x !== vista; });
    if (vista === 'config') $('#ultimaRespuesta').value = leer('artmetrics.ultimaRespuesta') || '(todavía no hay respuestas)';
    $$('.enlaces a').forEach(a => a.toggleAttribute('aria-current', a.dataset.vista === vista));
    $$('.enlaces a').forEach(a => { if (a.dataset.vista === vista) a.setAttribute('aria-current', 'page'); });
  }
  function abrirPestana(t) {
    $$('[role="tab"]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    $$('.panel').forEach(p => { p.hidden = p.dataset.panel !== t; });
  }

  /* ---------- Cabecera ---------- */
  function renderCabecera() {
    const p = estado.perfil;
    $('#nombrePersona').textContent = p.nombre || 'Busque a una persona creadora';
    $('#afiliacion').textContent = [p.institucion, p.unidad].filter(Boolean).join(', ') + (p.pais ? (p.institucion ? ', ' : '') + p.pais : '');
    const partes = [p.disciplina, p.variantes ? 'También como ' + p.variantes : '', p.orcid].filter(Boolean);
    $('#disciplina').innerHTML = partes.map(x => `<span>${esc(x)}</span>`).join('') + (p.sitio && /^https?:/.test(p.sitio) ? `<span><a href="${esc(p.sitio)}" target="_blank" rel="noopener">Sitio o catálogo</a></span>` : '');
    $$('[data-perfil]').forEach(inp => { if (document.activeElement !== inp) inp.value = p[inp.dataset.perfil] || ''; });

  }

  /* ---------- Métricas y tendencia ---------- */
  function renderResumen(res) {
    const t = res.total, v = res.ventana;
    const rango = res.verificado.alpha === 0 ? 'Aún sin mediaciones verificadas o con evidencia.'
      : (Math.round(res.verificado.alpha) === Math.round(t.alpha) ? 'Todo el índice está verificado o respaldado.' : `Con solo lo verificado o respaldado: ${Math.round(res.verificado.alpha)}.`);
    $('#metricas').innerHTML = `
      <div class="metrica principal"><div class="valor">${Math.round(t.alpha)}</div><div class="etq">Índice de mediación α</div><div class="det">Trayectoria completa (${f1(t.alpha)})</div></div>
      <div class="metrica"><div class="valor">${Math.round(v.alpha)}</div><div class="etq">α en ${res.ventanaDesde}–${res.anioReferencia}</div><div class="det">Ventana de ${reglas.ventana_anios} años (${f1(v.alpha)})</div></div>
      <div class="metrica"><div class="valor">${t.autonomizadas}</div><div class="etq">Obras autonomizadas</div><div class="det">${v.autonomizadas} en la ventana</div></div>
      <div class="metrica"><div class="valor">${res.perfil.mediadoresDistintos}</div><div class="etq">Mediadores distintos</div><div class="det">${res.perfil.relacionesValidas} mediaciones válidas</div></div>
      <div class="pie">${esc(rango)}</div>`;
    renderGrafico(res);
  }

  function renderGrafico(res) {
    const anios = {};
    let sinFecha = 0;
    res.evaluadas.filter(e => e.ok).forEach(e => {
      const y = Engine.year(e.rel.fecha);
      if (y === null) sinFecha++; else anios[y] = (anios[y] || 0) + 1;
    });
    const ys = Object.keys(anios).map(Number);
    if (!ys.length) { $('#grafico').innerHTML = '<p class="nota">El gráfico aparece cuando hay mediaciones con fecha.</p>'; return; }
    const desde = Math.min(...ys, res.ventanaDesde), hasta = Math.max(...ys, res.anioReferencia);
    const n = hasta - desde + 1, max = Math.max(...Object.values(anios));
    const W = 640, H = 200, iz = 28, ab = 26, ar = 10, ancho = (W - iz - 8) / n;
    const y = v => H - ab - (v / max) * (H - ab - ar);
    let barras = '', etiquetas = '';
    for (let a = desde; a <= hasta; a++) {
      const i = a - desde, v = anios[a] || 0, x = iz + i * ancho;
      const enVentana = a >= res.ventanaDesde && a <= res.anioReferencia;
      if (v) barras += `<rect x="${(x + ancho * .18).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(ancho * .64).toFixed(1)}" height="${(H - ab - y(v)).toFixed(1)}" fill="${enVentana ? '#3e5c6b' : '#c9b79c'}"><title>${a}: ${v}</title></rect>`;
      const paso = n > 24 ? 5 : n > 12 ? 2 : 1;
      if ((a - desde) % paso === 0 || a === hasta) etiquetas += `<text x="${(x + ancho / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#66707a">${a}</text>`;
    }
    const guias = [0, Math.ceil(max / 2), max].map(v => `<line x1="${iz}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#dcdfda"/><text x="${iz - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#66707a">${v}</text>`).join('');
    $('#grafico').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mediaciones válidas por año">${guias}${barras}${etiquetas}</svg>
      <div class="ley"><span><i style="background:#3e5c6b"></i>En la ventana</span><span><i style="background:#c9b79c"></i>Antes de la ventana</span>${sinFecha ? `<span>${sinFecha} sin fecha</span>` : ''}</div>`;
  }

  /* ---------- Obras ---------- */
  function renderObras(res) {
    $('#identidad').textContent = estado.identidad || '';
    $('#cuentaObras').textContent = `(${estado.obras.filter(o => o.confirmada !== false).length})`;
    const det = {};
    res.total.detalle.forEach(d => {
      if (d.unidad.startsWith('SET:')) d.unidad.slice(d.unidad.lastIndexOf('|') + 1).split('+').forEach(id => { (det[id] = det[id] || { n: 0, sets: [], aporte: 0, aut: false }).sets.push(d); });
      else det[d.unidad] = Object.assign(det[d.unidad] || { sets: [] }, { n: d.n, aporte: d.aporte, aut: d.autonomizada });
    });
    if (!estado.obras.length) {
      $('#listaObras').innerHTML = '<li class="vacio">Aún no hay obras. Busque a una persona por su nombre o agregue obras a mano.</li>';
      return;
    }
    const filaOC = det.OC ? `<li class="obra"><div><div class="titulo" style="color:var(--granito)">Obra completa</div><div class="datos">Reconocimientos de trayectoria, contados uno a uno</div>
        <details><summary>Ver mediadores</summary><ul>${mediacionesDe('OC', res).map(li).join('')}</ul></details></div>
        <div class="cifra"><div class="n">${det.OC.n}</div><div class="etq">mediadores</div></div></li>` : '';
    $('#listaObras').innerHTML = estado.obras.map(o => {
      const d = det[o.id] || { n: 0, sets: [], aporte: 0, aut: false };
      const enSets = d.sets.map(s => `<span class="etiqueta conjunto">${esc(s.unidad.slice(4, s.unidad.lastIndexOf('|')))}</span>`).join(' ');
      const meds = mediacionesDe(o.id, res);
      return `<li class="obra ${o.confirmada === false ? 'descartada' : ''}" data-obra="${esc(o.id)}">
        <div>
          <input class="titulo" data-o="titulo" value="${esc(o.titulo)}" placeholder="Título de la obra" aria-label="Título">
          <div class="datos">
            <input class="anio" data-o="anio" value="${esc(o.anio)}" placeholder="Año" aria-label="Año">
            <input class="tipo" data-o="tipo" value="${esc(o.tipo)}" placeholder="Tipo de obra" aria-label="Tipo">
            <select data-o="rol" aria-label="Rol en la obra">${ROLES.map(m => `<option value="${m}" ${(o.rol || 'autoria') === m ? 'selected' : ''}>${nom(m)}</option>`).join('')}</select>
            <input class="tipo" data-o="detalle_rol" value="${esc(o.detalle_rol)}" placeholder="Papel, instrumento o función" aria-label="Detalle del rol">
            <select data-o="modo" aria-label="Modo de existencia">${MODOS.map(m => `<option value="${m}" ${o.modo === m ? 'selected' : ''}>${nom(m)}</option>`).join('')}</select>
            ${d.aut ? '<span class="etiqueta">Autonomizada</span>' : ''} ${enSets}
            ${o.fuente ? `<a href="${esc(o.fuente)}" target="_blank" rel="noopener">Fuente</a>` : ''}
          </div>
          <div class="datos">
            <label class="mia"><input type="checkbox" data-o="confirmada" ${o.confirmada !== false ? 'checked' : ''}> Es mía</label>
            <button class="texto" data-accion="buscarObra">Buscar mediaciones</button>
            <button class="texto" data-accion="borrarObra">Quitar</button>
          </div>
          ${meds.length ? `<details><summary>${meds.length} ${meds.length === 1 ? 'relación' : 'relaciones'}</summary><ul>${meds.map(li).join('')}</ul></details>` : ''}
        </div>
        <div class="cifra"><div class="n">${d.n || 0}</div><div class="etq">${d.n === 1 ? 'mediador propio' : 'mediadores propios'}</div>${d.aporte ? `<div class="etq">aporta ${f1(d.aporte)}</div>` : ''}${d.sets.length ? `<div class="etq">más ${d.sets.reduce((a, x) => a + x.n, 0)} en conjunto</div>` : ''}</div>
      </li>`;
    }).join('') + filaOC;
  }
  function mediacionesDe(id, res) { return res.evaluadas.filter(e => (e.rel.obras || []).includes(id)); }
  function li(e) {
    const r = e.rel;
    return `<li>${esc(r.mediador)}, ${nom(r.capa)}${r.fecha ? ', ' + esc(r.fecha) : ''}${e.ok ? '' : ` <span style="color:var(--arandano)">(no cuenta: ${esc(e.motivo.toLowerCase())})</span>`}</li>`;
  }

  /* ---------- Mediaciones ---------- */
  function sel(campo, opciones, valor) {
    return `<select data-r="${campo}">${opciones.map(o => `<option value="${o}" ${valor === o ? 'selected' : ''}>${nom(o)}</option>`).join('')}</select>`;
  }
  function renderRelaciones(res) {
    const ev = {}; res.evaluadas.forEach(e => { ev[e.rel.id] = e; });
    const validas = res.evaluadas.filter(e => e.ok).length;
    $('#cuentaRel').textContent = `(${validas} de ${estado.relaciones.length})`;
    const titulo = id => id === 'OC' ? 'Obra completa' : ((estado.obras.find(o => o.id === id) || {}).titulo || id);
    const lista = estado.relaciones.filter(r => { const e = ev[r.id]; return filtro === 'todas' || (filtro === 'cuentan' ? e && e.ok : !(e && e.ok)); });
    if (!estado.relaciones.length) { $('#listaRelaciones').innerHTML = '<p class="vacio">Aún no hay mediaciones. Confirme sus obras y use «Buscar mediaciones».</p>'; return; }
    $('#listaRelaciones').innerHTML = lista.map(r => {
      const e = ev[r.id] || { ok: false, motivo: '' };
      const manual = r.incluir === true ? 'Incluida a mano' : r.incluir === false ? 'Excluida a mano' : 'Decisión automática';
      return `<article class="rel ${e.ok ? '' : 'no'}" data-rel="${esc(r.id)}">
        <div class="rel-cab">
          <input class="mediador" data-r="mediador" value="${esc(r.mediador)}" placeholder="Mediador" aria-label="Mediador">
          <span class="veredicto">${e.ok ? 'Cuenta' : 'No cuenta: ' + esc(e.motivo.toLowerCase())}</span>
        </div>
        <p class="obras-de">${esc((r.obras || []).map(titulo).join(', '))}${(r.obras || []).length > 1 && r.conjunto ? `, en «${esc(r.conjunto)}»` : ''}</p>
        <p class="resumen-rel">${esc(cap(nom(r.capa)))} por ${esc(nom(r.tipo))}, con ${esc(nom(r.decision))}. Mediador ${esc(nom(r.relacion_autor))}${r.tipo_mediador ? ' (' + esc(r.tipo_mediador) + ')' : ''}${r.pais ? ', ' + esc(r.pais) : ''}${r.fecha ? ', ' + esc(r.fecha) : ', sin fecha'}. Procedencia: ${esc(nom(r.procedencia))}.</p>
        <details class="editar"${r.mediador ? '' : ' open'}><summary>Corregir clasificación</summary>
        <div class="rel-campos">
          <label>Capa${sel('capa', CAPAS, r.capa)}</label>
          <label>Operación${sel('tipo', TIPOS, r.tipo)}</label>
          <label>Decisión${sel('decision', DECISIONES, r.decision)}</label>
          <label>Relación con la persona${sel('relacion_autor', RELACIONES, r.relacion_autor)}</label>
          <label>Fecha<input data-r="fecha" value="${esc(r.fecha)}" placeholder="AAAA"></label>
          <label>País<input data-r="pais" value="${esc(r.pais)}"></label>
          <label>Procedencia${sel('procedencia', PROCEDENCIAS, r.procedencia)}</label>
          <label>Tipo de mediador<input data-r="tipo_mediador" value="${esc(r.tipo_mediador)}"></label>
          <label>Obras (ids)<input data-r="obras" value="${esc((r.obras || []).join(', '))}" title="Ids separados por coma; OC es la obra completa"></label>
          ${(r.obras || []).length > 1 ? `<label>Conjunto<input data-r="conjunto" value="${esc(r.conjunto)}"></label>` : ''}
          <label>Fuente<input data-r="fuente" value="${esc(r.fuente)}" placeholder="URL"></label>
        </div></details>
        ${r.cita ? `<p class="cita">«${esc(r.cita)}»</p>` : ''}
        ${r.confianza === 'baja' || r.nota ? `<p class="cita duda">${r.confianza === 'baja' ? 'Confianza baja. ' : ''}${esc(r.nota)}</p>` : ''}
        <div class="pie">
          <span>${r.fuente && /^https?:/.test(r.fuente) ? `<a href="${esc(r.fuente)}" target="_blank" rel="noopener">Abrir fuente</a>` : ''}</span>
          <span><button class="texto" data-accion="ciclo" title="Alterna entre decisión automática, incluir y excluir">${manual}</button>
          <button class="texto" data-accion="borrarRel">Quitar</button></span>
        </div>
      </article>`;
    }).join('') || '<p class="vacio">Ninguna mediación con este filtro.</p>';
  }

  /* ---------- Perfil descriptivo ---------- */
  function renderPerfilDesc(res) {
    const p = res.perfil, t = res.total;
    const nombreUnidad = u => u === 'OC' ? 'Obra completa' : u.startsWith('SET:') ? 'Conjunto: ' + u.slice(4, u.lastIndexOf('|')) : ((estado.obras.find(o => o.id === u) || {}).titulo || u);
    const validas = res.evaluadas.filter(e => e.ok).map(e => e.rel);
    const contar = f => { const m = {}; validas.forEach(r => { const k = f(r); if (k) m[k] = (m[k] || 0) + 1; }); return m; };
    const paisAutor = Engine.norm(estado.perfil.pais || 'chile');
    const barras = (titulo, m, orden) => {
      const total = Object.values(m).reduce((a, b) => a + b, 0);
      if (!total) return '';
      const claves = (orden || Object.keys(m).sort((a, b) => m[b] - m[a])).filter(k => m[k]);
      return `<div class="dist"><h3>${titulo}</h3>${claves.map(k => `<div class="barra-fila"><span class="b-etq">${esc(cap(nom(k)))}</span><span class="b-pista"><span class="b-valor" style="width:${(m[k] / total * 100).toFixed(1)}%"></span></span><span class="b-num">${m[k]}</span></div>`).join('')}</div>`;
    };
    const distribucion = `<div class="distribuciones">
      ${barras('Capas', contar(r => r.capa), CAPAS)}
      ${barras('Alcance', contar(r => r.pais ? (Engine.norm(r.pais) === paisAutor ? 'Nacional' : 'Internacional') : 'Sin país'), ['Nacional', 'Internacional', 'Sin país'])}
      ${barras('Países', contar(r => r.pais || null))}
      ${barras('Procedencia', contar(r => r.procedencia || 'descubierto'), PROCEDENCIAS)}
    </div>`;
    $('#perfilDescriptivo').innerHTML = distribucion + `
      <table class="desc"><tbody>
        <tr><th>Independencia alta</th><td>${pct(p.independenciaAlta)} decididas por jurado, encargo o curaduría externos</td></tr>
        <tr><th>Concentración en el mediador principal</th><td>${pct(p.concentracion)}</td></tr>
        <tr><th>Distancia entre obra y mediación</th><td>${p.distanciaMediana === null ? 'sin datos' : `mediana de ${p.distanciaMediana} ${p.distanciaMediana === 1 ? 'año' : 'años'}; máxima de ${p.distanciaMaxima} ${p.distanciaMaxima === 1 ? 'año' : 'años'}`}</td></tr>
        <tr><th>α por rol</th><td>${porRol()}</td></tr>
        <tr><th>α sin mediaciones declaradas</th><td>${f1(res.sinDeclarados.alpha)}</td></tr>
      </tbody></table>
      <h2>Descomposición del índice</h2>
      <table class="desc"><thead><tr><th>Unidad</th><th>Mediadores</th><th>Aporte</th></tr></thead><tbody>
        ${t.detalle.map(d => `<tr><td>${esc(nombreUnidad(d.unidad))}${d.autonomizada ? ' <span class="etiqueta">Autonomizada</span>' : ''}<div class="nota">${esc(d.mediadores.join(', '))}</div></td><td>${d.n}</td><td>${f1(d.aporte)}</td></tr>`).join('') || '<tr><td colspan="3">Sin mediaciones válidas.</td></tr>'}
      </tbody></table>`;
  }

  function porRol() {
    const roles = Array.from(new Set(estado.obras.filter(o => o.confirmada !== false).map(o => o.rol || 'autoria')));
    if (roles.length < 2) return roles.length ? `${esc(cap(nom(roles[0])))}: todo el índice` : 'sin datos';
    return roles.map(rol => {
      const ids = new Set(estado.obras.filter(o => (o.rol || 'autoria') === rol).map(o => o.id));
      const sub = { perfil: estado.perfil, obras: estado.obras.filter(o => ids.has(o.id)), relaciones: estado.relaciones.filter(r => (r.obras || []).some(id => ids.has(id))).map(r => Object.assign({}, r, { obras: r.obras.filter(id => ids.has(id)) })) };
      const c = Engine.compute(sub, reglas);
      return `${esc(cap(nom(rol)))}: ${f1(c.total.alpha)} (${c.total.autonomizadas} autonomizadas)`;
    }).join('; ') + '. La obra completa queda fuera de este desglose.';
  }

  /* ---------- Reglas ---------- */
  function get(o, ruta) { return ruta.split('.').reduce((a, k) => (a === undefined || a === null ? undefined : a[k]), o); }
  function set(o, ruta, v) { const ks = ruta.split('.'); const u = ks.pop(); ks.reduce((a, k) => a[k], o)[u] = v; }
  function renderReglas() {
    const chk = (ruta, etq) => `<label class="check"><input type="checkbox" data-regla="${ruta}" ${get(reglas, ruta) ? 'checked' : ''}> ${etq}</label>`;
    const num = (ruta, etq) => `<label>${etq}<input type="number" data-regla="${ruta}" value="${get(reglas, ruta) === null ? '' : get(reglas, ruta)}"></label>`;
    $('#panelReglas').innerHTML = `<div class="reglas-grid">
      <fieldset><legend>Capas que cuentan</legend>${CAPAS.map(c => chk('capas.' + c, nom(c))).join('')}</fieldset>
      <fieldset><legend>Excluir por relación con la persona</legend>${RELACIONES.map(c => chk('excluir_relacion.' + c, nom(c))).join('')}</fieldset>
      <fieldset><legend>Excluir por tipo de decisión</legend>${DECISIONES.map(c => chk('excluir_decision.' + c, nom(c))).join('')}</fieldset>
      <fieldset><legend>Procedencias que cuentan</legend>${PROCEDENCIAS.map(c => chk('procedencias_contadas.' + c, nom(c))).join('')}</fieldset>
      <fieldset><legend>Reglas de conteo</legend>
        ${chk('regla_conjunto', 'Una selección sobre varias obras cuenta una vez')}
        ${chk('obra_completa_lineal', 'Cada mediador de la obra completa suma 1')}
        ${chk('sin_fecha_en_ventana', 'Contar mediaciones sin fecha en la ventana')}</fieldset>
      <fieldset><legend>Ventana y autonomía</legend>
        ${num('ventana_anios', 'Años de la ventana')}
        ${num('anio_referencia', 'Año de referencia, vacío para el actual')}
        ${num('autonomia_umbral_mediadores', 'Mediadores para autonomizar una obra')}</fieldset>
      <fieldset><legend>Búsquedas por llamada</legend>
        ${num('busqueda.max_busquedas_obras', 'Al sugerir obras')}
        ${num('busqueda.max_busquedas_mediaciones', 'Por obra')}
        ${num('busqueda.max_busquedas_obra_completa', 'Obra completa')}</fieldset>
    </div>`;
  }

  function render() {
    const res = Engine.compute(estado, reglas);
    renderCabecera(); renderResumen(res); renderObras(res); renderRelaciones(res); renderPerfilDesc(res);
  }

  /* ---------- Integración de respuestas ---------- */
  function siguienteIdObra() { let n = estado.obras.length + 1; while (estado.obras.some(o => o.id === 'w' + n)) n++; return 'w' + n; }
  function integrarObras(datos) {
    if (datos.identidad && !estado.identidad) estado.identidad = datos.identidad;
    let nuevas = 0;
    const lista = datos.obras || datos.works || datos.catalogo || datos.obras_sugeridas || [];
    lista.forEach(o0 => {
      const o = Object.assign({}, o0, { titulo: o0.titulo || o0.title || o0.nombre || o0.obra || '', anio: o0.anio || o0['año'] || o0.year || o0.fecha || '' });
      o.anio = String(o.anio || '');
      if (!o.titulo || estado.obras.some(x => Engine.norm(x.titulo) === Engine.norm(o.titulo))) return;
      estado.obras.push({ id: siguienteIdObra(), titulo: o.titulo, anio: o.anio || '', tipo: o.tipo || '', modo: MODOS.includes(o.modo) ? o.modo : 'alografica', rol: ROLES.includes(o.rol) ? o.rol : 'autoria', detalle_rol: o.detalle_rol || '', fuente: o.fuente || '', confianza: o.confianza || '', confirmada: o.confianza !== 'baja' });
      nuevas++;
    });
    return nuevas;
  }
  function claveRel(r) { return Engine.norm(r.mediador) + '|' + (r.obras || []).slice().sort().join('+') + '|' + (Engine.year(r.fecha) || '') + '|' + r.capa; }
  function integrarRelaciones(datos, procedencia, obraPorDefecto) {
    const ids = new Set(estado.obras.map(o => o.id).concat(['OC']));
    const porTitulo = {}; estado.obras.forEach(o => { porTitulo[Engine.norm(o.titulo)] = o.id; });
    const resolver = x => {
      if (x === undefined || x === null || x === '') return null;
      const t = String(x).trim();
      if (ids.has(t)) return t;
      if (/^(obra completa|oc|trayectoria)$/i.test(t)) return 'OC';
      const n = Engine.norm(t);
      if (porTitulo[n]) return porTitulo[n];
      const parcial = Object.keys(porTitulo).find(k => k && (k.includes(n) || n.includes(k)));
      return parcial ? porTitulo[parcial] : null;
    };
    let nuevas = 0;
    const lista = datos.relaciones || datos.mediaciones || datos.relations || [];
    lista.forEach(r0 => {
      const r = Object.assign({}, r0, { mediador: r0.mediador || r0.mediator || r0.agente || r0.institucion || '' });
      const crudo = r.obras !== undefined ? r.obras : (r.obra !== undefined ? r.obra : r.work);
      let obras = (Array.isArray(crudo) ? crudo : [crudo]).map(resolver).filter(Boolean);
      if (!obras.length && obraPorDefecto) obras = [obraPorDefecto];
      if (!obras.length || !r.mediador) return;
      const nueva = {
        id: uid('r'), obras, conjunto: r.conjunto || '', mediador: r.mediador, tipo_mediador: r.tipo_mediador || '',
        capa: CAPAS.includes(r.capa) ? r.capa : 'presencia', tipo: TIPOS.includes(r.tipo) ? r.tipo : 'seleccion',
        decision: DECISIONES.includes(r.decision) ? r.decision : 'desconocida',
        relacion_autor: RELACIONES.includes(r.relacion_autor) ? r.relacion_autor : 'externo',
        pais: r.pais || '', fecha: r.fecha || '', procedencia, fuente: r.fuente || '', cita: r.cita || '', confianza: r.confianza || '', nota: r.nota || '', incluir: null
      };
      if (estado.relaciones.some(x => claveRel(x) === claveRel(nueva))) return;
      estado.relaciones.push(nueva); nuevas++;
    });
    return nuevas;
  }

  /* ---------- Búsqueda de personas ---------- */
  function consulta() {
    const porSitio = !$('[data-bpanel="sitio"]').hidden;
    return porSitio ? { sitio: $('#bSitio').value.trim(), exacta: $('#bExacta').checked }
      : { apellidos: $('#bApellidos').value.trim(), nombre: $('#bNombre').value.trim(), institucion: $('#bInstitucion').value.trim(), exacta: $('#bExacta').checked };
  }
  function coincide(p, q) {
    const n = ' ' + Engine.norm(p.nombre + ' ' + (p.variantes || '')) + ' ';
    const t = x => Engine.norm(x).split(' ').filter(Boolean);
    const contiene = (pal) => q.exacta ? n.includes(' ' + pal + ' ') : n.includes(pal);
    const dominio = u => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
    if (q.sitio !== undefined) return !!q.sitio && !!p.sitio && (dominio(p.sitio).startsWith(dominio(q.sitio)) || dominio(q.sitio).startsWith(dominio(p.sitio)));
    if (!q.apellidos && !q.nombre) return false;
    if (!t(q.apellidos).every(contiene) || !t(q.nombre).every(contiene)) return false;
    if (q.institucion && !Engine.norm(p.institucion + ' ' + p.unidad).includes(Engine.norm(q.institucion))) return false;
    return true;
  }
  function renderBusqueda(q) {
    const filas = Object.entries(perfiles).filter(([, e]) => coincide(e.perfil, q));
    const lugar = p => [p.institucion, p.unidad].filter(Boolean).join(', ');
    $('#resultadosLocales').innerHTML = `<h2>${filas.length} ${filas.length === 1 ? 'perfil encontrado' : 'perfiles encontrados'}</h2>` + (filas.length ? `
      <table class="desc resultados"><thead><tr><th>Persona</th><th class="num">Obras</th><th class="num">α</th><th class="num">Autonomizadas</th><th>Afiliación</th><th>País</th></tr></thead><tbody>
      ${filas.map(([id, e]) => { const c = Engine.compute(e, reglas); return `<tr><td><button class="enlace" data-abrir="${esc(id)}">${esc(e.perfil.nombre)}</button>${e.perfil.variantes ? `<div class="nota">${esc(e.perfil.variantes)}</div>` : ''}${e.perfil.disciplina ? `<div class="nota">${esc(e.perfil.disciplina)}</div>` : ''}</td>
        <td class="num">${(e.obras || []).filter(o => o.confirmada !== false).length}</td><td class="num">${Math.round(c.total.alpha)}</td><td class="num">${c.total.autonomizadas}</td><td>${esc(lugar(e.perfil))}</td><td>${esc(e.perfil.pais)}</td></tr>`; }).join('')}
      </tbody></table>` : '<p class="nota">Ningún perfil guardado coincide. Use «Buscar en la web» para identificar a la persona y crear su perfil.</p>');
  }
  function renderCandidatos() {
    if (!candidatos.length) { $('#resultadosWeb').innerHTML = ''; return; }
    $('#resultadosWeb').innerHTML = `<h2>Personas encontradas en la web</h2><p class="nota">Elija la persona correcta. Las demás son homónimos o coincidencias parciales.</p>
      <table class="desc resultados"><thead><tr><th>Persona</th><th>Afiliación</th><th>Ciudad</th><th>País</th><th></th></tr></thead><tbody>
      ${candidatos.map((p, i) => `<tr><td><strong>${esc(p.nombre)}</strong>${p.disciplina ? `<div class="nota">${esc(p.disciplina)}${p.roles ? ', ' + esc(p.roles) : ''}</div>` : ''}${p.descripcion ? `<div class="nota">${esc(p.descripcion)}</div>` : ''}${p.fuente ? `<a href="${esc(p.fuente)}" target="_blank" rel="noopener">Fuente</a>` : ''}</td>
        <td>${esc([p.institucion, p.unidad].filter(Boolean).join(', ').replace(/\s*\([^)]*\)/g, ''))}</td><td>${esc(p.ciudad)}</td><td>${esc(p.pais)}</td>
        <td><button class="sec" data-crear="${i}">Crear perfil</button></td></tr>`).join('')}
      </tbody></table>`;
  }

  /* ---------- Exportaciones ---------- */
  function descargar(nombre, contenido, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenido], { type: tipo })); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function csv() {
    const res = Engine.compute(estado, reglas); const ev = {}; res.evaluadas.forEach(e => { ev[e.rel.id] = e; });
    const q = v => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
    const cols = ['cuenta', 'motivo', 'obras', 'conjunto', 'mediador', 'tipo_mediador', 'capa', 'tipo', 'decision', 'relacion_autor', 'pais', 'fecha', 'procedencia', 'fuente', 'cita'];
    return '﻿' + cols.join(',') + '\n' + estado.relaciones.map(r => {
      const e = ev[r.id] || {};
      return [e.ok ? 'sí' : 'no', e.motivo, (r.obras || []).join(' '), r.conjunto, r.mediador, r.tipo_mediador, r.capa, r.tipo, r.decision, r.relacion_autor, r.pais, r.fecha, r.procedencia, r.fuente, r.cita].map(q).join(',');
    }).join('\n');
  }
  function slug() { return (estado.perfil.nombre || 'perfil').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  /* ---------- Eventos ---------- */
  function sugerir() {
    if (!estado.perfil.nombre) { aviso('Escriba primero un nombre en la búsqueda o en «Editar perfil».', true); return; }
    tarea('Sugiriendo obras', async prog => {
      const { datos, busquedas } = await Api.buscarObras(cfg(), estado.perfil, prog);
      const n = integrarObras(datos);
      if (!n) throw new Error('El asistente respondió, pero no reconocí obras nuevas en su respuesta. Puede revisarla en Configuración, «Última respuesta del asistente», o agregar las obras a mano.');
      prog(`${n} obras nuevas en ${busquedas} búsquedas`);
      abrirPestana('obras');
    });
  }

  function enlazar() {
    window.addEventListener('hashchange', mostrarVista);
    $('#formBusqueda').onsubmit = ev => {
      ev.preventDefault();
      const n = $('#busquedaNombre').value.trim(); if (!n) return;
      $('[data-btab="nombre"]').click(); $('#bApellidos').value = n; $('#bNombre').value = ''; $('#bInstitucion').value = '';
      location.hash = '#buscar'; renderBusqueda(consulta());
    };
    $$('[data-btab]').forEach(b => { b.onclick = () => {
      $$('[data-btab]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
      $$('[data-bpanel]').forEach(p => { p.hidden = p.dataset.bpanel !== b.dataset.btab; });
    }; });
    $('#formAutor').onsubmit = ev => { ev.preventDefault(); renderBusqueda(consulta()); };
    $('#bWeb').onclick = () => {
      const q = consulta();
      if (!q.apellidos && !q.sitio) { aviso('Escriba al menos los apellidos o la dirección de un sitio o catálogo.', true); return; }
      tarea('Buscando personas en la web', async prog => {
        const { datos, busquedas } = await Api.buscarPersonas(cfg(), q, prog);
        candidatos = (datos.personas || []).filter(p => p.nombre);
        renderCandidatos();
        prog(`${candidatos.length} personas en ${busquedas} búsquedas`);
      });
    };
    $('#resultadosLocales').addEventListener('click', ev => { const b = ev.target.closest('[data-abrir]'); if (b) abrirPerfil(b.dataset.abrir); });
    $('#resultadosWeb').addEventListener('click', ev => {
      const b = ev.target.closest('[data-crear]'); if (!b) return;
      const p = candidatos[+b.dataset.crear]; const q0 = consulta();
      const limpiar = t => String(t || '').replace(/\s*\([^)]*\)/g, '').replace(/\s*[,;]\s*(ex|fue|actual|antes|desde|director|directora|subdirector|subdirectora|decano|decana|profesor|profesora|académico|académica)\b.*$/i, '').trim();
      nuevoPerfil({ nombre: p.nombre, variantes: p.variantes || '', institucion: limpiar(p.institucion), unidad: limpiar(p.unidad), disciplina: p.disciplina || '', pais: p.pais || '', orcid: p.orcid || '', sitio: p.sitio || q0.sitio || '' });
      estado.identidad = p.descripcion || ''; guardar();
      location.hash = '#perfil'; render();
      aviso('Perfil creado. Revise los datos y use «Sugerir obras».');
    });
    $('#editarPerfil').onclick = () => { const f = $('#formPerfil'); f.hidden = !f.hidden; $('#editarPerfil').setAttribute('aria-expanded', String(!f.hidden)); };
    $$('[data-perfil]').forEach(inp => { inp.oninput = () => { estado.perfil[inp.dataset.perfil] = inp.value; guardar(); renderCabecera(); }; });
    $$('[role="tab"]').forEach(b => { b.onclick = () => abrirPestana(b.dataset.tab); });
    $$('.filtro').forEach(b => { b.onclick = () => { filtro = b.dataset.filtro; $$('.filtro').forEach(x => x.setAttribute('aria-pressed', String(x === b))); render(); }; });

    $('#sugerirObras').onclick = sugerir;
    $('#agregarObra').onclick = () => { estado.obras.push({ id: siguienteIdObra(), titulo: '', anio: '', tipo: '', modo: 'alografica', rol: 'autoria', detalle_rol: '', confirmada: true, fuente: '' }); guardar(); render(); };
    $('#listaObras').addEventListener('change', ev => {
      const li = ev.target.closest('[data-obra]'); const campo = ev.target.dataset.o; if (!li || !campo) return;
      const o = estado.obras.find(x => x.id === li.dataset.obra);
      o[campo] = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value; guardar(); render();
    });
    $('#listaObras').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-accion]'); if (!b) return;
      const id = b.closest('[data-obra]').dataset.obra; const obra = estado.obras.find(x => x.id === id);
      if (b.dataset.accion === 'borrarObra') {
        estado.obras = estado.obras.filter(x => x.id !== id);
        estado.relaciones.forEach(r => { r.obras = (r.obras || []).filter(x => x !== id); });
        estado.relaciones = estado.relaciones.filter(r => r.obras.length); guardar(); render();
      }
      if (b.dataset.accion === 'buscarObra') tarea(`Buscando mediaciones de «${obra.titulo}»`, async prog => {
        const { datos, busquedas } = await Api.buscarMediaciones(cfg(), estado.perfil, obra, estado.obras.filter(x => x.confirmada !== false), prog);
        const n = integrarRelaciones(datos, 'descubierto', obra.id);
        const hechas = (datos.busquedas_realizadas || []).length;
        if (!n) throw new Error(`No se encontraron mediaciones para «${obra.titulo}»${hechas ? ` tras ${hechas} búsquedas declaradas` : ''}. Verifique que el asistente tenga la búsqueda web activada; si la tenía, la obra quizá no deja rastro en la web abierta y conviene aportar evidencia (programas de mano, reseñas).`);
        prog(`${n} relaciones nuevas en ${busquedas || hechas} búsquedas`);
      });
    });
    $('#buscarTodas').onclick = () => {
      const conf = estado.obras.filter(x => x.confirmada !== false);
      if (!conf.length) { aviso('Primero hay que tener obras: use «Sugerir obras» o «Agregar obra». Las mediaciones se buscan obra por obra.', true); abrirPestana('obras'); return; }
      const modo = $('#modo').value;
      const tam = modo === 'api' ? 1 : 6;
      const lotes = []; for (let i = 0; i < conf.length; i += tam) lotes.push(conf.slice(i, i + tam));
      tarea('Buscando mediaciones', async prog => {
        let total = 0, sinResultado = 0, previo = '';
        for (let i = 0; i < lotes.length; i++) {
          const lote = lotes[i];
          const titulos = lote.map(o => `«${o.titulo}»`).join(', ');
          prog(`grupo ${i + 1} de ${lotes.length}: ${titulos}`);
          const c = cfg(); c.etiquetaManual = `${previo}Ahora: grupo ${i + 1} de ${lotes.length} (${lote.length} ${lote.length === 1 ? 'obra' : 'obras'}: ${titulos}). Al procesar se abrirá el grupo siguiente; «Cancelar» detiene la búsqueda y conserva lo ya agregado.`;
          try {
            const r = lote.length === 1
              ? await Api.buscarMediaciones(c, estado.perfil, lote[0], conf, m => prog(`grupo ${i + 1} de ${lotes.length}, ${m}`))
              : await Api.buscarMediacionesLote(c, estado.perfil, lote, conf, m => prog(`grupo ${i + 1} de ${lotes.length}, ${m}`));
            const n = integrarRelaciones(r.datos, 'descubierto', lote.length === 1 ? lote[0].id : null);
            const hechas = (r.datos.busquedas_realizadas || []).length;
            total += n; if (!n) sinResultado++;
            previo = n ? `Grupo ${i + 1} procesado: ${n} ${n === 1 ? 'relación agregada' : 'relaciones agregadas'}. ` : `Grupo ${i + 1} procesado sin relaciones${hechas ? ` (el asistente declaró ${hechas} búsquedas)` : ' (el asistente no declaró búsquedas: revise que tenga la búsqueda web activada)'}. `;
            guardar(); render();
          } catch (e) {
            if (e.cancelado) { guardar(); render(); throw new Error(`Búsqueda detenida en el grupo ${i + 1} de ${lotes.length}. Se guardaron ${total} relaciones de los grupos anteriores.`); }
            if (/API \(4(01|03)\)|Falta la clave/.test(e.message)) throw e;
            previo = `Grupo ${i + 1}: ${e.message} `;
          }
        }
        prog(sinResultado ? `${total} relaciones nuevas; ${sinResultado} grupos sin resultados` : `${total} relaciones nuevas`);
      });
    };
    $('#buscarOC').onclick = () => tarea('Buscando reconocimientos de trayectoria', async prog => {
      const { datos, busquedas } = await Api.buscarObraCompleta(cfg(), estado.perfil, estado.obras.filter(x => x.confirmada !== false), prog);
      prog(`${integrarRelaciones(datos, 'descubierto', 'OC')} relaciones nuevas en ${busquedas} búsquedas`);
    });
    $('#agregarRelacion').onclick = () => {
      estado.relaciones.unshift({ id: uid('r'), obras: [estado.obras[0] ? estado.obras[0].id : 'OC'], conjunto: '', mediador: '', tipo_mediador: '', capa: 'activacion', tipo: 'realizacion', decision: 'curaduria_externa', relacion_autor: 'externo', pais: estado.perfil.pais || '', fecha: '', procedencia: 'declarado', fuente: '', cita: '', incluir: null });
      filtro = 'todas'; guardar(); render();
    };
    $('#analizarEvidencia').onclick = () => {
      const texto = $('#evidenciaTexto').value.trim();
      if (!texto) { aviso('Pegue el texto del documento antes de analizarlo.', true); return; }
      tarea('Analizando evidencia', async prog => {
        const { datos } = await Api.analizarEvidencia(cfg(), estado.perfil, estado.obras.filter(x => x.confirmada !== false), texto, $('#evidenciaUrl').value.trim());
        prog(`${integrarRelaciones(datos, 'evidencia')} relaciones nuevas`); $('#evidenciaTexto').value = '';
      });
    };
    $('#listaRelaciones').addEventListener('change', ev => {
      const art = ev.target.closest('[data-rel]'); const campo = ev.target.dataset.r; if (!art || !campo) return;
      const r = estado.relaciones.find(x => x.id === art.dataset.rel);
      if (campo === 'obras') r.obras = ev.target.value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean); else r[campo] = ev.target.value;
      guardar(); render();
    });
    $('#listaRelaciones').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-accion]'); if (!b) return;
      const id = b.closest('[data-rel]').dataset.rel; const r = estado.relaciones.find(x => x.id === id);
      if (b.dataset.accion === 'borrarRel') estado.relaciones = estado.relaciones.filter(x => x.id !== id);
      if (b.dataset.accion === 'ciclo') r.incluir = r.incluir === null || r.incluir === undefined ? true : (r.incluir === true ? false : null);
      guardar(); render();
    });

    $('#panelReglas').addEventListener('change', ev => {
      const ruta = ev.target.dataset.regla; if (!ruta) return;
      set(reglas, ruta, ev.target.type === 'checkbox' ? ev.target.checked : (ev.target.value === '' ? null : Number(ev.target.value)));
      guardarReglas(); render();
    });
    $('#exportarReglas').onclick = () => descargar('rules.json', JSON.stringify(reglas, null, 2), 'application/json');
    $('#restablecerReglas').onclick = () => { reglas = clon(reglasSitio); guardarReglas(); renderReglas(); render(); aviso('Reglas del sitio restablecidas.'); };

    $('#guardarClave').onclick = () => { escribir(K_CLAVE, $('#clave').value.trim()); escribir(K_MODELO, $('#modelo').value); aviso('Configuración guardada en este navegador.'); };
    $('#borrarClave').onclick = () => { try { localStorage.removeItem(K_CLAVE); } catch (e) { /* */ } $('#clave').value = ''; aviso('Clave borrada de este navegador.'); };
    $('#modelo').onchange = () => escribir(K_MODELO, $('#modelo').value);
    $('#nuevo').onclick = () => { location.hash = '#buscar'; aviso('Busque a la persona para crear su perfil.'); };
    $('#cargarEjemplo').onclick = async () => {
      try { const id = 'ej-' + $('#ejemplo').value.replace('.json', ''); perfiles[id] = Object.assign(vacio(), await (await fetch('casos/' + $('#ejemplo').value)).json()); abrirPerfil(id); guardar(); $('#formPerfil').hidden = true; $('#editarPerfil').setAttribute('aria-expanded', 'false'); location.hash = '#perfil'; aviso('Ejemplo cargado.'); }
      catch (e) { aviso('No se pudo cargar el ejemplo: ' + e.message, true); }
    };
    $('#exportarJSON').onclick = () => descargar(slug() + '.json', JSON.stringify(estado, null, 2), 'application/json');
    $('#exportarCSV').onclick = () => descargar(slug() + '-mediaciones.csv', csv(), 'text/csv');
    $('#importarJSON').onchange = async ev => {
      const f = ev.target.files[0]; if (!f) return;
      try { actual = uid('p'); estado = Object.assign(vacio(), JSON.parse(await f.text())); guardar(); render(); location.hash = '#perfil'; aviso('Perfil importado.'); }
      catch (e) { aviso('El archivo no es un perfil válido: ' + e.message, true); }
      ev.target.value = '';
    };
  }

  async function iniciar() {
    try { reglasSitio = await (await fetch('rules.json', { cache: 'no-store' })).json(); }
    catch (e) { aviso('No se pudo leer rules.json. Abra la página desde GitHub Pages o un servidor local.', true); return; }
    try { reglas = Object.assign(clon(reglasSitio), JSON.parse(leer(K_REGLAS)) || {}); } catch (e) { reglas = clon(reglasSitio); }
    try { perfiles = JSON.parse(leer(K_PERFILES)) || {}; } catch (e) { perfiles = {}; }
    try { const viejo = JSON.parse(leer(K_ESTADO)); if (viejo && viejo.perfil && viejo.perfil.nombre && !Object.keys(perfiles).length) perfiles['p-anterior'] = viejo; } catch (e) { /* */ }
    for (const f of ['ejemplo-otondo.json', 'ejemplo-abols.json']) {
      const id = 'ej-' + f.replace('.json', '');
      if (!perfiles[id]) { try { perfiles[id] = Object.assign(vacio(), await (await fetch('casos/' + f)).json()); } catch (e) { /* sin ejemplos */ } }
    }
    actual = leer(K_ACTUAL);
    if (!actual || !perfiles[actual]) actual = null;
    estado = actual ? Object.assign(vacio(), perfiles[actual]) : vacio();
    escribir(K_PERFILES, JSON.stringify(perfiles));
    $('#clave').value = leer(K_CLAVE) || '';
    if (/claude\.ai|claudeusercontent|claude\.site/.test(location.hostname) || window.self !== window.top) $('#avisoVista').textContent = 'Está viendo una vista de demostración: puede explorar los ejemplos y calibrar las reglas, pero la búsqueda en la web solo funciona en la versión publicada en GitHub Pages.';
    if (leer(K_MODELO)) $('#modelo').value = leer(K_MODELO);
    $('#modo').value = leer('artmetrics.modo') || (leer(K_CLAVE) ? 'api' : 'manual');
    const modoVisible = () => { $('#camposApi').hidden = $('#modo').value !== 'api'; $('#camposGemini').hidden = $('#modo').value !== 'gemini'; };
    $('#claveGemini').value = leer('artmetrics.claveGemini') || '';
    const mg = leer('artmetrics.modeloGemini');
    if (mg) { if (![...$('#modeloGemini').options].some(o => o.value === mg)) $('#modeloGemini').add(new Option(mg, mg)); $('#modeloGemini').value = mg; }
    $('#guardarGemini').onclick = () => { escribir('artmetrics.claveGemini', $('#claveGemini').value.trim()); escribir('artmetrics.modeloGemini', $('#modeloGemini').value); escribir('artmetrics.modo', 'gemini'); aviso('Configuración de Gemini guardada en este navegador.'); };
    $('#modeloGemini').onchange = () => escribir('artmetrics.modeloGemini', $('#modeloGemini').value);
    $('#cargarModelos').onclick = () => tarea('Cargando modelos de Gemini', async prog => {
      const clave = $('#claveGemini').value.trim(); if (!clave) throw new Error('Escriba primero la clave de Gemini.');
      const lista = await Api.modelosGemini(clave);
      const actualM = $('#modeloGemini').value;
      $('#modeloGemini').innerHTML = '<option value="gemini-flash-latest">Gemini Flash, versión más reciente</option>' + lista.map(m => `<option value="${esc(m.id)}">${esc(m.nombre)} (${esc(m.id)})</option>`).join('');
      if ([...$('#modeloGemini').options].some(o => o.value === actualM)) $('#modeloGemini').value = actualM;
      prog(`${lista.length} modelos disponibles`);
    });
    $('#probarGemini').onclick = () => tarea('Probando Gemini con búsqueda', async prog => {
      escribir('artmetrics.claveGemini', $('#claveGemini').value.trim());
      const c = cfg(); c.modo = 'gemini';
      const { datos, busquedas } = await Api.buscarPersonas(c, { apellidos: 'Parra', nombre: 'Violeta', institucion: '' }, prog);
      const n = (datos.personas || []).length;
      prog(busquedas > 0 ? `funciona: ${n} personas encontradas con ${busquedas} búsquedas en Google` : `respondió con ${n} personas, pero sin usar la búsqueda en Google; los resultados pueden venir solo de la memoria del modelo`);
    });
    $('#modo').onchange = () => { escribir('artmetrics.modo', $('#modo').value); modoVisible(); };
    modoVisible();

    enlazar(); renderReglas(); mostrarVista(); render();
  }
  iniciar();
})();
