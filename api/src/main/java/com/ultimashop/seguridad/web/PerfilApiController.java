package com.ultimashop.seguridad.web;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;
import com.ultimashop.seguridad.service.UsuarioGestionService;

import jakarta.servlet.http.HttpServletRequest;

/** Contrato JSON del perfil para la SPA móvil; reutiliza el servicio del escritorio. */
@RestController
@RequestMapping("/api/perfil")
public class PerfilApiController {

    private final UsuarioGestionService gestion;
    private final UsuarioRepository usuarios;

    public PerfilApiController(UsuarioGestionService gestion, UsuarioRepository usuarios) {
        this.gestion = gestion;
        this.usuarios = usuarios;
    }

    @GetMapping
    public ResponseEntity<PerfilResponse> ver(@AuthenticationPrincipal Usuario principal) {
        Usuario usuario = usuarios.findById(principal.getId()).orElse(principal);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new PerfilResponse(
                usuario.getId(), usuario.getNombre(), usuario.getUsername(), usuario.getEmail(),
                usuario.getTelefono(), usuario.getRol().replaceFirst("^ROLE_", ""),
                usuario.esAdmin(), usuario.esEmprendedor(), usuario.isActivo()));
    }

    @PostMapping("/datos")
    public ResponseEntity<?> actualizar(@AuthenticationPrincipal Usuario principal,
                                        @RequestBody(required = false) DatosRequest solicitud) {
        String nombre = solicitud == null ? "" : solicitud.nombre();
        String telefono = solicitud == null ? null : solicitud.telefono();
        try {
            gestion.actualizarPerfil(principal.getId(), nombre, telefono);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(mensaje("Datos del perfil actualizados correctamente."));
        } catch (IllegalArgumentException ex) {
            return error(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (Exception ex) {
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "No fue posible actualizar el perfil.");
        }
    }

    @PostMapping("/estado")
    public ResponseEntity<?> desactivar(@AuthenticationPrincipal Usuario principal,
                                        HttpServletRequest request) {
        try {
            gestion.desactivarCuentaPropia(principal.getId());
            SecurityContextHolder.clearContext();
            var sesion = request.getSession(false);
            if (sesion != null) sesion.invalidate();
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(mensaje("Cuenta desactivada. Un administrador debe reactivarla."));
        } catch (IllegalArgumentException ex) {
            return error(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (Exception ex) {
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "No fue posible desactivar la cuenta.");
        }
    }

    private static Map<String, Object> mensaje(String texto) {
        Map<String, Object> cuerpo = new LinkedHashMap<>();
        cuerpo.put("mensaje", texto);
        return cuerpo;
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String mensaje) {
        return ResponseEntity.status(estado).cacheControl(CacheControl.noStore()).body(Map.of("mensaje", mensaje));
    }

    public record PerfilResponse(Long id, String nombre, String username, String correo, String telefono,
                                 String rol, boolean esAdmin, boolean esEmprendedor, boolean activo) {
    }

    public record DatosRequest(String nombre, String telefono) {
    }
}
