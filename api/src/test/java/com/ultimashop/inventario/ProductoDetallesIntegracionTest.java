package com.ultimashop.inventario;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ultimashop.inventario.domain.MovimientoInventario;
import com.ultimashop.inventario.domain.TipoMovimiento;
import com.ultimashop.inventario.dto.ProductoCreateRequest;
import com.ultimashop.inventario.dto.ProductoResponse;
import com.ultimashop.inventario.dto.ProductoUpdateRequest;
import com.ultimashop.inventario.repository.MovimientoRepository;
import com.ultimashop.inventario.repository.ProductoRepository;
import com.ultimashop.inventario.service.InventarioException;
import com.ultimashop.inventario.service.InventarioService;

import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** PostgreSQL real: comprueba que los detalles se persisten y que el alta es atómica. */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
@WithMockUser(username = "emprendedor", roles = "EMPRENDEDOR")
class ProductoDetallesIntegracionTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void conexionBaseDePruebas(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired
    private InventarioService servicio;

    @Autowired
    private ProductoRepository productos;

    @Autowired
    private MovimientoRepository movimientos;

    @MockitoSpyBean
    private MovimientoRepository movimientosSpy;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    /** Solo se limpia la base efímera de Testcontainers; nunca la base de desarrollo. */
    @BeforeEach
    void limpiarBaseDePruebas() {
        movimientos.deleteAll();
        productos.deleteAll();
    }

    @Test
    void crearGuardaDetallesYExistenciasInicialesConMovimiento() {
        ProductoResponse respuesta = servicio.crear(new ProductoCreateRequest(
                "INT-V6-NEG-1", "Intercomunicador V6 Pro", "Kit para casco",
                new BigDecimal("300000"), new BigDecimal("500000"), 2,
                "Intercomunicadores", "Ejeas", "V6 Pro", "Negro", "Bluetooth 5.1", "Caja individual",
                5, "Inventario inicial contado"));

        assertEquals("Intercomunicadores", respuesta.categoria());
        assertEquals("Ejeas", respuesta.marca());
        assertEquals("V6 Pro", respuesta.modelo());
        assertEquals("Negro", respuesta.color());
        assertEquals("Bluetooth 5.1", respuesta.version());
        assertEquals("Caja individual", respuesta.presentacion());
        assertEquals(5, respuesta.stockActual());
        assertEquals(1, movimientos.count());
        var movimiento = movimientos.findAll().get(0);
        assertEquals(TipoMovimiento.ENTRADA, movimiento.getTipo());
        assertEquals(0, movimiento.getCantidadAnterior());
        assertEquals(5, movimiento.getCambio());
        assertEquals(5, movimiento.getCantidadResultante());
        assertEquals("Inventario inicial contado", movimiento.getMotivo());
    }

    @Test
    void cantidadInicialCeroNoCreaMovimiento() {
        ProductoResponse respuesta = servicio.crear(new ProductoCreateRequest(
                "SIN-STOCK", "Sin existencias", null,
                new BigDecimal("10"), new BigDecimal("20"), 1,
                null, null, null, null, null, null, 0, null));

        assertEquals(0, respuesta.stockActual());
        assertEquals("Individual", respuesta.presentacion());
        assertNull(respuesta.categoria());
        assertEquals(0, movimientos.count());
    }

    @Test
    void productosAnterioresSiguenFuncionando() {
        ProductoResponse respuesta = servicio.crear(new ProductoCreateRequest(
                "CAFE-01", "Café molido", null, new BigDecimal("12.50"), new BigDecimal("20"), 1));

        assertEquals("Individual", respuesta.presentacion());
        assertNull(respuesta.marca());
        assertEquals(0, respuesta.stockActual());
        assertEquals(0, movimientos.count());
    }

    @Test
    void editarActualizaDetallesSinTocarExistencias() {
        Long id = servicio.crear(new ProductoCreateRequest(
                "VIEJO-1", "Producto", null, new BigDecimal("10"), new BigDecimal("20"), 1,
                "Vieja", "Marca vieja", "Modelo viejo", "Rojo", "v1", "Individual", 4, "Entrada inicial")).id();

        ProductoResponse respuesta = servicio.editar(id, new ProductoUpdateRequest(
                "NUEVO-1", "Producto actualizado", "Especificaciones nuevas",
                new BigDecimal("12"), new BigDecimal("25"), 3,
                "Nueva", "Marca nueva", "Modelo nuevo", "Azul", "v2", "Caja doble"));

        assertEquals("NUEVO-1", respuesta.codigo());
        assertEquals("Nueva", respuesta.categoria());
        assertEquals("Marca nueva", respuesta.marca());
        assertEquals("Modelo nuevo", respuesta.modelo());
        assertEquals("Azul", respuesta.color());
        assertEquals("v2", respuesta.version());
        assertEquals("Caja doble", respuesta.presentacion());
        assertEquals(4, respuesta.stockActual());
        assertEquals(1, movimientos.count());
    }

    @Test
    void falloDelMovimientoRevierteElProductoYCualquierExistencia() {
        doThrow(new RuntimeException("fallo simulado al guardar el movimiento"))
                .when(movimientosSpy).saveAndFlush(any(MovimientoInventario.class));

        assertThrows(RuntimeException.class, () -> servicio.crear(new ProductoCreateRequest(
                "REVERTIR-1", "Se debe revertir", null,
                new BigDecimal("10"), new BigDecimal("20"), 1,
                null, null, null, null, null, null, 7, "Entrada que falla")));

        assertTrue(productos.findByCodigo("REVERTIR-1").isEmpty());
        assertEquals(0, movimientos.count());
    }

    @Test
    void apiRechazaReferenciaDuplicadaYCamposInvalidos() throws Exception {
        Map<String, Object> cuerpo = cuerpo("DUPLICADO-1");
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cuerpo)))
                .andExpect(status().isCreated());

        Map<String, Object> duplicado = cuerpo("duplicado-1");
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(duplicado)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.campos.codigo").exists());

        Map<String, Object> largo = cuerpo("LARGO-1");
        largo.put("categoria", "x".repeat(121));
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(largo)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.categoria").exists());

        Map<String, Object> negativo = cuerpo("NEGATIVO-1");
        negativo.put("stockInicial", -1);
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(negativo)))
                .andExpect(status().isBadRequest());

        Map<String, Object> sinMotivo = cuerpo("SIN-MOTIVO-1");
        sinMotivo.put("stockInicial", 3);
        sinMotivo.remove("motivoStockInicial");
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sinMotivo)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void apiDevuelveLosDetallesEnAltaYEdicion() throws Exception {
        String respuesta = mockMvc.perform(post("/api/productos").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cuerpo("API-DETALLES-1"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.categoria").value("Intercomunicadores"))
                .andExpect(jsonPath("$.marca").value("Ejeas"))
                .andExpect(jsonPath("$.modelo").value("V6 Pro"))
                .andExpect(jsonPath("$.color").value("Negro"))
                .andExpect(jsonPath("$.version").value("Bluetooth 5.1"))
                .andExpect(jsonPath("$.presentacion").value("Caja individual"))
                .andExpect(jsonPath("$.stockActual").value(3))
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(respuesta).get("id").asLong();

        Map<String, Object> edicion = cuerpo("API-DETALLES-1");
        edicion.put("categoria", "Actualizada");
        edicion.put("stockActual", 999);
        edicion.put("stockInicial", 50);
        mockMvc.perform(put("/api/productos/" + id).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(edicion)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoria").value("Actualizada"))
                .andExpect(jsonPath("$.stockActual").value(3));
    }

    @Test
    void motivoVacioConCantidadInicialSeRechazaAntesDeCrear() {
        InventarioException error = assertThrows(InventarioException.class, () ->
                servicio.crear(new ProductoCreateRequest(
                        "MOTIVO-1", "Sin motivo", null,
                        new BigDecimal("10"), new BigDecimal("20"), 1,
                        null, null, null, null, null, null, 2, "   ")));

        assertTrue(error.getMessage().contains("motivo"));
        assertTrue(productos.findByCodigo("MOTIVO-1").isEmpty());
        assertEquals(0, movimientos.count());
    }

    @Test
    void presentacionVaciaSeNormalizaEImporteFueraDeRangoSeRechaza() throws Exception {
        Map<String, Object> vacia = cuerpo("PRES-VACIA-1");
        vacia.put("presentacion", "   ");
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(vacia)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.presentacion").value("Individual"));

        Map<String, Object> grande = cuerpo("PRECIO-GRANDE-1");
        grande.put("precio", "10000000000");
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(grande)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.precio").exists());
    }

    @Test
    void formularioWebMuestraElDuplicadoJuntoAlCampoYConservaLoEscrito() throws Exception {
        servicio.crear(new ProductoCreateRequest(
                "WEB-DUP-1", "Producto original", null,
                new BigDecimal("10"), new BigDecimal("20"), 1));

        mockMvc.perform(post("/inventario/productos/nuevo").with(csrf())
                        .param("codigo", "web-dup-1")
                        .param("nombre", "Intento duplicado")
                        .param("costo", "11")
                        .param("precio", "22")
                        .param("stockMinimo", "1")
                        .param("presentacion", "Individual"))
                .andExpect(status().isOk())
                .andExpect(model().attributeHasFieldErrors("productoForm", "codigo"))
                .andExpect(content().string(containsString("Ya existe un producto con el código")))
                .andExpect(content().string(containsString("value=\"web-dup-1\"")));
    }

    @Test
    @WithMockUser(username = "emprendedor", roles = "EMPRENDEDOR")
    void emprendedorConsultaYModificaCatalogoEnApi() throws Exception {
        mockMvc.perform(get("/api/productos")).andExpect(status().isOk());
        mockMvc.perform(post("/api/productos").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cuerpo("EM-DETALLE-1"))))
                .andExpect(status().isCreated());
    }

    private Map<String, Object> cuerpo(String codigo) {
        Map<String, Object> valores = new HashMap<>();
        valores.put("codigo", codigo);
        valores.put("nombre", "Intercomunicador V6 Pro");
        valores.put("descripcion", "Kit individual con micrófono");
        valores.put("costo", 300000);
        valores.put("precio", 500000);
        valores.put("stockMinimo", 1);
        valores.put("categoria", "Intercomunicadores");
        valores.put("marca", "Ejeas");
        valores.put("modelo", "V6 Pro");
        valores.put("color", "Negro");
        valores.put("version", "Bluetooth 5.1");
        valores.put("presentacion", "Caja individual");
        valores.put("stockInicial", 3);
        valores.put("motivoStockInicial", "Inventario inicial contado");
        return valores;
    }
}
