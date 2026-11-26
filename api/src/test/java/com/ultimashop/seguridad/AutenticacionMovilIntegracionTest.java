package com.ultimashop.seguridad;

import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;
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
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Testcontainers
@SpringBootTest(properties = {
        "APP_ADMIN_USERNAME=admin",
        "APP_ADMIN_PASSWORD=PruebaMovil2026!",
        "APP_ADMIN_NAME=Admin Movil",
        "MAIL_ENABLED=false"
})
@AutoConfigureMockMvc
class AutenticacionMovilIntegracionTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void base(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UsuarioRepository usuarios;
    @Autowired PasswordEncoder encoder;

    private record Token(MockHttpSession session, String value, String header, String parameter) {}

    private Token token(MockHttpSession session) throws Exception {
        var request = get("/api/auth/csrf");
        if (session != null) request.session(session);
        MvcResult result = mvc.perform(request).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.token").isNotEmpty()).andReturn();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return new Token((MockHttpSession) result.getRequest().getSession(false),
                body.path("token").asText(), body.path("headerName").asText(),
                body.path("parameterName").asText());
    }

    private MockHttpSession login(Token token, String user, String password) throws Exception {
        MvcResult result = mvc.perform(post("/login").session(token.session())
                        .param("username", user).param("password", password)
                        .param(token.parameter(), token.value()))
                .andExpect(status().is3xxRedirection()).andExpect(redirectedUrl("/"))
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    @Test
    void csrfPublicoMaterializaSesionYMeSinLoginResponde401Json() throws Exception {
        Token token = token(null);
        assertNotNull(token.session());
        assertEquals("X-CSRF-TOKEN", token.header());
        assertEquals("_csrf", token.parameter());
        mvc.perform(get("/api/auth/me").session(token.session()))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void flujoRealLoginRotaCsrfProtegeEscrituraYLogoutInvalidaSesion() throws Exception {
        Token before = token(null);
        MockHttpSession session = login(before, "admin", "PruebaMovil2026!");
        mvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("admin"))
                .andExpect(jsonPath("$.nombre").value("Admin Demo"))
                .andExpect(jsonPath("$.rol").value("ADMIN"))
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(content().string(not(containsString("passwordHash"))))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        Token current = token(session);
        String body = "{\"codigo\":\"MOVIL-AUTH-TEST\",\"nombre\":\"Demo Movil\","
                + "\"costo\":1000,\"precio\":2000,\"stockMinimo\":1}";
        mvc.perform(post("/api/productos").session(session).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/productos").session(session).header(before.header(), before.value())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        // ADMIN ya no opera el catálogo, aunque presente un CSRF válido.
        mvc.perform(post("/api/productos").session(session).header(current.header(), current.value())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());

        String emprendedor = "emprendedor_csrf_" + UUID.randomUUID().toString().substring(0, 8);
        usuarios.saveAndFlush(Usuario.nuevo(emprendedor, encoder.encode("EmprendedorCsrf2026!"),
                "Emprendedor CSRF", Usuario.ROL_EMPRENDEDOR, true));
        Token previoOperativo = token(null);
        MockHttpSession sesionOperativa = login(previoOperativo, emprendedor, "EmprendedorCsrf2026!");
        Token vigente = token(sesionOperativa);
        mvc.perform(post("/api/productos").session(sesionOperativa)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/productos").session(sesionOperativa)
                        .header(previoOperativo.header(), previoOperativo.value())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/productos").session(sesionOperativa)
                        .header(vigente.header(), vigente.value())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.stockActual").value(0));
        mvc.perform(post("/logout").session(session)).andExpect(status().isForbidden());
        mvc.perform(post("/logout").session(session).header(current.header(), current.value()))
                .andExpect(status().is3xxRedirection()).andExpect(redirectedUrl("/login?logout"));
        assertTrue(session.isInvalid());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void credencialesIncorrectasNoCreanAutenticacion() throws Exception {
        Token csrf = token(null);
        mvc.perform(post("/login").session(csrf.session()).param(csrf.parameter(), csrf.value())
                        .param("username", "admin").param("password", "Incorrecta2026!"))
                .andExpect(status().is3xxRedirection()).andExpect(redirectedUrl("/login?error"));
        mvc.perform(get("/api/auth/me").session(csrf.session())).andExpect(status().isUnauthorized());
    }

    @Test
    void emprendedorConsultaYCreaProductosPeroNoAdministraUsuarios() throws Exception {
        usuarios.saveAndFlush(Usuario.nuevo("emprendedor_movil_test", encoder.encode("EmprendedorMovil2026!"),
                "Emprendedor Movil", Usuario.ROL_EMPRENDEDOR, true));
        MockHttpSession session = login(token(null), "emprendedor_movil_test", "EmprendedorMovil2026!");
        Token csrf = token(session);
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rol").value("EMPRENDEDOR"));
        mvc.perform(get("/api/productos").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/productos").session(session).header(csrf.header(), csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"codigo\":\"EM-MOVIL-01\",\"nombre\":\"Producto móvil\",\"costo\":1,\"precio\":2,\"stockMinimo\":0}"))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/usuarios").session(session)).andExpect(status().isForbidden());
    }
}
