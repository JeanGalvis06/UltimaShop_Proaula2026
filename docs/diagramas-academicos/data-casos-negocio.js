/* Casos de uso de negocios: procesos generales, sin detalles de implementación. */
(function () {
  'use strict';
  const D = window.DR;

  window.DIAGRAMAS.push({
    id: 'casos-negocio',
    categoria: 'Casos de uso de negocios',
    tipo: 'General',
    titulo: 'Casos de uso de negocios',
    subtitulo: 'Responsabilidades del emprendimiento · sin detalles de programación',
    descripcion: 'Los actores son los roles reales del sistema y el servicio externo de correo. Los casos expresan procesos del negocio: catálogo, compras, existencias, ventas, servicios con suscripciones, consulta de resultados y acceso de cuentas. ADMIN también realiza las operaciones de EMPRENDEDOR y EMPRENDEDOR.',
    etiquetas: ['negocio','casos de uso','actores','admin','emprendedor','emprendedor','suscripciones'],
    fuentes: [
      'AGENTS.md',
      'api/src/main/java/com/ultimashop/seguridad/config/SecurityConfig.java',
      'api/src/main/resources/db/migration/V15__emprendedores_administrador_unico.sql',
      'api/src/main/resources/db/migration/V16__suscripciones_servicios.sql'
    ],
    notas: [
      'No se modela al cliente como actor: no inicia sesión; es dato de venta o suscripción.',
      'Los servicios ya no se agregan a ventas por defecto: se registran como suscripciones.',
      'La inclusión de Brevo como actor externo refleja el cliente de correo implementado.'
    ],
    render: function () {
      let s = '';
      s += D.limite(330,95,800,620,'LÍMITE DEL NEGOCIO ULTIMA SHOP');

      /* Asociaciones */
      const admin = D.color.admin, emp = D.color.comun, op = D.color.emprendedor, ext = D.color.muted;
      s += D.relacion(190,205,470,200,{trazo:admin});
      s += D.relacion(190,215,710,200,{trazo:admin});
      s += D.relacion(190,225,950,200,{trazo:admin});
      s += D.relacion(190,385,710,345,{trazo:emp});
      s += D.relacion(190,395,950,345,{trazo:emp});
      s += D.relacion(190,405,470,345,{trazo:emp});
      s += D.relacion(190,415,710,490,{trazo:emp});
      s += D.relacion(190,425,950,490,{trazo:emp});
      s += D.relacion(190,575,470,345,{trazo:op});
      s += D.relacion(190,585,470,490,{trazo:op});
      s += D.relacion(190,595,710,630,{trazo:op});
      s += D.relacion(1215,590,760,500,{trazo:ext});
      s += D.relacion(1215,205,1000,500,{trazo:ext});

      /* Actores */
      s += D.actor(190,150,'ADMINISTRADOR',{rol:'admin'});
      s += D.actor(190,330,'EMPRENDEDOR',{rol:'comun'});
      s += D.actor(190,520,'EMPRENDEDOR',{rol:'emprendedor'});
      s += D.actor(1215,520,'USUARIO INVITADO',{rol:'externo'});
      s += D.actor(1215,135,'SERVICIO DE CORREO',{rol:'externo'});

      /* Casos de uso */
      s += D.casoUso(470,200,112,32,'Administrar usuarios','admin');
      s += D.casoUso(710,200,118,32,'Gestionar catálogo y variantes','comun');
      s += D.casoUso(950,200,116,32,'Registrar compras y recepciones','comun');
      s += D.casoUso(470,345,116,32,'Registrar ventas de productos','comun');
      s += D.casoUso(710,345,120,32,'Gestionar servicios y suscripciones','comun');
      s += D.casoUso(950,345,116,32,'Registrar entradas y ajustes','comun');
      s += D.casoUso(470,490,120,32,'Consultar dashboard e historial','comun');
      s += D.casoUso(710,490,122,32,'Activar cuenta y recuperar acceso','externo');
      s += D.casoUso(950,490,112,32,'Emitir notificación de acceso','externo');
      s += D.casoUso(470,630,116,32,'Consultar comprobante de venta','comun');
      s += D.casoUso(710,630,116,32,'Renovar o cancelar suscripción','comun');

      s += D.nota(335,680,790,30,[
        'ADMIN realiza además las operaciones de EMPRENDEDOR y EMPRENDEDOR; el servicio de correo solo notifica accesos.'
      ],{size:10.5,relleno:'#eef4fa'});

      return D.doc(1360,760,s,'Casos de uso de negocios · Ultima Shop','Procesos generales · actores reales · sin terminología de código');
    }
  });
})();
