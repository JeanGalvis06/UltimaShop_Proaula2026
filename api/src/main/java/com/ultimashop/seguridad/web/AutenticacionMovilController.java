package com.ultimashop.seguridad.web;

import com.ultimashop.seguridad.domain.Usuario;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Adaptadores JSON para clientes móviles; el login web y su protección se conservan. */
@RestController
@RequestMapping("/api/auth")
public class AutenticacionMovilController {

    @GetMapping("/csrf")
    public ResponseEntity<CsrfResponse> csrf(CsrfToken token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                new CsrfResponse(token.getToken(), token.getHeaderName(), token.getParameterName()));
    }

    @GetMapping("/me")
    public ResponseEntity<SesionResponse> sesion(@AuthenticationPrincipal Usuario usuario) {
        if (usuario == null) {
            return ResponseEntity.status(401).cacheControl(CacheControl.noStore()).build();
        }
        String rol = usuario.getRol().replaceFirst("^ROLE_", "");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                new SesionResponse(usuario.getId(), usuario.getUsername(), usuario.getNombre(), rol));
    }

    public record CsrfResponse(String token, String headerName, String parameterName) {}
    public record SesionResponse(Long id, String username, String nombre, String rol) {}
}
