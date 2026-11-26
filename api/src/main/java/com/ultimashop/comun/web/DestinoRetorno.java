package com.ultimashop.comun.web;

/** Resuelve destinos de retorno locales sin permitir redirecciones abiertas. */
public final class DestinoRetorno {

    private DestinoRetorno() {
    }

    public static String resolver(String destino, String porDefecto) {
        if (destino == null || destino.isBlank()) {
            return porDefecto;
        }
        if (!destino.startsWith("/") || destino.startsWith("//") || destino.contains("\\")
                || destino.contains("\r") || destino.contains("\n")) {
            return porDefecto;
        }
        return destino;
    }
}
