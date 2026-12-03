/* Motor de reglas: índice de mediación (α), obras autonomizadas y perfil.
   Funciones puras, sin dependencias. Se usa en el navegador (window.Engine) y en Node (tests). */
(function (root) {
  'use strict';

  const OC = 'OC'; // unidad "obra completa"

  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\b(the|el|la|los|las|de|del|y|and)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function year(d) {
    if (d === null || d === undefined || d === '') return null;
    const m = String(d).match(/(1[5-9]\d\d|20\d\d)/);
    return m ? parseInt(m[1], 10) : null;
  }

  /* Decide si una relación cuenta y por qué no, si no cuenta. */
  function validity(rel, rules) {
    if (rel.incluir === true) return { ok: true, motivo: 'Incluida manualmente' };
    if (rel.incluir === false) return { ok: false, motivo: 'Excluida manualmente' };
    const capa = rel.capa || 'presencia';
    if (!rules.capas[capa]) return { ok: false, motivo: 'Capa no contada: ' + capa };
    const relacion = rel.relacion_autor || 'externo';
    if (rules.excluir_relacion[relacion]) return { ok: false, motivo: 'Falta de externalidad: ' + relacion.replace('_', ' ') };
    const decision = rel.decision || 'desconocida';
    if (rules.excluir_decision[decision]) return { ok: false, motivo: 'Decisión no independiente: ' + decision.replace('_', ' ') };
    const proc = rel.procedencia || 'descubierto';
    if (rules.procedencias_contadas && rules.procedencias_contadas[proc] === false) return { ok: false, motivo: 'Procedencia no contada: ' + proc };
    if (!rel.mediador || !String(rel.mediador).trim()) return { ok: false, motivo: 'Sin mediador identificado' };
    return { ok: true, motivo: '' };
  }

  /* Asigna cada relación válida a una o más unidades de conteo.
     - obra_completa: unidad OC
     - selección sobre varias obras con regla del conjunto: unidad de conjunto
     - realización sobre varias obras: una vez por obra */
  function units(rel, rules) {
    const obras = Array.isArray(rel.obras) ? rel.obras.filter(Boolean) : (rel.obra ? [rel.obra] : []);
    if (!obras.length || obras.includes(OC)) return [OC];
    if (obras.length === 1) return obras;
    const tipo = rel.tipo || 'seleccion';
    if (tipo === 'realizacion' || !rules.regla_conjunto) return obras;
    const etiqueta = rel.conjunto || obras.slice().sort().join('+');
    return ['SET:' + etiqueta + '|' + obras.slice().sort().join('+')];
  }

  function compute(state, rules, opts) {
    opts = opts || {};
    const refYear = rules.anio_referencia || opts.anioActual || new Date().getFullYear();
    const desde = refYear - rules.ventana_anios + 1;
    const worksById = {};
    (state.obras || []).forEach(w => { worksById[w.id] = w; });
    const confirmed = id => id === OC || (worksById[id] && worksById[id].confirmada !== false);

    const unitMap = {}; // unidad -> {mediadores:Map(norm->{nombre, rels}), capas:Set}
    const evaluated = [];

    (state.relaciones || []).forEach(rel => {
      const v = validity(rel, rules);
      let u = v.ok ? units(rel, rules) : [];
      u = u.filter(x => x.startsWith('SET:') ? x.slice(x.lastIndexOf('|') + 1).split('+').some(confirmed) : confirmed(x));
      const ok = v.ok && u.length > 0;
      evaluated.push({ rel, ok, motivo: ok ? '' : (v.motivo || 'Obra no confirmada'), unidades: u });
      if (!ok) return;
      u.forEach(unit => {
        if (!unitMap[unit]) unitMap[unit] = { mediadores: {}, capas: new Set() };
        const key = norm(rel.mediador);
        const m = unitMap[unit].mediadores[key] || (unitMap[unit].mediadores[key] = { nombre: rel.mediador, rels: [] });
        m.rels.push(rel);
        unitMap[unit].capas.add(rel.capa);
      });
    });

    function alphaFor(filterRel) {
      let total = 0, autonom = 0;
      const detalle = [];
      Object.keys(unitMap).forEach(unit => {
        const meds = Object.values(unitMap[unit].mediadores).filter(m => m.rels.some(filterRel));
        const n = meds.length;
        if (!n) return;
        const capas = new Set();
        meds.forEach(m => m.rels.filter(filterRel).forEach(r => capas.add(r.capa)));
        let aporte;
        if (unit === OC) aporte = rules.obra_completa_lineal ? n : Math.log2(1 + n);
        else aporte = Math.log2(1 + n);
        const aut = unit !== OC && (n >= rules.autonomia_umbral_mediadores || rules.autonomia_capas.some(c => capas.has(c)));
        if (aut) autonom++;
        total += aporte;
        detalle.push({ unidad: unit, n, aporte, autonomizada: aut, capas: Array.from(capas), mediadores: meds.map(m => m.nombre) });
      });
      detalle.sort((a, b) => b.aporte - a.aporte);
      return { alpha: total, autonomizadas: autonom, detalle };
    }

    const todos = alphaFor(() => true);
    const enVentana = r => { const y = year(r.fecha); return y === null ? rules.sin_fecha_en_ventana : (y >= desde && y <= refYear); };
    const ventana = alphaFor(enVentana);
    const soloExternos = alphaFor(r => (r.procedencia || 'descubierto') !== 'declarado');
    const soloVerif = alphaFor(r => r.procedencia === 'verificado' || r.procedencia === 'evidencia');

    // Perfil descriptivo
    const valid = evaluated.filter(e => e.ok).map(e => e.rel);
    const paisAutor = norm(state.perfil && state.perfil.pais || 'chile');
    const conPais = valid.filter(r => r.pais);
    const internacional = conPais.filter(r => norm(r.pais) !== paisAutor).length;
    const capas = {};
    valid.forEach(r => { capas[r.capa] = (capas[r.capa] || 0) + 1; });
    const indep = valid.filter(r => ['jurado_externo', 'encargo_externo', 'curaduria_externa'].includes(r.decision)).length;
    const medCount = {};
    valid.forEach(r => { const k = norm(r.mediador); medCount[k] = (medCount[k] || 0) + 1; });
    const maxMed = Math.max(0, ...Object.values(medCount));
    const distancias = [];
    valid.forEach(r => {
      const ym = year(r.fecha);
      const ids = Array.isArray(r.obras) ? r.obras : [];
      ids.forEach(id => {
        const w = worksById[id];
        const yw = w ? year(w.anio) : null;
        if (ym !== null && yw !== null && ym >= yw) distancias.push(ym - yw);
      });
    });
    distancias.sort((a, b) => a - b);
    const mediana = distancias.length ? distancias[Math.floor(distancias.length / 2)] : null;
    const proc = {};
    valid.forEach(r => { const p = r.procedencia || 'descubierto'; proc[p] = (proc[p] || 0) + 1; });

    return {
      anioReferencia: refYear,
      ventanaDesde: desde,
      total: todos,
      ventana,
      sinDeclarados: soloExternos,
      verificado: soloVerif,
      evaluadas: evaluated,
      perfil: {
        relacionesValidas: valid.length,
        mediadoresDistintos: Object.keys(medCount).length,
        alcanceInternacional: conPais.length ? internacional / conPais.length : null,
        relacionesConPais: conPais.length,
        capas,
        independenciaAlta: valid.length ? indep / valid.length : null,
        concentracion: valid.length ? maxMed / valid.length : null,
        distanciaMediana: mediana,
        distanciaMaxima: distancias.length ? distancias[distancias.length - 1] : null,
        procedencias: proc
      }
    };
  }

  const Engine = { compute, validity, units, norm, year, OC };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
