package com.ultimashop.servicios.service;
import java.time.LocalDate;
public enum Periodicidad {
    DIARIA, SEMANAL, MENSUAL, ANUAL;
    public static Periodicidad desde(String valor) {
        try {return valueOf(valor==null ? "MENSUAL" : valor.trim().toUpperCase(java.util.Locale.ROOT));}
        catch(IllegalArgumentException e){throw ServicioException.invalido("periodicidad","Selecciona diaria, semanal, mensual o anual.");}
    }
    public LocalDate siguiente(LocalDate fecha){return switch(this){
        case DIARIA->fecha.plusDays(1);case SEMANAL->fecha.plusWeeks(1);
        case MENSUAL->fecha.plusMonths(1);case ANUAL->fecha.plusYears(1);};}
}
