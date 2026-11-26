package com.ultimashop.seguridad;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;

import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Contratos de perfil contra PostgreSQL real: celular, correo fijo y desactivación voluntaria. */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class PerfilIntegracionTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void conexion(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired private MockMvc mvc;
    @Autowired private UsuarioRepository usuarios;
    @Autowired private PasswordEncoder codificador;

    private Usuario emprendedor;
    private Usuario administrador;

    @BeforeEach
    void preparar() {
        String sufijo = UUID.randomUUID().toString().substring(0, 8);
        emprendedor = usuarios.saveAndFlush(Usuario.nuevo("perfil_em_" + sufijo,
                codificador.encode("ClavePerfil2026!"), "Nombre Inicial", Usuario.ROL_EMPRENDEDOR, true));
        administrador = usuarios.findAll().stream()
                .filter(u -> Usuario.ROL_ADMIN.equals(u.getRol()))
                .findFirst()
                .orElseGet(() -> usuarios.saveAndFlush(Usuario.nuevo("perfil_ad_" + sufijo,
                        codificador.encode("ClavePerfil2026!"), "Admin Perfil", Usuario.ROL_ADMIN, true)));
    }

    @Test
    void perfilActualizaNombreYCelularPeroConservaElCorreo() throws Exception {
        mvc.perform(post("/perfil/datos").with(user(emprendedor)).with(csrf())
                        .param("nombre", "Nombre Nuevo")
                        .param("telefono", "3160508337"))
                .andExpect(status().is3xxRedirection());

        Usuario actualizado = usuarios.findById(emprendedor.getId()).orElseThrow();
        assertEquals("Nombre Nuevo", actualizado.getNombre());
        assertEquals("3160508337", actualizado.getTelefono());
        assertEquals(emprendedor.getEmail(), actualizado.getEmail());
    }

    @Test
    void perfilMuestraCorreoDeshabilitadoYSoporteSoloParaEmprendedor() throws Exception {
        mvc.perform(get("/perfil").with(user(emprendedor)))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Soporte y contacto")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("jean.galvismiranda@unicolombo.edu.co")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("data-dialog-open=\"dialogo-desactivar\"")));
        mvc.perform(get("/perfil").with(user(administrador)))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Soporte y contacto"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("dialogo-desactivar"))));
    }

    @Test
    void emprendedorPuedeDesactivarSuCuentaYAdminNoPuedeDesactivarLaSuya() throws Exception {
        mvc.perform(post("/perfil/estado").with(user(emprendedor)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Cuenta desactivada")));
        assertFalse(usuarios.findById(emprendedor.getId()).orElseThrow().isActivo());

        mvc.perform(post("/perfil/estado").with(user(administrador)).with(csrf()))
                .andExpect(status().is3xxRedirection());
        assertTrue(usuarios.findById(administrador.getId()).orElseThrow().isActivo());
    }

    @Test
    void contratoJsonDelPerfilNoExponeContrasena() throws Exception {
        mvc.perform(get("/api/perfil").with(user(emprendedor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rol").value("EMPRENDEDOR"))
                .andExpect(jsonPath("$.esEmprendedor").value(true))
                .andExpect(jsonPath("$.esAdmin").value(false))
                .andExpect(jsonPath("$.password").doesNotExist());
    }
}
