package com.ultimashop.comun.web;

import java.util.Arrays;
import java.util.stream.Collectors;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ModelAttribute;
import com.ultimashop.seguridad.domain.Usuario;

@ControllerAdvice
public class ModeloInterfaz {
    @ModelAttribute("ventana")
    public boolean ventana(HttpServletRequest request) { return "1".equals(request.getParameter("ventana")); }
    @ModelAttribute("inicialesUsuario")
    public String iniciales(Authentication auth) {
        String nombre = auth != null && auth.getPrincipal() instanceof Usuario u ? u.getNombre()
                : auth == null ? "" : auth.getName();
        return Arrays.stream(nombre.trim().split("\\s+")).filter(n -> !n.isEmpty()).limit(2)
                .map(n -> n.substring(0, 1).toUpperCase(java.util.Locale.ROOT)).collect(Collectors.joining());
    }
}
