package com.ultimashop.servicios.service;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.ultimashop.servicios.domain.Servicio;
import com.fasterxml.jackson.databind.ObjectMapper;

@Service
public class SuscripcionService {
    private final JdbcTemplate jdbc;
    private final ServicioService planes;
    private final ObjectMapper json;
    public SuscripcionService(JdbcTemplate jdbc,ServicioService planes,ObjectMapper json){this.jdbc=jdbc;this.planes=planes;this.json=json;}
    private LocalDate hoy(){return LocalDate.now(ZoneId.of("America/Bogota"));}
    public record Nueva(String claveSolicitud,Long servicioId,String cliente,String contacto,LocalDate inicio){}
    public record Renovar(String claveSolicitud,LocalDate vencimientoEsperado){}
    public record Renovacion(Long id,LocalDate inicio,LocalDate vencimiento,BigDecimal importe,Instant registradaEn){}
    public record Suscripcion(Long id,Long servicioId,String servicio,String cliente,String contacto,BigDecimal importe,
            String periodicidad,LocalDate inicio,LocalDate vencimiento,String estado,List<Renovacion> historial){}

    @Transactional(readOnly=true) public List<Suscripcion> listar(){
        return jdbc.queryForList("SELECT id FROM suscripciones ORDER BY id DESC",Long.class).stream().map(this::detalle).toList();
    }
    @Transactional(readOnly=true) public Suscripcion detalle(Long id){
        var filas=jdbc.query("""
            SELECT r.*,s.nombre FROM suscripciones r JOIN servicios s ON s.id=r.servicio_id WHERE r.id=?
            """,(rs,n)->new Suscripcion(rs.getLong("id"),rs.getLong("servicio_id"),rs.getString("nombre"),rs.getString("cliente"),
                rs.getString("contacto"),rs.getBigDecimal("importe"),rs.getString("periodicidad"),rs.getObject("inicio",LocalDate.class),
                rs.getObject("vencimiento",LocalDate.class),rs.getString("estado"),List.of()),id);
        if(filas.isEmpty())throw new ServicioException(HttpStatus.NOT_FOUND,"No existe la suscripción indicada.");
        var r=filas.getFirst();
        var historial=jdbc.query("SELECT id,inicio,vencimiento,importe,created_at FROM renovaciones_suscripcion WHERE suscripcion_id=? ORDER BY id DESC",
                (rs,n)->new Renovacion(rs.getLong("id"),rs.getObject("inicio",LocalDate.class),rs.getObject("vencimiento",LocalDate.class),rs.getBigDecimal("importe"),rs.getTimestamp("created_at").toInstant()),id);
        String estado=r.estado().equals("CANCELADA")?"CANCELADA":!r.vencimiento().isAfter(hoy())?"VENCIDA":r.inicio().isAfter(hoy())?"PROGRAMADA":"ACTIVA";
        return new Suscripcion(r.id(),r.servicioId(),r.servicio(),r.cliente(),r.contacto(),r.importe(),r.periodicidad(),r.inicio(),r.vencimiento(),estado,historial);
    }
    @Transactional public Suscripcion crear(Nueva solicitud,Long usuario){
        if(solicitud==null)throw ServicioException.invalido("Completa el formulario.");
        UUID clave=clave(solicitud.claveSolicitud());bloquearClave(clave);
        String cliente=texto(solicitud.cliente(),"cliente",120,true),contacto=texto(solicitud.contacto(),"contacto",254,false);
        if(solicitud.servicioId()==null)throw ServicioException.invalido("servicioId","Selecciona un servicio.");
        LocalDate inicio=solicitud.inicio();
        if(inicio==null||inicio.getYear()<2000||inicio.getYear()>2200)throw ServicioException.invalido("inicio","Indica una fecha entre 2000 y 2200.");
        String hash=hash(List.of(solicitud.servicioId(),cliente,contacto==null?"":contacto,inicio.toString()));
        var existentes=jdbc.queryForList("SELECT id FROM suscripciones WHERE clave_solicitud=?",Long.class,clave);
        if(!existentes.isEmpty()){
            String anterior=jdbc.queryForObject("SELECT solicitud_hash FROM suscripciones WHERE id=?",String.class,existentes.getFirst());
            if(!hash.equals(anterior))throw new ServicioException(HttpStatus.CONFLICT,"Esta solicitud ya fue usada con otros datos.");
            return detalle(existentes.getFirst());
        }
        Servicio servicio=planes.buscarEntidad(solicitud.servicioId());
        if(!servicio.isActivo())throw ServicioException.invalido("servicioId","El servicio está inactivo.");
        var periodo=Periodicidad.desde(servicio.getPeriodicidad());LocalDate fin=periodo.siguiente(inicio);
        Long id=jdbc.queryForObject("""
            INSERT INTO suscripciones(clave_solicitud,solicitud_hash,servicio_id,cliente,contacto,importe,periodicidad,inicio,vencimiento,usuario_id)
            VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id
            """,Long.class,clave,hash,servicio.getId(),cliente,contacto,servicio.getPrecio(),periodo.name(),inicio,fin,usuario);
        jdbc.update("INSERT INTO renovaciones_suscripcion(suscripcion_id,clave_solicitud,inicio,vencimiento,importe,usuario_id) VALUES(?,?,?,?,?,?)",
                id,clave,inicio,fin,servicio.getPrecio(),usuario);
        return detalle(id);
    }
    @Transactional public Suscripcion renovar(Long id,Renovar solicitud,Long usuario){
        if(solicitud==null)throw ServicioException.invalido("Confirma la renovación.");
        UUID clave=clave(solicitud.claveSolicitud());bloquearClave(clave);
        var bloqueadas=jdbc.queryForList("SELECT id FROM suscripciones WHERE id=? FOR UPDATE",Long.class,id);
        if(bloqueadas.isEmpty())throw new ServicioException(HttpStatus.NOT_FOUND,"No existe la suscripción indicada.");
        var repetida=jdbc.queryForList("SELECT suscripcion_id FROM renovaciones_suscripcion WHERE clave_solicitud=?",Long.class,clave);
        if(!repetida.isEmpty()){
            if(!repetida.getFirst().equals(id))throw new ServicioException(HttpStatus.CONFLICT,"La solicitud pertenece a otra suscripción.");
            return detalle(id);
        }
        var r=detalle(id);
        if(r.estado().equals("CANCELADA"))throw ServicioException.invalido("La suscripción está cancelada y no se puede renovar.");
        if(!r.vencimiento().equals(solicitud.vencimientoEsperado()))throw new ServicioException(HttpStatus.CONFLICT,"El vencimiento cambió. Actualiza y revisa el historial antes de renovar otra vez.");
        LocalDate inicio=r.vencimiento().isAfter(hoy())?r.vencimiento():hoy();
        LocalDate fin=Periodicidad.desde(r.periodicidad()).siguiente(inicio);
        jdbc.update("INSERT INTO renovaciones_suscripcion(suscripcion_id,clave_solicitud,inicio,vencimiento,importe,usuario_id) VALUES(?,?,?,?,?,?)",id,clave,inicio,fin,r.importe(),usuario);
        jdbc.update("UPDATE suscripciones SET vencimiento=? WHERE id=?",fin,id);
        return detalle(id);
    }
    @Transactional public Suscripcion cancelar(Long id){
        if(jdbc.update("UPDATE suscripciones SET estado='CANCELADA' WHERE id=?",id)==0)throw new ServicioException(HttpStatus.NOT_FOUND,"No existe la suscripción indicada.");
        return detalle(id);
    }
    private UUID clave(String valor){try{return UUID.fromString(valor);}catch(Exception e){throw ServicioException.invalido("La solicitud no es válida. Vuelve a abrir el formulario.");}}
    private void bloquearClave(UUID clave){jdbc.execute((java.sql.Connection con)->{var ps=con.prepareStatement("SELECT pg_advisory_xact_lock(hashtext(?))");ps.setString(1,"renta:"+clave);return ps;},ps->{ps.execute();return null;});}
    private String texto(String v,String campo,int max,boolean obligatorio){
        String s=v==null?"":v.trim();
        if(obligatorio&&s.isBlank())throw ServicioException.invalido(campo,"Indica el "+campo+".");
        if(s.length()>max||s.indexOf('\0')>=0)throw ServicioException.invalido(campo,"Revisa el "+campo+" (máximo "+max+" caracteres).");
        return s.isEmpty()?null:s;
    }
    private String hash(Object valor){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(valor)));}catch(Exception e){throw new IllegalStateException("No fue posible preparar la solicitud.");}}
}
