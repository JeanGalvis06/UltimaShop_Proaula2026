package com.ultimashop.seguridad.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import com.ultimashop.seguridad.service.UsuarioGestionService;
import com.ultimashop.seguridad.service.LimiteIntentosService;

@Controller
public class RegistroController {
    private final UsuarioGestionService usuarios;
    private final LimiteIntentosService limites;
    private final ClienteIpResolver ip;
    public RegistroController(UsuarioGestionService usuarios, LimiteIntentosService limites, ClienteIpResolver ip) {
        this.usuarios=usuarios;this.limites=limites;this.ip=ip;
    }
    @GetMapping("/registro") public String formulario(Model model) {
        model.addAttribute("registro",new Formulario());return "seguridad/registro";
    }
    @PostMapping("/registro") public String registrar(@Valid @ModelAttribute("registro") Formulario form,
            BindingResult errors, HttpServletRequest request, Model model) {
        if(errors.hasErrors())return "seguridad/registro";
        String direccion=ip.obtener(request);
        if(!limites.permitir(LimiteIntentosService.Tipo.INVITACION,form.getCorreo().trim().toLowerCase(java.util.Locale.ROOT),direccion)) {
            model.addAttribute("error","Has realizado varios intentos. Espera antes de volver a solicitar la confirmación.");return "seguridad/registro";
        }
        try {
            var resultado=usuarios.registrar(form.getNombre(),form.getUsername(),form.getCorreo(),direccion);
            model.addAttribute("registrado",true);
            model.addAttribute("mensaje",resultado.enviado()
                ? "Cuenta pendiente creada. La solicitud de correo fue aceptada. Revisa tu buzón y confirma para establecer tu contraseña."
                : "Cuenta pendiente creada, pero no se pudo enviar la confirmación. No puedes iniciar sesión todavía. Solicita al administrador el reenvío; no crees otra cuenta.");
        } catch(IllegalArgumentException e) {model.addAttribute("error",e.getMessage());}
        catch(org.springframework.dao.DataIntegrityViolationException e){model.addAttribute("error","El usuario o correo ya está registrado.");}
        return "seguridad/registro";
    }
    public static class Formulario {
        @NotBlank(message="Indica tu nombre.") @Size(max=120) private String nombre;
        @NotBlank @Pattern(regexp="[a-zA-Z0-9][a-zA-Z0-9._-]{2,59}",message="Usa de 3 a 60 letras, números, puntos o guiones.") private String username;
        @NotBlank @Email(message="Indica un correo válido.") @Size(max=254) private String correo;
        public String getNombre(){return nombre;}public void setNombre(String v){nombre=v;}
        public String getUsername(){return username;}public void setUsername(String v){username=v;}
        public String getCorreo(){return correo;}public void setCorreo(String v){correo=v;}
    }
}
