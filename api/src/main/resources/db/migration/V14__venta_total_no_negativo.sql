-- Refuerzo applied-after: V13 ya quedó registrado con el checksum original.
-- Se añade una migración nueva en lugar de reescribir una migración aplicada.
ALTER TABLE ventas DROP CONSTRAINT IF EXISTS chk_venta_totales;
ALTER TABLE ventas
    ADD CONSTRAINT chk_venta_totales
    CHECK (total >= 0 AND total = total_productos + total_servicios - descuento);
