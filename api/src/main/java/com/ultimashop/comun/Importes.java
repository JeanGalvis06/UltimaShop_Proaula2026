package com.ultimashop.comun;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Límites y escala compartidos por REST, web y formularios. Las columnas de
 * precio unitario son NUMERIC(12,2); los subtotales y totales, NUMERIC(14,2).
 * La entrada del usuario se valida: nunca se redondea silenciosamente.
 */
public final class Importes {

    public static final BigDecimal MAX_UNITARIO = new BigDecimal("9999999999.99");
    public static final BigDecimal MAX_TOTAL = new BigDecimal("999999999999.99");

    private Importes() {
    }

    public static BigDecimal entrada(BigDecimal valor, String etiqueta, BigDecimal maximo) {
        if (valor == null) {
            throw new IllegalArgumentException("El " + etiqueta + " es obligatorio.");
        }
        if (valor.signum() < 0) {
            throw new IllegalArgumentException("El " + etiqueta + " no puede ser negativo.");
        }
        if (valor.compareTo(maximo) > 0) {
            throw new IllegalArgumentException("El " + etiqueta + " supera el límite permitido.");
        }
        if (valor.stripTrailingZeros().scale() > 2) {
            throw new IllegalArgumentException("El " + etiqueta + " admite máximo dos decimales.");
        }
        return valor.setScale(2, RoundingMode.UNNECESSARY);
    }

    public static BigDecimal subtotal(BigDecimal precio, int cantidad, String etiqueta) {
        BigDecimal resultado = precio.multiply(BigDecimal.valueOf(cantidad));
        if (resultado.compareTo(MAX_TOTAL) > 0) {
            throw new IllegalArgumentException("El " + etiqueta + " supera el límite permitido.");
        }
        return resultado.setScale(2, RoundingMode.UNNECESSARY);
    }

    public static BigDecimal suma(BigDecimal actual, BigDecimal sumando, String etiqueta) {
        BigDecimal resultado = actual.add(sumando);
        if (resultado.compareTo(MAX_TOTAL) > 0) {
            throw new IllegalArgumentException("El " + etiqueta + " supera el límite permitido.");
        }
        return resultado.setScale(2, RoundingMode.UNNECESSARY);
    }
}
