import java.nio.file.*;
import java.math.*;
import java.util.*;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.ultimashop.dashboard.domain.ResumenDashboard;
import com.ultimashop.dashboard.web.DashboardPresentacion;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.StringTemplateResolver;
import org.thymeleaf.context.Context;
import org.thymeleaf.context.IExpressionContext;
import org.thymeleaf.linkbuilder.StandardLinkBuilder;

public class DashboardProof {
    static void verificar(boolean condicion, String mensaje) {
        if (!condicion) throw new AssertionError(mensaje);
    }
    public static void main(String[] args) throws Exception {
        Path carpeta = Path.of(args[0]);
        String html = Files.readString(carpeta.resolve("propuesta/api/src/main/resources/templates/dashboard/index.html"))
                .replaceAll("\\s+th:replace=\"[^\"]*\"", "");
        var engine = new SpringTemplateEngine();
        var resolver = new StringTemplateResolver();
        resolver.setTemplateMode("HTML");resolver.setCacheable(false);
        engine.setTemplateResolver(resolver);
        engine.setLinkBuilder(new StandardLinkBuilder() {
            @Override protected String computeContextPath(IExpressionContext context, String base,
                                                          Map<String,Object> parameters) { return ""; }
        });
        var mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        int casos=0;
        for (String nombre : List.of("vacio", "normal", "perdida", "importes-grandes")) {
            var resumen = mapper.readValue(carpeta.resolve("verificacion/"+nombre+".json").toFile(), ResumenDashboard.class);
            var vista = DashboardPresentacion.desde(resumen);
            verificar(vista.porcentajeProductos().signum() >= 0 && vista.porcentajeProductos().compareTo(new BigDecimal("100")) <= 0,"porcentaje fuera de rango");
            if (nombre.equals("vacio")) {
                verificar(vista.ticketPromedio().signum()==0,"división por cero");
                verificar(!vista.margenRepresentable(),"dona sin ventas");
            }
            if (nombre.equals("normal")) {
                verificar(vista.ticketPromedio().compareTo(new BigDecimal("2750"))==0,"ticket neto incorrecto");
                verificar(vista.brutoHoy().compareTo(new BigDecimal("6000"))==0,"base bruta incorrecta");
                verificar(vista.maxVenta().compareTo(new BigDecimal("5500"))==0,"máximo incorrecto");
            }
            if (nombre.equals("perdida")) verificar(!vista.margenRepresentable(),"pérdida dibujada como dona positiva");
            var ctx = new Context(Locale.forLanguageTag("es-CO"));
            ctx.setVariable("resumen",resumen);ctx.setVariable("dashboardVista",vista);
            String resultado = engine.process(html,ctx);
            verificar(!resultado.contains("NaN") && !resultado.contains("Infinity"),"valor gráfico inválido");
            Files.writeString(carpeta.resolve("verificacion/"+nombre+"-render.html"),resultado);
            casos++;
        }
        Class<?> prueba = Class.forName("com.ultimashop.dashboard.ResumenDashboardDescuentoTest");
        var constructor = prueba.getDeclaredConstructor();constructor.setAccessible(true);
        var metodo = prueba.getDeclaredMethod("ingresosDelDiaUsanTotalConfirmadoYComposicionConservaBruto");
        metodo.setAccessible(true);metodo.invoke(constructor.newInstance());
        System.out.println("OK: "+casos+" escenarios Java + render Thymeleaf real del fragmento y 1 regresión de descuento con Mockito. No valida layout web ni sec:authorize.");
    }
}
