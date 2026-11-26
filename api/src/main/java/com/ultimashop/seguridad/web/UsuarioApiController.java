package com.ultimashop.seguridad.web;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ultimashop.seguridad.service.LimiteIntentosService;
import com.ultimashop.seguridad.service.UsuarioGestionService;

import jakarta.servlet.http.HttpServletRequest;

/** Contrato JSON para la SPA móvil; reutiliza el servicio web de invitaciones. */
@RestController
@RequestMapping("/api/usuarios")
public class UsuarioApiController {

    private final UsuarioGestionService gestion;
    private final LimiteIntentosService limites;
    private final ClienteIpResolver ipResolver;

    public UsuarioApiController(UsuarioGestionService gestion, LimiteIntentosService limites,
                                ClienteIpResolver ipResolver) {
        this.gestion = gestion;
        this.limites = limites;
        this.ipResolver = ipResolver;
    }

    @GetMapping
    public List<UsuarioResumen> listar() {
        return gestion.listar().stream()
                .map(u -> new UsuarioResumen(
                        u.getId(), u.getNombre(), u.getUsername(), u.getEmail(),
                        rolVisible(u.getRol()), u.isActivo(), u.isCorreoVerificado()))
                .toList();
    }

    @PostMapping("/invitar")
    public ResponseEntity<?> invitar(@RequestBody(required = false) InvitacionRequest solicitud,
                                     HttpServletRequest request) {
        String nombre = solicitud == null ? "" : solicitud.nombre();
        String correo = solicitud == null ? "" : solicitud.correo();
        String rol = solicitud == null ? "" : solicitud.rol();
        String ip = ipResolver.obtener(request);
        String cuenta = correo == null ? "" : correo.trim().toLowerCase();
        if (!limites.permitir(LimiteIntentosService.Tipo.INVITACION, cuenta, ip)) {
            return error(HttpStatus.TOO_MANY_REQUESTS, "Se alcanzó el límite de invitaciones. Intente más tarde.");
        }
        try {
            var resultado = gestion.invitar(nombre, correo, rol, ip);
            return ResponseEntity.ok(respuesta(
                    "Invitación creada para " + resultado.usuario().getEmail() + ". "
                            + (resultado.enviado()
                                    ? "La solicitud de envío fue aceptada; revisa el buzón para completar la activación."
                                    : "El correo no pudo enviarse con la configuración actual."),
                    resultado.usuario().getId(), resultado.enviado()));
        } catch (IllegalArgumentException ex) {
            return error(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (Exception ex) {
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "No fue posible crear la invitación.");
        }
    }

    @PostMapping("/{id}/reenviar")
    public ResponseEntity<?> reenviar(@PathVariable Long id, HttpServletRequest request) {
        String ip = ipResolver.obtener(request);
        if (!limites.permitir(LimiteIntentosService.Tipo.INVITACION, "reenviar:" + id, ip)) {
            return error(HttpStatus.TOO_MANY_REQUESTS, "Se alcanzó el límite de reenvíos. Intente más tarde.");
        }
        try {
            boolean enviado = gestion.reenviarInvitacion(id, ip);
            return ResponseEntity.ok(respuesta(
                    enviado
                            ? "Solicitud de reenvío aceptada; revisa el buzón. El enlace anterior quedó sin vigor."
                            : "El correo no pudo enviarse con la configuración actual.",
                    id, enviado));
        } catch (IllegalArgumentException ex) {
            return error(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (Exception ex) {
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "No fue posible reenviar la invitación.");
        }
    }

    @PostMapping("/{id}/estado")
    public ResponseEntity<?> cambiarEstado(@PathVariable Long id,
                                           @RequestBody(required = false) EstadoRequest solicitud) {
        boolean activo = solicitud != null && Boolean.TRUE.equals(solicitud.activo());
        try {
            gestion.cambiarEstado(id, activo);
            return ResponseEntity.ok(respuesta(activo ? "Usuario activado." : "Usuario desactivado.", id, null));
        } catch (IllegalArgumentException ex) {
            return error(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (Exception ex) {
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "No fue posible actualizar el estado del usuario.");
        }
    }

    private static String rolVisible(String rol) {
        return rol != null && rol.startsWith("ROLE_") ? rol.substring(5) : rol;
    }

    private static Map<String, Object> respuesta(String mensaje, Long id, Boolean enviado) {
        Map<String, Object> cuerpo = new LinkedHashMap<>();
        cuerpo.put("mensaje", mensaje);
        cuerpo.put("id", id);
        if (enviado != null) cuerpo.put("enviado", enviado);
        return cuerpo;
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).body(Map.of("mensaje", mensaje));
    }

    public record UsuarioResumen(Long id, String nombre, String username, String correo,
                                 String rol, boolean activo, boolean correoVerificado) {
    }

    public record InvitacionRequest(String nombre, String correo, String rol) {
    }

    public record EstadoRequest(Boolean activo) {
    }
}
