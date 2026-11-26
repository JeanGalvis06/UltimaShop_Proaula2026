package com.ultimashop.movimientos;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.ultimashop.inventario.dto.ProductoCreateRequest;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;

import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Los movimientos son privados para quien los registró, en web, REST y dashboard. */
@Testcontainers
@SpringBootTest(properties = "MAIL_ENABLED=false")
@AutoConfigureMockMvc
class MovimientosPorUsuarioIntegracionTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void conexionBaseDePruebas(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired private MockMvc mvc;
    @Autowired private UsuarioRepository usuarios;
    @Autowired private PasswordEncoder codificador;
    @Autowired private InventarioService inventario;

    private Long productoId;

    @BeforeEach
    void crearProductoSinMovimientos() {
        productoId = inventario.crear(new ProductoCreateRequest(
                "MOV-USU-" + UUID.randomUUID().toString().substring(0, 8),
                "Producto de prueba por usuario", null,
                new BigDecimal("1.00"), new BigDecimal("2.00"), 0)).id();
    }

    private MockHttpSession sesion(String prefijo) throws Exception {
        String username = prefijo + "_" + UUID.randomUUID().toString().substring(0, 8);
        usuarios.saveAndFlush(Usuario.nuevo(username, codificador.encode("ClaveMov2026!"),
                "Usuario " + prefijo, Usuario.ROL_EMPRENDEDOR, true));
        return (MockHttpSession) mvc.perform(post("/login").with(csrf())
                        .param("username", username).param("password", "ClaveMov2026!"))
                .andExpect(status().is3xxRedirection())
                .andReturn().getRequest().getSession(false);
    }

    private void registrarEntrada(MockHttpSession sesion, String motivo) throws Exception {
        mvc.perform(post("/api/productos/{id}/entradas", productoId).session(sesion).with(csrf())
                        .contentType("application/json")
                        .content("{\"cantidad\":1,\"motivo\":\"" + motivo + "\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void cadaUsuarioSoloConsultaSusPropiosMovimientos() throws Exception {
        MockHttpSession ana = sesion("ana");
        MockHttpSession bruno = sesion("bruno");
        registrarEntrada(ana, "Entrada privada de Ana");
        registrarEntrada(bruno, "Entrada privada de Bruno");

        mvc.perform(get("/api/movimientos").session(ana))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].motivo").value("Entrada privada de Ana"));
        mvc.perform(get("/api/movimientos").session(bruno))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].motivo").value("Entrada privada de Bruno"));

        mvc.perform(get("/api/productos/{id}/movimientos", productoId).session(ana))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].motivo").value("Entrada privada de Ana"));
        mvc.perform(get("/api/productos/{id}/movimientos", productoId).session(bruno))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].motivo").value("Entrada privada de Bruno"));

        String html = mvc.perform(get("/movimientos").session(ana))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Entrada privada de Ana")))
                .andExpect(content().string(not(containsString("Entrada privada de Bruno"))))
                .andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertFalse(html.contains("Entrada privada de Bruno"));

        mvc.perform(get("/api/dashboard").session(ana))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ultimosMovimientos.length()").value(1))
                .andExpect(jsonPath("$.ultimosMovimientos[0].motivo").value("Entrada privada de Ana"));
    }
}
