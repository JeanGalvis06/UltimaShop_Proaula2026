/* Diagramas de contexto, arquitectura y datos. Fuente: código real de api/, movil/, worker/. */
(function () {
  'use strict';
  const D = window.DR;
  const push = window.DIAGRAMAS.push.bind(window.DIAGRAMAS);

  /* ------------------------------------------------------------------ */
  /* 1. DFD nivel 0                                                      */
  /* ------------------------------------------------------------------ */
  push({
    id: 'dfd-contexto',
    categoria: 'Contexto y arquitectura',
    tipo: 'DFD nivel 0',
    titulo: 'Diagrama de contexto · Ultima Shop',
    subtitulo: 'Una sola API REST y una sola PostgreSQL compartidas por dos interfaces',
    descripcion: 'El sistema central es el gestor de inventario, ventas, servicios y suscripciones. Los rectángulos son entidades externas verificadas en el código. Cada flecha nombra un flujo concreto; el worker es un proceso externo que lee la outbox y devuelve proyecciones, sin descontar stock.',
    etiquetas: ['contexto', 'dfd', 'flujos', 'admin', 'emprendedor', 'emprendedor', 'worker', 'brevo'],
    fuentes: [
      'api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java',
      'api/src/main/java/com/ultimashop/ventas/service/VentaService.java',
      'api/src/main/java/com/ultimashop/seguridad/correo/BrevoCorreoClient.java',
      'worker/src/main/java/com/ultimashop/worker/'
    ],
    notas: [
      'No hay tienda en línea ni cliente con sesión: los datos de cliente son campos de venta/suscripción.',
      'ROLE_EMPRENDEDOR existe en el código actual (V15); el resumen documental previo quedó desactualizado.',
      'El correo depende de MAIL_ENABLED y de credenciales Brevo válidas; el flujo observado devolvió 401.'
    ],
    render: function () {
      let s = '';
      const fl = (puntos, etiqueta, x, y) => D.polilinea(puntos) + D.etiqueta(x, y, etiqueta);

      /* Entradas y salidas del administrador */
      s += fl([[265,130],[340,130],[340,305],[420,305]], 'Credenciales ADMIN', 302, 118);
      s += fl([[265,155],[365,155],[365,340],[420,340]], 'Altas y edición de catálogo', 315, 143);
      s += fl([[265,180],[390,180],[390,375],[420,375]], 'Compras, recepciones y usuarios', 342, 215);
      s += fl([[420,410],[375,410],[375,205],[265,205]], 'Dashboard y listados', 398, 398);

      /* Entradas y salidas del emprendedor */
      s += fl([[265,250],[280,250],[280,445],[420,445]], 'Credenciales EMPRENDEDOR', 330, 300);
      s += fl([[265,275],[305,275],[305,480],[420,480]], 'Catálogo, compras y suscripciones', 355, 268);
      s += fl([[420,515],[335,515],[335,295],[265,295]], 'Ventas e historial', 380, 530);

      /* Entradas y salidas del emprendedor */
      s += fl([[265,695],[280,695],[280,550],[420,550]], 'Credenciales EMPRENDEDOR', 350, 682);
      s += fl([[265,720],[305,720],[305,585],[420,585]], 'Venta de productos con cantidades', 360, 715);
      s += fl([[420,600],[330,600],[330,745],[265,745]], 'Consultas y venta confirmada', 378, 615);

      /* Usuario invitado / anónimo */
      s += fl([[600,165],[600,285]], 'Token de invitación y contraseña', 505, 225);
      s += fl([[680,285],[680,165]], 'Enlace de activación o recuperación', 805, 225);

      /* Brevo */
      s += fl([[870,330],[940,330],[940,150],[1015,150]], 'Correo con token de acceso', 985, 300);
      s += fl([[1015,175],[965,175],[965,365],[870,365]], 'Resultado del envío', 995, 275);

      /* Worker */
      s += fl([[870,520],[940,520],[940,705],[1015,705]], 'VentaRegistrada pendiente', 985, 500);
      s += fl([[1015,730],[990,730],[990,560],[870,560]], 'Comprobante y resumen diario', 1005, 620);

      /* Entidades externas */
      s += D.caja(55,115,210,76,'ADMINISTRADOR\nÚnico con gestión de usuarios',{rx:10,size:11});
      s += D.caja(55,235,210,76,'EMPRENDEDOR\nGestiona la operación',{rx:10,size:11});
      s += D.caja(55,680,210,76,'EMPRENDEDOR\nConsulta y registra ventas',{rx:10,size:11});
      s += D.caja(520,95,240,70,'USUARIO INVITADO / ANÓNIMO\nActivación y recuperación',{rx:10,size:11});
      s += D.caja(1015,115,210,76,'BREVO\nServicio de correo',{rx:10,size:11});
      s += D.caja(1015,680,210,76,'WORKER JAVA\nPublicador y proyecciones',{rx:10,size:11});

      /* Proceso central */
      s += D.elipse(640,450,230,165,['ULTIMA SHOP','Gestor de inventario, ventas,','servicios y suscripciones'],{relleno:'#fff',grosor:2.4,size:13,interlineado:17});
      s += D.nota(470,790,340,44,['El worker no descuenta stock: solo publica el evento','y proyecta comprobante y resumen en PostgreSQL.'],{size:10});

      return D.doc(1280,860,s,'DFD nivel 0 · Ultima Shop','Flechas independientes por entrada y salida · fondo blanco y trazo negro');
    }
  });

  /* ------------------------------------------------------------------ */
  /* 2. Arquitectura real                                                */
  /* ------------------------------------------------------------------ */
  push({
    id: 'arquitectura-real',
    categoria: 'Contexto y arquitectura',
    tipo: 'Arquitectura',
    titulo: 'Arquitectura implementada',
    subtitulo: 'Escritorio Thymeleaf y SPA Vue comparten la misma API y la misma base',
    descripcion: 'La SPA de Vite se desarrolla en el puerto 5174 y se sirve en producción desde /movil/ en el mismo origen de Spring Boot. La API es la única que descuenta existencias y escribe el evento outbox; el worker lo publica y proyecta resultados en PostgreSQL.',
    etiquetas: ['arquitectura','spring boot','thymeleaf','vue','postgresql','worker','rabbitmq','brevo'],
    fuentes: [
      'api/src/main/resources/application.properties',
      'movil/vite.config.ts',
      'docs/GUIA_INTEGRACION_MOVIL.md',
      'worker/src/main/java/com/ultimashop/worker/'
    ],
    notas: [
      'El build Vue se copia a api/src/main/resources/static/movil/; no hay frontend publicado por separado.',
      'El dashboard local usa ULTIMASHOP_DASHBOARD_FUENTE=tablas; el modo worker existe pero no es el activo.',
      'Infraestructura y worker se leyeron, no se modificaron.'
    ],
    render: function () {
      let s = '';
      /* Flujos de acceso */
      s += D.linea(250,150,330,150) + D.etiqueta(290,138,'Formularios públicos');
      s += D.linea(250,365,330,365) + D.etiqueta(290,353,'Sesión y JSON con CSRF');
      s += D.linea(560,155,620,250) + D.etiqueta(590,185,'GET / POST web');
      s += D.linea(560,365,620,330) + D.etiqueta(585,335,'JSON con cookies');
      s += D.linea(870,290,950,290) + D.etiqueta(910,278,'Transacción y consultas');
      s += D.linea(950,355,870,355) + D.etiqueta(910,373,'Filas validadas');
      /* Correo */
      s += D.polilinea([[870,245],[920,245],[920,100],[950,100]]) + D.etiqueta(945,230,'Correo con token');
      s += D.polilinea([[950,130],[900,130],[900,270],[870,270]]) + D.etiqueta(945,165,'Resultado del envío');
      /* Base -> worker -> base */
      s += D.linea(1075,400,1075,500) + D.etiqueta(1080,455,'Eventos PENDIENTE');
      s += D.polilinea([[1200,530],[1235,530],[1235,350],[1200,350]]) + D.etiqueta(1200,440,'Proyecciones y deduplicación');
      /* Worker <-> RabbitMQ */
      s += D.linea(870,545,950,545) + D.etiqueta(910,533,'VentaRegistrada');
      s += D.linea(950,585,870,585) + D.etiqueta(910,603,'Entrega a consumidores');

      /* Nodos */
      s += D.caja(50,110,200,80,'VISITANTE\nLogin, registro, invitación, recuperación',{rx:10,size:10.5});
      s += D.caja(50,320,200,90,'USUARIOS AUTENTICADOS\nADMIN · EMPRENDEDOR · EMPRENDEDOR',{rx:10,size:10.5});
      s += D.caja(330,110,230,90,'ESCRITORIO THYMELEAF\nPlantillas y JS/CSS locales',{rx:10,size:11});
      s += D.caja(330,320,230,90,'SPA VUE + TYPESCRIPT\nDesarrollo 5174 · producción /movil/',{rx:10,size:10.5});
      s += D.caja(620,210,250,190,['API SPRING BOOT','Una aplicación · puerto 8090','Seguridad, servicios REST,','transacciones y outbox'],{rx:12,size:11.5,trazo:D.color.navy,relleno:'#f7fbff'});
      s += D.caja(950,210,250,190,['POSTGRESQL','Una base compartida','Flyway · ddl-auto=validate','Tablas operativas y proyecciones'],{rx:12,size:11});
      s += D.caja(950,60,250,80,'BREVO · CORREO','Solo si MAIL_ENABLED=true',{rx:10,size:10.5});
      s += D.caja(620,500,250,120,['RABBITMQ','exchange ultima.events','venta.registrada','ultima.comprobantes','ultima.dashboard'],{rx:10,size:10.5});
      s += D.caja(950,500,250,135,['WORKER JAVA','Publica desde outbox','Deduplica por consumidor/evento','Proyecta comprobante y resumen'],{rx:10,size:10.5});

      s += D.nota(620,660,580,78,[
        'Regla real: la API descuenta stock una sola vez; el worker no vuelve a descontarlo.',
        'Sin segunda API ni segunda base. La SPA se sirve desde /movil/ por la propia API.'
      ],{size:11});

      return D.doc(1280,780,s,'Arquitectura implementada · Ultima Shop','Una API, una PostgreSQL, dos interfaces y un worker externo');
    }
  });

  /* ------------------------------------------------------------------ */
  /* 3. Modelo de datos                                                  */
  /* ------------------------------------------------------------------ */
  push({
    id: 'modelo-datos',
    categoria: 'Contexto y arquitectura',
    tipo: 'Modelo de datos',
    titulo: 'Tablas y relaciones verificadas',
    subtitulo: 'Esquema Flyway V1–V16 · las relaciones se derivan de claves foráneas reales',
    descripcion: 'Se muestran las tablas operativas y de proyección. Las líneas continuas son foreign keys; las discontinuas son vínculos lógicos por identifier sin restricción de base de datos. Flyway es dueño del esquema y Hibernate solo valida.',
    etiquetas: ['datos','entidades','tablas','relaciones','flyway','postgres','suscripciones'],
    fuentes: [
      'api/src/main/resources/db/migration/V1__baseline.sql',
      'api/src/main/resources/db/migration/V11__catalogo_variantes_lotes.sql',
      'api/src/main/resources/db/migration/V12__compras_recepcion.sql',
      'api/src/main/resources/db/migration/V15__emprendedores_administrador_unico.sql',
      'api/src/main/resources/db/migration/V16__suscripciones_servicios.sql'
    ],
    notas: [
      'V15 crea un índice único parcial: solo un ROLE_ADMIN activo en la tabla.',
      'productos.stock_actual se recalcula con trigger desde SUM(lotes.restante).',
      'outbox_eventos no tiene FK a ventas; el vínculo es payload.eventId/aggregate_id.'
    ],
    render: function () {
      const tabla = (x,y,w,h,titulo,...campos) => {
        let color = D.color.line;
        if (typeof campos[campos.length - 1] === 'string' && campos[campos.length - 1].startsWith('#')) {
          color = campos.pop();
        }
        const lineas = [titulo, ...campos];
        return D.caja(x,y,w,h,lineas,{rx:8,size:10,trazo:color,interlineado:14,texto:D.color.navy});
      };
      const rel = (x1,y1,x2,y2,label,lx,ly) => D.relacion(x1,y1,x2,y2) + (label ? D.etiqueta(lx,ly,label,{size:9}) : '');
      let s = '';

      /* Seguridad y servicios */
      s += tabla(50,110,240,126,'app_users','id PK · username UNIQUE','rol ADMIN/EMPRENDEDOR','activo · correo_verificado',D.color.emprendedor);
      s += tabla(50,290,240,112,'tokens_acceso_usuario','id PK · usuario_id FK','proposito INVITACION/RECUPERACION','token_hash UNIQUE',D.color.emprendedor);
      s += tabla(50,465,240,112,'servicios','id PK · nombre · precio','activo · periodicidad','DIARIA/SEMANAL/MENSUAL/ANUAL',D.color.comun);
      s += tabla(50,640,240,146,'suscripciones','id PK · clave_solicitud UNIQUE','servicio_id FK · cliente','importe · inicio · vencimiento','estado ACTIVA/CANCELADA',D.color.comun);

      /* Catálogo y tienda */
      s += tabla(350,110,240,126,'productos','id PK · codigo UNIQUE','costo · precio · stock_actual','stock_minimo · activo',D.color.admin);
      s += tabla(350,290,240,126,'variantes','id PK · producto_id FK CASCADE','sku UNIQUE lower(sku)','seguimiento cantidad/unidad',D.color.admin);
      s += tabla(350,470,240,126,'lotes','id PK · variante_id FK','cantidad · restante','costo_restante · origen FIFO',D.color.admin);
      s += tabla(350,650,240,126,'unidades_inventario','id PK · variante_id FK','lote_id FK · serial','estado DISPONIBLE/RETIRADA',D.color.admin);

      /* Movimientos y compras */
      s += tabla(650,110,240,140,'movimientos_inventario','id PK · producto_id FK','tipo ENTRADA/AJUSTE/SALIDA','venta_id FK · usuario_id FK','variante_id · lote_id · compra_id',D.color.sistema);
      s += tabla(650,305,240,96,'movimiento_lotes','movimiento_id FK · lote_id FK','cantidad <> 0 · costo','PK compuesta',D.color.sistema);
      s += tabla(650,455,240,126,'compras','id PK · clave_solicitud UNIQUE','BORRADOR/PEDIDO/RECIBIDO/','CANCELADO/PERDIDO/ELIMINADO',D.color.sistema);
      s += tabla(650,635,240,126,'compra_lineas','id PK · compra_id FK CASCADE','variante_id FK RESTRICT','cantidad · costo_unitario',D.color.sistema);

      /* Ventas y proyecciones */
      s += tabla(950,110,240,140,'ventas','id PK · usuario_id FK','clave_idempotencia UNIQUE','total = productos + servicios - descuento','estado CONFIRMADA/ANULADA · COP',D.color.ink);
      s += tabla(950,305,240,126,'venta_detalles','id PK · venta_id FK','tipo PRODUCTO/SERVICIO','variante_id · lote_id · subtotal',D.color.ink);
      s += tabla(950,485,240,126,'outbox_eventos','id PK · event_id UUID UNIQUE','payload jsonb · estado','exchange · routing_key',D.color.ink);
      s += tabla(950,665,240,140,'proyecciones','comprobantes: venta_id UNIQUE','eventos_procesados: PK consumidor,event_id','ventas_proyectadas: venta_id PK','resumen_ventas_diario: dia PK',D.color.ink);

      /* Relaciones */
      s += rel(290,180,350,180,'1:N',320,168);
      s += rel(170,222,170,290,'1:N',205,255);
      s += rel(170,465,290,680,'1:N',305,560);
      s += rel(290,700,350,700,'1:N',320,688);
      s += rel(590,180,650,180,'1:N',620,168);
      s += rel(470,222,470,290,'1:N',500,255);
      s += rel(470,416,470,470,'1:N',500,440);
      s += rel(590,500,650,340,'N:M',610,420);
      s += rel(770,518,770,635,'1:N',800,575);
      s += rel(890,180,950,180,'1:N',920,168);
      s += rel(1070,222,1070,305,'1:N',1100,260);
      s += rel(950,420,890,420,'FK',920,408);
      s += D.relacion(1190,250,1190,485,{dashed:true}) + D.etiqueta(1215,370,'eventId',{size:9});
      s += D.relacion(1190,625,1190,665,{dashed:true}) + D.etiqueta(1215,645,'event_id',{size:9});

      return D.doc(1300,860,s,'Modelo de datos · Ultima Shop','Líneas continuas = FK · líneas discontinuas = vínculo lógico sin FK');
    }
  });
})();
