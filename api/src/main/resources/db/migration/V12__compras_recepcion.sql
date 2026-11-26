-- Etapa 2: pedidos de compra y recepción atómica.
-- Guardar un borrador o marcar un pedido NO cambia existencias. Solo la recepción
-- confirmada crea lotes, unidades y movimientos, y lo hace una sola vez.

CREATE TABLE compras (
    id                  BIGSERIAL PRIMARY KEY,
    clave_solicitud     UUID NOT NULL,
    payload_hash        VARCHAR(64) NOT NULL,
    proveedor           VARCHAR(120) NOT NULL,
    referencia          VARCHAR(120),
    fecha               DATE NOT NULL,
    costo_adicional     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (costo_adicional >= 0),
    estado              VARCHAR(12) NOT NULL DEFAULT 'BORRADOR'
                        CHECK (estado IN ('BORRADOR', 'PEDIDO', 'RECIBIDO', 'CANCELADO')),
    confirmada_en       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_compras_clave_solicitud UNIQUE (clave_solicitud)
);

CREATE TABLE compra_lineas (
    id                  BIGSERIAL PRIMARY KEY,
    compra_id           BIGINT NOT NULL REFERENCES compras(id) ON DELETE CASCADE,
    variante_id         BIGINT NOT NULL REFERENCES variantes(id) ON DELETE RESTRICT,
    cantidad            INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 10000),
    costo_unitario      NUMERIC(14,2) NOT NULL CHECK (costo_unitario > 0),
    seriales            JSONB NOT NULL DEFAULT '[]'::jsonb,
    CONSTRAINT uk_compra_linea UNIQUE (compra_id, variante_id)
);

ALTER TABLE lotes
    ADD COLUMN compra_linea_id BIGINT REFERENCES compra_lineas(id) ON DELETE SET NULL;

ALTER TABLE movimientos_inventario
    ADD CONSTRAINT fk_movimientos_compra_id FOREIGN KEY (compra_id)
    REFERENCES compras(id) ON DELETE SET NULL;

CREATE INDEX idx_compras_estado_fecha ON compras(estado, fecha DESC, id DESC);
CREATE INDEX idx_compra_lineas_compra_id ON compra_lineas(compra_id, id);
CREATE INDEX idx_lotes_compra_linea_id ON lotes(compra_linea_id) WHERE compra_linea_id IS NOT NULL;

-- Un pedido recibido no puede cambiar silenciosamente: su inventario ya fue creado.
CREATE OR REPLACE FUNCTION proteger_compra_recibida() RETURNS trigger AS $$
BEGIN
    IF OLD.estado = 'RECIBIDO' AND (
          NEW.proveedor IS DISTINCT FROM OLD.proveedor OR
          NEW.referencia IS DISTINCT FROM OLD.referencia OR
          NEW.fecha IS DISTINCT FROM OLD.fecha OR
          NEW.costo_adicional IS DISTINCT FROM OLD.costo_adicional OR
          NEW.payload_hash IS DISTINCT FROM OLD.payload_hash) THEN
        RAISE EXCEPTION 'Una compra recibida no se puede modificar.'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_proteger_compra_recibida
    BEFORE UPDATE ON compras
    FOR EACH ROW EXECUTE FUNCTION proteger_compra_recibida();

CREATE OR REPLACE FUNCTION impedir_cambio_lineas_recibidas() RETURNS trigger AS $$
DECLARE
    estado_actual VARCHAR(12);
BEGIN
    SELECT estado INTO estado_actual FROM compras WHERE id = COALESCE(NEW.compra_id, OLD.compra_id);
    IF estado_actual = 'RECIBIDO' THEN
        RAISE EXCEPTION 'Las líneas de una compra recibida no se pueden modificar.'
            USING ERRCODE = '23514';
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_proteger_lineas_recibidas
    BEFORE INSERT OR UPDATE OR DELETE ON compra_lineas
    FOR EACH ROW EXECUTE FUNCTION impedir_cambio_lineas_recibidas();

-- Nadie puede marcar una compra como recibida con SQL directo si no existen
-- el lote, las unidades (cuando aplica) y el movimiento de recepción.
CREATE OR REPLACE FUNCTION validar_recepcion_compra() RETURNS trigger AS $$
BEGIN
    IF NEW.estado = 'RECIBIDO' AND OLD.estado IS DISTINCT FROM 'RECIBIDO' THEN
        IF EXISTS (
            SELECT 1 FROM compra_lineas cl
            WHERE cl.compra_id = NEW.id
              AND NOT EXISTS (SELECT 1 FROM lotes l WHERE l.compra_linea_id = cl.id)) THEN
            RAISE EXCEPTION 'No se puede recibir la compra: faltan lotes de recepción.'
                USING ERRCODE = '23514';
        END IF;
        IF EXISTS (
            SELECT 1 FROM compra_lineas cl
            JOIN variantes v ON v.id = cl.variante_id
            WHERE cl.compra_id = NEW.id AND v.seguimiento = 'unidad'
              AND jsonb_array_length(cl.seriales) <> cl.cantidad) THEN
            RAISE EXCEPTION 'No se puede recibir la compra: faltan seriales o unidades.'
                USING ERRCODE = '23514';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM movimientos_inventario m WHERE m.compra_id = NEW.id) THEN
            RAISE EXCEPTION 'No se puede recibir la compra: falta el movimiento de recepción.'
                USING ERRCODE = '23514';
        END IF;
        NEW.confirmada_en := COALESCE(NEW.confirmada_en, now());
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validar_recepcion_compra
    BEFORE UPDATE OF estado ON compras
    FOR EACH ROW EXECUTE FUNCTION validar_recepcion_compra();
