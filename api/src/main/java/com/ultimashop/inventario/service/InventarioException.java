package com.ultimashop.inventario.service;

import java.util.Map;

import org.springframework.http.HttpStatus;

import com.ultimashop.comun.ErrorComun;

public class InventarioException extends ErrorComun {

    public InventarioException(HttpStatus status, String mensaje) {
        super(status, mensaje);
    }

    private InventarioException(HttpStatus status, String mensaje, Map<String, String> campos) {
        super(status, mensaje, campos);
    }

    public static InventarioException noEncontrado(Long id) {
        return new InventarioException(HttpStatus.NOT_FOUND,
                "No existe un producto con el identificador " + id + ".");
    }

    public static InventarioException conflicto(String mensaje) {
        return new InventarioException(HttpStatus.CONFLICT, mensaje);
    }

    /** Conflicto asociado a un campo del formulario, para mostrarlo junto al input. */
    public static InventarioException conflicto(String campo, String mensaje) {
        return new InventarioException(HttpStatus.CONFLICT, mensaje, Map.of(campo, mensaje));
    }

    public static InventarioException invalido(String mensaje) {
        return new InventarioException(HttpStatus.BAD_REQUEST, mensaje);
    }
}
