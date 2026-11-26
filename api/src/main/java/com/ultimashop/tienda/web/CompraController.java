package com.ultimashop.tienda.web;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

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
import com.ultimashop.tienda.TiendaException;
import com.ultimashop.tienda.dto.CompraLineaRequest;
import com.ultimashop.tienda.dto.CompraRequest;
import com.ultimashop.tienda.dto.CompraResponse;
import com.ultimashop.tienda.service.TiendaService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/** Pantallas de compras del escritorio: borrador, pedido, cancelación y recepción. */
@Controller
@RequestMapping("/compras")
public class CompraController {

    private final TiendaService tienda;

    public CompraController(TiendaService tienda) {
        this.tienda = tienda;
    }

    @GetMapping
    public String listar(HttpServletRequest request, Model model) {
        model.addAttribute("compras", tienda.compras());
        model.addAttribute("volver", urlActual(request));
        return "compras/list";
    }

    @GetMapping("/nueva")
    public String nueva(@RequestParam(defaultValue = "") String volver, Model model) {
        CompraForm formulario = new CompraForm();
        formulario.setFecha(LocalDate.now().toString());
        model.addAttribute("volver", DestinoRetorno.resolver(volver, "/compras"));
        preparar(formulario, model);
        return "compras/form";
    }

    @PostMapping("/nueva")
    public String crear(@Valid @ModelAttribute("compraForm") CompraForm formulario,
                        BindingResult resultado,
                        @RequestParam(defaultValue = "") String volver,
                        Model model, RedirectAttributes atributos) {
        CompraRequest solicitud = convertir(formulario, resultado);
        if (resultado.hasErrors()) {
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/compras"));
            preparar(formulario, model);
            return "compras/form";
        }
        try {
            CompraResponse compra = tienda.crearCompra(solicitud);
            atributos.addFlashAttribute("mensaje", "Compra #" + compra.id() + " guardada como "
                    + etiqueta(compra.estado()) + ". Las existencias no cambiaron.");
            return "redirect:" + DestinoRetorno.resolver(volver, "/compras/" + compra.id());
        } catch (TiendaException ex) {
            rechazarCampos(ex, resultado);
            model.addAttribute("error", ex.getMessage());
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/compras"));
            preparar(formulario, model);
            return "compras/form";
        }
    }

    @GetMapping("/{id}")
    public String detalle(@PathVariable Long id, Model model, RedirectAttributes atributos) {
        try {
            model.addAttribute("compra", tienda.compra(id));
            return "compras/detalle";
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/compras";
        }
    }

    @GetMapping("/{id}/editar")
    public String editar(@PathVariable Long id,
                         @RequestParam(defaultValue = "") String volver,
                         Model model, RedirectAttributes atributos) {
        try {
            CompraResponse compra = tienda.compra(id);
            if (!compra.estado().equals("BORRADOR")) {
                atributos.addFlashAttribute("error", "Solo se puede editar una compra en borrador.");
                return "redirect:/compras/" + id;
            }
            CompraForm formulario = new CompraForm();
            formulario.setClaveSolicitud(compra.claveSolicitud());
            formulario.setProveedor(compra.proveedor());
            formulario.setReferencia(compra.referencia() == null ? "" : compra.referencia());
            formulario.setFecha(compra.fecha().toString());
            formulario.setEstado("BORRADOR");
            formulario.setCostoAdicional(compra.costoAdicional().toPlainString());
            List<CompraForm.LineaForm> lineas = new ArrayList<>();
            compra.lineas().forEach(linea -> {
                CompraForm.LineaForm destino = new CompraForm.LineaForm();
                destino.setVarianteId(linea.varianteId());
                destino.setCantidad(String.valueOf(linea.cantidad()));
                destino.setCostoUnitario(linea.costoUnitario().toPlainString());
                // A10: conservar lo guardado al cambiar solo proveedor o referencia.
                destino.setSeriales(linea.serialesGuardados() == null
                        ? "" : String.join("\n", linea.serialesGuardados()));
                lineas.add(destino);
            });
            formulario.setLineas(lineas);
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/compras"));
            model.addAttribute("compraId", id);
            preparar(formulario, model);
            return "compras/form";
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/compras";
        }
    }

    @PostMapping("/{id}/editar")
    public String guardarEdicion(@PathVariable Long id,
                                 @Valid @ModelAttribute("compraForm") CompraForm formulario,
                                 BindingResult resultado,
                                 @RequestParam(defaultValue = "") String volver,
                                 Model model, RedirectAttributes atributos) {
        CompraRequest solicitud = convertir(formulario, resultado);
        if (resultado.hasErrors()) {
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/compras"));
            model.addAttribute("compraId", id);
            preparar(formulario, model);
            return "compras/form";
        }
        try {
            tienda.editarCompra(id, solicitud);
            atributos.addFlashAttribute("mensaje", "Borrador #" + id + " actualizado.");
            return "redirect:" + DestinoRetorno.resolver(volver, "/compras/" + id);
        } catch (TiendaException ex) {
            rechazarCampos(ex, resultado);
            model.addAttribute("error", ex.getMessage());
            model.addAttribute("volver", DestinoRetorno.resolver(volver, "/compras"));
            model.addAttribute("compraId", id);
            preparar(formulario, model);
            return "compras/form";
        }
    }

    @PostMapping("/{id}/estado")
    public String cambiarEstado(@PathVariable Long id,
                                @RequestParam String estado, RedirectAttributes atributos) {
        try {
            CompraResponse compra = tienda.cambiarEstado(id, estado);
            atributos.addFlashAttribute("mensaje", "Compra #" + id + ": " + etiqueta(compra.estado()) + ".");
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:/compras/" + id;
    }

    @PostMapping("/{id}/recepcion")
    public String recibir(@PathVariable Long id, RedirectAttributes atributos) {
        try {
            CompraResponse compra = tienda.recibirCompra(id);
            atributos.addFlashAttribute("mensaje", "Compra #" + id + " recibida. Lotes, unidades y entradas registrados; reintentar no duplica existencias.");
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:/compras/" + id;
    }

    @PostMapping("/{id}/eliminar")
    public String eliminar(@PathVariable Long id, RedirectAttributes atributos) {
        try {
            tienda.eliminarCompra(id);
            atributos.addFlashAttribute("mensaje", "Borrador #" + id + " eliminado. El registro se conserva oculto.");
            return "redirect:/compras";
        } catch (TiendaException ex) {
            atributos.addFlashAttribute("error", ex.getMessage());
            return "redirect:/compras/" + id;
        }
    }

    private String urlActual(HttpServletRequest request) {
        StringBuilder url = new StringBuilder(request.getRequestURI());
        if (request.getQueryString() != null) {
            url.append('?').append(request.getQueryString());
        }
        return url.toString();
    }

    private void preparar(CompraForm formulario, Model model) {
        model.addAttribute("compraForm", formulario);
        model.addAttribute("variantes", tienda.variantes(null));
    }

    private CompraRequest convertir(CompraForm formulario, BindingResult resultado) {
        LocalDate fecha = null;
        try {
            fecha = LocalDate.parse(formulario.getFecha().trim());
            if (fecha.isAfter(LocalDate.now())) {
                resultado.rejectValue("fecha", "negocio.fecha", "La fecha de la compra no puede ser futura.");
            }
        } catch (DateTimeParseException ex) {
            resultado.rejectValue("fecha", "tipo.fecha", "Escriba la fecha en formato AAAA-MM-DD.");
        }
        BigDecimal adicional = importe(formulario.getCostoAdicional(), "costoAdicional", "Los costos adicionales", resultado, false);
        List<CompraLineaRequest> lineas = new ArrayList<>();
        List<CompraForm.LineaForm> origen = formulario.getLineas() == null ? List.of() : formulario.getLineas();
        for (int i = 0; i < origen.size(); i++) {
            CompraForm.LineaForm linea = origen.get(i);
            Integer cantidad = entero(linea.getCantidad(), "lineas[" + i + "].cantidad", resultado);
            BigDecimal costo = importe(linea.getCostoUnitario(), "lineas[" + i + "].costoUnitario",
                    "El costo unitario", resultado, true);
            List<String> seriales = new ArrayList<>();
            Set<String> vistos = new HashSet<>();
            if (linea.getSeriales() != null) {
                for (String serial : linea.getSeriales().split("\\R")) {
                    if (serial.isBlank()) continue;
                    String valor = serial.trim();
                    String campoSerial = "lineas[" + i + "].seriales";
                    if (valor.length() > 120) {
                        resultado.rejectValue(campoSerial, "longitud." + campoSerial,
                                "Cada serial debe tener máximo 120 caracteres.");
                    } else if (!"-".equals(valor)
                            && !vistos.add(valor.toLowerCase(java.util.Locale.ROOT))) {
                        resultado.rejectValue(campoSerial, "duplicado." + campoSerial,
                                "No repitas seriales dentro de la misma línea.");
                    }
                    seriales.add(valor);
                }
            }
            lineas.add(new CompraLineaRequest(linea.getVarianteId(), cantidad, costo, seriales));
        }
        return new CompraRequest(formulario.getClaveSolicitud(), formulario.getProveedor(),
                formulario.getReferencia(), fecha, formulario.getEstado(), adicional, lineas);
    }

    private Integer entero(String texto, String campo, BindingResult resultado) {
        try {
            int valor = Integer.parseInt(texto.trim());
            if (valor < 1 || valor > 10000) {
                resultado.rejectValue(campo, "rango." + campo, "La cantidad debe estar entre 1 y 10000.");
            }
            return valor;
        } catch (NumberFormatException ex) {
            resultado.rejectValue(campo, "tipo." + campo, "La cantidad debe ser un número entero.");
            return null;
        }
    }

    private BigDecimal importe(String texto, String campo, String etiqueta,
                               BindingResult resultado, boolean minimoUnPeso) {
        if (texto == null || texto.isBlank()) return null;
        try {
            BigDecimal valor = new BigDecimal(texto.trim());
            if (valor.scale() > 2) {
                resultado.rejectValue(campo, "escala." + campo, etiqueta + " admite máximo dos decimales.");
            }
            if (minimoUnPeso && valor.compareTo(new BigDecimal("0.01")) < 0) {
                resultado.rejectValue(campo, "minimo." + campo, etiqueta + " debe ser al menos 0.01.");
            }
            if (!minimoUnPeso && valor.signum() < 0) {
                resultado.rejectValue(campo, "minimo." + campo, etiqueta + " no puede ser negativo.");
            }
            return valor;
        } catch (NumberFormatException ex) {
            resultado.rejectValue(campo, "tipo." + campo, etiqueta + " debe ser un número válido.");
            return null;
        }
    }

    /** Traduce los nombres de campo del servicio a los del formulario sin perder lo escrito. */
    private void rechazarCampos(TiendaException ex, BindingResult resultado) {
        ex.getCampos().forEach((campo, mensaje) -> {
            // A10: las claves con índice llegan a la fila real; las antiguas siguen
            // funcionando como fallback en la primera línea.
            String destino;
            if (campo.startsWith("lineas[")) {
                destino = campo;
            } else if (campo.matches("lineas\\.\\d+\\..+")) {
                destino = campo.replaceFirst("lineas\\.(\\d+)\\.", "lineas[$1].");
            } else {
                destino = switch (campo) {
                    case "costo adicional" -> "costoAdicional";
                    case "costo unitario" -> "lineas[0].costoUnitario";
                    case "varianteId" -> "lineas[0].varianteId";
                    case "cantidad" -> "lineas[0].cantidad";
                    case "seriales" -> "lineas[0].seriales";
                    default -> campo;
                };
            }
            if (resultado.getFieldError(destino) != null) return;
            try {
                resultado.rejectValue(destino, "negocio." + campo, mensaje);
            } catch (IllegalArgumentException ignorado) {
                resultado.reject("negocio." + campo, mensaje);
            }
        });
    }

    private String etiqueta(String estado) {
        return switch (estado) {
            case "BORRADOR" -> "borrador";
            case "PEDIDO" -> "pedido";
            case "RECIBIDO" -> "recibido";
            case "CANCELADO" -> "cancelado";
            case "PERDIDO" -> "perdido";
            case "ELIMINADO" -> "eliminado";
            default -> estado;
        };
    }
}
