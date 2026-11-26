-- Perfil editable y roles vigentes: solo ADMIN y EMPRENDEDOR.
-- Se conservan cuentas y contraseñas: OPERADOR pasa a EMPRENDEDOR.
UPDATE app_users SET rol = 'ROLE_EMPRENDEDOR' WHERE rol = 'ROLE_OPERADOR';

-- Celular opcional del perfil; el correo sigue siendo un dato de registro no editable.
ALTER TABLE app_users ADD COLUMN telefono VARCHAR(30);

ALTER TABLE app_users
    ADD CONSTRAINT ck_app_users_rol CHECK (rol IN ('ROLE_ADMIN', 'ROLE_EMPRENDEDOR'));
