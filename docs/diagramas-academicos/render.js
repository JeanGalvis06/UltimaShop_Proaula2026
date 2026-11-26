/* Utilidades de dibujo SVG. Sin dependencias externas: funciona abriendo index.html. */
(function () {
  'use strict';

  const esc = (valor) => String(valor ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const color = {
    ink: '#17212b', muted: '#5d6b78', line: '#9aa7b2', navy: '#123c61',
    admin: '#1f7a55', operador: '#26639a', emprendedor: '#26639a', comun: '#8a6d1f', sistema: '#7a3f7a',
    error: '#a33a32', ok: '#1f7a55', warn: '#8a6d1f'
  };

  const rolColor = (rol) => ({
    admin: color.admin, operador: color.operador, emprendedor: color.emprendedor, comun: color.comun,
    sistema: color.sistema, externo: color.ink, error: color.error
  }[rol] || color.ink);

  function doc(width, height, body, titulo, subtitulo, extraDefs) {
    const defs = `
      <defs>
        <marker id="punta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="${color.ink}"/>
        </marker>
        <marker id="punta-suave" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="${color.muted}"/>
        </marker>
        <marker id="punta-color" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/>
        </marker>
        <pattern id="trama" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 8 L8 0" stroke="#e3e9ee" stroke-width="1"/>
        </pattern>
        ${extraDefs || ''}
      </defs>`;
    const cabecera = `
      <text x="24" y="30" class="svg-title">${esc(titulo || '')}</text>
      ${subtitulo ? `<text x="24" y="49" class="svg-sub">${esc(subtitulo)}</text>` : ''}
      <line x1="24" y1="${subtitulo ? 60 : 44}" x2="${width - 24}" y2="${subtitulo ? 60 : 44}" stroke="${color.line}" stroke-width="1"/>`;
    return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      ${defs}<rect width="${width}" height="${height}" fill="#fff"/>${cabecera}${body}
    </svg>`;
  }

  function texto(x, y, valor, o = {}) {
    return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" class="${o.cls || ''}"
      font-size="${o.size || 12}" font-weight="${o.weight || 400}" fill="${o.fill || color.ink}"
      ${o.transform ? `transform="${o.transform}"` : ''}>${esc(valor)}</text>`;
  }

  function multiTexto(x, y, lineas, o = {}) {
    const lista = Array.isArray(lineas) ? lineas : String(lineas ?? '').split('\n');
    return lista.map((linea, i) =>
      texto(x, y + i * (o.interlineado || 15), linea, { ...o, anchor: o.anchor || 'middle' })).join('');
  }

  function caja(x, y, w, h, etiqueta, o = {}) {
    const rx = o.rx ?? (o.redondeada === false ? 0 : 9);
    const relleno = o.relleno || '#fff';
    const trazo = o.trazo || color.ink;
    const cuerpo = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"
      fill="${relleno}" stroke="${trazo}" stroke-width="${o.grosor || 1.6}"
      ${o.dashed ? 'stroke-dasharray="6 4"' : ''}/>`;
    if (!etiqueta) return cuerpo;
    const dentro = o.alinear === 'izquierda'
      ? texto(x + 12, y + 21, etiqueta, { anchor: 'start', weight: 650, size: o.size || 12, fill: o.texto || color.ink })
      : multiTexto(x + w / 2, y + h / 2 + 4, etiqueta, { weight: 650, size: o.size || 12, fill: o.texto || color.ink, interlineado: o.interlineado || 15 });
    return cuerpo + dentro;
  }

  function elipse(cx, cy, rx, ry, etiqueta, o = {}) {
    const cuerpo = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${o.relleno || '#fff'}"
      stroke="${o.trazo || color.ink}" stroke-width="${o.grosor || 1.6}" ${o.dashed ? 'stroke-dasharray="6 4"' : ''}/>`;
    return cuerpo + (etiqueta ? multiTexto(cx, cy + 4, etiqueta, { weight: 650, size: o.size || 12, fill: o.texto || color.ink, interlineado: 15 }) : '');
  }

  function rombo(cx, cy, w, h, etiqueta, o = {}) {
    const p = `${cx},${cy - h / 2} ${cx + w / 2},${cy} ${cx},${cy + h / 2} ${cx - w / 2},${cy}`;
    return `<polygon points="${p}" fill="${o.relleno || '#fff'}" stroke="${o.trazo || color.ink}" stroke-width="1.6"/>`
      + multiTexto(cx, cy + 4, etiqueta, { size: o.size || 10.5, weight: 600, fill: color.ink, interlineado: 13 });
  }

  function actor(x, y, etiqueta, o = {}) {
    const c = rolColor(o.rol);
    const s = o.escala || 1;
    const cy = y + 14 * s;
    const cuerpo = `
      <circle cx="${x}" cy="${cy}" r="${8 * s}" fill="#fff" stroke="${c}" stroke-width="1.7"/>
      <line x1="${x}" y1="${cy + 8 * s}" x2="${x}" y2="${cy + 32 * s}" stroke="${c}" stroke-width="1.7"/>
      <line x1="${x - 15 * s}" y1="${cy + 16 * s}" x2="${x + 15 * s}" y2="${cy + 16 * s}" stroke="${c}" stroke-width="1.7"/>
      <line x1="${x}" y1="${cy + 32 * s}" x2="${x - 13 * s}" y2="${cy + 52 * s}" stroke="${c}" stroke-width="1.7"/>
      <line x1="${x}" y1="${cy + 32 * s}" x2="${x + 13 * s}" y2="${cy + 52 * s}" stroke="${c}" stroke-width="1.7"/>
      ${multiTexto(x, cy + 70 * s, etiqueta, { size: o.size || 11, weight: 650, fill: c, interlineado: 14 })}`;
    return cuerpo;
  }

  function linea(x1, y1, x2, y2, o = {}) {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.trazo || color.ink}"
      stroke-width="${o.grosor || 1.5}" ${o.dashed ? 'stroke-dasharray="6 4"' : ''}
      ${o.flecha === false ? '' : `marker-end="url(#${o.dashed ? 'punta-suave' : 'punta'})"`}/>`;
  }

  function polilinea(puntos, o = {}) {
    const pts = puntos.map(p => p.join(',')).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${o.trazo || color.ink}" stroke-width="${o.grosor || 1.5}"
      ${o.dashed ? 'stroke-dasharray="6 4"' : ''}
      ${o.flecha === false ? '' : `marker-end="url(#${o.dashed ? 'punta-suave' : 'punta'})"`}/>`;
  }

  function etiqueta(x, y, valor, o = {}) {
    const ancho = Math.max(46, String(valor).length * (o.size || 10.2) * 0.56 + 14);
    return `<rect x="${x - ancho / 2}" y="${y - 11}" width="${ancho}" height="19" rx="4" fill="#fff" stroke="none"/>`
      + texto(x, y + 3, valor, { size: o.size || 10.2, fill: o.fill || '#33414d', weight: o.weight || 500, anchor: 'middle' });
  }

  function generalizacion(x1, y1, x2, y2) {
    const angulo = Math.atan2(y2 - y1, x2 - x1);
    const longitud = 11;
    const bx = x2 - Math.cos(angulo) * longitud;
    const by = y2 - Math.sin(angulo) * longitud;
    const nx = -Math.sin(angulo) * 5.5;
    const ny = Math.cos(angulo) * 5.5;
    return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${color.ink}" stroke-width="1.4"/>`
      + `<polygon points="${x2},${y2} ${bx + nx},${by + ny} ${bx - nx},${by - ny}" fill="#fff" stroke="${color.ink}" stroke-width="1.3"/>`;
  }

  function relacion(x1, y1, x2, y2, o = {}) {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.trazo || color.line}" stroke-width="1.3"
      ${o.dashed ? 'stroke-dasharray="5 4"' : ''}/>`;
  }

  function nota(x, y, w, h, lineas, o = {}) {
    const esquina = 12;
    const forma = `M${x},${y} H${x + w - esquina} L${x + w},${y + esquina} V${y + h} H${x} Z`;
    return `<path d="${forma}" fill="${o.relleno || '#fffbe9'}" stroke="${o.trazo || color.line}" stroke-width="1.2"/>
      <path d="M${x + w - esquina},${y} V${y + esquina} H${x + w}" fill="none" stroke="${o.trazo || color.line}" stroke-width="1.2"/>
      ${multiTexto(x + 10, y + 20, lineas, { anchor: 'start', size: o.size || 10.5, fill: o.texto || '#5b4f24', interlineado: 14 })}`;
  }

  function limite(x, y, w, h, titulo) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${color.navy}" fill-opacity="0.025"
      stroke="${color.navy}" stroke-width="1.8" stroke-dasharray="9 5"/>
      <text x="${x + 16}" y="${y + 23}" class="svg-sub" fill="${color.navy}" font-weight="700">${esc(titulo)}</text>`;
  }

  function casoUso(cx, cy, rx, ry, etiqueta, rol, o = {}) {
    const c = rolColor(rol);
    return elipse(cx, cy, rx, ry, etiqueta, { trazo: c, relleno: '#fff', size: o.size || 11.5, texto: color.ink })
      + texto(cx, cy + ry + 15, rol.toUpperCase().replace('comun', 'compartido'), { size: 8.5, fill: c, weight: 800 });
  }

  function etiquetaInclude(x, y, textoLinea) {
    return texto(x, y, textoLinea, { size: 9.5, fill: color.muted, cls: 'svg-edge' });
  }

  function carril(x, y, w, h, titulo, o = {}) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${o.relleno || '#fbfcfd'}" stroke="${color.line}" stroke-width="1"/>
      <rect x="${x}" y="${y}" width="26" height="${h}" fill="${o.color || color.navy}" fill-opacity="0.10"/>
      <text x="${x + 13}" y="${y + h / 2}" transform="rotate(-90 ${x + 13} ${y + h / 2})"
        text-anchor="middle" font-size="10.5" font-weight="700" fill="${o.color || color.navy}">${esc(titulo)}</text>`;
  }

  function inicio(x, y) {
    return `<circle cx="${x}" cy="${y}" r="11" fill="#fff" stroke="${color.ink}" stroke-width="1.7"/>
      <circle cx="${x}" cy="${y}" r="4" fill="${color.ink}"/>`;
  }

  function fin(x, y) {
    return `<circle cx="${x}" cy="${y}" r="11" fill="#fff" stroke="${color.ink}" stroke-width="1.7"/>
      <circle cx="${x}" cy="${y}" r="7.5" fill="none" stroke="${color.ink}" stroke-width="1.4"/>`;
  }

  function actividad(x, y, w, h, etiqueta, o = {}) {
    return caja(x, y, w, h, etiqueta, { rx: 7, size: o.size || 10.5, trazo: o.trazo || color.ink, relleno: o.relleno || '#fff', interlineado: 13 });
  }

  function vida(x, top, bottom, etiqueta, o = {}) {
    return `<line x1="${x}" y1="${top}" x2="${x}" y2="${bottom}" stroke="${color.line}" stroke-width="1.3" stroke-dasharray="5 5"/>
      ${caja(x - (o.ancho || 62) / 2, top - 26, o.ancho || 62, 26, etiqueta, { rx: 5, size: 10.5, trazo: rolColor(o.rol), relleno: '#fff', texto: rolColor(o.rol) })}`;
  }

  function mensaje(x1, x2, y, etiqueta, o = {}) {
    const trazo = o.trazo || color.ink;
    const derecha = x2 >= x1;
    const lineaSvg = `<line x1="${x1}" y1="${y}" x2="${derecha ? x2 - 4 : x2 + 4}" y2="${y}"
      stroke="${trazo}" stroke-width="1.5" marker-end="url(#punta)"/>`;
    const etc = o.flechaDashed ? 'stroke-dasharray="5 4"' : '';
    return `<line x1="${x1}" y1="${y}" x2="${derecha ? x2 - 4 : x2 + 4}" y2="${y}"
      stroke="${trazo}" stroke-width="1.5" ${etc} marker-end="url(#punta)"/>`
      + texto((x1 + x2) / 2, y - 6, etiqueta, { size: 10, fill: trazo, weight: 600 });
  }

  function activacion(x, y, h, o = {}) {
    return `<rect x="${x - 5}" y="${y}" width="10" height="${h}" fill="${o.relleno || '#e8f0f7'}" stroke="${color.navy}" stroke-width="1"/>`;
  }

  function marco(x, y, w, h, tipo, condicion) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="none" stroke="${color.line}" stroke-width="1.2" stroke-dasharray="7 4"/>
      <rect x="${x}" y="${y}" width="${Math.min(190, w - 10)}" height="20" fill="#fff"/>
      <text x="${x + 8}" y="${y + 14}" text-anchor="start" font-size="10.5" font-weight="700" fill="${color.navy}">${esc(condicion ? tipo + ' [' + condicion + ']' : tipo)}</text>`;
  }

  function tabla(x, y, anchos, filas, o = {}) {
    const altoFila = o.altoFila || 28;
    let salida = `<rect x="${x}" y="${y}" width="${anchos.reduce((a, b) => a + b, 0)}" height="${altoFila * filas.length}" fill="#fff" stroke="${color.line}" stroke-width="1"/>`;
    let cursorX = x;
    anchos.forEach((ancho, i) => {
      salida += `<line x1="${cursorX}" y1="${y}" x2="${cursorX}" y2="${y + altoFila * filas.length}" stroke="${color.line}" stroke-width="1"/>`;
      if (o.cabecera === false) {
        salida += texto(cursorX + ancho / 2, y + 18, filas[0][i], { size: 10.5, weight: 700, fill: color.navy });
      }
      cursorX += ancho;
    });
    salida += `<line x1="${x + anchos.reduce((a, b) => a + b, 0)}" y1="${y}" x2="${x + anchos.reduce((a, b) => a + b, 0)}" y2="${y + altoFila * filas.length}" stroke="${color.line}" stroke-width="1"/>`;
    filas.forEach((fila, r) => {
      const fy = y + r * altoFila;
      salida += `<line x1="${x}" y1="${fy}" x2="${x + anchos.reduce((a, b) => a + b, 0)}" y2="${fy}" stroke="${color.line}" stroke-width="1"/>`;
      let cx = x;
      fila.forEach((celda, c) => {
        if (o.cabecera !== false || r > 0) salida += texto(cx + anchos[c] / 2, fy + 18, celda, { size: 10, fill: color.ink });
        cx += anchos[c];
      });
    });
    return salida;
  }

  window.DR = {
    esc, color, rolColor, doc, texto, multiTexto, caja, elipse, rombo, actor,
    linea, polilinea, etiqueta, generalizacion, relacion, nota, limite, casoUso,
    etiquetaInclude, carril, inicio, fin, actividad, vida, mensaje, activacion,
    marco, tabla
  };
})();
