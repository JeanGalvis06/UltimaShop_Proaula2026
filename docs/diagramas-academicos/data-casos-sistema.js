/* Casos de uso del sistema: general y por módulo, con roles, include/extend y generalización. */
(function () {
  'use strict';
  const D = window.DR;
  const push = window.DIAGRAMAS.push.bind(window.DIAGRAMAS);

  const colorDe = (rol) => ({
    admin: D.color.admin, emprendedor: D.color.emprendedor, comun: D.color.comun,
    sistema: D.color.sistema, externo: D.color.muted
  }[rol] || D.color.line);

  function make(cfg) {
    const actores = Object.fromEntries(cfg.actores.map(a => [a.id, a]));
    const casos = Object.fromEntries(cfg.casos.map(c => [c.id, c]));

    return {
      id: cfg.id,
      categoria: 'Casos de uso del sistema',
      tipo: cfg.tipo || 'Por módulo',
      titulo: cfg.titulo,
      subtitulo: cfg.subtitulo || '',
      descripcion: cfg.descripcion || '',
      etiquetas: cfg.etiquetas || ['casos de uso','sistema',cfg.id],
      fuentes: cfg.fuentes || [],
      notas: cfg.notas || [],
      render: function () {
        let s = '';
        const b = cfg.limite;
        s += D.limite(b.x, b.y, b.w, b.h, b.titulo);

        (cfg.asociaciones || []).forEach(a => {
          const actor = actores[a[0]], caso = casos[a[1]];
          if (actor && caso) s += D.relacion(actor.x, actor.y + 16, caso.x, caso.y, { trazo: colorDe(actor.rol) });
        });

        (cfg.generalizaciones || []).forEach(g => {
          const desde = actores[g[0]], hacia = actores[g[1]];
          if (desde && hacia) s += D.generalizacion(desde.x, desde.y + 10, hacia.x, hacia.y + 10);
        });

        (cfg.includes || []).forEach(i => {
          const desde = casos[i[0]], hacia = casos[i[1]];
          if (!desde || !hacia) return;
          s += D.linea(desde.x, desde.y + (desde.ry || 28), hacia.x, hacia.y - (hacia.ry || 28),
            { dashed: true, flecha: false, trazo: D.color.muted });
          s += D.etiqueta(i[3] ?? (desde.x + hacia.x) / 2, i[4] ?? (desde.y + hacia.y) / 2, i[2] || '<<include>>', { size: 9 });
        });

        (cfg.extends || []).forEach(e => {
          const desde = casos[e[0]], hacia = casos[e[1]];
          if (!desde || !hacia) return;
          s += D.linea(desde.x, desde.y + (desde.ry || 28), hacia.x, hacia.y - (hacia.ry || 28),
            { dashed: true, flecha: false, trazo: D.color.muted });
          s += D.etiqueta(e[3] ?? (desde.x + hacia.x) / 2, e[4] ?? (desde.y + hacia.y) / 2, e[2] || '<<extend>>', { size: 9 });
        });

        cfg.actores.forEach(a => {
          s += D.actor(a.x, a.y, a.etiqueta, { rol: a.rol });
        });

        cfg.casos.forEach(c => {
          s += D.casoUso(c.x, c.y, c.rx || 102, c.ry || 28, c.etiqueta, c.rol, { size: c.size || 10.5 });
          if (c.permisos) s += D.texto(c.x, c.y + (c.ry || 28) + 28, c.permisos,
            { size: 8.4, fill: colorDe(c.rol), weight: 700 });
        });

        (cfg.cajaNotas || []).forEach(n => {
          s += D.nota(n.x, n.y, n.w, n.h, n.lineas, { size: n.size || 10 });
        });

        return D.doc(cfg.width || 1200, cfg.height || 700, s, cfg.titulo, cfg.subtitulo || '');
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* General                                                            */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-sistema-general',
    tipo: 'General',
    titulo: 'Casos de uso del sistema · visión general',
    subtitulo: 'Límite del sistema: API REST, escritorio, SPA y proyecciones compartidas',
    descripcion: 'Los roles autenticados son ADMIN y EMPRENDEDOR; ambos se generalizan como usuario autenticado. El worker es un actor externo que publica la outbox y escribe proyecciones. Los permisos se aplican por URL en SecurityConfig.',
    etiquetas: ['general','roles','permisos','admin','emprendedor','emprendedor','worker','include','extend'],
    fuentes: [
      'api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java',
      'api/src/main/java/com/ultimashop/seguridad/domain/Usuario.java',
      'api/src/main/resources/db/migration/V15__emprendedores_administrador_unico.sql'
    ],
    notas: [
      'La generalización de actores refleja permisos compartidos, no una jerarquía de negocio.',
      'EMPRENDEDOR puede registrar ventas pero no administrar catálogo, compras, existencias ni usuarios.',
      'EMPRENDEDOR gestiona la operación, pero no puede usar /usuarios/**, /api/usuarios/** ni /perfil/**.'
    ],
    width: 1480, height: 1000,
    limite: { x: 330, y: 110, w: 930, h: 810, titulo: 'ULTIMA SHOP · SISTEMA' },
    actores: [
      { id:'admin', x:190, y:150, etiqueta:'ADMIN', rol:'admin' },
      { id:'emp', x:190, y:330, etiqueta:'EMPRENDEDOR', rol:'comun' },
      { id:'op', x:190, y:510, etiqueta:'EMPRENDEDOR', rol:'emprendedor' },
      { id:'generico', x:190, y:700, etiqueta:'USUARIO AUTENTICADO', rol:'comun' },
      { id:'anon', x:1360, y:550, etiqueta:'ANÓNIMO / INVITADO', rol:'externo' },
      { id:'worker', x:1360, y:160, etiqueta:'WORKER JAVA', rol:'sistema' }
    ],
    casos: [
      { id:'login', x:520, y:200, etiqueta:'Iniciar sesión', rol:'comun' },
      { id:'logout', x:760, y:200, etiqueta:'Cerrar sesión', rol:'comun' },
      { id:'csrf', x:1000, y:200, etiqueta:'Obtener CSRF y perfil', rol:'comun' },
      { id:'productos', x:520, y:340, etiqueta:'Administrar productos', rol:'admin' },
      { id:'variantes', x:760, y:340, etiqueta:'Administrar variantes', rol:'admin' },
      { id:'compras', x:1000, y:340, etiqueta:'Gestionar compras', rol:'admin' },
      { id:'entradas', x:520, y:480, etiqueta:'Registrar entradas y ajustes', rol:'admin' },
      { id:'venta', x:760, y:480, etiqueta:'Registrar venta de productos', rol:'comun' },
      { id:'suscripciones', x:1000, y:480, etiqueta:'Gestionar suscripciones', rol:'comun' },
      { id:'dashboard', x:520, y:620, etiqueta:'Consultar dashboard', rol:'comun' },
      { id:'consultas', x:760, y:620, etiqueta:'Consultar movimientos e historial', rol:'comun' },
      { id:'usuarios', x:1000, y:620, etiqueta:'Administrar usuarios', rol:'admin' },
      { id:'validar', x:760, y:565, rx:96, ry:22, etiqueta:'Validar stock y consumir FIFO', rol:'sistema' },
      { id:'evento', x:1000, y:565, rx:96, ry:22, etiqueta:'Registrar VentaRegistrada', rol:'sistema' },
      { id:'activar', x:600, y:780, etiqueta:'Activar invitación / recuperar acceso', rol:'externo' },
      { id:'publicar', x:1000, y:780, etiqueta:'Publicar outbox y proyectar', rol:'sistema' },
      { id:'correo', x:600, y:880, rx:92, ry:22, etiqueta:'Enviar correo con token', rol:'externo' }
    ],
    asociaciones: [
      ['generico','login'],['generico','logout'],['generico','csrf'],['generico','dashboard'],['generico','consultas'],['generico','venta'],
      ['admin','productos'],['admin','usuarios'],['admin','suscripciones'],
      ['emp','productos'],['emp','variantes'],['emp','compras'],['emp','entradas'],['emp','venta'],['emp','suscripciones'],
      ['op','venta'],['op','dashboard'],['op','consultas'],
      ['anon','login'],['anon','activar'],['worker','publicar']
    ],
    generalizaciones: [['admin','generico'],['emp','generico'],['op','generico']],
    includes: [
      ['venta','validar','<<include>>',805,525],['venta','evento','<<include>>']
    ],
    extends: [
      ['activar','correo','<<extend>> si MAIL_ENABLED=true']
    ],
    cajaNotas: [
      { x:1040, y:835, w:210, h:70, lineas:[
        'ADMIN: usuarios y perfil.',
        'EMPRENDEDOR: operación completa.',
        'EMPRENDEDOR: venta y consultas.'
      ]}
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Seguridad y usuarios                                                */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-seguridad',
    titulo: 'Casos de uso · Seguridad y usuarios',
    subtitulo: 'Acceso, invitación, recuperación y perfil',
    descripcion: 'El formulario de acceso usa sesión y CSRF de Spring Security; la SPA obtiene CSRF público y confirma la sesión con /api/auth/me. Solo ADMIN gestiona usuarios; ambos roles editan su perfil. Las invitaciones y el registro público crean ROLE_EMPRENDEDOR.',
    etiquetas: ['seguridad','login','csrf','usuarios','invitacion','recuperacion'],
    fuentes: [
      'api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java',
      'api/src/main/java/com/ultimashop/seguridad/web/AutenticacionMovilController.java',
      'api/src/main/java/com/ultimashop/seguridad/service/UsuarioGestionService.java',
      'api/src/main/java/com/ultimashop/seguridad/service/TokenAccesoService.java'
    ],
    notas: [
      'El token plano no se guarda: se almacena solo hash SHA-256.',
      'La rotación de CSRF y el rechazo del token anterior están cubiertos por pruebas de integración.',
      'El límite de intentos funciona por cuenta y por IP en memoria.'
    ],
    width: 1200, height: 720,
    limite: { x:300, y:100, w:760, h:560, titulo:'SEGURIDAD Y USUARIOS' },
    actores: [
      { id:'admin', x:180, y:180, etiqueta:'ADMIN', rol:'admin' },
      { id:'anon', x:1090, y:180, etiqueta:'ANÓNIMO / INVITADO', rol:'externo' },
      { id:'generico', x:180, y:490, etiqueta:'USUARIO AUTENTICADO', rol:'comun' }
    ],
    casos: [
      { id:'login', x:480, y:190, etiqueta:'Iniciar sesión', rol:'comun' },
      { id:'logout', x:700, y:190, etiqueta:'Cerrar sesión', rol:'comun' },
      { id:'csrf', x:920, y:190, etiqueta:'Obtener CSRF y /me', rol:'comun' },
      { id:'invitar', x:480, y:340, etiqueta:'Invitar usuario', rol:'admin' },
      { id:'activar', x:700, y:340, etiqueta:'Activar invitación', rol:'externo' },
      { id:'recuperar', x:920, y:340, etiqueta:'Recuperar contraseña', rol:'externo' },
      { id:'perfil', x:590, y:490, etiqueta:'Editar perfil', rol:'admin' },
      { id:'estado', x:850, y:490, etiqueta:'Cambiar estado de usuario', rol:'admin' },
      { id:'token', x:480, y:590, rx:96, ry:22, etiqueta:'Emitir y consumir token seguro', rol:'sistema' },
      { id:'correo', x:800, y:590, rx:92, ry:22, etiqueta:'Enviar correo con token', rol:'externo' }
    ],
    asociaciones: [
      ['generico','login'],['generico','logout'],['generico','csrf'],
      ['admin','invitar'],['admin','estado'],['admin','perfil'],
      ['anon','login'],['anon','activar'],['anon','recuperar']
    ],
    generalizaciones: [['admin','generico']],
    includes: [['invitar','token','<<include>>'],['recuperar','token','<<include>>',850,430]],
    extends: [['activar','correo','<<extend>> si MAIL_ENABLED=true']],
    cajaNotas: [
      { x:930, y:505, w:120, h:130, lineas:[
        'ADMIN:',
        'usuarios, perfil,',
        'reenvío y estado.',
        'Invitación:',
        'ROLE_EMPRENDEDOR.'
      ], size:9.5 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Inventario de productos                                             */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-inventario',
    titulo: 'Casos de uso · Inventario de productos',
    subtitulo: 'Catálogo, entradas, ajustes y existencias',
    descripcion: 'ADMIN y EMPRENDEDOR gestionan productos, variantes y movimientos; ambos consultan el historial. Crear producto genera su variante inicial y, si hay stock inicial, un lote de apertura y una entrada en la misma transacción.',
    etiquetas: ['inventario','productos','entradas','ajustes','stock'],
    fuentes: [
      'api/src/main/java/com/ultimashop/inventario/service/InventarioService.java',
      'api/src/main/java/com/ultimashop/inventario/web/ProductoApiController.java',
      'api/src/main/java/com/ultimashop/tienda/service/TiendaService.java'
    ],
    notas: [
      'Código único normalizado, costo y precio con máximo dos decimales y stock mínimo no negativo.',
      'La edición no modifica existencias; desactivar producto desactiva sus variantes.',
      'Los productos referenciados por ventas se desactivan, no se eliminan.'
    ],
    width: 1200, height: 700,
    limite: { x:300, y:100, w:760, h:520, titulo:'INVENTARIO' },
    actores: [
      { id:'admin', x:180, y:200, etiqueta:'ADMIN / EMPRENDEDOR', rol:'admin' },
      { id:'op', x:1090, y:250, etiqueta:'EMPRENDEDOR', rol:'emprendedor' }
    ],
    casos: [
      { id:'crear', x:480, y:180, etiqueta:'Crear producto', rol:'admin' },
      { id:'editar', x:720, y:180, etiqueta:'Editar producto', rol:'admin' },
      { id:'desactivar', x:950, y:180, etiqueta:'Desactivar producto', rol:'admin' },
      { id:'entrada', x:480, y:330, etiqueta:'Registrar entrada', rol:'admin' },
      { id:'ajuste', x:720, y:330, etiqueta:'Registrar ajuste con motivo', rol:'admin' },
      { id:'consultar', x:950, y:330, etiqueta:'Consultar productos', rol:'comun' },
      { id:'variante', x:600, y:480, rx:98, ry:26, etiqueta:'Crear variante inicial', rol:'sistema' },
      { id:'lote', x:880, y:480, rx:98, ry:26, etiqueta:'Abrir lote de apertura', rol:'sistema' }
    ],
    asociaciones: [
      ['admin','crear'],['admin','editar'],['admin','desactivar'],['admin','entrada'],['admin','ajuste'],
      ['op','consultar']
    ],
    includes: [['crear','variante','<<include>>',500,270]],
    extends: [['crear','lote','<<extend>> si stockInicial > 0',720,270]],
    cajaNotas: [
      { x:1000, y:430, w:60, h:170, lineas:['Acceso','operativo','para','EMPRENDEDOR'], size:9 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Variantes y lotes                                                   */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-tienda',
    titulo: 'Casos de uso · Variantes, lotes y FIFO',
    subtitulo: 'Detalle de inventario por SKU y consumo ordenado',
    descripcion: 'Las variantes amplían el producto con SKU, seguimiento y precio sugerido. Los lotes guardan origen, cantidades y costos; el consumo por venta sigue el orden fecha, created_at e id.',
    etiquetas: ['tienda','variantes','lotes','fifo','unidades'],
    fuentes: [
      'api/src/main/resources/db/migration/V11__catalogo_variantes_lotes.sql',
      'api/src/main/java/com/ultimashop/tienda/service/TiendaService.java',
      'api/src/main/java/com/ultimashop/tienda/web/TiendaApiController.java'
    ],
    notas: [
      'El SKU es único sin distinción de mayúsculas.',
      'stock_actual de productos se sincroniza por trigger desde SUM(lotes.restante).',
      'Los seriales son únicos por variante cuando están presentes.'
    ],
    width: 1200, height: 700,
    limite: { x:300, y:100, w:760, h:520, titulo:'TIENDA · VARIANTES Y LOTES' },
    actores: [
      { id:'admin', x:180, y:200, etiqueta:'ADMIN / EMPRENDEDOR', rol:'admin' },
      { id:'op', x:1090, y:250, etiqueta:'EMPRENDEDOR', rol:'emprendedor' },
      { id:'venta', x:180, y:490, etiqueta:'PROCESO DE VENTA', rol:'sistema' }
    ],
    casos: [
      { id:'crearVar', x:480, y:180, etiqueta:'Crear variante', rol:'admin' },
      { id:'editarVar', x:720, y:180, etiqueta:'Editar variante', rol:'admin' },
      { id:'consultarVar', x:950, y:180, etiqueta:'Consultar variante', rol:'comun' },
      { id:'abrirLote', x:480, y:330, etiqueta:'Abrir lote', rol:'admin' },
      { id:'unidades', x:720, y:330, etiqueta:'Registrar unidades con serial', rol:'admin' },
      { id:'sku', x:950, y:330, rx:94, ry:26, etiqueta:'Validar SKU único', rol:'sistema' },
      { id:'fifo', x:600, y:490, rx:98, ry:26, etiqueta:'Consumir lotes FIFO', rol:'sistema' },
      { id:'sync', x:900, y:490, rx:98, ry:26, etiqueta:'Sincronizar stock actual', rol:'sistema' }
    ],
    asociaciones: [
      ['admin','crearVar'],['admin','editarVar'],['admin','abrirLote'],['admin','unidades'],
      ['op','consultarVar'],['venta','fifo']
    ],
    includes: [['crearVar','sku','<<include>>'],['abrirLote','sync','<<include>>'],['fifo','sync','<<include>>']],
    cajaNotas: [
      { x:1020, y:430, w:40, h:150, lineas:['Solo','lectura'], size:9 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Compras                                                             */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-compras',
    titulo: 'Casos de uso · Compras y recepción',
    subtitulo: 'Pedido, recepción idempotente y entrada de stock',
    descripcion: 'Una compra se crea como borrador o pedido sin afectar existencias. La recepción bloquea la compra, crea lotes y unidades, genera la entrada y marca la compra como RECIBIDO; reintentar no duplica stock.',
    etiquetas: ['compras','recepcion','lotes','idempotencia'],
    fuentes: [
      'api/src/main/java/com/ultimashop/tienda/service/TiendaService.java',
      'api/src/main/resources/db/migration/V12__compras_recepcion.sql',
      'api/src/main/java/com/ultimashop/tienda/web/CompraController.java'
    ],
    notas: [
      'La clave de solicitud es UUID y el hash evita reutilizarla con datos distintos.',
      'Las compras RECIBIDO son inmutables por guardas SQL.',
      'EMPRENDEDOR puede consultar, crear y recibir pedidos; solo ADMIN gestiona usuarios.'
    ],
    width: 1200, height: 720,
    limite: { x:300, y:100, w:760, h:540, titulo:'COMPRAS' },
    actores: [
      { id:'admin', x:180, y:210, etiqueta:'ADMIN / EMPRENDEDOR', rol:'admin' },
      { id:'op', x:1090, y:260, etiqueta:'EMPRENDEDOR', rol:'emprendedor' }
    ],
    casos: [
      { id:'crear', x:480, y:180, etiqueta:'Crear compra', rol:'admin' },
      { id:'editar', x:720, y:180, etiqueta:'Editar borrador', rol:'admin' },
      { id:'estado', x:950, y:180, etiqueta:'Cambiar estado', rol:'admin' },
      { id:'consultar', x:950, y:330, etiqueta:'Consultar compras', rol:'comun' },
      { id:'recibir', x:600, y:350, etiqueta:'Recibir compra', rol:'admin' },
      { id:'lotes', x:480, y:520, rx:100, ry:26, etiqueta:'Crear lotes y seriales', rol:'sistema' },
      { id:'entrada', x:760, y:520, rx:100, ry:26, etiqueta:'Registrar movimiento ENTRADA', rol:'sistema' },
      { id:'idem', x:1010, y:500, rx:92, ry:24, etiqueta:'Validar clave y hash', rol:'sistema' }
    ],
    asociaciones: [
      ['admin','crear'],['admin','editar'],['admin','estado'],['admin','recibir'],['op','consultar']
    ],
    includes: [
      ['recibir','lotes','<<include>>'],['recibir','entrada','<<include>>'],['crear','idem','<<include>>']
    ],
    cajaNotas: [
      { x:1000, y:550, w:52, h:80, lineas:['Solo','lectura'], size:9 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Servicios y suscripciones                                           */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-suscripciones',
    titulo: 'Casos de uso · Servicios y suscripciones',
    subtitulo: 'Servicios con periodicidad, alto, renovación y cancelación',
    descripcion: 'Los servicios tienen precio fijo, activo y periodicidad. Por defecto no se agregan a ventas: se registran como suscripciones con cliente, importe, inicio y vencimiento, con renovaciones auditadas.',
    etiquetas: ['servicios','suscripciones','renovacion','periodicidad'],
    fuentes: [
      'api/src/main/java/com/ultimashop/servicios/web/SuscripcionApiController.java',
      'api/src/main/java/com/ultimashop/servicios/service/SuscripcionService.java',
      'api/src/main/resources/db/migration/V16__suscripciones_servicios.sql'
    ],
    notas: [
      'VentaService rechaza ítems de servicio salvo que se active la propiedad legacy.',
      'Las renovaciones usan clave de solicitud UUID y no implican cobro automático.',
      'Cancelar conserva el historial de la suscripción.'
    ],
    width: 1220, height: 720,
    limite: { x:300, y:100, w:780, h:540, titulo:'SERVICIOS Y SUSCRIPCIONES' },
    actores: [
      { id:'admin', x:180, y:210, etiqueta:'ADMIN / EMPRENDEDOR', rol:'admin' },
      { id:'op', x:1120, y:260, etiqueta:'EMPRENDEDOR', rol:'emprendedor' }
    ],
    casos: [
      { id:'crearServ', x:480, y:180, etiqueta:'Crear servicio', rol:'admin' },
      { id:'editarServ', x:720, y:180, etiqueta:'Editar servicio', rol:'admin' },
      { id:'activarServ', x:960, y:180, etiqueta:'Activar / desactivar', rol:'admin' },
      { id:'consultarServ', x:960, y:330, etiqueta:'Consultar servicios', rol:'comun' },
      { id:'crearSus', x:480, y:350, etiqueta:'Crear suscripción', rol:'admin' },
      { id:'renovar', x:720, y:350, etiqueta:'Renovar suscripción', rol:'admin' },
      { id:'cancelar', x:960, y:500, etiqueta:'Cancelar suscripción', rol:'admin' },
      { id:'idem', x:480, y:530, rx:98, ry:26, etiqueta:'Validar clave de solicitud', rol:'sistema' }
    ],
    asociaciones: [
      ['admin','crearServ'],['admin','editarServ'],['admin','activarServ'],
      ['admin','crearSus'],['admin','renovar'],['admin','cancelar'],['op','consultarServ']
    ],
    includes: [['crearSus','idem','<<include>>'],['renovar','idem','<<include>>']],
    cajaNotas: [
      { x:1010, y:550, w:60, h:80, lineas:['Solo','lectura'], size:9 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Ventas                                                              */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-ventas',
    titulo: 'Casos de uso · Ventas de productos',
    subtitulo: 'Idempotencia, totales del servidor, FIFO y evento outbox',
    descripcion: 'La venta se confirma con clave UUID, calcula totales en servidor, bloquea productos, valida stock, consume lotes FIFO y guarda venta, salida, costos y evento outbox en una transacción. Las ventas confirmadas son inmutables.',
    etiquetas: ['ventas','idempotencia','fifo','outbox','totales'],
    fuentes: [
      'api/src/main/java/com/ultimashop/ventas/service/VentaService.java',
      'api/src/main/java/com/ultimashop/ventas/web/VentaApiController.java',
      'api/src/main/resources/db/migration/V14__venta_total_no_negativo.sql'
    ],
    notas: [
      'Misma clave y mismo payload devuelve la venta existente; mismo clave y payload distinto da 409.',
      'El precio de producto se sugiere desde la variante; el descuento no puede superar el subtotal.',
      'Los servicios se registran como suscripciones, no como ítems de venta.'
    ],
    width: 1220, height: 720,
    limite: { x:300, y:100, w:780, h:540, titulo:'VENTAS' },
    actores: [
      { id:'admin', x:180, y:190, etiqueta:'ADMIN / EMPRENDEDOR', rol:'admin' },
      { id:'op', x:180, y:430, etiqueta:'EMPRENDEDOR', rol:'emprendedor' },
      { id:'worker', x:1120, y:220, etiqueta:'WORKER JAVA', rol:'sistema' }
    ],
    casos: [
      { id:'registrar', x:520, y:190, etiqueta:'Registrar venta de productos', rol:'comun' },
      { id:'historial', x:760, y:190, etiqueta:'Consultar historial', rol:'comun' },
      { id:'comprobante', x:1000, y:190, etiqueta:'Consultar comprobante', rol:'comun' },
      { id:'validar', x:480, y:350, rx:104, ry:26, etiqueta:'Validar stock y precio', rol:'sistema' },
      { id:'fifo', x:740, y:350, rx:104, ry:26, etiqueta:'Consumir FIFO y salida', rol:'sistema' },
      { id:'outbox', x:1000, y:350, rx:104, ry:26, etiqueta:'Guardar VentaRegistrada', rol:'sistema' },
      { id:'publicar', x:760, y:530, rx:104, ry:26, etiqueta:'Publicar y proyectar evento', rol:'sistema' },
      { id:'reintentar', x:1040, y:530, rx:100, ry:26, etiqueta:'Reintentar con misma clave', rol:'comun' }
    ],
    asociaciones: [
      ['admin','registrar'],['admin','historial'],['admin','comprobante'],
      ['op','registrar'],['op','historial'],['op','comprobante'],['worker','publicar']
    ],
    includes: [
      ['registrar','validar','<<include>>'],['registrar','fifo','<<include>>'],['registrar','outbox','<<include>>']
    ],
    extends: [
      ['registrar','reintentar','<<extend>> si llega la misma clave']
    ],
    cajaNotas: [
      { x:1010, y:575, w:60, h:55, lineas:['Inmutable','tras','confirmar'], size:9 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Movimientos                                                         */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-movimientos',
    titulo: 'Casos de uso · Movimientos',
    subtitulo: 'Entradas, ajustes, salidas y trazabilidad',
    descripcion: 'Los movimientos registran tipo, fecha, cantidad, motivo, usuario y relación con venta o compra. Las entradas y ajustes se crean desde inventario; las salidas se generan desde la venta confirmada.',
    etiquetas: ['movimientos','entradas','ajustes','salidas','trazabilidad'],
    fuentes: [
      'api/src/main/java/com/ultimashop/movimientos/service/MovimientoConsultaService.java',
      'api/src/main/java/com/ultimashop/movimientos/web/MovimientoApiController.java',
      'api/src/main/resources/db/migration/V6__movimientos_salida.sql'
    ],
    notas: [
      'La consistencia anterior + cambio = resultante se valida en base de datos.',
      'Los filtros usan rango de fechas en America/Bogota y paginación 1..100.',
      'La SALIDA exige cambio negativo y la ENTRADA cambio positivo.'
    ],
    width: 1200, height: 700,
    limite: { x:300, y:100, w:760, h:520, titulo:'MOVIMIENTOS' },
    actores: [
      { id:'admin', x:180, y:200, etiqueta:'ADMIN / EMPRENDEDOR', rol:'admin' },
      { id:'op', x:1090, y:250, etiqueta:'EMPRENDEDOR', rol:'emprendedor' },
      { id:'venta', x:180, y:490, etiqueta:'PROCESO DE VENTA', rol:'sistema' }
    ],
    casos: [
      { id:'consultar', x:520, y:190, etiqueta:'Consultar movimientos', rol:'comun' },
      { id:'filtrar', x:760, y:190, etiqueta:'Filtrar por producto, tipo y fecha', rol:'comun' },
      { id:'entrada', x:1000, y:190, etiqueta:'Registrar entrada', rol:'admin' },
      { id:'ajuste', x:620, y:350, etiqueta:'Registrar ajuste con motivo', rol:'admin' },
      { id:'salida', x:900, y:350, etiqueta:'Registrar salida por venta', rol:'sistema' },
      { id:'consistencia', x:760, y:500, rx:110, ry:26, etiqueta:'Validar consistencia y stock', rol:'sistema' }
    ],
    asociaciones: [
      ['admin','entrada'],['admin','ajuste'],['op','consultar'],['op','filtrar'],['venta','salida']
    ],
    includes: [
      ['entrada','consistencia','<<include>>',940,270],['ajuste','consistencia','<<include>>'],['salida','consistencia','<<include>>']
    ],
    cajaNotas: [
      { x:1000, y:430, w:55, h:150, lineas:['Acceso','operativo','para','EMPRENDEDOR'], size:9 }
    ]
  }));

  /* ------------------------------------------------------------------ */
  /* Dashboard e integración                                             */
  /* ------------------------------------------------------------------ */
  push(make({
    id: 'cu-dashboard',
    titulo: 'Casos de uso · Dashboard e integración',
    subtitulo: 'Operativo en tablas y resumen eventual del worker',
    descripcion: 'El dashboard muestra ventas del día, ingresos de servicios, stock bajo, actividad reciente, valor de inventario, compras y rentabilidad. La fuente activa es tablas; el modo worker consume las proyecciones del evento.',
    etiquetas: ['dashboard','integracion','proyecciones','stock bajo','worker'],
    fuentes: [
      'api/src/main/java/com/ultimashop/dashboard/web/DashboardApiController.java',
      'api/src/main/java/com/ultimashop/dashboard/service/ResumenDashboardTablasService.java',
      'api/src/main/resources/application.properties',
      'worker/src/main/java/com/ultimashop/worker/ProyeccionesService.java'
    ],
    notas: [
      'ULTIMASHOP_DASHBOARD_FUENTE=tablas es la fuente operativa local.',
      'ingresosHoy es neto tras descuentos.',
      '/integracion permite consultar el estado de la integración sin afirmar despliegue remoto.'
    ],
    width: 1220, height: 720,
    limite: { x:300, y:100, w:780, h:540, titulo:'DASHBOARD E INTEGRACIÓN' },
    actores: [
      { id:'usuario', x:180, y:210, etiqueta:'USUARIO AUTENTICADO', rol:'comun' },
      { id:'admin', x:180, y:470, etiqueta:'ADMIN', rol:'admin' },
      { id:'worker', x:1120, y:220, etiqueta:'WORKER JAVA', rol:'sistema' }
    ],
    casos: [
      { id:'dashboard', x:520, y:190, etiqueta:'Consultar dashboard', rol:'comun' },
      { id:'alertas', x:760, y:190, etiqueta:'Ver alertas de stock bajo', rol:'comun' },
      { id:'actividad', x:1000, y:190, etiqueta:'Ver actividad reciente', rol:'comun' },
      { id:'integracion', x:1000, y:360, etiqueta:'Ver estado de integración', rol:'admin' },
      { id:'operativo', x:520, y:360, rx:104, ry:26, etiqueta:'Leer tablas operativas', rol:'sistema' },
      { id:'publicar', x:760, y:360, rx:104, ry:26, etiqueta:'Publicar outbox', rol:'sistema' },
      { id:'comprobante', x:520, y:530, rx:104, ry:26, etiqueta:'Proyectar comprobante', rol:'sistema' },
      { id:'resumen', x:820, y:530, rx:104, ry:26, etiqueta:'Proyectar resumen diario', rol:'sistema' }
    ],
    asociaciones: [
      ['usuario','dashboard'],['usuario','alertas'],['usuario','actividad'],
      ['admin','integracion'],['worker','publicar'],['worker','comprobante'],['worker','resumen']
    ],
    includes: [
      ['dashboard','alertas','<<include>>',640,155],['dashboard','actividad','<<include>>',760,155],['dashboard','operativo','<<include>>']
    ],
    cajaNotas: [
      { x:1010, y:500, w:60, h:120, lineas:['Fuente','activa:','tablas'], size:9.5 }
    ]
  }));
})();
