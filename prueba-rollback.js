import {
    conectarBD,
    cerrarBD
} from "./config/database.js";

async function main() {
    let session;

    try {
        const db = await conectarBD();

        const libros = db.collection("libros");
        const prestamos = db.collection("prestamos");

        const isbn = "9780451524935";

        console.log("================================");
        console.log("      PRUEBA DE ROLLBACK");
        console.log("================================");

        const libroAntes = await libros.findOne({
            isbn,
            activo: true,
            disponible: true
        });

        if (!libroAntes) {
            console.log("No se encontró un libro disponible.");
            return;
        }

        const filtroPrestamos = {
            libroId: libroAntes._id,
            estado: "activo",
            activo: true
        };

        const prestamosAntes = await prestamos.countDocuments(
            filtroPrestamos
        );

        if (prestamosAntes !== 0) {
            console.log("El libro tiene préstamos pendientes.");
            return;
        }

        console.log("\n=== ESTADO INICIAL ===");
        console.log("Libro:", libroAntes.titulo);
        console.log("Disponible:", libroAntes.disponible);
        console.log("UpdatedAt:", libroAntes.updatedAt);
        console.log("Préstamos vigentes:", prestamosAntes);

        session = db.client.startSession();

        const errorIntencional = new Error(
            "Error intencional para comprobar el rollback."
        );

        try {
            await session.withTransaction(async () => {

                const resultado = await libros.updateOne(
                    {
                        _id: libroAntes._id,
                        activo: true,
                        disponible: true
                    },
                    {
                        $set: {
                            disponible: false,
                            updatedAt: new Date()
                        }
                    },
                    { session }
                );

                if (resultado.modifiedCount !== 1) {
                    throw new Error(
                        "No se pudo modificar el libro."
                    );
                }

                const libroDurante = await libros.findOne(
                    { _id: libroAntes._id },
                    { session }
                );

                console.log("\n=== DURANTE LA TRANSACCIÓN ===");
                console.log(
                    "Disponible:",
                    libroDurante.disponible
                );
                console.log(
                    "UpdatedAt:",
                    libroDurante.updatedAt
                );

                // Provocar un error antes del commit
                throw errorIntencional;
            });

            throw new Error(
                "La transacción no debía confirmarse."
            );

        } catch (error) {
            if (error !== errorIntencional) {
                throw error;
            }

            console.log("\n=== ERROR CONTROLADO ===");
            console.log(error.message);
        }

        const libroDespues = await libros.findOne({
            _id: libroAntes._id
        });

        const prestamosDespues = await prestamos.countDocuments(
            filtroPrestamos
        );

        console.log("\n=== DESPUÉS DEL ROLLBACK ===");
        console.log("Disponible:", libroDespues.disponible);
        console.log("UpdatedAt:", libroDespues.updatedAt);
        console.log("Préstamos vigentes:", prestamosDespues);

        const disponibilidadRestaurada =
            libroDespues.disponible === libroAntes.disponible;

        const fechaRestaurada =
            libroDespues.updatedAt.getTime() ===
            libroAntes.updatedAt.getTime();

        const prestamosSinCambios =
            prestamosAntes === prestamosDespues;

        if (
            disponibilidadRestaurada &&
            fechaRestaurada &&
            prestamosSinCambios
        ) {
            console.log("\nRESULTADO: ROLLBACK EXITOSO.");
            console.log("Los cambios fueron revertidos.");
        } else {
            console.log("\nRESULTADO: PRUEBA FALLIDA.");
            process.exitCode = 1;
        }

    } catch (error) {
        console.error("Error:", error.message);
        process.exitCode = 1;

    } finally {
        if (session) {
            await session.endSession();
        }

        await cerrarBD();

        console.log("\nConexión finalizada.");
    }
}

main();