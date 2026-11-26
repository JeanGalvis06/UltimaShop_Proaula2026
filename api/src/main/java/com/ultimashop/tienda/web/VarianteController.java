package com.ultimashop.tienda.web;

import java.util.List;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import com.ultimashop.comun.web.DestinoRetorno;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.tienda.TiendaException;
import com.ultimashop.tienda.dto.VarianteResponse;
import com.ultimashop.tienda.service.TiendaService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/** Pantallas de variantes del escritorio. Toda la lógica vive en TiendaService. */
@Controller
@RequestMapping("/variantes")
public class VarianteController {

    private final TiendaService tienda;
    private final InventarioService inventario;

    public VarianteController(TiendaService tienda, InventarioService inventario) {
        this.tienda = tienda;
        this.inventario = inventario;
    }

    @GetMapping
    public String listar(@RequestParam(name = "productoId", required = false) Long productoId,
                         HttpServletRequest request, Model model) {
        model.addAttribute("variantes", tienda.variantes(productoId));
        model.addAttribute("productos", inventario.listarEntidades(null, null, null));
        model.addAttribute("productoId", productoId);
        model.addAttribute("volver", urlActual(request));
        return "variantes/list";
    }

    @GetMapping("/nueva")
    public String nueva(@RequestParam(name = "productoId", required = false) Long productoId,
                        @RequestParam(defaultValue = "") String volver, Model model) {
        model.addAttribute("volver", DestinoRetorno.resolver(volver, "/variantes"));
        prepararFormulario(new VarianteForm(), productoId, model);
        return "variantes/form";
    }

    @PostMapping("/nueva")
    public String crear(@Valid @ModelAttribute("varianteForm") VarianteForm formulario,
                        BindingResult resultado,
                        @RequestParam(defaultValue = "") String volver,
                        Model model, RedirectAttributes atributos) {
        if (resultado.hasErrors()) {
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/variantes"));
            prepararFormulario(formulario, formulario.getProductoId(), model);
            return "variantes/form";
        }
        try {
            VarianteResponse variante = tienda.agregarVariante(
                    formulario.getProductoId(), formulario.toRequest());
            atributos.addFlashAttribute("mensaje",
                    "Variante " + variante.sku() + " creada con su precio, mínimo y seguimiento.");
            return "redirect:" + DestinoRetorno.resolver(volver, "/variantes/" + variante.id());
        } catch (TiendaException ex) {
            rechazarCampos(ex, resultado);
            model.addAttribute("error", ex.getMessage());
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/variantes"));
            prepararFormulario(formulario, formulario.getProductoId(), model);
            return "variantes/form";
        }
    }

    @GetMapping("/{id}/editar")
    public String editar(@PathVariable Long id,
                         @RequestParam(defaultValue = "") String volver,
                         Model model, RedirectAttributes atributos) {
        try {
            VarianteResponse variante = tienda.variante(id);
            VarianteForm formulario = new VarianteForm();
            formulario.setProductoId(variante.productoId());
            formulario.setSku(variante.sku());
            formulario.setColor(variante.color());
            formulario.setVersion(variante.version());
            formulario.setPresentacion(variante.presentacion());
            formulario.setPrecioSugerido(variante.precioSugerido());
            formulario.setStockMinimo(variante.stockMinimo());
            formulario.setSeguimiento(variante.seguimiento());
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/variantes"));
            model.addAttribute("varianteId", id);
            model.addAttribute("editando", true);
            prepararFormulario(formulario, variante.productoId(), model);
            return "variantes/form";
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/variantes";
        }
    }

    @PostMapping("/{id}/editar")
    public String guardarEdicion(@PathVariable Long id,
                                 @Valid @ModelAttribute("varianteForm") VarianteForm formulario,
                                 BindingResult resultado,
                                 @RequestParam(defaultValue = "") String volver,
                                 Model model, RedirectAttributes atributos) {
        if (resultado.hasErrors()) {
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/variantes"));
            model.addAttribute("varianteId", id);
            model.addAttribute("editando", true);
            prepararFormulario(formulario, formulario.getProductoId(), model);
            return "variantes/form";
        }
        try {
            VarianteResponse variante = tienda.editarVariante(id, formulario.toRequest());
            atributos.addFlashAttribute("mensaje", "Variante " + variante.sku() + " actualizada.");
            return "redirect:" + DestinoRetorno.resolver(volver, "/variantes");
        } catch (TiendaException ex) {
            rechazarCampos(ex, resultado);
            model.addAttribute("error", ex.getMessage());
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/variantes"));
            model.addAttribute("varianteId", id);
            model.addAttribute("editando", true);
            prepararFormulario(formulario, formulario.getProductoId(), model);
            return "variantes/form";
        }
    }

    @GetMapping("/{id}")
    public String detalle(@PathVariable Long id, Model model, RedirectAttributes atributos) {
        try {
            model.addAttribute("detalle", tienda.detalleVariante(id));
            return "variantes/detalle";
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/variantes";
        }
    }

    private String urlActual(HttpServletRequest request) {
        StringBuilder url = new StringBuilder(request.getRequestURI());
        if (request.getQueryString() != null) {
            url.append('?').append(request.getQueryString());
        }
        return url.toString();
    }

    private void prepararFormulario(VarianteForm formulario, Long productoId, Model model) {
        if (formulario.getProductoId() == null && productoId != null) {
            formulario.setProductoId(productoId);
        }
        model.addAttribute("varianteForm", formulario);
        model.addAttribute("productos", inventario.listarEntidades(null, null, null));
    }

    /** Los errores por campo de la regla de negocio no borran lo escrito por el usuario. */
    private void rechazarCampos(TiendaException ex, BindingResult resultado) {
        ex.getCampos().forEach((campo, mensaje) ->
                resultado.rejectValue(campo, "negocio." + campo, mensaje));
    }
}
