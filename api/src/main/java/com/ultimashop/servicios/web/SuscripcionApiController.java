package com.ultimashop.servicios.web;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.servicios.service.SuscripcionService;

@RestController @RequestMapping("/api/suscripciones")
public class SuscripcionApiController {
    private final SuscripcionService servicio;
    public SuscripcionApiController(SuscripcionService servicio){this.servicio=servicio;}
    @GetMapping public List<SuscripcionService.Suscripcion> listar(){return servicio.listar();}
    @GetMapping("/{id}") public SuscripcionService.Suscripcion detalle(@PathVariable Long id){return servicio.detalle(id);}
    @PostMapping public SuscripcionService.Suscripcion crear(@RequestBody SuscripcionService.Nueva solicitud,@AuthenticationPrincipal Usuario u){return servicio.crear(solicitud,u.getId());}
    @PostMapping("/{id}/renovar") public SuscripcionService.Suscripcion renovar(@PathVariable Long id,@RequestBody SuscripcionService.Renovar solicitud,@AuthenticationPrincipal Usuario u){return servicio.renovar(id,solicitud,u.getId());}
    @PostMapping("/{id}/cancelar") public SuscripcionService.Suscripcion cancelar(@PathVariable Long id){return servicio.cancelar(id);}
}
