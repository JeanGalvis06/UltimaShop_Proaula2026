/* Navegación, búsqueda, zoom, descarga e impresión de la galería de diagramas. */
(function () {
  'use strict';

  const listado = window.DIAGRAMAS || [];
  const $ = (selector) => document.querySelector(selector);
  const nav = $('#nav');
  const buscar = $('#buscar');
  const inner = $('#lienzo-inner');
  const wrap = $('#lienzo-wrap');
  const modal = $('#leyenda');

  let actualId = listado.length ? listado[0].id : null;
  let visibles = listado.slice();
  let escala = 1;
  let tx = 0;
  let ty = 0;
  let arrastrando = false;
  let origen = null;

  function normalizar(texto) {
    return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function construirNav() {
    const filtro = normalizar(buscar.value).trim();
    visibles = listado.filter(d => normalizar([d.titulo, d.categoria, d.subtitulo, d.descripcion, (d.etiquetas || []).join(' ')].join(' ')).includes(filtro));
    const grupos = new Map();
    visibles.forEach(d => {
      if (!grupos.has(d.categoria)) grupos.set(d.categoria, []);
      grupos.get(d.categoria).push(d);
    });
    nav.innerHTML = '';
    if (!visibles.length) {
      nav.innerHTML = '<p class="nav-vacio">No hay diagramas para esa búsqueda.</p>';
      return;
    }
    grupos.forEach((diagramas, categoria) => {
      const titulo = document.createElement('p');
      titulo.className = 'nav-group';
      titulo.textContent = categoria;
      nav.appendChild(titulo);
      diagramas.forEach(d => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'nav-item' + (d.id === actualId ? ' activo' : '');
        boton.dataset.id = d.id;
        const numero = String(listado.indexOf(d) + 1).padStart(2, '0');
        boton.innerHTML = `<span class="nav-num">${numero}</span><span>${d.titulo}<small>${d.tipo}</small></span>`;
        boton.addEventListener('click', () => seleccionar(d.id));
        nav.appendChild(boton);
      });
    });
  }

  function aplicarTransform() {
    inner.style.transform = `translate(${tx}px, ${ty}px) scale(${escala})`;
  }

  function reiniciarVista() {
    escala = 1; tx = 0; ty = 0;
    aplicarTransform();
  }

  function seleccionar(id) {
    const d = listado.find(x => x.id === id);
    if (!d) return;
    actualId = id;
    inner.innerHTML = d.render();
    $('#ruta').textContent = `Diagramas / ${d.categoria} / ${d.tipo}`;
    $('#titulo').textContent = d.titulo;
    $('#subtitulo').textContent = d.subtitulo || '';
    $('#descripcion').textContent = d.descripcion || '';
    const fuentes = $('#fuentes');
    fuentes.innerHTML = (d.fuentes || []).map(f => `<li><code>${f}</code></li>`).join('') || '<li>No declaradas</li>';
    const notas = $('#notas');
    notas.innerHTML = (d.notas || []).map(n => `<li>${n}</li>`).join('') || '<li>Sin notas adicionales.</li>';
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('activo', b.dataset.id === id));
    const activo = document.querySelector('.nav-item.activo');
    if (activo) activo.scrollIntoView({ block: 'nearest' });
    reiniciarVista();
    document.title = `${d.titulo} · Ultima Shop diagramas`;
    if (window.innerWidth <= 980) $('#sidebar').classList.remove('abierta');
  }

  function zoom(factor) {
    escala = Math.min(3, Math.max(0.45, escala * factor));
    aplicarTransform();
  }

  function descargar() {
    const svg = inner.querySelector('svg');
    if (!svg) return;
    const clon = svg.cloneNode(true);
    clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clon.setAttribute('width', clon.getAttribute('viewBox').split(' ')[2]);
    clon.setAttribute('height', clon.getAttribute('viewBox').split(' ')[3]);
    const texto = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clon);
    const url = URL.createObjectURL(new Blob([texto], { type: 'image/svg+xml;charset=utf-8' }));
    const a = document.createElement('a');
    const d = listado.find(x => x.id === actualId);
    a.href = url;
    a.download = `${String(listado.indexOf(d) + 1).padStart(2, '0')}-${d.id}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function moverEnLista(delta) {
    if (!visibles.length) return;
    const idx = visibles.findIndex(d => d.id === actualId);
    const siguiente = visibles[(idx + delta + visibles.length) % visibles.length];
    seleccionar(siguiente.id);
  }

  buscar.addEventListener('input', construirNav);

  $('#zoom-in').addEventListener('click', () => zoom(1.16));
  $('#zoom-out').addEventListener('click', () => zoom(1 / 1.16));
  $('#zoom-fit').addEventListener('click', reiniciarVista);
  $('#descargar').addEventListener('click', descargar);
  $('#imprimir').addEventListener('click', () => window.print());

  $('#menu').addEventListener('click', () => $('#sidebar').classList.toggle('abierta'));
  $('#abrir-leyenda').addEventListener('click', () => {
    if (modal.showModal) modal.showModal(); else modal.setAttribute('open', '');
  });
  $('#cerrar-leyenda').addEventListener('click', () => modal.close ? modal.close() : modal.removeAttribute('open'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal && modal.close) modal.close();
  });

  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.08 : 1 / 1.08);
  }, { passive: false });

  wrap.addEventListener('pointerdown', (e) => {
    arrastrando = true;
    origen = { x: e.clientX - tx, y: e.clientY - ty };
    inner.classList.add('arrastrando');
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!arrastrando) return;
    tx = e.clientX - origen.x;
    ty = e.clientY - origen.y;
    aplicarTransform();
  });
  const soltar = () => { arrastrando = false; inner.classList.remove('arrastrando'); };
  wrap.addEventListener('pointerup', soltar);
  wrap.addEventListener('pointercancel', soltar);

  document.addEventListener('keydown', (e) => {
    if (e.target === buscar) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moverEnLista(1); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); moverEnLista(1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); moverEnLista(-1); }
    if (e.key === '+' || e.key === '=') zoom(1.16);
    if (e.key === '-') zoom(1 / 1.16);
    if (e.key === '0') reiniciarVista();
    if (e.key === 'Escape' && modal.open && modal.close) modal.close();
  });

  construirNav();
  if (actualId) seleccionar(actualId);
})();
