import {
    conectarBD,
    cerrarBD
} from "./config/database.js";

import {
    leerEntero,
    cerrarEntrada
} from "./utils/entrada.js";

import { menuLibros } from "./modules/libros.js";
import { menuSocios } from "./modules/socios.js";
import { menuPrestamos } from "./modules/prestamos.js";

// Función principal
async function main() {
    try {
        const db = await conectarBD();

        await db.command({ ping: 1 });

        console.log("Conexión exitosa con MongoDB Atlas.");
        console.log(`Base de datos: ${db.databaseName}`);

        let opcion;

        do {
            console.log("\n========================================");
            console.log("   SISTEMA DE GESTIÓN DE BIBLIOTECA");
            console.log("========================================");
            console.log("1. Gestión de libros");
            console.log("2. Gestión de socios");
            console.log("3. Gestión de préstamos");
            console.log("0. Salir");

            opcion = await leerEntero(
                "\nSeleccione una opción: ",
                0,
                3
            );

            switch (opcion) {
                case 1:
                    await menuLibros(db);
                    break;

                case 2:
                    await menuSocios(db);
                    break;

                case 3:
                    await menuPrestamos(db);
                    break;

                case 0:
                    console.log("\nFinalizando aplicación...");
                    break;
            }

        } while (opcion !== 0);

    } catch (error) {
        console.error("Error:", error.message);

        process.exitCode = 1;

    } finally {
        cerrarEntrada();

        await cerrarBD();

        console.log("Conexión finalizada.");
    }
}

main();