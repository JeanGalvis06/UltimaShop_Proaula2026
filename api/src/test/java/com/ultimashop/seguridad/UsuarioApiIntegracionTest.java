package com.ultimashop.seguridad;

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

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Contrato REST usado por la SPA móvil: ADMIN, correo desactivado y mensajes sin afirmar entrega. */
@Testcontainers
@SpringBootTest(properties = {
        "APP_ADMIN_USERNAME=admin",
        "APP_ADMIN_PASSWORD=PruebaApi2026!",
        "APP_ADMIN_NAME=Admin API",
        "APP_BASE_URL=http://localhost:8090",
        "MAIL_ENABLED=false"
})
@AutoConfigureMockMvc
class UsuarioApiIntegracionTest {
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
        MvcResult result = mvc.perform(request).andExpect(status().isOk()).andReturn();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return new Token((MockHttpSession) result.getRequest().getSession(false),
                body.path("token").asText(), body.path("headerName").asText(),
                body.path("parameterName").asText());
    }

    private MockHttpSession login(String usuario, String clave) throws Exception {
        Token csrf = token(null);
        MvcResult result = mvc.perform(post("/login").session(csrf.session())
                        .param("username", usuario).param("password", clave)
                        .param(csrf.parameter(), csrf.value()))
                .andExpect(status().is3xxRedirection()).andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private static String invitacion(String correo, String rol) {
        return "{\"nombre\":\"Invitado API\",\"correo\":\"" + correo + "\",\"rol\":\"" + rol + "\"}";
    }

    @Test
    void sinSesionYOuadorNoPuedenUsarElContrato() throws Exception {
        mvc.perform(get("/api/usuarios")).andExpect(status().isUnauthorized());
        usuarios.saveAndFlush(Usuario.nuevo("emprendedor_api_test", encoder.encode("EmprendedorApi2026!"),
                "Emprendedor API", Usuario.ROL_EMPRENDEDOR, true));
        MockHttpSession sesion = login("emprendedor_api_test", "EmprendedorApi2026!");
        mvc.perform(get("/api/usuarios").session(sesion)).andExpect(status().isForbidden());
    }

    @Test
    void administradorListaInvitaYReenviaSinAfirmarEntrega() throws Exception {
        MockHttpSession sesion = login("admin", "PruebaApi2026!");
        Token csrf = token(sesion);

        MvcResult listado = mvc.perform(get("/api/usuarios").session(sesion))
                .andExpect(status().isOk()).andReturn();
        JsonNode usuariosJson = json.readTree(listado.getResponse().getContentAsString());
        assertTrue(usuariosJson.toString().contains("admin"));

        MvcResult invitacion = mvc.perform(post("/api/usuarios/invitar").session(sesion)
                        .header(csrf.header(), csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invitacion("invitado.api@example.test", "EMPRENDEDOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enviado").value(false))
                .andExpect(jsonPath("$.mensaje").value(
                        "Invitación creada para invitado.api@example.test. El correo no pudo enviarse con la configuración actual."))
                .andReturn();
        long id = json.readTree(invitacion.getResponse().getContentAsString()).path("id").asLong();

        mvc.perform(get("/api/usuarios").session(sesion))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==" + id + ")].correo").value("invitado.api@example.test"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].rol").value("EMPRENDEDOR"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].activo").value(false))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].correoVerificado").value(false));

        csrf = token(sesion);
        mvc.perform(post("/api/usuarios/" + id + "/reenviar").session(sesion)
                        .header(csrf.header(), csrf.value()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enviado").value(false))
                .andExpect(jsonPath("$.mensaje").value("El correo no pudo enviarse con la configuración actual."));
    }

    @Test
    void invitacionPendienteNoSeActivaPorElEndpointDeEstado() throws Exception {
        MockHttpSession sesion = login("admin", "PruebaApi2026!");
        Token csrf = token(sesion);
        MvcResult invitacion = mvc.perform(post("/api/usuarios/invitar").session(sesion)
                        .header(csrf.header(), csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invitacion("pendiente.api@example.test", "EMPRENDEDOR")))
                .andExpect(status().isOk()).andReturn();
        long id = json.readTree(invitacion.getResponse().getContentAsString()).path("id").asLong();

        csrf = token(sesion);
        mvc.perform(post("/api/usuarios/" + id + "/estado").session(sesion)
                        .header(csrf.header(), csrf.value())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"activo\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensaje").value("La cuenta debe completar su invitación antes de activarse."));

        csrf = token(sesion);
        mvc.perform(post("/api/usuarios/" + id + "/estado").session(sesion)
                        .header(csrf.header(), csrf.value())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"activo\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mensaje").value("Usuario desactivado."));

        assertFalse(usuarios.findById(id).orElseThrow().isActivo());
    }
}
