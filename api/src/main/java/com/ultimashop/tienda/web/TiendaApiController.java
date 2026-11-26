package com.ultimashop.tienda.web;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ultimashop.tienda.dto.CompraRequest;
import com.ultimashop.tienda.dto.CompraResponse;
import com.ultimashop.tienda.dto.VarianteDetalleResponse;
import com.ultimashop.tienda.dto.VarianteRequest;
import com.ultimashop.tienda.dto.VarianteResponse;
import com.ultimashop.tienda.service.TiendaService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
public class TiendaApiController {

    private final TiendaService tienda;

    public TiendaApiController(TiendaService tienda) {
        this.tienda = tienda;
    }

    @GetMapping("/variantes")
    public List<VarianteResponse> variantes(@RequestParam(required = false) Long productoId) {
        return tienda.variantes(productoId);
    }

    @GetMapping("/variantes/{id}")
    public VarianteDetalleResponse variante(@PathVariable Long id) {
        return tienda.detalleVariante(id);
    }

    @PostMapping("/productos/{id}/variantes")
    public ResponseEntity<VarianteResponse> agregarVariante(@PathVariable Long id,
                                                            @Valid @RequestBody VarianteRequest solicitud) {
        return ResponseEntity.status(HttpStatus.CREATED).body(tienda.agregarVariante(id, solicitud));
    }

    @PutMapping("/variantes/{id}")
    public VarianteResponse editarVariante(@PathVariable Long id,
                                           @Valid @RequestBody VarianteRequest solicitud) {
        return tienda.editarVariante(id, solicitud);
    }

    @GetMapping("/compras")
    public List<CompraResponse> compras() {
        return tienda.compras();
    }

    @GetMapping("/compras/{id}")
    public CompraResponse compra(@PathVariable Long id) {
        return tienda.compra(id);
    }

    @PostMapping("/compras")
    public ResponseEntity<CompraResponse> crearCompra(@Valid @RequestBody CompraRequest solicitud) {
        return ResponseEntity.status(HttpStatus.CREATED).body(tienda.crearCompra(solicitud));
    }

    @PutMapping("/compras/{id}")
    public CompraResponse editarCompra(@PathVariable Long id,
                                       @Valid @RequestBody CompraRequest solicitud) {
        return tienda.editarCompra(id, solicitud);
    }

    @PostMapping("/compras/{id}/estado")
    public CompraResponse cambiarEstado(@PathVariable Long id,
                                        @RequestBody Map<String, String> solicitud) {
        return tienda.cambiarEstado(id, solicitud.get("estado"));
    }

    @PostMapping("/compras/{id}/recepcion")
    public CompraResponse recibirCompra(@PathVariable Long id) {
        return tienda.recibirCompra(id);
    }

    @DeleteMapping("/compras/{id}")
    public Map<String, String> eliminarCompra(@PathVariable Long id) {
        tienda.eliminarCompra(id);
        return Map.of("mensaje", "Borrador #" + id + " eliminado. El registro se conserva oculto.");
    }

    @GetMapping("/resumen")
    public Map<String, Object> resumen() {
        return tienda.resumen();
    }
}
