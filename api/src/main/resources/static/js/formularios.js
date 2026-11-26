/** Helpers del escritorio. Se importan como módulo desde app.js y se prueban sin DOM real. */

/**
 * Los navegadores excluyen el botón pulsado de FormData al deshabilitarlo. Copia
 * su nombre y valor a un único campo oculto antes de bloquear el envío.
 */
export function preservarEnvio(formulario, boton, doc = document) {
  if (!formulario || !boton || !boton.name) return null;
  const existente = formulario.querySelector('[data-envio-preservado]');
  const oculto = existente || doc.createElement('input');
  oculto.type = 'hidden';
  oculto.setAttribute('data-envio-preservado', '');
  oculto.name = boton.name;
  oculto.value = boton.value == null ? '' : String(boton.value);
  if (!existente) formulario.appendChild(oculto);
  return oculto;
}

/**
 * Reenumera name/id/for/aria-* de cada filaVisible tras quitar o agregar una.
 * `base` es `items` o `lineas`; cubre tanto `items[0].campo` como `items0.campo`.
 */
export function reindexarFilas(contenedor, selector, base) {
  if (!contenedor) return 0;
  const filas = Array.from(contenedor.querySelectorAll(selector));
  const corchetes = new RegExp('\\b' + base + '\\[\\d+\\]', 'g');
  const puntos = new RegExp('\\b' + base + '\\d+\\.', 'g');

  function reindexar(elemento, indice) {
    Array.from(elemento.attributes || []).forEach(function (atributo) {
      const actual = atributo.value;
      const nuevo = actual.replace(corchetes, base + '[' + indice + ']')
        .replace(puntos, base + indice + '.');
      if (nuevo !== actual) elemento.setAttribute(atributo.name, nuevo);
    });
  }

  filas.forEach(function (fila, indice) {
    reindexar(fila, indice);
    fila.querySelectorAll('*').forEach(function (elemento) {
      reindexar(elemento, indice);
    });
  });
  return filas.length;
}
