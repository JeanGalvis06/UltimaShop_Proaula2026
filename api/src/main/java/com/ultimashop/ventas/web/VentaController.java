package com.ultimashop.ventas.web;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import com.ultimashop.comun.web.DestinoRetorno;
import com.ultimashop.inventario.service.InventarioService;
import com.ultimashop.servicios.service.ServicioService;
import com.ultimashop.tienda.dto.UnidadResponse;
import com.ultimashop.tienda.dto.VarianteDetalleResponse;
import com.ultimashop.tienda.dto.VarianteResponse;
import com.ultimashop.tienda.service.TiendaService;
import com.ultimashop.ventas.dto.VentaItemRequest;
import com.ultimashop.ventas.dto.VentaRequest;
import com.ultimashop.ventas.dto.VentaResponse;
import com.ultimashop.ventas.service.VentaException;
import com.ultimashop.ventas.service.VentaService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@Controller
public class VentaController {

    private final VentaService servicioVentas;
    private final InventarioService servicioInventario;
    private final ServicioService servicioServicios;
    private final TiendaService tienda;

    public VentaController(VentaService servicioVentas, InventarioService servicioInventario,
                           ServicioService servicioServicios, TiendaService tienda) {
        this.servicioVentas = servicioVentas;
        this.servicioInventario = servicioInventario;
        this.servicioServicios = servicioServicios;
        this.tienda = tienda;
    }

    @GetMapping("/ventas")
    public String historial(HttpServletRequest request, Model model) {
        model.addAttribute("ventas", servicioVentas.listar());
        model.addAttribute("volver", urlActual(request));
        return "ventas/list";
    }

    @GetMapping("/ventas/nueva")
    public String nueva(@RequestParam(defaultValue = "") String volver, Model model) {
        VentaForm formulario = new VentaForm();
        formulario.setClaveIdempotencia(UUID.randomUUID().toString());
        model.addAttribute("volver", DestinoRetorno.resolver(volver, "/ventas"));
        model.addAttribute("ventaForm", formulario);
        cargarCatalogo(model);
        return "ventas/form";
    }

    @PostMapping("/ventas/nueva")
    public String confirmar(@Valid @ModelAttribute("ventaForm") VentaForm formulario,
                            BindingResult resultado,
                            @RequestParam(defaultValue = "") String volver,
                            Model model, RedirectAttributes atributos) {
        BigDecimal descuento = importe(formulario.getDescuento(), "descuento", "El descuento", resultado);
        List<VentaItemRequest> items = new ArrayList<>();
        List<VentaForm.ItemForm> origen = formulario.getItems() == null ? List.of() : formulario.getItems();
        for (int i = 0; i < origen.size(); i++) {
            VentaForm.ItemForm item = origen.get(i);
            BigDecimal precio = importe(item.getPrecioUnitario(),
                    "items[" + i + "].precioUnitario", "El precio cobrado", resultado);
            items.add(new VentaItemRequest(item.getTipo(), item.getReferenciaId(), item.getCantidad(),
                    item.getVarianteId(), precio,
                    item.getUnidadIds() == null || item.getUnidadIds().isEmpty() ? null : item.getUnidadIds()));
        }
        if (resultado.hasErrors()) {
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/ventas"));
            cargarCatalogo(model);
            return "ventas/form";
        }
        try {
            VentaResponse venta = servicioVentas.confirmar(new VentaRequest(
                    formulario.getClaveIdempotencia(), items,
                    formulario.getCliente(), formulario.getReferencia(), descuento));
            atributos.addFlashAttribute("mensaje",
                    "Venta " + venta.id() + " confirmada. Stock, movimiento, costos y evento quedaron registrados.");
            return "redirect:" + DestinoRetorno.resolver(volver, "/ventas/" + venta.id());
        } catch (VentaException ex) {
            model.addAttribute("error", ex.getMessage());
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/ventas"));
            cargarCatalogo(model);
            return "ventas/form";
        }
    }

    @GetMapping("/ventas/{id}")
    public String detalle(@PathVariable Long id, Model model, RedirectAttributes atributos) {
        try {
            model.addAttribute("venta", servicioVentas.obtener(id));
            return "ventas/detalle";
        } catch (VentaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/ventas";
        }
    }

    @GetMapping("/ventas/{id}/editar")
    public String editar(@PathVariable Long id,
                         @RequestParam(defaultValue = "") String volver,
                         Model model, RedirectAttributes atributos) {
        try {
            VentaResponse venta = servicioVentas.obtener(id);
            if (!"CONFIRMADA".equals(venta.estado())) {
                throw VentaException.conflicto("Solo se puede editar la cabecera de una venta confirmada.");
            }
            model.addAttribute("venta", venta);
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/ventas/" + id));
            return "ventas/editar";
        } catch (VentaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/ventas/" + id;
        }
    }

    @PostMapping("/ventas/{id}/editar")
    public String guardarCabecera(@PathVariable Long id,
                                  @RequestParam(defaultValue = "") String cliente,
                                  @RequestParam(defaultValue = "") String referencia,
                                  @RequestParam(defaultValue = "") String volver,
                                  RedirectAttributes atributos) {
        try {
            servicioVentas.editarCabecera(id, cliente, referencia);
            atributos.addFlashAttribute("mensaje", "Cliente y referencia actualizados. Los ítems y totales no cambiaron.");
        } catch (VentaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:" + DestinoRetorno.resolver(volver, "/ventas/" + id);
    }

    @PostMapping("/ventas/{id}/anular")
    public String anular(@PathVariable Long id,
                         @RequestParam(defaultValue = "") String motivo,
                         @RequestParam(defaultValue = "") String volver,
                         RedirectAttributes atributos) {
        try {
            VentaResponse venta = servicioVentas.anular(id, motivo);
            atributos.addFlashAttribute("mensaje", "Venta " + venta.id()
                    + " anulada. El stock fue devuelto y el historial se conserva.");
        } catch (VentaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:" + DestinoRetorno.resolver(volver, "/ventas/" + id);
    }

    private String urlActual(HttpServletRequest request) {
        StringBuilder url = new StringBuilder(request.getRequestURI());
        if (request.getQueryString() != null) {
            url.append('?').append(request.getQueryString());
        }
        return url.toString();
    }

    private void cargarCatalogo(Model model) {
        model.addAttribute("productos", servicioInventario.listarEntidades(null, true, false));
        model.addAttribute("servicios", servicioServicios.listarEntidades(null, true));
        List<VarianteResponse> variantes = tienda.variantes(null);
        model.addAttribute("variantes", variantes);
        List<UnidadOpcion> unidades = new ArrayList<>();
        for (VarianteResponse variante : variantes) {
            if (!"unidad".equals(variante.seguimiento())) continue;
            VarianteDetalleResponse detalle = tienda.detalleVariante(variante.id());
            for (UnidadResponse unidad : detalle.unidades()) {
                if ("DISPONIBLE".equals(unidad.estado())) {
                    unidades.add(new UnidadOpcion(variante.id(), unidad.id(),
                            unidad.codigo(), unidad.serial()));
                }
            }
        }
        model.addAttribute("unidades", unidades);
    }

    /** Importes opcionales: vacío significa «usar el precio del servidor» o «sin descuento». */
    private BigDecimal importe(String texto, String campo, String etiqueta, BindingResult resultado) {
        if (texto == null || texto.isBlank()) return null;
        try {
            BigDecimal valor = new BigDecimal(texto.trim());
            if (valor.scale() > 2) {
                resultado.rejectValue(campo, "escala." + campo, etiqueta + " admite máximo dos decimales.");
            }
            if (valor.signum() < 0) {
                resultado.rejectValue(campo, "minimo." + campo, etiqueta + " no puede ser negativo.");
            }
            return valor;
        } catch (NumberFormatException ex) {
            resultado.rejectValue(campo, "tipo." + campo, etiqueta + " debe ser un número válido.");
            return null;
        }
    }
}
