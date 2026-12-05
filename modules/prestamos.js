import { ObjectId } from "mongodb";

import {
    leerTextoObligatorio,
    leerEntero,
    confirmar,
    pausar
} from "../utils/entrada.js";

// Obtener un ObjectId válido
async function leerIdPrestamo() {
    while (true) {
        const id = await leerTextoObligatorio(
            "ID del préstamo: "
        );

        if (/^[a-fA-F0-9]{24}$/.test(id)) {
            return new ObjectId(id);
        }

        console.log("Error: ObjectId inválido.");
    }
}

// Calcular una fecha sumando días
function sumarDias(fecha, dias) {
    const nuevaFecha = new Date(fecha);

    nuevaFecha.setUTCDate(
        nuevaFecha.getUTCDate() + dias
    );

    return nuevaFecha;
}

// Formatear fecha para mostrar por consola
function formatearFecha(fecha) {
    if (!fecha) {
        return "-";
    }

    return new Date(fecha).toLocaleDateString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "America/Argentina/Cordoba"
    });
}

// Registrar préstamo
export async function registrarPrestamo(db) {
    console.log("\n=== REGISTRAR PRÉSTAMO ===");

    const libros = db.collection("libros");
    const socios = db.collection("socios");
    const prestamos = db.collection("prestamos");

    const isbn = await leerTextoObligatorio(
        "ISBN del libro: "
    );

    const libro = await libros.findOne({
        isbn,
        activo: true
    });

    if (!libro) {
        console.log("Libro activo no encontrado.");
        return;
    }

    if (!libro.disponible) {
        console.log("El libro no está disponible.");
        return;
    }

    const prestamoPendiente = await prestamos.findOne({
        libroId: libro._id,
        estado: "activo",
        activo: true
    });

    if (prestamoPendiente) {
        console.log("El libro ya tiene un préstamo pendiente.");
        return;
    }

    const dni = await leerTextoObligatorio(
        "DNI del socio: "
    );

    const socio = await socios.findOne({
        dni,
        activo: true
    });

    if (!socio) {
        console.log("Socio activo no encontrado.");
        return;
    }

    const dias = await leerEntero(
        "Cantidad de días del préstamo (1 a 30): ",
        1,
        30
    );

    const fechaActual = new Date();

    const fechaPrevista = sumarDias(
        fechaActual,
        dias
    );

    console.log("\n=== DATOS DEL PRÉSTAMO ===");
    console.log(`Libro: ${libro.titulo}`);
    console.log(`Socio: ${socio.nombre} ${socio.apellidos}`);
    console.log(`Fecha: ${formatearFecha(fechaActual)}`);
    console.log(
        `Devolución prevista: ${formatearFecha(fechaPrevista)}`
    );

    const confirmado = await confirmar(
        "¿Confirma el préstamo?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const nuevoPrestamo = {
        libroId: libro._id,
        socioId: socio._id,
        fechaPrestamo: fechaActual,
        devolucion: {
            fechaPrevista,
            fechaReal: null
        },
        estado: "activo",
        activo: true,
        createdAt: fechaActual,
        updatedAt: fechaActual
    };

    // Ejecutar las operaciones relacionadas
    // dentro de una transacción.
    const session = db.client.startSession();

    try {
        await session.withTransaction(async () => {

            // Verificar nuevamente el socio.
            // La escritura permite detectar conflictos
            // con otras modificaciones del mismo socio.
            const resultadoSocio = await socios.updateOne(
                {
                    _id: socio._id,
                    activo: true
                },
                {
                    $set: {
                        updatedAt: new Date()
                    }
                },
                { session }
            );

            if (resultadoSocio.matchedCount === 0) {
                throw new Error(
                    "El socio ya no se encuentra activo."
                );
            }

            // Reservar el libro únicamente si continúa disponible
            const resultadoLibro = await libros.updateOne(
                {
                    _id: libro._id,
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

            if (resultadoLibro.matchedCount === 0) {
                throw new Error(
                    "El libro ya no está disponible."
                );
            }

            // Verificar préstamos pendientes
            const pendiente = await prestamos.findOne(
                {
                    libroId: libro._id,
                    estado: "activo",
                    activo: true
                },
                { session }
            );

            if (pendiente) {
                throw new Error(
                    "El libro ya tiene un préstamo pendiente."
                );
            }

            await prestamos.insertOne(
                nuevoPrestamo,
                { session }
            );

        });

        console.log("Préstamo registrado correctamente.");
        console.log("El libro ahora está prestado.");

    } finally {
        await session.endSession();
    }
}

// Obtener préstamos junto con sus libros y socios
async function obtenerPrestamos(db, filtro) {
    return await db.collection("prestamos")
        .aggregate([
            {
                $match: filtro
            },
            {
                $lookup: {
                    from: "libros",
                    localField: "libroId",
                    foreignField: "_id",
                    as: "libro"
                }
            },
            {
                $unwind: {
                    path: "$libro",
                    preserveNullAndEmptyArrays: true
                }
            },
            {
                $lookup: {
                    from: "socios",
                    localField: "socioId",
                    foreignField: "_id",
                    as: "socio"
                }
            },
            {
                $unwind: {
                    path: "$socio",
                    preserveNullAndEmptyArrays: true
                }
            },
            {
                $sort: {
                    fechaPrestamo: -1
                }
            }
        ])
        .toArray();
}

// Mostrar préstamos en formato de ficha
function mostrarPrestamos(prestamos) {
    if (prestamos.length === 0) {
        console.log("No se encontraron préstamos.");
        return;
    }

    console.log(`\nTotal de préstamos: ${prestamos.length}`);

    prestamos.forEach((prestamo, index) => {

        const nombreSocio = prestamo.socio
            ? `${prestamo.socio.nombre} ${prestamo.socio.apellidos}`
            : "No encontrado";

        console.log("\n" + "=".repeat(60));
        console.log(`PRÉSTAMO N.º ${index + 1}`);
        console.log("=".repeat(60));

        console.log(`ID          : ${prestamo._id}`);
        console.log(`ISBN        : ${prestamo.libro?.isbn || "-"}`);
        console.log(`Libro       : ${prestamo.libro?.titulo || "No encontrado"}`);
        console.log(`DNI         : ${prestamo.socio?.dni || "-"}`);
        console.log(`Socio       : ${nombreSocio}`);

        console.log(
            `Préstamo    : ${formatearFecha(prestamo.fechaPrestamo)}`
        );

        console.log(
            `Vencimiento : ${formatearFecha(prestamo.devolucion.fechaPrevista)}`
        );

        console.log(
            `Devolución  : ${prestamo.devolucion.fechaReal
                ? formatearFecha(prestamo.devolucion.fechaReal)
                : "Pendiente"}`
        );

        console.log(
            `Estado      : ${prestamo.estado.toUpperCase()}`
        );

        console.log(
            `Registro    : ${prestamo.activo ? "Activo" : "Inactivo"}`
        );
    });

    console.log("=".repeat(60));
}

// Listar préstamos vigentes
export async function listarPrestamosActivos(db) {
    console.log("\n=== PRÉSTAMOS VIGENTES ===");

    const prestamos = await obtenerPrestamos(db, {
        estado: "activo",
        activo: true
    });

    mostrarPrestamos(prestamos);
}

// Buscar préstamos por socio
export async function buscarPrestamosPorSocio(db) {
    console.log("\n=== PRÉSTAMOS POR SOCIO ===");

    const dni = await leerTextoObligatorio(
        "DNI del socio: "
    );

    const socio = await db.collection("socios")
        .findOne({ dni });

    if (!socio) {
        console.log("Socio no encontrado.");
        return;
    }

    const prestamos = await obtenerPrestamos(db, {
        socioId: socio._id,
        activo: true
    });

    mostrarPrestamos(prestamos);
}

// Buscar préstamos por libro
export async function buscarPrestamosPorLibro(db) {
    console.log("\n=== PRÉSTAMOS POR LIBRO ===");

    const isbn = await leerTextoObligatorio(
        "ISBN del libro: "
    );

    const libro = await db.collection("libros")
        .findOne({ isbn });

    if (!libro) {
        console.log("Libro no encontrado.");
        return;
    }

    const prestamos = await obtenerPrestamos(db, {
        libroId: libro._id,
        activo: true
    });

    mostrarPrestamos(prestamos);
}

// Modificar fecha prevista de devolución
export async function  modificarPrestamo(db) {
    console.log("\n=== MODIFICAR PRÉSTAMO ===");

    const prestamos = db.collection("prestamos");

    const id = await leerIdPrestamo();

    const prestamo = await prestamos.findOne({
        _id: id,
        estado: "activo",
        activo: true
    });

    if (!prestamo) {
        console.log("Préstamo vigente no encontrado.");
        return;
    }

    console.log(
        `Fecha prevista actual: ${
            formatearFecha(prestamo.devolucion.fechaPrevista)
        }`
    );

    const dias = await leerEntero(
        "Nuevo plazo total desde el préstamo (1 a 30 días): ",
        1,
        30
    );

    const nuevaFecha = sumarDias(
        prestamo.fechaPrestamo,
        dias
    );

    if (nuevaFecha < new Date()) {
        console.log(
            "La nueva fecha de devolución no puede ser anterior al momento actual."
        );
        return;
    }

    if (
        nuevaFecha.getTime() ===
        prestamo.devolucion.fechaPrevista.getTime()
    ) {
        console.log("No se realizaron cambios.");
        return;
    }

    console.log(
        `Nueva fecha prevista: ${formatearFecha(nuevaFecha)}`
    );

    const confirmado = await confirmar(
        "¿Confirma la modificación?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const resultado = await prestamos.updateOne(
        {
            _id: id,
            estado: "activo",
            activo: true
        },
        {
            $set: {
                "devolucion.fechaPrevista": nuevaFecha,
                updatedAt: new Date()
            }
        }
    );

    if (resultado.modifiedCount > 0) {
        console.log("Préstamo modificado correctamente.");
    } else {
        console.log("No se pudo modificar el préstamo.");
    }
}

// Registrar devolución
export async function registrarDevolucion(db) {
    console.log("\n=== REGISTRAR DEVOLUCIÓN ===");

    const prestamos = db.collection("prestamos");
    const libros = db.collection("libros");

    const isbn = await leerTextoObligatorio(
        "ISBN del libro: "
    );

    const libro = await libros.findOne({ isbn });

    if (!libro) {
        console.log("Libro no encontrado.");
        return;
    }

    const prestamo = await prestamos.findOne({
        libroId: libro._id,
        estado: "activo",
        activo: true
    });

    if (!prestamo) {
        console.log("El libro no tiene préstamos pendientes.");
        return;
    }

    console.log(`Libro: ${libro.titulo}`);

    const confirmado = await confirmar(
        "¿Confirma la devolución?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const fechaActual = new Date();

    const session = db.client.startSession();

    try {
        await session.withTransaction(async () => {

            const resultadoPrestamo = await prestamos.updateOne(
                {
                    _id: prestamo._id,
                    estado: "activo",
                    activo: true
                },
                {
                    $set: {
                        estado: "devuelto",
                        "devolucion.fechaReal": fechaActual,
                        updatedAt: fechaActual
                    }
                },
                { session }
            );

            if (resultadoPrestamo.matchedCount === 0) {
                throw new Error(
                    "El préstamo ya no se encuentra vigente."
                );
            }

            const resultadoLibro = await libros.updateOne(
                {
                    _id: libro._id
                },
                {
                    $set: {
                        disponible: true,
                        updatedAt: fechaActual
                    }
                },
                { session }
            );

            if (resultadoLibro.matchedCount === 0) {
                throw new Error(
                    "No se encontró el libro asociado."
                );
            }

        });

        console.log("Devolución registrada correctamente.");
        console.log("El libro vuelve a estar disponible.");

    } finally {
        await session.endSession();
    }
}

// Listar préstamos devueltos
export async function listarPrestamosDevueltos(db) {
    console.log("\n=== PRÉSTAMOS DEVUELTOS ===");

    const prestamos = await obtenerPrestamos(db, {
        estado: "devuelto",
        activo: true
    });

    mostrarPrestamos(prestamos);
}

// Dar de baja préstamo
export async function darBajaPrestamo(db) {
    console.log("\n=== BAJA LÓGICA DE PRÉSTAMO ===");

    const prestamos = db.collection("prestamos");

    const id = await leerIdPrestamo();

    const prestamo = await prestamos.findOne({
        _id: id,
        activo: true
    });

    if (!prestamo) {
        console.log("Préstamo no encontrado.");
        return;
    }

    if (prestamo.estado !== "devuelto") {
        console.log(
            "No se puede dar de baja un préstamo pendiente."
        );
        return;
    }

    const confirmado = await confirmar(
        "¿Confirma la baja lógica del préstamo?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const resultado = await prestamos.updateOne(
        {
            _id: id,
            estado: "devuelto",
            activo: true
        },
        {
            $set: {
                activo: false,
                updatedAt: new Date()
            }
        }
    );

    if (resultado.modifiedCount > 0) {
        console.log("Préstamo dado de baja correctamente.");
    } else {
        console.log("No se pudo dar de baja el préstamo.");
    }
}

// Reactivar préstamo histórico
export async function reactivarPrestamo(db) {
    console.log("\n=== REACTIVAR REGISTRO DE PRÉSTAMO ===");

    const prestamos = db.collection("prestamos");

    const id = await leerIdPrestamo();

    const prestamo = await prestamos.findOne({
        _id: id,
        estado: "devuelto",
        activo: false
    });

    if (!prestamo) {
        console.log("Préstamo inactivo no encontrado.");
        return;
    }

    const confirmado = await confirmar(
        "¿Confirma la reactivación del registro histórico?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const resultado = await prestamos.updateOne(
        {
            _id: id,
            estado: "devuelto",
            activo: false
        },
        {
            $set: {
                activo: true,
                updatedAt: new Date()
            }
        }
    );

    if (resultado.modifiedCount > 0) {
        console.log("Registro histórico reactivado.");
    } else {
        console.log("No se pudo reactivar el registro.");
    }
}

// Listar préstamos inactivos
export async function listarPrestamosInactivos(db) {
    console.log("\n=== PRÉSTAMOS INACTIVOS ===");

    const prestamos = await obtenerPrestamos(db, {
        activo: false
    });

    mostrarPrestamos(prestamos);
}

// Menú de gestión de préstamos
export async function menuPrestamos(db) {
    let opcion;

    do {
        console.log("\n================================");
        console.log("      GESTIÓN DE PRÉSTAMOS");
        console.log("================================");
        console.log("1. Registrar préstamo");
        console.log("2. Listar préstamos vigentes");
        console.log("3. Buscar préstamos por socio");
        console.log("4. Buscar préstamos por libro");
        console.log("5. Modificar fecha de devolución");
        console.log("6. Registrar devolución");
        console.log("7. Listar préstamos devueltos");
        console.log("8. Dar de baja préstamo");
        console.log("9. Reactivar registro histórico");
        console.log("10. Listar préstamos inactivos");
        console.log("0. Volver");

        opcion = await leerEntero(
            "\nSeleccione una opción: ",
            0,
            10
        );

        try {
            switch (opcion) {
                case 1:
                    await registrarPrestamo(db);
                    break;

                case 2:
                    await listarPrestamosActivos(db);
                    break;

                case 3:
                    await buscarPrestamosPorSocio(db);
                    break;

                case 4:
                    await buscarPrestamosPorLibro(db);
                    break;

                case 5:
                    await modificarPrestamo(db);
                    break;

                case 6:
                    await registrarDevolucion(db);
                    break;

                case 7:
                    await listarPrestamosDevueltos(db);
                    break;

                case 8:
                    await darBajaPrestamo(db);
                    break;

                case 9:
                    await reactivarPrestamo(db);
                    break;

                case 10:
                    await listarPrestamosInactivos(db);
                    break;

                case 0:
                    console.log("Saliendo del menú de préstamos.");
                    break;
            }

        } catch (error) {
            console.error("Error:", error.message);
        }

        if (opcion !== 0) {
            await pausar();
        }

    } while (opcion !== 0);
}