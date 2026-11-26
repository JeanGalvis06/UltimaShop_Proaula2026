-- Etapa 1 y 5: catálogo producto/variante, lotes, unidades y sincronización de existencias.
-- V10 queda intacta. Los productos actuales se migran a una variante "cantidad"
-- conservando su identificador, precio, mínimo, costo y existencias.

CREATE TABLE variantes (
    id                  BIGSERIAL PRIMARY KEY,
    producto_id         BIGINT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    sku                 VARCHAR(60) NOT NULL,
    color               VARCHAR(120),
    version             VARCHAR(120),
    presentacion        VARCHAR(120) NOT NULL DEFAULT 'Individual',
    precio_sugerido     NUMERIC(14,2) NOT NULL CHECK (precio_sugerido >= 0),
    stock_minimo        INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
    seguimiento         VARCHAR(10) NOT NULL DEFAULT 'cantidad' CHECK (seguimiento IN ('cantidad', 'unidad')),
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_variantes_sku ON variantes (lower(sku));
CREATE INDEX idx_variantes_producto_id ON variantes(producto_id, id);

INSERT INTO variantes (producto_id, sku, color, version, presentacion,
                       precio_sugerido, stock_minimo, seguimiento, activo)
SELECT p.id,
       p.codigo,
       p.color,
       p.version,
       COALESCE(NULLIF(trim(p.presentacion), ''), 'Individual'),
       p.precio,
       p.stock_minimo,
       'cantidad',
       p.activo
FROM productos p;

CREATE TABLE lotes (
    id                  BIGSERIAL PRIMARY KEY,
    variante_id         BIGINT NOT NULL REFERENCES variantes(id) ON DELETE CASCADE,
    cantidad            INTEGER NOT NULL CHECK (cantidad > 0),
    restante            INTEGER NOT NULL CHECK (restante >= 0),
    costo_unitario      NUMERIC(14,2) NOT NULL CHECK (costo_unitario >= 0),
    costo_total         NUMERIC(16,2) NOT NULL CHECK (costo_total >= 0),
    costo_restante      NUMERIC(16,2) NOT NULL CHECK (costo_restante >= 0),
    origen              VARCHAR(20) NOT NULL CHECK (origen IN ('APERTURA', 'COMPRA', 'AJUSTE')),
    fecha               DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_lote_restante CHECK (restante <= cantidad),
    CONSTRAINT chk_lote_costo CHECK (costo_restante <= costo_total)
);

CREATE INDEX idx_lotes_fifo ON lotes(variante_id, fecha, created_at, id) WHERE restante > 0;
CREATE INDEX idx_lotes_variante_id ON lotes(variante_id, id DESC);

CREATE TABLE unidades_inventario (
    id                  BIGSERIAL PRIMARY KEY,
    variante_id         BIGINT NOT NULL REFERENCES variantes(id) ON DELETE CASCADE,
    lote_id             BIGINT NOT NULL REFERENCES lotes(id) ON DELETE CASCADE,
    serial              VARCHAR(120),
    estado              VARCHAR(12) NOT NULL DEFAULT 'DISPONIBLE'
                        CHECK (estado IN ('DISPONIBLE', 'RETIRADA')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_unidades_serial
    ON unidades_inventario(variante_id, lower(serial)) WHERE serial IS NOT NULL;
CREATE INDEX idx_unidades_variante_estado ON unidades_inventario(variante_id, estado, id);

ALTER TABLE movimientos_inventario
    ADD COLUMN variante_id BIGINT REFERENCES variantes(id) ON DELETE SET NULL,
    ADD COLUMN lote_id BIGINT REFERENCES lotes(id) ON DELETE SET NULL,
    ADD COLUMN compra_id BIGINT,
    ADD COLUMN costo NUMERIC(16,2),
    ADD COLUMN clase VARCHAR(30) DEFAULT 'ajuste_entrada';

CREATE TABLE movimiento_lotes (
    movimiento_id BIGINT NOT NULL REFERENCES movimientos_inventario(id) ON DELETE CASCADE,
    lote_id BIGINT NOT NULL REFERENCES lotes(id) ON DELETE CASCADE,
    cantidad INTEGER NOT NULL CHECK (cantidad <> 0),
    costo NUMERIC(16,2) NOT NULL,
    PRIMARY KEY (movimiento_id, lote_id)
);

UPDATE movimientos_inventario
SET clase = CASE tipo
    WHEN 'ENTRADA' THEN 'ajuste_entrada'
    WHEN 'AJUSTE' THEN CASE WHEN cambio >= 0 THEN 'ajuste_entrada' ELSE 'ajuste_salida' END
    WHEN 'SALIDA' THEN 'venta'
    ELSE 'ajuste'
END;

ALTER TABLE movimientos_inventario
    ADD CONSTRAINT chk_movimiento_clase CHECK (clase IN
        ('apertura', 'compra', 'ajuste_entrada', 'ajuste_salida', 'venta'));

-- Lote de apertura: reproduce exactamente el stock que ya tenía cada producto.
-- No crea un movimiento nuevo; los movimientos históricos se conservan tal cual.
INSERT INTO lotes (variante_id, cantidad, restante, costo_unitario,
                   costo_total, costo_restante, origen, fecha)
SELECT v.id,
       p.stock_actual,
       p.stock_actual,
       p.costo,
       p.stock_actual * p.costo,
       p.stock_actual * p.costo,
       'APERTURA',
       CURRENT_DATE
FROM variantes v
JOIN productos p ON p.id = v.producto_id
WHERE p.stock_actual > 0;

-- Los lotes son la fuente de existencias. productos.stock_actual sigue siendo
-- la caché que consumen las pantallas y el dashboard existentes.
CREATE OR REPLACE FUNCTION sincronizar_stock_producto() RETURNS trigger AS $$
DECLARE
    ids_variante BIGINT[];
BEGIN
    IF TG_OP = 'DELETE' THEN
        ids_variante := ARRAY[OLD.variante_id];
    ELSE
        ids_variante := ARRAY[NEW.variante_id];
    END IF;

    UPDATE productos p
       SET stock_actual = COALESCE((
               SELECT SUM(l.restante)
                 FROM lotes l
                 JOIN variantes v ON v.id = l.variante_id
                WHERE v.producto_id = p.id), 0),
           updated_at = now()
     WHERE p.id IN (SELECT v.producto_id FROM variantes v WHERE v.id = ANY(ids_variante));
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lotes_stock_producto
    AFTER INSERT OR UPDATE OR DELETE ON lotes
    FOR EACH ROW EXECUTE FUNCTION sincronizar_stock_producto();
