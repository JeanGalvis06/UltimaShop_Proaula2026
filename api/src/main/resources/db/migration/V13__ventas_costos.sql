-- Etapa 3: cliente, referencia, descuento, costo de lo vendido y ganancia.
-- El contrato del evento VentaRegistrada v1 NO cambia: el outbox sigue publicando
-- solamente eventId, eventType, schemaVersion, occurredAt, ventaId, totales y moneda.

ALTER TABLE ventas
    ADD COLUMN cliente VARCHAR(120),
    ADD COLUMN referencia VARCHAR(120),
    ADD COLUMN descuento NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
    ADD COLUMN costo_total NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (costo_total >= 0),
    ADD COLUMN ganancia NUMERIC(16,2) NOT NULL DEFAULT 0,
    ADD COLUMN costo_registrado BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE ventas DROP CONSTRAINT IF EXISTS chk_venta_totales;
ALTER TABLE ventas
    ADD CONSTRAINT chk_venta_totales
    CHECK (total = total_productos + total_servicios - descuento);

ALTER TABLE venta_detalles
    ADD COLUMN variante_id BIGINT REFERENCES variantes(id) ON DELETE SET NULL,
    ADD COLUMN lote_id BIGINT REFERENCES lotes(id) ON DELETE SET NULL,
    ADD COLUMN costo_unitario NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (costo_unitario >= 0),
    ADD COLUMN costo_subtotal NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (costo_subtotal >= 0);

CREATE INDEX idx_ventas_cliente ON ventas(cliente) WHERE cliente IS NOT NULL;
CREATE INDEX idx_venta_detalles_variante_id ON venta_detalles(variante_id) WHERE variante_id IS NOT NULL;
