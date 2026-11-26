import { preservarEnvio, reindexarFilas } from './formularios.js';

(function () {
  'use strict';

  const toggle = document.querySelector('[data-sidebar-toggle]');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');

  function abrirMenu() {
    if (!sidebar || !overlay) return;
    sidebar.classList.add('sidebar-open');
    overlay.hidden = false;
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
  }

  function cerrarMenu(devolverFoco) {
    if (!sidebar || !overlay) return;
    sidebar.classList.remove('sidebar-open');
    overlay.hidden = true;
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      if (devolverFoco) toggle.focus();
    }
  }

  toggle?.addEventListener('click', function () {
    if (sidebar?.classList.contains('sidebar-open')) cerrarMenu(true);
    else abrirMenu();
  });
  overlay?.addEventListener('click', function () { cerrarMenu(true); });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 760) cerrarMenu(false);
  });

  function enfocables(dialogo) {
    return Array.from(dialogo.querySelectorAll('button, input, select, textarea, a[href]'))
      .filter(function (elemento) {
        return !elemento.disabled && elemento.type !== 'hidden'
          && !elemento.closest('fieldset:disabled');
      });
  }

  function registrarDialogo(dialogo) {
    let anterior = null;

    dialogo.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        dialogo.close();
        return;
      }
      if (evento.key !== 'Tab') return;

      const lista = enfocables(dialogo);
      if (!lista.length) {
        evento.preventDefault();
        return;
      }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      if (evento.shiftKey && (document.activeElement === primero || document.activeElement === dialogo)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primero.focus();
      }
    });

    dialogo.addEventListener('close', function () {
      if (anterior && typeof anterior.focus === 'function') anterior.focus();
    });

    return function abrir() {
      anterior = document.activeElement;
      if (typeof dialogo.showModal !== 'function') return;
      dialogo.showModal();
      const primero = enfocables(dialogo)[0];
      if (primero) primero.focus();
    };
  }

  const abrirDialogos = new Map();
  document.querySelectorAll('dialog').forEach(function (dialogo) {
    if (dialogo.id === 'dialogo-general') return;
    abrirDialogos.set(dialogo.id, registrarDialogo(dialogo));
  });

  document.querySelectorAll('[data-dialog-open]').forEach(function (boton) {
    boton.addEventListener('click', function () {
      abrirDialogos.get(boton.dataset.dialogOpen)?.();
    });
  });

  document.querySelectorAll('[data-dialog-close]').forEach(function (boton) {
    boton.addEventListener('click', function () { boton.closest('dialog')?.close(); });
  });

  document.querySelectorAll('dialog').forEach(function (dialogo) {
    if (dialogo.id === 'dialogo-general') return;
    dialogo.addEventListener('click', function (evento) {
      if (evento.target === dialogo) dialogo.close();
    });
  });

  const confirmar = document.getElementById('dialogo-estado');
  if (confirmar) {
    const formulario = confirmar.querySelector('form');
    const mensaje = confirmar.querySelector('[data-confirmar-mensaje]');
    const campoEstado = confirmar.querySelector('[name="activo"]');
    document.querySelectorAll('[data-confirmar-estado]').forEach(function (boton) {
      boton.addEventListener('click', function () {
        formulario.action = boton.dataset.confirmarEstado;
        campoEstado.value = boton.dataset.activo;
        if (mensaje) mensaje.textContent = boton.dataset.mensaje;
        abrirDialogos.get('dialogo-estado')?.();
      });
    });
  }

  document.addEventListener('keydown', function (evento) {
    if (evento.key === 'Escape' && sidebar?.classList.contains('sidebar-open')) cerrarMenu(true);
  });

  const ventaForm = document.querySelector('[data-venta-form]');
  if (ventaForm) {
    const contenedor = document.getElementById('items-container');
    const botonAgregar = document.getElementById('agregar-item');
    const formato = new Intl.NumberFormat('es-CO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

    function filtrarOpciones(fila) {
      const tipo = fila.querySelector('.item-tipo')?.value;
      const referencia = fila.querySelector('.item-referencia');
      if (!referencia) return;
      const productoId = referencia.selectedOptions[0]?.value || '';
      Array.from(referencia.options).forEach(function (opcion) {
        if (!opcion.value) return;
        const visible = opcion.dataset.tipo === tipo;
        opcion.hidden = !visible;
        opcion.disabled = !visible;
        if (!visible && opcion.selected) referencia.value = '';
      });

      const variante = fila.querySelector('.item-variante');
      const precio = fila.querySelector('.item-precio');
      let primeraVariante = null;
      if (variante) {
        Array.from(variante.options).forEach(function (opcion) {
          if (!opcion.value) return;
          const visible = tipo === 'PRODUCTO' && opcion.dataset.producto === productoId;
          opcion.hidden = !visible;
          opcion.disabled = !visible;
          if (visible && !primeraVariante) primeraVariante = opcion;
          if (!visible && opcion.selected) variante.value = '';
        });
        if (tipo !== 'PRODUCTO') variante.value = '';
        else if (primeraVariante && !variante.value) {
          variante.value = primeraVariante.value;
          if (precio && !precio.value) precio.value = primeraVariante.dataset.precio || '';
        }
      }

      const unidades = fila.querySelector('.item-unidades');
      if (unidades) {
        const seleccionada = variante?.selectedOptions[0];
        const porUnidad = tipo === 'PRODUCTO' && seleccionada?.dataset.seguimiento === 'unidad';
        const varianteId = seleccionada?.value || '';
        Array.from(unidades.options).forEach(function (opcion) {
          const visible = porUnidad && opcion.dataset.variante === varianteId;
          opcion.hidden = !visible;
          opcion.disabled = !visible;
          if (!visible) opcion.selected = false;
        });
        unidades.disabled = !porUnidad;
        const etiqueta = unidades.closest('label');
        if (etiqueta) etiqueta.hidden = !porUnidad;
      }
    }

    function subtotalDe(fila) {
      const manual = Number.parseFloat(fila.querySelector('.item-precio')?.value);
      const variante = fila.querySelector('.item-variante')?.selectedOptions[0];
      const referencia = fila.querySelector('.item-referencia')?.selectedOptions[0];
      const precio = Number.isFinite(manual)
        ? manual
        : Number.parseFloat(variante?.dataset.precio || referencia?.dataset.precio || '0');
      const cantidad = Number.parseInt(fila.querySelector('.item-cantidad')?.value || '0', 10);
      if (!Number.isFinite(precio) || !Number.isFinite(cantidad) || cantidad <= 0) return 0;
      return precio * cantidad;
    }

    function actualizarTotales() {
      let bruto = 0;
      contenedor?.querySelectorAll('.venta-item').forEach(function (fila) {
        filtrarOpciones(fila);
        const subtotal = subtotalDe(fila);
        bruto += subtotal;
        const destino = fila.querySelector('[data-subtotal]');
        if (destino) destino.textContent = '$ ' + formato.format(subtotal);
      });
      const descuentoValor = Number.parseFloat(ventaForm.querySelector('[data-descuento]')?.value);
      const descuento = Number.isFinite(descuentoValor) && descuentoValor > 0 ? descuentoValor : 0;
      const destinoBruto = ventaForm.querySelector('[data-total-bruto]');
      const destinoDescuento = ventaForm.querySelector('[data-total-descuento]');
      const destinoTotal = ventaForm.querySelector('[data-total-provisional]');
      if (destinoBruto) destinoBruto.textContent = '$ ' + formato.format(bruto);
      if (destinoDescuento) destinoDescuento.textContent = '$ ' + formato.format(descuento);
      if (destinoTotal) destinoTotal.textContent = '$ ' + formato.format(Math.max(0, bruto - descuento));
    }

    ventaForm.addEventListener('change', function (evento) {
      if (evento.target.matches('.item-tipo')) {
        const fila = evento.target.closest('.venta-item');
        const referencia = fila?.querySelector('.item-referencia');
        const variante = fila?.querySelector('.item-variante');
        const precio = fila?.querySelector('.item-precio');
        if (referencia) referencia.value = '';
        if (variante) variante.value = '';
        if (precio) precio.value = '';
      }
      actualizarTotales();
    });

    ventaForm.addEventListener('input', function (evento) {
      if (evento.target.matches('.item-cantidad, .item-precio, [data-descuento]')) actualizarTotales();
    });

    function actualizarNumeroItems() {
      const contador = document.querySelector('[data-items-count]');
      if (contador && contenedor) contador.textContent = String(contenedor.querySelectorAll('.venta-item').length);
    }

    ventaForm.addEventListener('click', function (evento) {
      const botonEliminar = evento.target.closest('.item-eliminar');
      if (!botonEliminar || !contenedor) return;
      if (contenedor.querySelectorAll('.venta-item').length <= 1) return;
      botonEliminar.closest('.venta-item').remove();
      reindexarFilas(contenedor, '.venta-item', 'items');
      actualizarNumeroItems();
      actualizarTotales();
    });

    botonAgregar?.addEventListener('click', function () {
      if (!contenedor) return;
      const plantilla = contenedor.querySelector('.venta-item');
      if (!plantilla) return;
      const copia = plantilla.cloneNode(true);
      copia.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(function (campo) {
        campo.value = '';
      });
      copia.querySelectorAll('.item-unidades option').forEach(function (opcion) { opcion.selected = false; });
      copia.querySelectorAll('.aviso-campo').forEach(function (aviso) { aviso.remove(); });
      contenedor.appendChild(copia);
      reindexarFilas(contenedor, '.venta-item', 'items');
      actualizarNumeroItems();
      filtrarOpciones(copia);
      actualizarTotales();
    });

    // La clave de idempotencia evita duplicados en el servidor; esto evita además
    // que el navegador envíe dos veces mientras espera la respuesta.
    ventaForm.addEventListener('submit', function () {
      const boton = ventaForm.querySelector('button[type="submit"]');
      if (boton && !boton.disabled) {
        boton.disabled = true;
        boton.textContent = 'Registrando venta…';
      }
    });

    actualizarTotales();
  }

  const compraForm = document.querySelector('[data-compra-form]');
  if (compraForm) {
    const contenedor = document.getElementById('lineas-container');
    const botonAgregar = document.getElementById('agregar-linea');
    botonAgregar?.addEventListener('click', function () {
      if (!contenedor) return;
      const plantilla = contenedor.querySelector('.compra-linea');
      if (!plantilla) return;
      const copia = plantilla.cloneNode(true);
      copia.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(function (campo) {
        campo.value = '';
        campo.classList.remove('is-invalid');
      });
      copia.querySelectorAll('.aviso-campo').forEach(function (aviso) { aviso.remove(); });
      contenedor.appendChild(copia);
      reindexarFilas(contenedor, '.compra-linea', 'lineas');
    });
    compraForm.addEventListener('click', function (evento) {
      const boton = evento.target.closest('.linea-eliminar');
      if (!boton || !contenedor || contenedor.querySelectorAll('.compra-linea').length <= 1) return;
      boton.closest('.compra-linea').remove();
      reindexarFilas(contenedor, '.compra-linea', 'lineas');
    });
    compraForm.addEventListener('submit', function (evento) {
      const submitter = evento.submitter;
      const activo = document.activeElement;
      const boton = submitter && compraForm.contains(submitter) ? submitter
        : (activo && compraForm.contains(activo) && activo.matches('button[type="submit"]') ? activo
          : compraForm.querySelector('button[type="submit"][name]'));
      // A01: hacerlo antes de deshabilitar, o el valor de la acción se pierde.
      preservarEnvio(compraForm, boton, document);
      compraForm.querySelectorAll('button[type="submit"]').forEach(function (boton) {
        boton.disabled = true;
      });
      if (boton) boton.textContent = 'Guardando compra…';
    });
  }

  document.querySelectorAll('[data-bloquear-envio]').forEach(function (boton) {
    const formulario = boton.closest('form');
    if (!formulario) return;
    formulario.addEventListener('submit', function () {
      boton.disabled = true;
      boton.textContent = 'Registrando…';
    });
  });

  const modal = document.getElementById('dialogo-general');
  const modalFrame = document.getElementById('dialogo-general-frame');
  const modalTitulo = document.getElementById('dialogo-general-titulo');
  const modalEstado = modal?.querySelector('[data-modal-estado]');

  if (modal && modalFrame) {
    let focoAnterior = null;
    let sucio = false;
    let enviando = false;
    let respuestaRecibida = false;
    let urlInicial = '';

    function bloquearCierre(bloquear) {
      modal.querySelectorAll('[data-modal-close]').forEach(function (boton) {
        boton.disabled = bloquear;
      });
    }

    function observarDocumento(doc) {
      if (!doc || !doc.body) return;
      doc.addEventListener('input', function () { sucio = true; });
      doc.addEventListener('change', function () { sucio = true; });
      doc.addEventListener('submit', function (evento) {
        const form = evento.target;
        if (form instanceof doc.defaultView.HTMLFormElement) {
          const action = new URL(form.action, window.location.href);
          if (action.origin === window.location.origin) {
            action.searchParams.set('ventana', '1');
            form.action = action.href;
          }
        }
        enviando = true;
        respuestaRecibida = false;
        if (modalEstado) {
          modalEstado.textContent = 'Guardando… No cierres esta ventana; el resultado puede ser incierto.';
        }
        bloquearCierre(true);
      });
      doc.addEventListener('click', function (evento) {
        const cerrar = evento.target.closest('[data-modal-close]');
        if (!cerrar) return;
        evento.preventDefault();
        solicitarCierre();
      });
      doc.addEventListener('keydown', function (evento) {
        if (evento.key !== 'Escape') return;
        evento.preventDefault();
        solicitarCierre();
      });
      if (doc.defaultView) {
        doc.defaultView.addEventListener('beforeunload', function (evento) {
          if (!enviando || respuestaRecibida) return;
          evento.preventDefault();
          evento.returnValue = '';
        });
      }
    }

    function destinoLocal(url) {
      try {
        const destino = new URL(url, window.location.href);
        return destino.origin === window.location.origin ? destino.href : null;
      } catch (_) {
        return null;
      }
    }

    function limpiar() {
      sucio = false;
      enviando = false;
      respuestaRecibida = false;
      urlInicial = '';
      modalFrame.src = 'about:blank';
      document.body.classList.remove('modal-abierto');
      bloquearCierre(false);
      if (modalEstado) modalEstado.textContent = 'Cierra con Escape cuando no haya cambios sin guardar.';
      if (focoAnterior && typeof focoAnterior.focus === 'function') focoAnterior.focus();
    }

    function solicitarCierre() {
      if (enviando) {
        window.alert('La operación todavía está en curso. Espera la respuesta antes de cerrar: descartar la clave podría facilitar un duplicado.');
        return;
      }
      if (sucio && !window.confirm('Hay cambios sin guardar. ¿Descartarlos y cerrar la ventana?')) return;
      modal.close();
    }

    modalFrame.addEventListener('load', function () {
      let doc = null;
      try { doc = modalFrame.contentDocument; } catch (_) { return; }
      if (!doc) return;
      observarDocumento(doc);
      const exito = doc.querySelector('[data-modal-success]');
      if (exito && urlInicial) {
        respuestaRecibida = true;
        enviando = false;
        const destino = destinoLocal(doc.location.href);
        if (destino) {
          if (modalEstado) modalEstado.textContent = 'Guardado. Actualizando el listado…';
          window.location.assign(destino);
        } else {
          modal.close();
        }
        return;
      }
      respuestaRecibida = true;
      enviando = false;
      bloquearCierre(false);
      if (modalEstado) {
        modalEstado.textContent = doc.querySelector('form')
          ? (Array.from(doc.querySelectorAll('[role="alert"], .aviso-campo')).some(e => e.textContent.trim()) ? 'Revisa los campos indicados y vuelve a guardar.' : 'Completa el formulario para guardar.')
          : 'No se pudo confirmar el resultado. Revisa la ventana antes de cerrar; no reenvíes la operación.';
      }
      const campo = doc.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button[type="submit"]');
      if (campo && typeof campo.focus === 'function') campo.focus();
    });

    modal.addEventListener('cancel', function (evento) {
      evento.preventDefault();
      solicitarCierre();
    });

    modal.addEventListener('click', function (evento) {
      if (evento.target === modal) solicitarCierre();
    });

    modal.querySelectorAll('[data-modal-close]').forEach(function (boton) {
      boton.addEventListener('click', solicitarCierre);
    });

    modal.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        solicitarCierre();
        return;
      }
      if (evento.key !== 'Tab') return;
      const enfocables = [].slice.call(modal.querySelectorAll('button:not([disabled]), iframe'));
      if (!enfocables.length) return;
      const primero = enfocables[0];
      const ultimo = enfocables[enfocables.length - 1];
      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primero.focus();
      }
    });

    modal.addEventListener('close', limpiar);

    function abrir(url, titulo) {
      const destino = new URL(url, window.location.href);
      destino.searchParams.set('ventana', '1');
      if (!destino.searchParams.has('volver')) {
        destino.searchParams.set('volver', window.location.pathname + window.location.search);
      }
      focoAnterior = document.activeElement;
      sucio = false;
      enviando = false;
      respuestaRecibida = false;
      urlInicial = destino.href;
      if (modalTitulo) modalTitulo.textContent = titulo || 'Formulario';
      if (modalEstado) modalEstado.textContent = 'Cierra con Escape cuando no haya cambios sin guardar.';
      bloquearCierre(false);
      document.body.classList.add('modal-abierto');
      modalFrame.src = destino.pathname + destino.search;
      modal.showModal();
      const primero = modal.querySelector('[data-modal-close]');
      if (primero) primero.focus();
    }

    document.addEventListener('click', function (evento) {
      const boton = evento.target.closest('[data-modal-url]');
      if (!boton) return;
      evento.preventDefault();
      abrir(boton.dataset.modalUrl, boton.dataset.modalTitulo);
    });
  }
})();
