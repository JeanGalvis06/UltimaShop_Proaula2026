package com.ultimashop.tienda;

import java.util.Map;

import org.springframework.http.HttpStatus;

import com.ultimashop.comun.ErrorComun;

/** Errores de reglas de negocio del catálogo extendido, compras y costos. */
public class TiendaException extends ErrorComun {

    public TiendaException(HttpStatus status, String mensaje) {
        super(status, mensaje);
    }

    public TiendaException(HttpStatus status, String mensaje, Map<String, String> campos) {
        super(status, mensaje, campos);
    }

    public static TiendaException invalido(String mensaje) {
        return new TiendaException(HttpStatus.BAD_REQUEST, mensaje);
    }

    public static TiendaException invalido(String campo, String mensaje) {
        return new TiendaException(HttpStatus.BAD_REQUEST, mensaje, Map.of(campo, mensaje));
    }

    public static TiendaException noEncontrado(String mensaje) {
        return new TiendaException(HttpStatus.NOT_FOUND, mensaje);
    }

    public static TiendaException conflicto(String mensaje) {
        return new TiendaException(HttpStatus.CONFLICT, mensaje);
    }

    public static TiendaException conflicto(String campo, String mensaje) {
        return new TiendaException(HttpStatus.CONFLICT, mensaje, Map.of(campo, mensaje));
    }
}
