package com.ultimashop.seguridad.web;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.util.UriComponentsBuilder;

import com.ultimashop.comun.web.DestinoRetorno;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.seguridad.repository.UsuarioRepository;
import com.ultimashop.seguridad.service.UsuarioGestionService;

import jakarta.servlet.http.HttpServletRequest;

@Controller
@RequestMapping("/perfil")
public class PerfilController {

    private final UsuarioGestionService gestion;
    private final UsuarioRepository usuarios;

    public PerfilController(UsuarioGestionService gestion, UsuarioRepository usuarios) {
        this.gestion = gestion;
        this.usuarios = usuarios;
    }

    @GetMapping
    public String ver(@AuthenticationPrincipal Usuario principal, Model model, HttpServletRequest request) {
        Usuario usuario = usuarios.findById(principal.getId()).orElse(principal);
        model.addAttribute("usuario", usuario);
        model.addAttribute("esAdmin", usuario.esAdmin());
        model.addAttribute("esEmprendedor", usuario.esEmprendedor());
        model.addAttribute("volver", DestinoRetorno.resolver(request.getParameter("volver"), ""));
        model.addAttribute("ventana", "1".equals(request.getParameter("ventana")));
        return "seguridad/perfil";
    }

    @PostMapping("/datos")
    public String actualizarDatos(@AuthenticationPrincipal Usuario principal,
                                  @RequestParam(defaultValue = "") String nombre,
                                  @RequestParam(defaultValue = "") String telefono,
                                  @RequestParam(defaultValue = "") String volver,
                                  @RequestParam(defaultValue = "false") boolean ventana,
                                  RedirectAttributes atributos) {
        try {
            gestion.actualizarPerfil(principal.getId(), nombre, telefono);
            atributos.addFlashAttribute("mensaje", "Datos del perfil actualizados correctamente.");
        } catch (IllegalArgumentException ex) {
            atributos.addFlashAttribute("errorDatos", ex.getMessage());
        } catch (Exception ex) {
            atributos.addFlashAttribute("errorDatos", "No fue posible actualizar el perfil.");
        }
        return retorno(volver, ventana);
    }

    @PostMapping("/estado")
    public String desactivar(@AuthenticationPrincipal Usuario principal,
                             HttpServletRequest request,
                             @RequestParam(defaultValue = "") String volver,
                             @RequestParam(defaultValue = "false") boolean ventana,
                             RedirectAttributes atributos) {
        try {
            gestion.desactivarCuentaPropia(principal.getId());
            SecurityContextHolder.clearContext();
            var sesion = request.getSession(false);
            if (sesion != null) sesion.invalidate();
            return "seguridad/perfil-cerrado";
        } catch (IllegalArgumentException ex) {
            atributos.addFlashAttribute("errorEstado", ex.getMessage());
        } catch (Exception ex) {
            atributos.addFlashAttribute("errorEstado", "No fue posible desactivar la cuenta.");
        }
        return retorno(volver, ventana);
    }

    @PostMapping("/contrasena")
    public String cambiarContrasena(@AuthenticationPrincipal Usuario principal,
                                    @RequestParam(defaultValue = "") String actual,
                                    @RequestParam(defaultValue = "") String nueva,
                                    @RequestParam(defaultValue = "") String confirmar,
                                    @RequestParam(defaultValue = "") String volver,
                                    @RequestParam(defaultValue = "false") boolean ventana,
                                    RedirectAttributes atributos) {
        if (!nueva.equals(confirmar)) {
            atributos.addFlashAttribute("errorPassword", "La nueva contraseña y su confirmación no coinciden.");
            return retorno(volver, ventana);
        }
        try {
            gestion.cambiarContrasenaPerfil(principal.getId(), actual, nueva);
            atributos.addFlashAttribute("mensaje", "Contraseña actualizada. Las sesiones anteriores fueron cerradas.");
        } catch (IllegalArgumentException ex) {
            atributos.addFlashAttribute("errorPassword", ex.getMessage());
        } catch (Exception ex) {
            atributos.addFlashAttribute("errorPassword", "No fue posible actualizar la contraseña.");
        }
        return retorno(volver, ventana);
    }

    private String retorno(String volver, boolean ventana) {
        var constructor = UriComponentsBuilder.fromPath("/perfil");
        if (ventana) constructor.queryParam("ventana", "1");
        String destino = DestinoRetorno.resolver(volver, "");
        if (!destino.isBlank()) constructor.queryParam("volver", destino);
        return "redirect:" + constructor.toUriString();
    }
}
