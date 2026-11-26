package com.ultimashop.servicios;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;
import com.ultimashop.seguridad.service.UsuarioGestionService;
import com.ultimashop.seguridad.correo.*;
import com.ultimashop.servicios.service.*;
import com.ultimashop.servicios.dto.ServicioRequest;

@Testcontainers
@SpringBootTest(properties={"APP_ADMIN_USERNAME=", "APP_ADMIN_PASSWORD=", "MAIL_ENABLED=false", "APP_BASE_URL=http://localhost:8090"})
@AutoConfigureMockMvc
class PresentacionIntegracionTest {
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>("postgres:16-alpine");
    @DynamicPropertySource static void base(DynamicPropertyRegistry r){r.add("spring.datasource.url",POSTGRES::getJdbcUrl);r.add("spring.datasource.username",POSTGRES::getUsername);r.add("spring.datasource.password",POSTGRES::getPassword);}
    @Autowired SuscripcionService rentas;
    @Autowired ServicioService planes;
    @Autowired UsuarioGestionService gestion;
    @Autowired UsuarioRepository usuarios;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;
    @MockitoBean BrevoCorreoClient correo;
    Usuario emprendedor;
    @BeforeEach void usuario(){emprendedor=usuarios.saveAndFlush(Usuario.nuevo("emp_"+UUID.randomUUID(),encoder.encode("PruebaSoloTests2026!"),"Emprendedor Prueba",Usuario.ROL_EMPRENDEDOR,true));reset(correo);}
    private String clave(){return UUID.randomUUID().toString();}
    private Long plan(String periodo){return planes.crear(new ServicioRequest("Plan "+clave(),"Prueba",new BigDecimal("25000.00"),true,periodo)).id();}
    private SuscripcionService.Suscripcion crear(String periodo){return rentas.crear(new SuscripcionService.Nueva(clave(),plan(periodo),"Cliente prueba","",LocalDate.now().plusDays(1)),emprendedor.getId());}

    @Test void suscripcionInexistenteNoProduceErrorDeServidor() throws Exception {
        mvc.perform(get("/api/suscripciones/9223372036854775807").with(user(emprendedor))).andExpect(status().isNotFound());
        mvc.perform(get("/servicios/suscripciones/9223372036854775807").with(user(emprendedor))).andExpect(redirectedUrl("/servicios")).andExpect(flash().attributeExists("error"));
    }
    @Test void planesRechazanPeriodosDesconocidosYApiExigeSesion() throws Exception {
        mvc.perform(get("/api/suscripciones")).andExpect(status().isUnauthorized());
        assertThrows(ServicioException.class,()->planes.crear(new ServicioRequest("Plan inválido","",BigDecimal.TEN,true,"DESCONOCIDO")));
    }
    @Test void periodosRespetanCalendarioYAnioBisiesto(){
        assertEquals(LocalDate.of(2026,2,28),Periodicidad.MENSUAL.siguiente(LocalDate.of(2026,1,31)));
        assertEquals(LocalDate.of(2025,2,28),Periodicidad.ANUAL.siguiente(LocalDate.of(2024,2,29)));
        assertEquals(LocalDate.of(2026,12,1),Periodicidad.DIARIA.siguiente(LocalDate.of(2026,11,30)));
        assertEquals(LocalDate.of(2026,12,7),Periodicidad.SEMANAL.siguiente(LocalDate.of(2026,11,30)));
    }
    @Test void creaLosCuatroPeriodosSinCobrosNiMovimientos(){
        long ventas=jdbc.queryForObject("select count(*) from ventas",Long.class);
        for(var p:Periodicidad.values()){
            var r=crear(p.name());assertEquals(p.siguiente(r.inicio()),r.vencimiento());assertEquals(1,r.historial().size());assertEquals(0,new BigDecimal("25000").compareTo(r.importe()));
        }
        assertEquals(ventas,jdbc.queryForObject("select count(*) from ventas",Long.class));
    }
    @Test void altaEsIdempotenteYRechazaReutilizarClaveConOtrosDatos(){
        var n=new SuscripcionService.Nueva(clave(),plan("MENSUAL"),"Cliente","",LocalDate.now());
        var a=rentas.crear(n,emprendedor.getId());var b=rentas.crear(n,emprendedor.getId());assertEquals(a.id(),b.id());assertEquals(1,b.historial().size());
        assertThrows(ServicioException.class,()->rentas.crear(new SuscripcionService.Nueva(n.claveSolicitud(),n.servicioId(),"Otro","",n.inicio()),emprendedor.getId()));
    }
    @Test void renovarConMismaClaveNoDuplicaYConservaTarifa(){
        var r=crear("MENSUAL");planes.editar(r.servicioId(),new ServicioRequest("Tarifa modificada","",new BigDecimal("90000"),true,"ANUAL"));
        var n=new SuscripcionService.Renovar(clave(),r.vencimiento());var a=rentas.renovar(r.id(),n,emprendedor.getId());var b=rentas.renovar(r.id(),n,emprendedor.getId());
        assertEquals(a.vencimiento(),b.vencimiento());assertEquals(2,b.historial().size());assertEquals("MENSUAL",b.periodicidad());assertEquals(0,new BigDecimal("25000").compareTo(b.importe()));
    }
    @Test void dosRenovacionesConcurrentesSoloExtiendenUnPeriodo() throws Exception {
        var r=crear("SEMANAL");var inicio=new CountDownLatch(1);var ejecutor=Executors.newFixedThreadPool(2);
        Callable<Boolean> tarea=()->{inicio.await();try{rentas.renovar(r.id(),new SuscripcionService.Renovar(clave(),r.vencimiento()),emprendedor.getId());return true;}catch(ServicioException e){assertEquals(409,e.getStatus().value());return false;}};
        try{var a=ejecutor.submit(tarea);var b=ejecutor.submit(tarea);inicio.countDown();assertNotEquals(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));assertEquals(2,rentas.detalle(r.id()).historial().size());}finally{ejecutor.shutdownNow();}
    }
    @Test void cancelarConservaHistorialEImpideRenovar(){
        var r=crear("DIARIA");var cancelada=rentas.cancelar(r.id());assertEquals("CANCELADA",cancelada.estado());assertEquals(1,cancelada.historial().size());
        assertThrows(ServicioException.class,()->rentas.renovar(r.id(),new SuscripcionService.Renovar(clave(),r.vencimiento()),emprendedor.getId()));
    }
    @Test void emprendedorAccedeAOperacionYPerfilPeroNoGestionDeUsuarios() throws Exception {
        for(String ruta:List.of("/inventario/productos/nuevo","/ventas/nueva","/compras/nueva","/servicios","/api/suscripciones","/perfil","/api/perfil"))mvc.perform(get(ruta).with(user(emprendedor))).andExpect(status().isOk());
        for(String ruta:List.of("/usuarios","/api/usuarios"))mvc.perform(get(ruta).with(user(emprendedor))).andExpect(status().isForbidden());
    }
    @Test void modalEmbebidoNoContieneBarraLateralNiCabecera() throws Exception {
        var html=mvc.perform(get("/ventas/nueva").param("ventana","1").with(user(emprendedor))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(html.contains("<aside"));assertFalse(html.contains("class=\"topbar\""));assertTrue(html.contains("data-venta-form"));assertFalse(html.contains("<option value=\"SERVICIO\""));
    }
    @Test void registroPublicoEsSiempreEmprendedorYPendienteSiCorreoFalla() throws Exception {
        String nombre="registro_"+UUID.randomUUID().toString().substring(0,8);when(correo.enviar(any())).thenReturn(false);
        mvc.perform(post("/registro").with(csrf()).param("nombre","Registro Prueba").param("username",nombre).param("correo",nombre+"@example.test").param("rol","ADMIN")).andExpect(status().isOk()).andExpect(model().attribute("registrado",true));
        var u=usuarios.findByUsername(nombre).orElseThrow();assertEquals(Usuario.ROL_EMPRENDEDOR,u.getRol());assertFalse(u.isEnabled());
        mvc.perform(post("/login").with(csrf()).param("username",nombre).param("password","PruebaSoloTests2026!")).andExpect(redirectedUrl("/login?error"));
    }
    @Test void confirmacionConsumeTokenUnaSolaVezYPermiteLogin() throws Exception {
        String nombre="confirmar_"+UUID.randomUUID().toString().substring(0,8);when(correo.enviar(any())).thenReturn(true);
        gestion.registrar("Prueba Confirmada",nombre,nombre+"@example.test","127.0.0.1");var mensaje=ArgumentCaptor.forClass(MensajeCorreo.class);verify(correo).enviar(mensaje.capture());
        String texto=mensaje.getValue().texto();int inicio=texto.indexOf("?token=")+7;String token=texto.substring(inicio).split("[ .]",2)[0];
        assertTrue(gestion.aceptarInvitacion(token,"Prueba Confirmada","PruebaSoloTests2026!"));assertFalse(gestion.aceptarInvitacion(token,"Prueba Confirmada","PruebaSoloTests2026!"));
        mvc.perform(post("/login").with(csrf()).param("username",nombre).param("password","PruebaSoloTests2026!")).andExpect(redirectedUrl("/"));
    }
    @Test void serviciosNuevosSeRegistranComoRentaNoVenta() throws Exception {
        var id=plan("MENSUAL");mvc.perform(post("/api/ventas").with(user(emprendedor)).with(csrf()).contentType("application/json").content("{\"claveIdempotencia\":\""+clave()+"\",\"items\":[{\"tipo\":\"SERVICIO\",\"referenciaId\":"+id+",\"cantidad\":1}]}" )).andExpect(status().isBadRequest());
    }
}
