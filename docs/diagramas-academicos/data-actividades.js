/* Diagramas de actividad por funcionalidad. Carriles reales y flujos de error/éxito. */
(function () {
  'use strict';
  const D = window.DR;
  const push = window.DIAGRAMAS.push.bind(window.DIAGRAMAS);

  function flujo(cfg) {
    const nodos = Object.fromEntries(cfg.nodos.map(n => [n.id, n]));
    const ancla = (n, abajo) => {
      if (n.tipo === 'decision') return { x:n.x, y:n.y + (abajo ? n.h/2 : -n.h/2) };
      if (n.tipo === 'actividad') return { x:n.x, y:n.y + (abajo ? n.h/2 : -n.h/2) };
      return { x:n.x, y:n.y + (abajo ? 11 : -11) };
    };

    return {
      id: cfg.id,
      categoria: 'Diagramas de actividad',
      tipo: cfg.tipo || 'Actividad',
      titulo: cfg.titulo,
      subtitulo: cfg.subtitulo || '',
      descripcion: cfg.descripcion || '',
      etiquetas: cfg.etiquetas || ['actividad', cfg.id],
      fuentes: cfg.fuentes || [],
      notas: cfg.notas || [],
      render: function () {
        let s = '';
        const y0 = 105, alto = cfg.height - 150;
        cfg.carriles.forEach(c => {
          s += D.carril(c.x, y0, c.w, alto, c.titulo, { color: c.color || D.color.navy });
        });

        (cfg.aristas || []).forEach(e => {
          const a = nodos[e.de], b = nodos[e.para];
          if (!a || !b) return;
          const p1 = ancla(a, true), p2 = ancla(b, false);
          const trazo = e.color || D.color.ink;
          if (Math.abs(p1.x - p2.x) < 2) {
            s += D.linea(p1.x, p1.y, p2.x, p2.y, { trazo });
          } else {
            const mitad = (p1.y + p2.y) / 2;
            s += D.polilinea([[p1.x,p1.y],[p1.x,mitad],[p2.x,mitad],[p2.x,p2.y]], { trazo });
            if (e.etiqueta) s += D.etiqueta(e.lx ?? (p1.x + p2.x) / 2, e.ly ?? mitad - 9, e.etiqueta, { size:9.5, fill:trazo });
          }
          if (e.etiqueta && Math.abs(p1.x - p2.x) < 2) {
            s += D.etiqueta(e.lx ?? p1.x + 58, e.ly ?? (p1.y + p2.y) / 2, e.etiqueta, { size:9.5, fill:trazo });
          }
        });

        cfg.nodos.forEach(n => {
          if (n.tipo === 'inicio') s += D.inicio(n.x, n.y);
          else if (n.tipo === 'fin') s += D.fin(n.x, n.y);
          else if (n.tipo === 'decision') s += D.rombo(n.x, n.y, n.w || 150, n.h || 70, n.texto);
          else s += D.actividad(n.x - n.w/2, n.y - n.h/2, n.w, n.h, n.texto, {
            relleno: n.relleno || '#fff', trazo: n.trazo || D.color.ink, size: n.size || 10.2
          });
          if (n.sub) s += D.texto(n.x, n.y + (n.tipo === 'actividad' ? n.h/2 + 15 : 44), n.sub,
            { size:9, fill:D.color.muted });
        });

        (cfg.notasSvg || []).forEach(n => s += D.nota(n.x, n.y, n.w, n.h, n.lineas, { size:n.size || 10 }));

        return D.doc(cfg.width || 1320, cfg.height || 820, s, cfg.titulo, cfg.subtitulo || '');
      }
    };
  }

  const carril4 = (titulos, colores) => [
    { x:40, w:300, titulo:titulos[0], color:colores[0] },
    { x:350, w:300, titulo:titulos[1], color:colores[1] },
    { x:660, w:300, titulo:titulos[2], color:colores[2] },
    { x:970, w:300, titulo:titulos[3], color:colores[3] }
  ];
  const carril3 = (titulos, colores) => [
    { x:40, w:390, titulo:titulos[0], color:colores[0] },
    { x:440, w:390, titulo:titulos[1], color:colores[1] },
    { x:840, w:390, titulo:titulos[2], color:colores[2] }
  ];

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-login',
    titulo:'Actividad · Iniciar sesión y renovar CSRF',
    subtitulo:'Formulario Thymeleaf y SPA usan la misma sesión de Spring Security',
    descripcion:'La SPA obtiene CSRF público, envía credenciales y confirma la sesión con /api/auth/me. El token anterior al login queda rechazado; sin sesión, /api/** responde 401 JSON.',
    etiquetas:['actividad','login','csrf','sesion','seguridad'],
    fuentes:['api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java','api/src/test/java/com/ultimashop/seguridad/AutenticacionMovilIntegracionTest.java','movil/src/api.ts'],
    notas:['El token CSRF se renueva después del login.','Logout invalida la sesión y elimina JSESSIONID.'],
    width:1320, height:820,
    carriles:carril4(['USUARIO','ESCRITORIO / SPA','API SPRING','POSTGRESQL'],[D.color.comun,D.color.emprendedor,D.color.navy,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:190,y:145},
      {id:'abrir',tipo:'actividad',x:190,y:225,w:220,h:46,texto:'Abre /login o /movil/'},
      {id:'cred',tipo:'actividad',x:190,y:360,w:220,h:56,texto:'Envía username, password y token CSRF'},
      {id:'csrf',tipo:'actividad',x:490,y:225,w:220,h:56,texto:'GET /api/auth/csrf\nToken + nombre de cabecera'},
      {id:'decision',tipo:'decision',x:810,y:360,w:190,h:78,texto:'¿Credenciales y CSRF vigentes?'},
      {id:'sesion',tipo:'actividad',x:810,y:475,w:220,h:56,texto:'formLogin crea sesión y rota CSRF'},
      {id:'me',tipo:'actividad',x:810,y:575,w:220,h:46,texto:'GET /api/auth/me → rol'},
      {id:'ok',tipo:'fin',x:1120,y:575},
      {id:'fallo',tipo:'fin',x:1120,y:360}
    ],
    aristas:[
      {de:'i',para:'abrir'},{de:'abrir',para:'csrf'},{de:'csrf',para:'decision'},
      {de:'abrir',para:'cred'},{de:'cred',para:'decision'},
      {de:'decision',para:'sesion',etiqueta:'Sí',color:D.color.ok},
      {de:'decision',para:'fallo',etiqueta:'No · 401/403',color:D.color.error},
      {de:'sesion',para:'me'},{de:'me',para:'ok'}
    ],
    notasSvg:[{x:985,y:640,w:270,h:80,lineas:['La SPA no confía en el 302:','comprueba /me.','Sin CSRF, una mutación da 403.']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-invitacion',
    titulo:'Actividad · Invitar y activar una cuenta',
    subtitulo:'Token de un solo uso, hash en base y correo opcional',
    descripcion:'ADMIN invita; el servicio crea la cuenta inactiva, emite un token cuyo valor plano no se guarda e intenta el envío por Brevo. El usuario activa con el token vigente; expirado o reutilizado es inválido.',
    etiquetas:['actividad','invitacion','activacion','token','correo'],
    fuentes:['api/src/main/java/com/ultimashop/seguridad/service/UsuarioGestionService.java','api/src/main/java/com/ultimashop/seguridad/service/TokenAccesoService.java','api/src/main/java/com/ultimashop/seguridad/web/InvitacionController.java'],
    notas:['MAIL_ENABLED=false o un 401 de Brevo dejan enviado=false.','Reenviar emite token nuevo e invalida el anterior.','La activación concurrente solo funciona una vez.'],
    width:1320, height:880,
    carriles:carril4(['ADMIN','API SEGURIDAD','POSTGRESQL / BREVO','USUARIO INVITADO'],[D.color.admin,D.color.navy,D.color.sistema,D.color.comun]),
    nodos:[
      {id:'i',tipo:'inicio',x:190,y:145},
      {id:'invitar',tipo:'actividad',x:190,y:225,w:220,h:46,texto:'Invita usuario'},
      {id:'rol',tipo:'decision',x:490,y:225,w:170,h:70,texto:'¿ADMIN y límite permitido?'},
      {id:'inactivo',tipo:'actividad',x:810,y:225,w:220,h:56,texto:'Crea usuario inactivo y sin verificar'},
      {id:'token',tipo:'actividad',x:810,y:325,w:220,h:56,texto:'Guarda hash SHA-256 del token'},
      {id:'correo',tipo:'actividad',x:810,y:425,w:220,h:56,texto:'Intenta envío por Brevo'},
      {id:'mail',tipo:'decision',x:490,y:425,w:170,h:70,texto:'¿MAIL_ENABLED y envío aceptado?'},
      {id:'abrir',tipo:'actividad',x:190,y:545,w:220,h:56,texto:'Abre /invitacion?token=…'},
      {id:'vigente',tipo:'decision',x:490,y:545,w:170,h:70,texto:'¿Token vigente y no consumido?'},
      {id:'activar',tipo:'actividad',x:810,y:545,w:220,h:56,texto:'Consume token y activa cuenta'},
      {id:'login',tipo:'actividad',x:190,y:690,w:220,h:46,texto:'Inicia sesión'},
      {id:'ok',tipo:'fin',x:810,y:690},
      {id:'error',tipo:'fin',x:810,y:425},
      {id:'invalido',tipo:'fin',x:490,y:690}
    ],
    aristas:[
      {de:'i',para:'invitar'},{de:'invitar',para:'rol'},
      {de:'rol',para:'inactivo',etiqueta:'Sí',color:D.color.ok},
      {de:'rol',para:'error',etiqueta:'No · 403 / límite',color:D.color.error},
      {de:'inactivo',para:'token'},{de:'token',para:'correo'},
      {de:'correo',para:'mail'},{de:'mail',para:'abrir',etiqueta:'Sí, o aviso interno',color:D.color.ok},
      {de:'abrir',para:'vigente'},
      {de:'vigente',para:'activar',etiqueta:'Sí',color:D.color.ok},
      {de:'vigente',para:'invalido',etiqueta:'No · expirado/reutilizado',color:D.color.error},
      {de:'activar',para:'login'},{de:'login',para:'ok'}
    ],
    notasSvg:[{x:985,y:560,w:270,h:100,lineas:['El token plano nunca se guarda.','GET no consume; POST sí.','Reenviar invalida el anterior.']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-producto',
    titulo:'Actividad · Crear producto con existencias iniciales',
    subtitulo:'Alta atómica de producto, variante, lote y movimiento',
    descripcion:'El servidor normaliza el código y valida importes. Si el producto se crea con stockInicial, se abre un lote de apertura y se registra una ENTRADA en la misma transacción; si falla una validación, no queda producto guardado.',
    etiquetas:['actividad','producto','variante','lote','transaccion'],
    fuentes:['api/src/main/java/com/ultimashop/inventario/service/InventarioService.java','api/src/main/java/com/ultimashop/tienda/service/TiendaService.java'],
    notas:['Código único, nombre ≤120 y precios con máximo dos decimales.','La edición posterior no modifica existencias.'],
    width:1320, height:820,
    carriles:carril3(['USUARIO / API','SERVICIO DE NEGOCIO','POSTGRESQL'],[D.color.comun,D.color.navy,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:235,y:145},
      {id:'form',tipo:'actividad',x:235,y:225,w:250,h:56,texto:'Envía código, nombre, costo, precio y stockInicial'},
      {id:'validar',tipo:'decision',x:635,y:225,w:220,h:80,texto:'¿Código único e importes válidos?'},
      {id:'guardar',tipo:'actividad',x:1035,y:225,w:250,h:56,texto:'Inserta producto activo'},
      {id:'variante',tipo:'actividad',x:1035,y:335,w:250,h:56,texto:'Crea variante inicial con SKU = código'},
      {id:'stock',tipo:'decision',x:635,y:445,w:220,h:80,texto:'¿stockInicial > 0?'},
      {id:'lote',tipo:'actividad',x:1035,y:445,w:250,h:56,texto:'Abre lote APERTURA y movimiento ENTRADA'},
      {id:'fin',tipo:'fin',x:1035,y:590},
      {id:'error',tipo:'fin',x:635,y:590}
    ],
    aristas:[
      {de:'i',para:'form'},{de:'form',para:'validar'},
      {de:'validar',para:'guardar',etiqueta:'Sí',color:D.color.ok},
      {de:'validar',para:'error',etiqueta:'No · rollback',color:D.color.error},
      {de:'guardar',para:'variante'},{de:'variante',para:'stock'},
      {de:'stock',para:'lote',etiqueta:'Sí',color:D.color.ok,lx:900,ly:420},
      {de:'stock',para:'fin',etiqueta:'No',color:D.color.muted},
      {de:'lote',para:'fin'}
    ],
    notasSvg:[{x:40,y:650,w:300,h:80,lineas:['stock_actual se sincroniza','desde SUM(lotes.restante).']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-entrada',
    titulo:'Actividad · Registrar entrada o ajuste de inventario',
    subtitulo:'Cantidad, motivo y existencia no negativa',
    descripcion:'El usuario elige entrada o ajuste. El servicio bloquea el producto, calcula la cantidad resultante y valida que no sea negativa; el movimiento queda ligado al usuario y al producto.',
    etiquetas:['actividad','inventario','entrada','ajuste','motivo'],
    fuentes:['api/src/main/java/com/ultimashop/inventario/service/InventarioService.java','api/src/main/resources/db/migration/V2__inventario.sql'],
    notas:['La ENTRADA exige cambio positivo.','El AJUSTE puede ser positivo o negativo, con motivo obligatorio.'],
    width:1320, height:800,
    carriles:carril3(['USUARIO / API','SERVICIO DE NEGOCIO','POSTGRESQL'],[D.color.comun,D.color.navy,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:235,y:145},
      {id:'elegir',tipo:'actividad',x:235,y:225,w:250,h:56,texto:'Elige ENTRADA o AJUSTE'},
      {id:'datos',tipo:'actividad',x:235,y:335,w:250,h:56,texto:'Indica cantidad y motivo (≤300)'},
      {id:'validar',tipo:'decision',x:635,y:335,w:220,h:80,texto:'¿Cantidad y motivo válidos?'},
      {id:'bloquear',tipo:'actividad',x:1035,y:225,w:250,h:56,texto:'findByIdForUpdate del producto'},
      {id:'calcular',tipo:'actividad',x:1035,y:335,w:250,h:56,texto:'Calcula anterior + cambio = resultante'},
      {id:'noNeg',tipo:'decision',x:635,y:475,w:220,h:80,texto:'¿resultante ≥ 0?'},
      {id:'guardar',tipo:'actividad',x:1035,y:475,w:250,h:56,texto:'Guarda movimiento y sincroniza stock'},
      {id:'ok',tipo:'fin',x:1035,y:620},
      {id:'error',tipo:'fin',x:635,y:620}
    ],
    aristas:[
      {de:'i',para:'elegir'},{de:'elegir',para:'datos'},{de:'datos',para:'validar'},
      {de:'validar',para:'bloquear',etiqueta:'Sí',color:D.color.ok},
      {de:'validar',para:'error',etiqueta:'No · 400',color:D.color.error},
      {de:'bloquear',para:'calcular'},{de:'calcular',para:'noNeg'},
      {de:'noNeg',para:'guardar',etiqueta:'Sí',color:D.color.ok},
      {de:'noNeg',para:'error',etiqueta:'No · stock negativo',color:D.color.error},
      {de:'guardar',para:'ok'}
    ]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-compra',
    titulo:'Actividad · Crear y recibir una compra',
    subtitulo:'La recepción es idempotente y crea stock una sola vez',
    descripcion:'La compra se guarda como borrador o pedido sin modificar existencias. Al recibir, se bloquea la compra; si ya fue recibida se devuelve la respuesta existente. Si no, se crean lotes, unidades y la entrada, y se marca RECIBIDO.',
    etiquetas:['actividad','compras','recepcion','lotes','idempotencia'],
    fuentes:['api/src/main/java/com/ultimashop/tienda/service/TiendaService.java','api/src/main/resources/db/migration/V12__compras_recepcion.sql'],
    notas:['La clave de solicitud es UUID y lleva hash del payload.','CANCELADO no puede recibirse; RECIBIDO es inmutable.'],
    width:1320, height:880,
    carriles:carril3(['USUARIO / API','TIENDA SERVICE','POSTGRESQL'],[D.color.comun,D.color.navy,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:235,y:145},
      {id:'crear',tipo:'actividad',x:235,y:225,w:250,h:56,texto:'Crea compra con líneas y seriales'},
      {id:'validar',tipo:'decision',x:635,y:225,w:220,h:80,texto:'¿UUID, hash y líneas válidas?'},
      {id:'guardar',tipo:'actividad',x:1035,y:225,w:250,h:56,texto:'Guarda BORRADOR o PEDIDO sin stock'},
      {id:'recibir',tipo:'actividad',x:235,y:385,w:250,h:56,texto:'Solicita recepción'},
      {id:'bloquear',tipo:'actividad',x:635,y:385,w:220,h:56,texto:'Bloquea compra FOR UPDATE'},
      {id:'ya',tipo:'decision',x:635,y:500,w:220,h:80,texto:'¿Ya está RECIBIDO?'},
      {id:'noOp',tipo:'actividad',x:235,y:620,w:250,h:56,texto:'Devuelve la misma compra'},
      {id:'lotes',tipo:'actividad',x:1035,y:500,w:250,h:56,texto:'Crea lotes, unidades y ENTRADA'},
      {id:'marcar',tipo:'actividad',x:1035,y:620,w:250,h:56,texto:'Marca RECIBIDO y prorratea costo'},
      {id:'ok',tipo:'fin',x:1035,y:750},
      {id:'error',tipo:'fin',x:635,y:620}
    ],
    aristas:[
      {de:'i',para:'crear'},{de:'crear',para:'validar'},
      {de:'validar',para:'guardar',etiqueta:'Sí',color:D.color.ok},
      {de:'validar',para:'error',etiqueta:'No · 400/409',color:D.color.error},
      {de:'guardar',para:'recibir'},{de:'recibir',para:'bloquear'},{de:'bloquear',para:'ya'},
      {de:'ya',para:'noOp',etiqueta:'Sí · no duplica',color:D.color.ok},
      {de:'noOp',para:'ok'},
      {de:'ya',para:'lotes',etiqueta:'No',color:D.color.navy},
      {de:'lotes',para:'marcar'},{de:'marcar',para:'ok'}
    ],
    notasSvg:[{x:40,y:745,w:300,h:60,lineas:['Los triggers impiden','editar compras recibidas.']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-suscripcion',
    titulo:'Actividad · Crear, renovar y cancelar suscripción',
    subtitulo:'Los servicios se registran aquí, no como ítems de venta',
    descripcion:'El servicio debe estar activo y la periodicidad válida. La clave de solicitud UUID y su hash evitan duplicados; la renovación verifica el vencimiento esperado y la cancelación conserva el historial.',
    etiquetas:['actividad','servicios','suscripciones','renovacion','idempotencia'],
    fuentes:['api/src/main/java/com/ultimashop/servicios/service/SuscripcionService.java','api/src/main/resources/db/migration/V16__suscripciones_servicios.sql','api/src/main/java/com/ultimashop/ventas/service/VentaService.java'],
    notas:['La renovación no efectúa cobro automático.','VentaService rechaza servicios salvo la opción legacy.'],
    width:1320, height:860,
    carriles:carril3(['USUARIO / API','SERVICIO DE SUSCRIPCIONES','POSTGRESQL'],[D.color.comun,D.color.navy,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:235,y:145},
      {id:'accion',tipo:'actividad',x:235,y:225,w:250,h:56,texto:'Crear, renovar o cancelar'},
      {id:'serv',tipo:'decision',x:635,y:225,w:220,h:80,texto:'¿Servicio activo y periodicidad válida?'},
      {id:'clave',tipo:'actividad',x:1035,y:225,w:250,h:56,texto:'UUID de solicitud + hash SHA-256'},
      {id:'repetida',tipo:'decision',x:635,y:385,w:220,h:80,texto:'¿Clave ya usada?'},
      {id:'mismo',tipo:'decision',x:635,y:500,w:220,h:80,texto:'¿Mismo payload?'},
      {id:'existente',tipo:'actividad',x:235,y:620,w:250,h:56,texto:'Devuelve la suscripción existente'},
      {id:'conflicto',tipo:'fin',x:235,y:750},
      {id:'guardar',tipo:'actividad',x:1035,y:385,w:250,h:56,texto:'Inserta suscripción y renovación inicial'},
      {id:'renovar',tipo:'actividad',x:1035,y:500,w:250,h:56,texto:'Renueva con nueva clave y vencimiento'},
      {id:'cancelar',tipo:'actividad',x:1035,y:620,w:250,h:56,texto:'Cambia estado a CANCELADA'},
      {id:'ok',tipo:'fin',x:1035,y:750}
    ],
    aristas:[
      {de:'i',para:'accion'},{de:'accion',para:'serv'},
      {de:'serv',para:'clave',etiqueta:'Sí',color:D.color.ok},
      {de:'clave',para:'repetida'},
      {de:'repetida',para:'mismo',etiqueta:'Sí',color:D.color.comun},
      {de:'mismo',para:'existente',etiqueta:'Sí',color:D.color.ok},
      {de:'mismo',para:'conflicto',etiqueta:'No · 409',color:D.color.error},
      {de:'repetida',para:'guardar',etiqueta:'No',color:D.color.navy},
      {de:'guardar',para:'renovar'},{de:'renovar',para:'cancelar'},
      {de:'existente',para:'ok'},{de:'cancelar',para:'ok'}
    ],
    notasSvg:[{x:985,y:690,w:280,h:60,lineas:['Estado calculado: ACTIVA,','PROGRAMADA, VENCIDA o CANCELADA.']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-venta',
    titulo:'Actividad · Confirmar una venta de productos',
    subtitulo:'Idempotencia, FIFO, costos y outbox en una transacción',
    descripcion:'La venta exige clave UUID y al menos un ítem. Si la clave ya existe con el mismo contenido se devuelve la venta original; con contenido distinto hay conflicto. Con stock suficiente se consume FIFO, se registra la salida y se guarda el evento VentaRegistrada.',
    etiquetas:['actividad','ventas','idempotencia','fifo','outbox','transaccion'],
    fuentes:['api/src/main/java/com/ultimashop/ventas/service/VentaService.java','api/src/main/java/com/ultimashop/tienda/service/TiendaService.java','api/src/main/resources/db/migration/V14__venta_total_no_negativo.sql'],
    notas:['Total = totalProductos + totalServicios - descuento (en ventas actuales, servicios = 0).','Cualquier fallo revierte venta, salida y evento.'],
    width:1320, height:900,
    carriles:carril4(['EMPRENDEDOR / API','VENTA SERVICE','TIENDA SERVICE','POSTGRESQL'],[D.color.emprendedor,D.color.navy,D.color.admin,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:190,y:145},
      {id:'enviar',tipo:'actividad',x:190,y:225,w:220,h:56,texto:'POST /api/ventas con clave UUID e ítems'},
      {id:'clave',tipo:'decision',x:490,y:225,w:190,h:78,texto:'¿UUID y payload válidos?'},
      {id:'existe',tipo:'decision',x:490,y:355,w:190,h:78,texto:'¿Clave ya registrada?'},
      {id:'hash',tipo:'decision',x:490,y:475,w:190,h:78,texto:'¿Mismo hash de solicitud?'},
      {id:'devolver',tipo:'actividad',x:190,y:475,w:220,h:56,texto:'Devuelve la venta existente'},
      {id:'conflicto',tipo:'fin',x:190,y:355},
      {id:'error',tipo:'fin',x:490,y:145},
      {id:'bloquear',tipo:'actividad',x:810,y:225,w:220,h:56,texto:'Bloquea productos por id ascendente'},
      {id:'stock',tipo:'decision',x:810,y:355,w:190,h:78,texto:'¿Producto activo y stock suficiente?'},
      {id:'fifo',tipo:'actividad',x:1110,y:355,w:220,h:56,texto:'Consume lotes FIFO y retira unidades'},
      {id:'totales',tipo:'actividad',x:1110,y:475,w:220,h:56,texto:'Calcula totales, costo y ganancia'},
      {id:'guardar',tipo:'actividad',x:1110,y:595,w:220,h:56,texto:'Guarda venta, salida y outbox juntos'},
      {id:'ok',tipo:'fin',x:1110,y:720},
      {id:'fallo',tipo:'fin',x:810,y:595}
    ],
    aristas:[
      {de:'i',para:'enviar'},{de:'enviar',para:'clave'},
      {de:'clave',para:'existe',etiqueta:'Sí',color:D.color.ok},
      {de:'clave',para:'error',etiqueta:'No · 400',color:D.color.error},
      {de:'existe',para:'hash',etiqueta:'Sí',color:D.color.comun},
      {de:'hash',para:'devolver',etiqueta:'Sí · 201',color:D.color.ok,lx:250,ly:440},
      {de:'hash',para:'conflicto',etiqueta:'No · 409',color:D.color.error},
      {de:'existe',para:'bloquear',etiqueta:'No',color:D.color.navy},
      {de:'bloquear',para:'stock'},
      {de:'stock',para:'fifo',etiqueta:'Sí',color:D.color.ok},
      {de:'stock',para:'fallo',etiqueta:'No · rollback',color:D.color.error},
      {de:'fifo',para:'totales'},{de:'totales',para:'guardar'},{de:'guardar',para:'ok'}
    ],
    notasSvg:[{x:40,y:750,w:300,h:90,lineas:['Las ventas confirmadas','son inmutables.','Los servicios van a','Suscripciones.']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-dashboard',
    titulo:'Actividad · Consultar el dashboard',
    subtitulo:'Fuente operativa tablas; proyecciones disponibles para el modo worker',
    descripcion:'El dashboard consulta la propiedad de fuente. Con tablas lee directamente ventas, movimientos, lotes y compras; con worker lee ventas_proyectadas y resumen_ventas_diario. En ambos casos arma alertas, KPIs y actividad reciente.',
    etiquetas:['actividad','dashboard','alertas','tablas','worker'],
    fuentes:['api/src/main/java/com/ultimashop/dashboard/service/ResumenDashboardTablasService.java','api/src/main/java/com/ultimashop/dashboard/service/ResumenDashboardWorkerService.java','api/src/main/resources/application.properties'],
    notas:['ingresosHoy es neto tras descuentos.','La vista también muestra valor de inventario, reposición y compras.'],
    width:1320, height:800,
    carriles:carril3(['USUARIO / VISTA','API DASHBOARD','POSTGRESQL / WORKER'],[D.color.comun,D.color.navy,D.color.sistema]),
    nodos:[
      {id:'i',tipo:'inicio',x:235,y:145},
      {id:'pedir',tipo:'actividad',x:235,y:225,w:250,h:56,texto:'Abre /dashboard o GET /api/dashboard'},
      {id:'fuente',tipo:'decision',x:635,y:225,w:230,h:80,texto:'¿ULTIMASHOP_DASHBOARD_FUENTE=tablas?'},
      {id:'tablas',tipo:'actividad',x:1035,y:180,w:250,h:56,texto:'Lee ventas, movimientos, lotes y compras'},
      {id:'worker',tipo:'actividad',x:1035,y:290,w:250,h:56,texto:'Lee proyecciones y resumen diario'},
      {id:'armar',tipo:'actividad',x:635,y:410,w:250,h:56,texto:'Calcula KPIs, alertas y actividad'},
      {id:'mostrar',tipo:'actividad',x:235,y:530,w:250,h:56,texto:'Muestra stock bajo, ventas y movimientos'},
      {id:'ok',tipo:'fin',x:635,y:650},
      {id:'error',tipo:'fin',x:1035,y:650}
    ],
    aristas:[
      {de:'i',para:'pedir'},{de:'pedir',para:'fuente'},
      {de:'fuente',para:'tablas',etiqueta:'Sí · activo',color:D.color.ok},
      {de:'fuente',para:'worker',etiqueta:'No · worker',color:D.color.comun},
      {de:'tablas',para:'armar'},{de:'worker',para:'armar'},
      {de:'armar',para:'mostrar'},{de:'mostrar',para:'ok'}
    ],
    notasSvg:[{x:985,y:590,w:280,h:90,lineas:['Si la consulta falla,','la API responde error','sin inventar cifras.']}]
  }));

  /* ------------------------------------------------------------------ */
  push(flujo({
    id:'act-outbox',
    titulo:'Actividad · Publicar outbox y proyectar resultados',
    subtitulo:'Worker externo: sin descuento de stock y con deduplicación',
    descripcion:'El publicador toma lotes de eventos PENDIENTE con FOR UPDATE SKIP LOCKED, publica VentaRegistrada en RabbitMQ y marca PUBLICADO solo tras confirmación. Los consumidores validan el payload, deduplican por consumidor/evento y escriben comprobantes y resumen.',
    etiquetas:['actividad','outbox','worker','rabbitmq','deduplicacion'],
    fuentes:['worker/src/main/java/com/ultimashop/worker/PublicadorOutbox.java','worker/src/main/java/com/ultimashop/worker/Consumidores.java','worker/src/main/java/com/ultimashop/worker/ProyeccionesService.java'],
    notas:['El worker solo lectura/escritura de proyecciones; nunca descuenta stock.','Las colas durables son ultima.comprobantes y ultima.dashboard.'],
    width:1320, height:900,
    carriles:carril4(['API','POSTGRESQL','WORKER','RABBITMQ / CONSUMIDORES'],[D.color.navy,D.color.sistema,D.color.admin,D.color.comun]),
    nodos:[
      {id:'i',tipo:'inicio',x:190,y:145},
      {id:'guardar',tipo:'actividad',x:190,y:225,w:220,h:56,texto:'Venta confirmada guarda VentaRegistrada v1'},
      {id:'pending',tipo:'actividad',x:490,y:225,w:220,h:56,texto:'Evento PENDIENTE en outbox_eventos'},
      {id:'leer',tipo:'actividad',x:810,y:225,w:220,h:56,texto:'Lote de 10 con SKIP LOCKED'},
      {id:'hay',tipo:'decision',x:810,y:355,w:190,h:78,texto:'¿Hay eventos pendientes?'},
      {id:'publicar',tipo:'actividad',x:1110,y:355,w:220,h:56,texto:'Publica ultima.events / venta.registrada'},
      {id:'ack',tipo:'decision',x:810,y:475,w:190,h:78,texto:'¿Confirmación ack recibida?'},
      {id:'marcar',tipo:'actividad',x:490,y:475,w:220,h:56,texto:'Marca PUBLICADO'},
      {id:'reintentar',tipo:'actividad',x:190,y:475,w:220,h:56,texto:'intentos + 1 y próximo en 15 s'},
      {id:'entregar',tipo:'actividad',x:1160,y:475,w:220,h:56,texto:'Entrega a dos colas durables'},
      {id:'validar',tipo:'decision',x:1110,y:595,w:190,h:78,texto:'¿Esquema v1 y payload canónico?'},
      {id:'dup',tipo:'decision',x:1110,y:720,w:190,h:78,texto:'¿Ya procesado por consumidor?'},
      {id:'proyectar',tipo:'actividad',x:810,y:720,w:220,h:56,texto:'Guarda proyección y evento_procesados'},
      {id:'ok',tipo:'fin',x:490,y:720},
      {id:'error',tipo:'fin',x:190,y:595}
    ],
    aristas:[
      {de:'i',para:'guardar'},{de:'guardar',para:'pending'},{de:'pending',para:'leer'},{de:'leer',para:'hay'},
      {de:'hay',para:'publicar',etiqueta:'Sí',color:D.color.ok},
      {de:'hay',para:'ok',etiqueta:'No · espera',color:D.color.muted},
      {de:'publicar',para:'ack'},
      {de:'ack',para:'marcar',etiqueta:'Sí',color:D.color.ok,lx:580,ly:440},
      {de:'ack',para:'reintentar',etiqueta:'No',color:D.color.error,lx:500,ly:430},
      {de:'reintentar',para:'error'},
      {de:'publicar',para:'entregar'},{de:'entregar',para:'validar'},
      {de:'validar',para:'dup',etiqueta:'Sí',color:D.color.ok},
      {de:'validar',para:'error',etiqueta:'No · cola .errores',color:D.color.error},
      {de:'dup',para:'proyectar',etiqueta:'No',color:D.color.ok},
      {de:'dup',para:'ok',etiqueta:'Sí · no duplica',color:D.color.comun,lx:650,ly:770},
      {de:'marcar',para:'ok'},{de:'proyectar',para:'ok'}
    ],
    notasSvg:[{x:970,y:810,w:300,h:60,lineas:['Comprobante US-%08d y resumen','en America/Bogota.']}]
  }));
})();
