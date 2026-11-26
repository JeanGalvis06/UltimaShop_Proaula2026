-- Los comprobantes/ventas anteriores se conservan. Rentas nuevas tienen historial propio.
ALTER TABLE servicios ADD COLUMN periodicidad VARCHAR(12) NOT NULL DEFAULT 'MENSUAL'
    CHECK (periodicidad IN ('DIARIA','SEMANAL','MENSUAL','ANUAL'));
CREATE TABLE suscripciones (
    id BIGSERIAL PRIMARY KEY,
    clave_solicitud UUID NOT NULL UNIQUE,
    solicitud_hash VARCHAR(64) NOT NULL,
    servicio_id BIGINT NOT NULL REFERENCES servicios(id),
    cliente VARCHAR(120) NOT NULL,
    contacto VARCHAR(254),
    importe NUMERIC(12,2) NOT NULL CHECK (importe >= 0),
    periodicidad VARCHAR(12) NOT NULL CHECK (periodicidad IN ('DIARIA','SEMANAL','MENSUAL','ANUAL')),
    inicio DATE NOT NULL,
    vencimiento DATE NOT NULL CHECK (vencimiento > inicio),
    estado VARCHAR(12) NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA','CANCELADA')),
    usuario_id BIGINT REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE renovaciones_suscripcion (
    id BIGSERIAL PRIMARY KEY,
    suscripcion_id BIGINT NOT NULL REFERENCES suscripciones(id),
    clave_solicitud UUID NOT NULL UNIQUE,
    inicio DATE NOT NULL,
    vencimiento DATE NOT NULL CHECK (vencimiento > inicio),
    importe NUMERIC(12,2) NOT NULL CHECK (importe >= 0),
    usuario_id BIGINT REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_suscripciones_vencimiento ON suscripciones(estado,vencimiento);
