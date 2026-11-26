-- Campos opcionales del catálogo detallado. Los productos existentes siguen
-- vigentes: solo reciben la presentación por defecto y conservan los demás
-- valores como opcionales (NULL).
ALTER TABLE productos
    ADD COLUMN categoria    VARCHAR(120),
    ADD COLUMN marca        VARCHAR(120),
    ADD COLUMN modelo       VARCHAR(120),
    ADD COLUMN color        VARCHAR(120),
    ADD COLUMN version      VARCHAR(120),
    ADD COLUMN presentacion VARCHAR(120) NOT NULL DEFAULT 'Individual';
