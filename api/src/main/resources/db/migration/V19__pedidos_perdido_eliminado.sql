-- Pedidos: borrado lógico de borradores y estado terminal PERDIDO.
-- PERDIDO no crea lotes, unidades ni movimientos; ELIMINADO conserva el historial oculto.
ALTER TABLE compras
    DROP CONSTRAINT IF EXISTS compras_estado_check;

ALTER TABLE compras
    ADD CONSTRAINT compras_estado_check
        CHECK (estado IN ('BORRADOR', 'PEDIDO', 'RECIBIDO', 'CANCELADO', 'PERDIDO', 'ELIMINADO')),
    ADD COLUMN perdida_en TIMESTAMPTZ,
    ADD COLUMN eliminada_en TIMESTAMPTZ;
