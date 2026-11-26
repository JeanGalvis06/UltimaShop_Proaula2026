package com.ultimashop.comun;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

/** Reglas puras de importes: no necesitan PostgreSQL ni Testcontainers. */
class ImportesTest {

    @Test
    void aceptaDosDecimalesYRechazaRedondeoSilencioso() {
        assertEquals(new BigDecimal("1.23"), Importes.entrada(new BigDecimal("1.230"), "precio", Importes.MAX_UNITARIO));
        assertEquals(new BigDecimal("9999999999.99"),
                Importes.entrada(new BigDecimal("9999999999.99"), "precio", Importes.MAX_UNITARIO));
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> Importes.entrada(new BigDecimal("1.005"), "precio", Importes.MAX_UNITARIO))
                .getMessage().contains("dos decimales"));
    }

    @Test
    void aplicaElLimiteSegunLaColumna() {
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> Importes.entrada(new BigDecimal("10000000000"), "precio", Importes.MAX_UNITARIO))
                .getMessage().contains("límite"));
        assertEquals(new BigDecimal("10000000000.00"),
                Importes.entrada(new BigDecimal("10000000000"), "descuento", Importes.MAX_TOTAL));
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> Importes.entrada(new BigDecimal("-1"), "precio", Importes.MAX_UNITARIO))
                .getMessage().contains("negativo"));
    }

    @Test
    void limitaSubtotalesYTotalesAntesDePersistir() {
        assertEquals(new BigDecimal("3000.00"),
                Importes.subtotal(new BigDecimal("1000.00"), 3, "subtotal"));
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> Importes.subtotal(new BigDecimal("500000000000.00"), 3, "subtotal"))
                .getMessage().contains("límite"));
        assertEquals(new BigDecimal("999999999999.99"),
                Importes.suma(new BigDecimal("999999999999.98"), new BigDecimal("0.01"), "total"));
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> Importes.suma(new BigDecimal("999999999999.99"), new BigDecimal("0.01"), "total"))
                .getMessage().contains("límite"));
    }
}
