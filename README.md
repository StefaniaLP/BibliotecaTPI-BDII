# Sistema de Gestión de Biblioteca

**Trabajo Práctico Integrador — Bases de Datos II**  
Universidad Tecnológica Nacional (UTN) — Tecnicatura Universitaria en Programación a Distancia (TUPaD)  
**Alumna:** Stefania Peralta | **Año:** 2026

## 1. Descripción

Aplicación de consola desarrollada en Node.js y MongoDB Atlas para administrar libros, socios y préstamos de una biblioteca. Permite registrar, consultar, modificar, dar de baja lógicamente y reactivar registros, además de gestionar préstamos y devoluciones, preservando la consistencia de la información.

El proyecto incorpora validación de documentos, índices, transacciones, control de concurrencia y procedimientos de respaldo y restauración.

## 2. Tecnologías y requisitos

- Node.js 24 (versión utilizada durante el desarrollo: 24.20.0).
- npm y dependencias declaradas en `package.json`.
- JavaScript con ES Modules (`import` y `export`).
- MongoDB Atlas, clúster M0.
- Driver oficial de MongoDB para Node.js y dotenv.
- Windows PowerShell para los scripts de respaldo y restauración.
- MongoDB Database Tools (`mongodump` y `mongorestore`) disponibles en PATH.
- MongoDB Compass, recomendado para inspeccionar la base de datos.
- Conexión a Internet y acceso autorizado al clúster.

## 3. Arquitectura y estructura del proyecto

La aplicación utiliza una arquitectura cliente-servidor: el cliente de consola ejecutado en Node.js se comunica mediante el driver oficial con MongoDB Atlas, donde se almacenan los documentos. La lógica de negocio reside en el backend y la configuración de conexión se obtiene de variables de entorno.

```text
BibliotecaTPI-BDII/
├── config/
│   └── database.js
├── modules/
│   ├── libros.js
│   ├── socios.js
│   └── prestamos.js
├── utils/
│   └── entrada.js
├── app.js
├── backup.ps1
├── restore.ps1
├── cargar-config-backup.js
├── prueba-rollback.js
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
└── README.md
```

| Archivo | Responsabilidad |
|---|---|
| `app.js` | Menú principal y coordinación de módulos. |
| `config/database.js` | Conexión y cierre de conexión a MongoDB. |
| `modules/libros.js` | Gestión de libros. |
| `modules/socios.js` | Gestión de socios. |
| `modules/prestamos.js` | Gestión de préstamos y devoluciones. |
| `utils/entrada.js` | Lectura y validación de entradas de consola. |
| `backup.ps1` | Generación de respaldos. |
| `restore.ps1` | Restauración en una base independiente. |
| `cargar-config-backup.js` | Lectura de configuración para los scripts. |
| `prueba-rollback.js` | Prueba controlada de reversión de una transacción. |

Los directorios `node_modules/` y `resguardos_tpi/` se generan durante la instalación y el uso, respectivamente.

## 4. Instalación y configuración para la corrección

### 4.1. Instalar dependencias

Descomprimir el proyecto o descargar el repositorio. Abrir una terminal PowerShell en la carpeta raíz y ejecutar:

```powershell
npm install
```

### 4.2. Configurar las variables de entorno

Si no se recibió un archivo `.env` privado, crear uno a partir de la plantilla:

```powershell
Copy-Item .env.example .env
```

Completar el archivo con las credenciales de corrección entregadas por un canal privado autorizado:

```dotenv
MONGODB_URI="mongodb+srv://biblioteca_correccion:CONTRASENA@clusterbiblioteca.khczje8.mongodb.net/?retryWrites=true&w=majority&authSource=admin"
MONGODB_DB=biblioteca
MONGODB_RESTORE_URI="mongodb+srv://biblioteca_correccion:CONTRASENA@clusterbiblioteca.khczje8.mongodb.net/?retryWrites=true&w=majority&authSource=admin"
MONGODB_RESTORE_DB=biblioteca_restore
```

`CONTRASENA` es un marcador ficticio que debe reemplazarse por la contraseña real, codificada para URI si contiene caracteres especiales. Ambas URI utilizan el mismo usuario de corrección; las variables de nombre de base determinan el destino de cada operación.

### 4.3. Ejecutar la aplicación

```powershell
npm start
```

El sistema debe conectarse a `biblioteca` y mostrar el menú principal. Para finalizar, seleccionar la opción `0`.

## 5. Funcionalidades

| Opción principal | Funcionalidades |
|---|---|
| 1. Libros | Registrar, listar activos, buscar por ISBN, modificar, dar de baja, reactivar y listar inactivos. |
| 2. Socios | Registrar, listar activos, buscar por DNI, modificar, dar de baja, reactivar y listar inactivos. |
| 3. Préstamos | Registrar, listar vigentes, buscar por socio o libro, modificar fecha prevista, registrar devolución, listar devueltos, dar de baja registros históricos, reactivar y listar inactivos. |
| 0. Salir | Finalizar la aplicación. |

Las búsquedas de libros y socios utilizan ISBN y DNI, respectivamente. Las modificaciones y bajas de préstamos se identifican mediante su `_id` cuando corresponde.

## 6. Generación de backups

### 6.1. Verificar herramientas

```powershell
mongodump --version
mongorestore --version
```

### 6.2. Ejecutar el respaldo

Cerrar la aplicación y evitar escrituras concurrentes durante el respaldo para reducir el riesgo de inconsistencias entre colecciones.

```powershell
npm run backup
```

El script `backup.ps1` utiliza `mongodump`, toma la configuración del `.env` y genera una carpeta con fecha y hora mediante rutas relativas al proyecto.

```text
resguardos_tpi/
└── 2026-12-05_15-11-47/
    └── biblioteca/
        ├── libros.bson
        ├── libros.metadata.json
        ├── socios.bson
        ├── socios.metadata.json
        ├── prestamos.bson
        ├── prestamos.metadata.json
        └── prelude.json
```

Los archivos BSON contienen los documentos y los archivos de metadatos contienen información de las colecciones e índices. La estructura mostrada corresponde al respaldo experimental; los archivos auxiliares pueden variar según la herramienta y versión.

El script informa el resultado, la ruta, la cantidad de archivos, el tamaño y la duración. Solo deben utilizarse respaldos cuya ejecución haya finalizado correctamente.

## 7. Restauración de backups

La restauración se realiza exclusivamente en `biblioteca_restore`, preservando la base original `biblioteca`. El script verifica el nombre de la base destino y la presencia de los archivos BSON y de metadatos esperados.

### 7.1. Primera restauración

1. Verificar que `MONGODB_RESTORE_DB=biblioteca_restore` y que la URI de restauración tenga los permisos correspondientes.
2. Verificar que la base destino no exista o esté vacía, preferentemente sin colecciones previas.
3. Identificar la carpeta del backup generado en `resguardos_tpi`.
4. Ejecutar el comando utilizando el nombre exacto de esa carpeta:

```powershell
npm run restore -- FECHA_HORA_DEL_BACKUP
```

Ejemplo (solo si existe ese respaldo local):

```powershell
npm run restore -- 2026-12-05_15-11-47
```

5. Confirmar la operación ingresando `S` cuando el script lo solicite.
6. Verificar que la salida indique restauración exitosa y cero documentos fallidos.
7. Actualizar Compass y revisar `biblioteca_restore`.

### 7.2. Repetir una restauración

Considerando el alcance académico del presente Trabajo Práctico Integrador, se estableció un procedimiento de restauración sobre una base de datos independiente (`biblioteca_restore`), destinada exclusivamente a pruebas de recuperación.

Se decidió no utilizar el parámetro `--drop` de `mongorestore`, evitando eliminaciones automáticas y manteniendo el control explícito del operador sobre el procedimiento.

Antes de repetir una restauración:

1. Abrir MongoDB Compass con el usuario de corrección.
2. Cerrar cualquier aplicación que esté utilizando la base de datos destino.
3. Identificar la base `biblioteca_restore` y verificar que no contiene información que deba conservarse.
4. Eliminar manualmente **solo `biblioteca_restore`** mediante la opción Drop Database de Compass.
5. Ejecutar nuevamente el comando de restauración.

**Importante:** nunca eliminar la base de datos original `biblioteca`.

No es necesario eliminar el backup local, ya que puede reutilizarse. Si se desea generar un nuevo respaldo, ejecutar `npm run backup`; se creará una nueva carpeta con fecha y hora.

Si una restauración falla parcialmente, inspeccionar la base destino y aplicar el mismo procedimiento antes de reintentar.

En un entorno productivo, este procedimiento debería complementarse con mecanismos de recuperación más avanzados, controles de seguridad y protocolos de continuidad operativa.

## Conclusión

El sistema integra una aplicación cliente de consola con un servidor de base de datos NoSQL en la nube. La combinación de referencias, documentos embebidos, validadores, índices y transacciones permite administrar las entidades de la biblioteca y aplicar sus reglas de negocio. Los mecanismos de respaldo y restauración complementan la estrategia de integridad y recuperación de la información, con objetivos de continuidad definidos y limitaciones explícitas.

**Proyecto académico — Bases de Datos II — UTN 2026.**
