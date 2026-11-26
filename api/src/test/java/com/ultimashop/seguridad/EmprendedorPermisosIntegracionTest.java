package com.ultimashop.seguridad;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ultimashop.inventario.dto.EntradaRequest;
import com.ultimashop.inventario.dto.ProductoCreateRequest;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;
import com.ultimashop.servicios.dto.ServicioRequest;
import com.ultimashop.servicios.service.ServicioService;
import com.ultimashop.tienda.dto.CompraLineaRequest;
import com.ultimashop.tienda.dto.CompraRequest;
import com.ultimashop.tienda.dto.VarianteRequest;
import com.ultimashop.tienda.service.TiendaService;

import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Verificación del EMPRENDEDOR con inicio de sesión real contra PostgreSQL de prueba. */
@Testcontainers
@SpringBootTest(properties = "ultimashop.ventas.servicios-legacy-permitidos=true")
@AutoConfigureMockMvc
class EmprendedorPermisosIntegracionTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void conexionBaseDePruebas(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private UsuarioRepository usuarios;
    @Autowired private PasswordEncoder codificador;
    @Autowired private InventarioService inventario;
    @Autowired private ServicioService servicios;
    @Autowired private TiendaService tienda;
    @Autowired private ObjectMapper mapper;

    private MockHttpSession sesion;

    @BeforeEach
    void iniciarSesionEmprendedor() throws Exception {
        String username = "emprendedor_demo_" + UUID.randomUUID().toString().substring(0, 8);
        usuarios.saveAndFlush(Usuario.nuevo(username, codificador.encode("ClaveEmprendedor123"),
                "Emprendedor demostración", Usuario.ROL_EMPRENDEDOR, true));
        var acceso = mockMvc.perform(post("/login").with(csrf())
                        .param("username", username).param("password", "ClaveEmprendedor123"))
                .andExpect(status().is3xxRedirection())
                .andReturn();
        sesion = (MockHttpSession) acceso.getRequest().getSession(false);
        assertNotNull(sesion, "El inicio de sesión del EMPRENDEDOR debió crear sesión");
    }

    @Test
    void emprendedorConsultaCatalogoVariantesComprasYRegistraVentaFicticia() throws Exception {
        Long producto = inventario.crear(new ProductoCreateRequest(
                "EM-DEMO-01", "Producto emprendedor demo", null,
                new BigDecimal("1.00"), new BigDecimal("10.00"), 1)).id();
        inventario.registrarEntrada(producto, new EntradaRequest(5, "Entrada ficticia de prueba"));
        Long servicio = servicios.crear(new ServicioRequest(
                "Servicio emprendedor demo", "Prueba de permisos", new BigDecimal("20.00"), true)).id();

        mockMvc.perform(get("/api/productos").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/api/variantes").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/api/compras").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/api/servicios").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/api/movimientos").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/api/dashboard").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/api/resumen").session(sesion)).andExpect(status().isOk());
        mockMvc.perform(get("/ventas/nueva").session(sesion)).andExpect(status().isOk());

        Map<String, Object> cuerpo = new HashMap<>();
        cuerpo.put("claveIdempotencia", UUID.randomUUID().toString());
        cuerpo.put("items", List.of(
                Map.of("tipo", "PRODUCTO", "referenciaId", producto, "cantidad", 2),
                Map.of("tipo", "SERVICIO", "referenciaId", servicio, "cantidad", 1)));
        mockMvc.perform(post("/api/ventas").session(sesion).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(cuerpo)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.total").value(40.00))
                .andExpect(jsonPath("$.totalProductos").value(20.00))
                .andExpect(jsonPath("$.totalServicios").value(20.00));
    }

    @Test
    void emprendedorAdministraCatalogoComprasYExistenciasPeroNoUsuarios() throws Exception {
        Map<String, Object> producto = new HashMap<>();
        producto.put("codigo", "EM-API-" + UUID.randomUUID().toString().substring(0, 8));
        producto.put("nombre", "Producto creado por API");
        producto.put("costo", 1);
        producto.put("precio", 2);
        producto.put("stockMinimo", 0);
        mockMvc.perform(post("/api/productos").session(sesion).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(producto)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/usuarios").session(sesion)).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/usuarios/invitar").session(sesion).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/usuarios").session(sesion)).andExpect(status().isForbidden());
        mockMvc.perform(get("/perfil").session(sesion)).andExpect(status().isOk());
    }

    @Test
    void emprendedorVeBotonesDeGestionYPerfilPeroNoUsuarios() throws Exception {
        Long producto = inventario.crear(new ProductoCreateRequest(
                "EM-UI-01", "Producto interfaz emprendedor", null,
                new BigDecimal("1.00"), new BigDecimal("10.00"), 1)).id();
        Long variante = tienda.agregarVariante(producto, new VarianteRequest(
                "EM-UI-01-IND", null, null, "Individual", new BigDecimal("10.00"), 1, "cantidad")).id();
        var compra = tienda.crearCompra(new CompraRequest(
                UUID.randomUUID().toString(), "Proveedor interfaz", "REF-EM-UI",
                LocalDate.now(), "BORRADOR", BigDecimal.ZERO,
                List.of(new CompraLineaRequest(variante, 2, new BigDecimal("5.00"), null))));

        mockMvc.perform(get("/inventario").session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-modal-url=\"/inventario/productos/nuevo\"")))
                .andExpect(content().string(containsString("data-dialog-open=\"dialogo-entrada-")));
        mockMvc.perform(get("/variantes").session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-modal-url=\"/variantes/nueva\"")));
        mockMvc.perform(get("/servicios").session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-modal-url=\"/servicios/nuevo\"")));
        mockMvc.perform(get("/compras").session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-modal-url=\"/compras/nueva\"")));
        mockMvc.perform(get("/compras/" + compra.id()).session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Recibir mercancía")))
                .andExpect(content().string(containsString("dialogo-recepcion")));
        mockMvc.perform(get("/dashboard").session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-modal-url=\"/ventas/nueva\"")));
        mockMvc.perform(get("/dashboard").session(sesion))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("th:href=\"@{/usuarios}\""))));
    }
}
