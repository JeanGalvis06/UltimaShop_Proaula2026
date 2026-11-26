-- Anulación de ventas: el historial permanece, el estado pasa a ANULADA y el stock se devuelve.
-- No se publica un evento nuevo: VentaRegistrada v1 conserva su contrato.
ALTER TABLE ventas
    DROP CONSTRAINT IF EXISTS chk_venta_estado,
    ADD COLUMN anulada_en TIMESTAMPTZ,
    ADD COLUMN anulada_por VARCHAR(100),
    ADD COLUMN motivo_anulacion VARCHAR(300);

ALTER TABLE ventas
    ADD CONSTRAINT chk_venta_estado CHECK (estado IN ('CONFIRMADA', 'ANULADA')),
    ADD CONSTRAINT chk_venta_anulada
        CHECK (estado <> 'ANULADA' OR (anulada_en IS NOT NULL AND anulada_por IS NOT NULL));

-- La reversa se distingue de la salida original para no confundir los reportes de movimientos.
ALTER TABLE movimientos_inventario
    DROP CONSTRAINT IF EXISTS chk_movimiento_clase,
    ADD CONSTRAINT chk_movimiento_clase CHECK (clase IN
        ('apertura', 'compra', 'ajuste_entrada', 'ajuste_salida', 'venta', 'venta_reversa'));

-- Las unidades retiradas se identifican para poder devolver exactamente las mismas.
ALTER TABLE unidades_inventario
    ADD COLUMN venta_id BIGINT REFERENCES ventas(id);

CREATE INDEX idx_unidades_venta_id
    ON unidades_inventario(venta_id) WHERE venta_id IS NOT NULL;
