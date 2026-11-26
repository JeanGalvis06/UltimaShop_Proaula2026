# Actividad 1 Preparar el proyecto base

Lee AGENTS.md y revisa C:\Jean_Project\Proaula_2026 antes de modificar archivos. Trabajaremos únicamente la parte de Jean.

Objetivo de esta actividad: dejar un proyecto base Java/Spring Boot compilable en api/, con configuración clara de PostgreSQL y una página inicial local. Todavía no construir los módulos comerciales completos ni el worker, Docker o pipeline.

1. Comprueba java -version, javac -version, mvn -version y JAVA_HOME. Confirma qué JDK usa Maven; no deduzcas su versión solo de la ruta de java.exe. Revisa si existe Java 21. Si falta, explica el problema y pide aprobación antes de instalar. Si está, usa configuración temporal de sesión; no cambies el sistema permanentemente.
2. Consulta documentación oficial para elegir una versión estable de Spring Boot compatible con Java 21. Registra la versión exacta elegida y evita snapshots.
3. Crea api/ con Maven Wrapper, grupo com.ultimashop, paquete com.ultimashop y nombre ultima-shop-api. Dependencias mínimas: web MVC, validación, Thymeleaf, JPA, PostgreSQL, Flyway (incluido soporte PostgreSQL según la versión) y Actuator. No añadir Lombok, seguridad, RabbitMQ ni frontend separado en esta actividad.
4. Configura conexión por variables DB_URL, DB_USER y DB_PASSWORD, puerto local por defecto 8080 y ddl-auto=validate. Documenta valores de ejemplo y crea .gitignore que excluya secretos y resultados de compilación. No incluir contraseña real ni credenciales predeterminadas de producción.
5. Revisa si PostgreSQL está disponible. No instalarlo o crear servicios del sistema sin aprobación. Si ya hay una instancia, solicita solo los datos faltantes para una base nueva de pruebas; no modificar bases ajenas. Usa Flyway sin tablas comerciales todavía. Indica claramente si falta la base para poder arrancar.
6. Añade una página inicial sencilla de Ultima Shop con los nombres Dashboard, Ventas, Inventario, Servicios y Movimientos; marca lo pendiente sin simular funcionalidades. Expón únicamente información de salud en /actuator/health, sin secretos.
7. Crea README con requisitos y comandos PowerShell para compilar, configurar conexión y ejecutar en Windows. Documenta lo que realmente funcionó y lo que falta.
8. Compila con Maven Wrapper y ejecuta las pruebas disponibles. No ocultes fallos de conexión ni deshabilites pruebas para declarar éxito. Verifica la página y salud si hay PostgreSQL configurado. No crear commits ni push en esta actividad.

Al terminar, entrega un resumen corto: estructura creada, versiones, comprobaciones realizadas, instrucciones para Jean y pendientes. Detente antes de implementar Inventario: esa será la actividad 2.
