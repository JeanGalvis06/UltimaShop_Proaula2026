-- Requisito 2026-11-26: conservar cuentas y contraseñas; solo admin administra usuarios.
UPDATE app_users SET rol = CASE WHEN username = 'admin' THEN 'ROLE_ADMIN' ELSE 'ROLE_EMPRENDEDOR' END,
    nombre = CASE WHEN username = 'admin' THEN 'Admin Demo' ELSE nombre END,
    sesiones_invalidas_desde = now();
CREATE UNIQUE INDEX uq_administrador_unico ON app_users (rol) WHERE rol = 'ROLE_ADMIN';
