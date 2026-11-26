/* Diagramas de secuencia de los casos de uso principales. */
(function () {
  'use strict';
  const D = window.DR;
  const push = window.DIAGRAMAS.push.bind(window.DIAGRAMAS);

  function secuencia(cfg) {
    const p = Object.fromEntries(cfg.participantes.map(x => [x.id, x]));
    const colorDe = (rol) => ({
      admin:D.color.admin, emprendedor:D.color.emprendedor, comun:D.color.comun,
      sistema:D.color.sistema, externo:D.color.muted
    }[rol] || D.color.ink);

    return {
      id: cfg.id,
      categoria: 'Diagramas de secuencia',
      tipo: 'Secuencia',
      titulo: cfg.titulo,
      subtitulo: cfg.subtitulo || '',
      descripcion: cfg.descripcion || '',
      etiquetas: cfg.etiquetas || ['secuencia',cfg.id],
      fuentes: cfg.fuentes || [],
      notas: cfg.notas || [],
      render: function () {
        let s = '';
        const top = 115, bottom = cfg.height - 75;
        cfg.participantes.forEach(x => {
          s += D.vida(x.x, top, bottom, x.etiqueta, { rol:x.rol, ancho:x.ancho || 132 });
        });

        (cfg.marcos || []).forEach(m => s += D.marco(m.x, m.y, m.w, m.h, m.tipo, m.condicion));

        (cfg.mensajes || []).forEach(m => {
          const a = p[m.de], b = p[m.para];
          if (!a || !b) return;
          s += D.mensaje(a.x, b.x, m.y, m.texto, {
            trazo: m.color || colorDe(b.rol), flechaDashed: !!m.dashed
          });
          (m.act || []).forEach(ac => {
            const x = p[ac.participante];
            if (x) s += D.activacion(x.x, ac.y, ac.h);
          });
        });

        (cfg.notasSvg || []).forEach(n => s += D.nota(n.x, n.y, n.w, n.h, n.lineas, { size:n.size || 10 }));

        return D.doc(cfg.width || 1320, cfg.height || 720, s, cfg.titulo, cfg.subtitulo || '');
      }
    };
  }

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-login',
    titulo:'Secuencia · Iniciar sesión y confirmar sesión',
    subtitulo:'CSRF público, formLogin con sesión y verificación /api/auth/me',
    descripcion:'El visitante obtiene un token CSRF, envía credenciales y Spring Security crea la sesión. La SPA renueva CSRF y comprueba /me; el logout invalida la sesión y requiere CSRF.',
    etiquetas:['secuencia','login','csrf','sesion','movil'],
    fuentes:['api/src/main/java/com/ultimashop/seguridad/web/AutenticacionMovilController.java','api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java','movil/src/api.ts'],
    notas:['El 302 del login no prueba acceso: se comprueba /me.','El token previo al login queda rechazado por la rotación de CSRF.'],
    width:1320, height:720,
    participantes:[
      {id:'u',x:190,etiqueta:'USUARIO / SPA',rol:'comun'},
      {id:'api',x:500,etiqueta:'API SPRING',rol:'sistema'},
      {id:'sec',x:820,etiqueta:'SPRING SECURITY',rol:'sistema'},
      {id:'db',x:1140,etiqueta:'POSTGRESQL',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:180,texto:'GET /api/auth/csrf',act:[{participante:'api',y:165,h:70}]},
      {de:'api',para:'u',y:215,texto:'token, headerName, parameterName · no-store'},
      {de:'u',para:'sec',y:280,texto:'POST /login: username, password, _csrf',act:[{participante:'sec',y:265,h:90}]},
      {de:'sec',para:'db',y:320,texto:'Busca usuario activo y verificado',dashed:true},
      {de:'db',para:'sec',y:355,texto:'Usuario + authorities',dashed:true},
      {de:'sec',para:'u',y:395,texto:'302 a / · JSESSIONID · CSRF rotado'},
      {de:'u',para:'api',y:455,texto:'GET /api/auth/csrf (renovado)',act:[{participante:'api',y:440,h:60}]},
      {de:'u',para:'api',y:515,texto:'GET /api/auth/me',act:[{participante:'api',y:500,h:60}]},
      {de:'api',para:'u',y:550,texto:'id, username, nombre, rol'},
      {de:'u',para:'sec',y:610,texto:'POST /logout con CSRF'},
      {de:'sec',para:'u',y:645,texto:'302 /login?logout · sesión invalidada'}
    ],
    marcos:[{x:160,y:245,w:1000,h:180,tipo:'alt',condicion:'credenciales válidas'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-invitacion',
    titulo:'Secuencia · Invitar y activar una cuenta',
    subtitulo:'Token seguro, correo opcional y activación de un solo uso',
    descripcion:'ADMIN invita al usuario; el sistema guarda solo el hash del token e intenta el correo. El invitado abre el enlace y consume el token vigente para activar la cuenta.',
    etiquetas:['secuencia','invitacion','token','correo','usuarios'],
    fuentes:['api/src/main/java/com/ultimashop/seguridad/service/UsuarioGestionService.java','api/src/main/java/com/ultimashop/seguridad/service/TokenAccesoService.java','api/src/main/java/com/ultimashop/seguridad/web/InvitacionController.java'],
    notas:['El token plano no se persiste.','Si falla Brevo, el usuario queda pendiente sin afirmar entrega.'],
    width:1320, height:780,
    participantes:[
      {id:'admin',x:170,etiqueta:'ADMIN',rol:'admin'},
      {id:'api',x:460,etiqueta:'API SEGURIDAD',rol:'sistema'},
      {id:'db',x:750,etiqueta:'POSTGRESQL',rol:'sistema'},
      {id:'brevo',x:1020,etiqueta:'BREVO',rol:'externo'},
      {id:'inv',x:1250,etiqueta:'INVITADO',rol:'comun'}
    ],
    mensajes:[
      {de:'admin',para:'api',y:180,texto:'POST /api/usuarios/invitar',act:[{participante:'api',y:165,h:110}]},
      {de:'api',para:'db',y:220,texto:'Inserta usuario inactivo · ROLE_EMPRENDEDOR',dashed:true},
      {de:'api',para:'db',y:260,texto:'Guarda token_hash SHA-256 · 24 h',dashed:true},
      {de:'api',para:'brevo',y:300,texto:'Correo de invitación con enlace'},
      {de:'brevo',para:'api',y:340,texto:'Resultado: aceptado / rechazado',dashed:true},
      {de:'api',para:'admin',y:380,texto:'Respuesta sin token plano'},
      {de:'inv',para:'api',y:455,texto:'GET /invitacion?token=…'},
      {de:'api',para:'db',y:495,texto:'Bloquea token FOR UPDATE',dashed:true},
      {de:'api',para:'inv',y:535,texto:'Formulario de activación'},
      {de:'inv',para:'api',y:580,texto:'POST contraseña y nombre',act:[{participante:'api',y:565,h:80}]},
      {de:'api',para:'db',y:620,texto:'Consume token y activa usuario',dashed:true},
      {de:'api',para:'inv',y:665,texto:'Redirect /login'}
    ],
    marcos:[{x:140,y:420,w:1130,h:270,tipo:'alt',condicion:'token vigente y no consumido'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-producto',
    titulo:'Secuencia · Crear producto con stock inicial',
    subtitulo:'Alta de producto, variante, lote y movimiento ENTRADA',
    descripcion:'El servidor valida el formulario y crea el producto junto con su variante inicial. Si hay existencias iniciales, abre un lote de apertura y registra la entrada antes de confirmar la transacción.',
    etiquetas:['secuencia','producto','variante','lote','entrada'],
    fuentes:['api/src/main/java/com/ultimashop/inventario/service/InventarioService.java','api/src/main/java/com/ultimashop/tienda/service/TiendaService.java'],
    notas:['Todo ocurre en una sola transacción.','El trigger sincroniza productos.stock_actual desde lotes.restante.'],
    width:1320, height:740,
    participantes:[
      {id:'u',x:180,etiqueta:'ADMIN / EMPRENDEDOR',rol:'admin',ancho:170},
      {id:'api',x:520,etiqueta:'INVENTARIO API',rol:'sistema'},
      {id:'inv',x:840,etiqueta:'InventarioService',rol:'sistema',ancho:150},
      {id:'tienda',x:1150,etiqueta:'TiendaService',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:180,texto:'POST /api/productos',act:[{participante:'api',y:165,h:150}]},
      {de:'api',para:'inv',y:220,texto:'crear(datos normalizados)'},
      {de:'inv',para:'inv',y:265,texto:'Valida código único, decimales y mínimos'},
      {de:'inv',para:'tienda',y:310,texto:'crearVarianteInicial(SKU = código)'},
      {de:'tienda',para:'tienda',y:355,texto:'¿stockInicial > 0?'},
      {de:'tienda',para:'tienda',y:400,texto:'abrirLote(APERTURA) + ENTRADA'},
      {de:'inv',para:'api',y:450,texto:'Producto con variante y stock',dashed:true},
      {de:'api',para:'u',y:495,texto:'201 · ProductoResponse'},
      {de:'u',para:'api',y:565,texto:'Si falla validación → 400 y rollback'},
      {de:'api',para:'u',y:610,texto:'ApiError con campos'}
    ],
    marcos:[{x:140,y:285,w:1080,h:160,tipo:'opt',condicion:'stockInicial > 0'},
           {x:140,y:540,w:1080,h:95,tipo:'alt',condicion:'validación fallida'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-entrada',
    titulo:'Secuencia · Registrar entrada o ajuste',
    subtitulo:'Bloqueo de producto, validación de cantidad y movimiento consistente',
    descripcion:'El usuario envía cantidad y motivo. El servicio bloquea el producto, calcula la cantidad resultante y guarda el movimiento solo si no es negativa.',
    etiquetas:['secuencia','inventario','entrada','ajuste','movimiento'],
    fuentes:['api/src/main/java/com/ultimashop/inventario/service/InventarioService.java','api/src/main/resources/db/migration/V2__inventario.sql'],
    notas:['La ENTRADA exige cambio > 0; el AJUSTE puede subir o bajar.','El motivo es obligatorio y se conserva en el movimiento.'],
    width:1320, height:700,
    participantes:[
      {id:'u',x:190,etiqueta:'USUARIO / API',rol:'comun'},
      {id:'api',x:520,etiqueta:'ProductoApiController',rol:'sistema',ancho:170},
      {id:'serv',x:850,etiqueta:'InventarioService',rol:'sistema',ancho:150},
      {id:'db',x:1150,etiqueta:'POSTGRESQL',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:180,texto:'POST entradas | ajustes {cantidad, motivo}',act:[{participante:'api',y:165,h:140}]},
      {de:'api',para:'serv',y:225,texto:'registrarEntrada / registrarAjuste'},
      {de:'serv',para:'db',y:270,texto:'findByIdForUpdate',dashed:true},
      {de:'serv',para:'serv',y:315,texto:'Valida cantidad, motivo y producto activo'},
      {de:'serv',para:'serv',y:360,texto:'anterior + cambio = resultante ≥ 0'},
      {de:'serv',para:'db',y:410,texto:'INSERT movimientos_inventario',dashed:true},
      {de:'serv',para:'db',y:450,texto:'Sincroniza stock de variante/producto',dashed:true},
      {de:'api',para:'u',y:500,texto:'200 · MovimientoResponse'},
      {de:'api',para:'u',y:570,texto:'400 si motivo vacío o stock negativo'}
    ],
    marcos:[{x:150,y:240,w:1080,h:230,tipo:'alt',condicion:'datos válidos / inválidos'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-compra',
    titulo:'Secuencia · Crear y recibir una compra',
    subtitulo:'Pedido sin stock; recepción idempotente con lotes y ENTRADA',
    descripcion:'La compra se crea con clave UUID y líneas. Guardarla no toca existencias. La recepción bloquea la compra y crea lotes, unidades y el movimiento de entrada; repetirla devuelve la misma compra.',
    etiquetas:['secuencia','compras','recepcion','lotes','idempotencia'],
    fuentes:['api/src/main/java/com/ultimashop/tienda/service/TiendaService.java','api/src/main/resources/db/migration/V12__compras_recepcion.sql'],
    notas:['La recepción prorratea costo_adicional.','Las compras recibidas son inmutables por guardas SQL.'],
    width:1320, height:780,
    participantes:[
      {id:'u',x:180,etiqueta:'ADMIN / EMPRENDEDOR',rol:'admin',ancho:170},
      {id:'api',x:500,etiqueta:'TiendaApiController',rol:'sistema',ancho:170},
      {id:'tienda',x:830,etiqueta:'TiendaService',rol:'sistema',ancho:140},
      {id:'db',x:1150,etiqueta:'POSTGRESQL',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:180,texto:'POST /api/compras {claveSolicitud, líneas}',act:[{participante:'api',y:165,h:120}]},
      {de:'api',para:'tienda',y:225,texto:'crearCompra(solicitud)'},
      {de:'tienda',para:'tienda',y:270,texto:'Valida UUID, hash y cantidades'},
      {de:'tienda',para:'db',y:320,texto:'INSERT compras + compra_lineas',dashed:true},
      {de:'api',para:'u',y:365,texto:'Compra BORRADOR / PEDIDO sin stock'},
      {de:'u',para:'api',y:435,texto:'POST /api/compras/{id}/recepcion',act:[{participante:'api',y:420,h:170}]},
      {de:'api',para:'tienda',y:480,texto:'recibirCompra(id)'},
      {de:'tienda',para:'db',y:525,texto:'SELECT compra FOR UPDATE',dashed:true},
      {de:'tienda',para:'tienda',y:570,texto:'¿Ya RECIBIDO? → devuelve existente'},
      {de:'tienda',para:'db',y:615,texto:'INSERT lotes, unidades y ENTRADA',dashed:true},
      {de:'tienda',para:'db',y:655,texto:'UPDATE estado = RECIBIDO',dashed:true},
      {de:'api',para:'u',y:700,texto:'Compra recibida · existencias aumentadas'}
    ],
    marcos:[{x:150,y:400,w:1080,h:310,tipo:'alt',condicion:'recepción nueva / reintento'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-suscripcion',
    titulo:'Secuencia · Crear y renovar una suscripción',
    subtitulo:'Servicios con periodicidad e idempotencia por clave de solicitud',
    descripcion:'La suscripción exige servicio activo, periodicidad válida y clave UUID. La renovación usa una clave nueva, conserva el historial y actualiza el vencimiento; cancelar conserva el registro.',
    etiquetas:['secuencia','servicios','suscripciones','renovacion'],
    fuentes:['api/src/main/java/com/ultimashop/servicios/service/SuscripcionService.java','api/src/main/java/com/ultimashop/servicios/web/SuscripcionApiController.java'],
    notas:['No hay cobro automático.','La venta de servicios por defecto está deshabilitada en VentaService.'],
    width:1320, height:760,
    participantes:[
      {id:'u',x:180,etiqueta:'ADMIN / EMPRENDEDOR',rol:'admin',ancho:170},
      {id:'api',x:510,etiqueta:'SuscripcionApiController',rol:'sistema',ancho:180},
      {id:'serv',x:850,etiqueta:'SuscripcionService',rol:'sistema',ancho:160},
      {id:'db',x:1150,etiqueta:'POSTGRESQL',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:180,texto:'POST /api/suscripciones',act:[{participante:'api',y:165,h:150}]},
      {de:'api',para:'serv',y:225,texto:'crear(Nueva, usuario)'},
      {de:'serv',para:'db',y:270,texto:'Lee servicio activo y periodicidad',dashed:true},
      {de:'serv',para:'serv',y:315,texto:'pg_advisory_xact_lock(hashtext(clave))'},
      {de:'serv',para:'db',y:360,texto:'Busca clave_solicitud y compara hash',dashed:true},
      {de:'serv',para:'db',y:405,texto:'INSERT suscripción + renovación inicial',dashed:true},
      {de:'api',para:'u',y:450,texto:'Suscripción ACTIVA / PROGRAMADA'},
      {de:'u',para:'api',y:540,texto:'POST /{id}/renovar {clave, vencimiento}',act:[{participante:'api',y:525,h:100}]},
      {de:'serv',para:'db',y:565,texto:'Bloquea suscripción y valida clave',dashed:true},
      {de:'serv',para:'db',y:610,texto:'INSERT renovación + UPDATE vencimiento',dashed:true},
      {de:'api',para:'u',y:655,texto:'Historial conservado'},
      {de:'u',para:'api',y:700,texto:'POST /{id}/cancelar → estado CANCELADA'}
    ],
    marcos:[{x:150,y:490,w:1080,h:220,tipo:'alt',condicion:'misma clave / clave nueva'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-venta',
    titulo:'Secuencia · Confirmar venta de productos',
    subtitulo:'Idempotencia, bloqueo, FIFO, costos y outbox en una transacción',
    descripcion:'La clave UUID evita duplicados. Si es nueva, se bloquean productos en orden ascendente, se valida stock, se consume FIFO y se guardan venta, salida, costos y evento outbox antes de responder 201.',
    etiquetas:['secuencia','ventas','fifo','outbox','concurrencia'],
    fuentes:['api/src/main/java/com/ultimashop/ventas/service/VentaService.java','api/src/main/java/com/ultimashop/tienda/service/TiendaService.java'],
    notas:['Misma clave y mismo payload → venta existente.','Misma clave y payload distinto → 409.'],
    width:1360, height:840,
    participantes:[
      {id:'u',x:170,etiqueta:'EMPRENDEDOR / API',rol:'emprendedor',ancho:150},
      {id:'api',x:470,etiqueta:'VentaApiController',rol:'sistema',ancho:170},
      {id:'serv',x:780,etiqueta:'VentaService',rol:'sistema',ancho:140},
      {id:'tienda',x:1060,etiqueta:'TiendaService',rol:'sistema',ancho:140},
      {id:'db',x:1290,etiqueta:'POSTGRESQL',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:175,texto:'POST /api/ventas {claveIdempotencia, items}',act:[{participante:'api',y:160,h:220}]},
      {de:'api',para:'serv',y:215,texto:'confirmar(solicitud)'},
      {de:'serv',para:'serv',y:255,texto:'Valida UUID, ítems y calcula hash'},
      {de:'serv',para:'db',y:295,texto:'pg_advisory_xact_lock(hashtext(clave))',dashed:true},
      {de:'serv',para:'db',y:335,texto:'Busca venta por clave_idempotencia',dashed:true},
      {de:'serv',para:'u',y:375,texto:'Si existe y coincide → venta anterior',dashed:true},
      {de:'serv',para:'db',y:425,texto:'findByIdForUpdate en id ascendente',dashed:true},
      {de:'serv',para:'tienda',y:470,texto:'Valida stock y precio sugerido'},
      {de:'tienda',para:'db',y:515,texto:'FOR UPDATE variantes y lotes FIFO',dashed:true},
      {de:'tienda',para:'serv',y:560,texto:'Lotes consumidos y costo',dashed:true},
      {de:'serv',para:'db',y:605,texto:'INSERT venta, detalle, SALIDA y outbox',dashed:true},
      {de:'api',para:'u',y:660,texto:'201 · VentaResponse con total calculado'},
      {de:'api',para:'u',y:725,texto:'409 si clave reutilizada o stock insuficiente'}
    ],
    marcos:[{x:140,y:270,w:1180,h:120,tipo:'alt',condicion:'clave repetida'},
           {x:140,y:400,w:1180,h:220,tipo:'alt',condicion:'stock suficiente'},
           {x:140,y:690,w:1180,h:80,tipo:'alt',condicion:'error'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-dashboard',
    titulo:'Secuencia · Consultar el dashboard',
    subtitulo:'Fuente tablas por defecto; el modo worker consume proyecciones',
    descripcion:'El controlador elige el proveedor según la propiedad de fuente. El proveedor de tablas calcula operativamente; el de worker lee proyecciones. La vista recibe el mismo ResumenDashboard.',
    etiquetas:['secuencia','dashboard','tablas','worker'],
    fuentes:['api/src/main/java/com/ultimashop/dashboard/web/DashboardApiController.java','api/src/main/java/com/ultimashop/dashboard/service/ResumenDashboardTablasService.java','api/src/main/resources/application.properties'],
    notas:['ingresosHoy se calcula neto tras descuentos.','La fuente activa en local es tablas.'],
    width:1320, height:720,
    participantes:[
      {id:'u',x:190,etiqueta:'USUARIO AUTENTICADO',rol:'comun',ancho:170},
      {id:'api',x:510,etiqueta:'DashboardController',rol:'sistema',ancho:170},
      {id:'prov',x:830,etiqueta:'Proveedor de resumen',rol:'sistema',ancho:165},
      {id:'db',x:1140,etiqueta:'POSTGRESQL',rol:'sistema'}
    ],
    mensajes:[
      {de:'u',para:'api',y:180,texto:'GET /dashboard | /api/dashboard',act:[{participante:'api',y:165,h:140}]},
      {de:'api',para:'prov',y:225,texto:'resumen()'},
      {de:'prov',para:'prov',y:270,texto:'Lee ultimashop.dashboard.fuente'},
      {de:'prov',para:'db',y:320,texto:'Consulta ventas, movimientos, lotes y compras',dashed:true},
      {de:'db',para:'prov',y:365,texto:'Filas operativas',dashed:true},
      {de:'prov',para:'api',y:410,texto:'ResumenDashboard',dashed:true},
      {de:'api',para:'u',y:455,texto:'KPIs, stock bajo y actividad reciente'},
      {de:'u',para:'api',y:525,texto:'GET /api/integracion/estado',dashed:true},
      {de:'api',para:'u',y:570,texto:'Conteos de outbox y proyecciones'}
    ],
    marcos:[{x:150,y:290,w:1080,h:110,tipo:'alt',condicion:'fuente=tablas / worker'}]
  }));

  /* ------------------------------------------------------------------ */
  push(secuencia({
    id:'seq-outbox',
    titulo:'Secuencia · Publicar outbox y proyectar comprobante',
    subtitulo:'VentaRegistrada v1 · cola ultima.comprobantes · deduplicación',
    descripcion:'El publicador lee eventos pendientes con SKIP LOCKED, publica el mensaje y espera confirmación. El consumidor de comprobantes valida el esquema, compara el payload canónico y deduplica antes de guardar.',
    etiquetas:['secuencia','outbox','worker','rabbitmq','comprobante'],
    fuentes:['worker/src/main/java/com/ultimashop/worker/PublicadorOutbox.java','worker/src/main/java/com/ultimashop/worker/ProyeccionesService.java'],
    notas:['schemaVersion=1 y moneda COP.','El comprobante es académico, no facturación legal.'],
    width:1360, height:780,
    participantes:[
      {id:'db',x:170,etiqueta:'POSTGRESQL',rol:'sistema'},
      {id:'pub',x:480,etiqueta:'PublicadorOutbox',rol:'sistema',ancho:160},
      {id:'rmq',x:790,etiqueta:'RABBITMQ',rol:'externo'},
      {id:'cons',x:1080,etiqueta:'Consumidor comprobantes',rol:'sistema',ancho:175},
      {id:'proj',x:1300,etiqueta:'Proyecciones',rol:'sistema'}
    ],
    mensajes:[
      {de:'pub',para:'db',y:180,texto:'SELECT PENDIENTE LIMIT 10 FOR UPDATE SKIP LOCKED',dashed:true},
      {de:'db',para:'pub',y:225,texto:'VentaRegistrada v1',dashed:true},
      {de:'pub',para:'rmq',y:280,texto:'exchange ultima.events · venta.registrada'},
      {de:'rmq',para:'pub',y:325,texto:'ack de publicación',dashed:true},
      {de:'pub',para:'db',y:370,texto:'estado = PUBLICADO',dashed:true},
      {de:'rmq',para:'cons',y:425,texto:'Entrega en ultima.comprobantes'},
      {de:'cons',para:'db',y:470,texto:'Compara payload con outbox_eventos',dashed:true},
      {de:'cons',para:'cons',y:515,texto:'Valida eventType, schemaVersion y ventaId'},
      {de:'cons',para:'db',y:560,texto:'Consulta (comprobantes, eventId)',dashed:true},
      {de:'cons',para:'proj',y:610,texto:'procesar("comprobantes", payload)'},
      {de:'proj',para:'db',y:655,texto:'INSERT comprobante + evento_procesados',dashed:true},
      {de:'cons',para:'rmq',y:705,texto:'ACK · si falla, cola ultima.comprobantes.errores'}
    ],
    marcos:[{x:140,y:250,w:1180,h:140,tipo:'alt',condicion:'ack / reintento 15 s'},
           {x:140,y:445,w:1180,h:230,tipo:'alt',condicion:'payload válido y no duplicado'}]
  }));
})();
