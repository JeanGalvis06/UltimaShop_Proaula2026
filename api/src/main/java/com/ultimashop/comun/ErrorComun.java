package com.ultimashop.comun;

import java.util.Map;

import org.springframework.http.HttpStatus;

/**
 * Error de reglas de negocio que puede convertirse en una respuesta JSON comprensible.
 */
public abstract class ErrorComun extends RuntimeException {

    private final HttpStatus status;
    private final Map<String, String> campos;

    protected ErrorComun(HttpStatus status, String mensaje) {
        this(status, mensaje, Map.of());
    }

    protected ErrorComun(HttpStatus status, String mensaje, Map<String, String> campos) {
        super(mensaje);
        this.status = status;
        this.campos = campos == null ? Map.of() : Map.copyOf(campos);
    }

    public HttpStatus getStatus() {
        return status;
    }

    /** Campos con error, cuando la regla de negocio puede asociarse a uno. */
    public Map<String, String> getCampos() {
        return campos;
    }
}
