package com.ultimashop.servicios.web;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import com.ultimashop.seguridad.domain.Usuario;
import com.ultimashop.servicios.service.*;

@Controller @RequestMapping("/servicios")
public class SuscripcionController {
    private final SuscripcionService suscripciones;private final ServicioService planes;
    public SuscripcionController(SuscripcionService suscripciones,ServicioService planes){this.suscripciones=suscripciones;this.planes=planes;}
    @GetMapping public String listar(Model model){model.addAttribute("suscripciones",suscripciones.listar());model.addAttribute("planes",planes.listarEntidades(null,null));return "servicios/suscripciones";}
    @GetMapping("/suscripciones/nueva") public String nueva(Model model){model.addAttribute("form",new Formulario());model.addAttribute("planes",planes.listarEntidades(null,true));return "servicios/suscripcion-form";}
    @PostMapping("/suscripciones/nueva") public String crear(@ModelAttribute("form") Formulario form,Model model,@AuthenticationPrincipal Usuario u,RedirectAttributes flash){
        try{
            LocalDate inicio=LocalDate.parse(form.inicio == null ? "" : form.inicio);
            suscripciones.crear(new SuscripcionService.Nueva(form.claveSolicitud,form.servicioId,form.cliente,form.contacto,inicio),u.getId());
            flash.addFlashAttribute("mensaje","Suscripción registrada. La renovación es manual; no se realizan cobros automáticos.");return "redirect:/servicios";
        }catch(java.time.format.DateTimeParseException e){model.addAttribute("error","Indica una fecha de inicio válida.");}
        catch(ServicioException e){model.addAttribute("error",e.getMessage());model.addAttribute("errores",e.getCampos());}
        model.addAttribute("planes",planes.listarEntidades(null,true));return "servicios/suscripcion-form";
    }
    @GetMapping("/suscripciones/{id}") public String detalle(@PathVariable Long id,Model model){model.addAttribute("renta",suscripciones.detalle(id));model.addAttribute("clave",UUID.randomUUID().toString());return "servicios/suscripcion-detalle";}
    @PostMapping("/suscripciones/{id}/renovar") public String renovar(@PathVariable Long id,@RequestParam String clave,@RequestParam LocalDate vencimiento,@AuthenticationPrincipal Usuario u,RedirectAttributes flash){
        try{suscripciones.renovar(id,new SuscripcionService.Renovar(clave,vencimiento),u.getId());flash.addFlashAttribute("mensaje","Renovación registrada una sola vez. No se efectuó ningún cobro automático.");}
        catch(ServicioException e){flash.addFlashAttribute("error",e.getMessage());}
        return "redirect:/servicios";
    }
    @PostMapping("/suscripciones/{id}/cancelar") public String cancelar(@PathVariable Long id,RedirectAttributes flash){suscripciones.cancelar(id);flash.addFlashAttribute("mensaje","Suscripción cancelada; el historial se conserva.");return "redirect:/servicios";}
    @ExceptionHandler(ServicioException.class)
    public String reglaDeNegocio(ServicioException ex, RedirectAttributes flash){flash.addFlashAttribute("error",ex.getMessage());return "redirect:/servicios";}
    public static class Formulario{
        private String claveSolicitud=UUID.randomUUID().toString(),cliente="",contacto="",inicio=LocalDate.now(ZoneId.of("America/Bogota")).toString();private Long servicioId;
        public String getClaveSolicitud(){return claveSolicitud;}public void setClaveSolicitud(String v){claveSolicitud=v;}
        public String getCliente(){return cliente;}public void setCliente(String v){cliente=v;}
        public String getContacto(){return contacto;}public void setContacto(String v){contacto=v;}
        public String getInicio(){return inicio;}public void setInicio(String v){inicio=v;}
        public Long getServicioId(){return servicioId;}public void setServicioId(Long v){servicioId=v;}
    }
}
