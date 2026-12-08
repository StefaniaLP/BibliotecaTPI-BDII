import {
    leerTexto,
    leerTextoObligatorio,
    leerEntero,
    confirmar,
    pausar
} from "../utils/entrada.js";

// Registrar un libro
export async function registrarLibro(db) {
    console.log("\n=== REGISTRAR LIBRO ===");

    const libros = db.collection("libros");

    const isbn = await leerTextoObligatorio("ISBN: ");

    const existente = await libros.findOne({ isbn });

    if (existente) {
        console.log(
            existente.activo
                ? "Error: el ISBN ya está registrado."
                : "El libro existe, pero está inactivo. Puede reactivarlo."
        );
        return;
    }

    const titulo = await leerTextoObligatorio("Título: ");
    const autor = await leerTextoObligatorio("Autor: ");

    const anio = await leerEntero(
        "Año de publicación: ",
        1,
        new Date().getFullYear()
    );

    const fechaActual = new Date();

    const nuevoLibro = {
        titulo,
        autor,
        isbn,
        anio,
        disponible: true,
        activo: true,
        createdAt: fechaActual,
        updatedAt: fechaActual
    };

    try {
        await libros.insertOne(nuevoLibro);

        console.log("Libro registrado correctamente.");

    } catch (error) {
        if (error.code === 11000) {
            console.log("Error: el ISBN ya está registrado.");
        } else {
            throw error;
        }
    }
}

// Listar libros activos
export async function listarLibros(db) {
    console.log("\n=== LIBROS ACTIVOS ===");

    const libros = await db.collection("libros")
        .find({ activo: true })
        .sort({ titulo: 1 })
        .toArray();

    if (libros.length === 0) {
        console.log("No hay libros activos registrados.");
        return;
    }

    mostrarLibros(libros);
}

// Buscar un libro por ISBN
export async function buscarLibro(db) {
    console.log("\n=== BUSCAR LIBRO ===");

    const isbn = await leerTextoObligatorio("ISBN: ");

    const libro = await db.collection("libros")
        .findOne({
            isbn,
            activo: true
        });

    if (!libro) {
        console.log("Libro no encontrado.");
        return;
    }

    mostrarLibros([libro]);
}

// Modificar los datos de un libro
export async function modificarLibro(db) {
    console.log("\n=== MODIFICAR LIBRO ===");

    const libros = db.collection("libros");

    const isbn = await leerTextoObligatorio("ISBN: ");

    const libro = await libros.findOne({
        isbn,
        activo: true
    });

    if (!libro) {
        console.log("Libro activo no encontrado.");
        return;
    }

    mostrarLibros([libro]);

    console.log(
        "\nPresione Enter para conservar el valor actual."
    );

    const titulo = await leerTexto(
        `Título (${libro.titulo}): `
    );

    const autor = await leerTexto(
        `Autor (${libro.autor}): `
    );

    const modificarAnio = await confirmar(
        `¿Desea modificar el año ${libro.anio}?`
    );

    let anio = libro.anio;

    if (modificarAnio) {
        anio = await leerEntero(
            "Nuevo año: ",
            1,
            new Date().getFullYear()
        );
    }

    const cambios = {
        titulo: titulo || libro.titulo,
        autor: autor || libro.autor,
        anio
    };

    if (
        cambios.titulo === libro.titulo &&
        cambios.autor === libro.autor &&
        cambios.anio === libro.anio
    ) {
        console.log("No se realizaron cambios.");
        return;
    }

    const confirmado = await confirmar(
        "¿Confirma la modificación?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    cambios.updatedAt = new Date();

    const resultado = await libros.updateOne(
        {
            _id: libro._id,
            activo: true
        },
        {
            $set: cambios
        }
    );

    if (resultado.modifiedCount > 0) {
        console.log("Libro modificado correctamente.");
    } else {
        console.log("No se pudo modificar el libro.");
    }
}

// Dar de baja un libro
export async function darBajaLibro(db) {
    console.log("\n=== BAJA LÓGICA DE LIBRO ===");

    const libros = db.collection("libros");
    const prestamos = db.collection("prestamos");

    const isbn = await leerTextoObligatorio("ISBN: ");

    const libro = await libros.findOne({
        isbn,
        activo: true
    });

    if (!libro) {
        console.log("Libro activo no encontrado.");
        return;
    }

    const prestamoPendiente = await prestamos.findOne({
        libroId: libro._id,
        estado: "activo",
        activo: true
    });

    if (prestamoPendiente || !libro.disponible) {
        console.log(
            "No se puede dar de baja un libro con un préstamo pendiente o no disponible."
        );
        return;
    }

    mostrarLibros([libro]);

    const confirmado = await confirmar(
        "¿Confirma la baja lógica del libro?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    // Iniciar sesión para la transacción
    const session = db.client.startSession();

    try {
        await session.withTransaction(async () => {

            // Verificar y actualizar el libro
            const resultado = await libros.updateOne(
                {
                    _id: libro._id,
                    activo: true,
                    disponible: true
                },
                {
                    $set: {
                        activo: false,
                        updatedAt: new Date()
                    }
                },
                { session }
            );

            if (resultado.matchedCount === 0) {
                throw new Error(
                    "El libro ya no está activo o disponible."
                );
            }

            // Verificar nuevamente los préstamos pendientes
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
                    "El libro tiene un préstamo pendiente."
                );
            }

        });

        console.log("Libro dado de baja correctamente.");

    } finally {
        await session.endSession();
    }
}

// Reactivar un libro
export async function reactivarLibro(db) {
    console.log("\n=== REACTIVAR LIBRO ===");

    const libros = db.collection("libros");

    const isbn = await leerTextoObligatorio("ISBN: ");

    const libro = await libros.findOne({
        isbn,
        activo: false
    });

    if (!libro) {
        console.log("Libro inactivo no encontrado.");
        return;
    }

    mostrarLibros([libro]);

    const confirmado = await confirmar(
        "¿Confirma la reactivación del libro?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const resultado = await libros.updateOne(
        {
            _id: libro._id,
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
        console.log("Libro reactivado correctamente.");
    } else {
        console.log("No se pudo reactivar el libro.");
    }
}

// Listar libros inactivos
export async function listarLibrosInactivos(db) {
    console.log("\n=== LIBROS INACTIVOS ===");

    const libros = await db.collection("libros")
        .find({ activo: false })
        .sort({ titulo: 1 })
        .toArray();

    if (libros.length === 0) {
        console.log("No hay libros inactivos.");
        return;
    }

    mostrarLibros(libros);
}

// Mostrar libros en formato de tabla
function mostrarLibros(libros) {
    console.table(
        libros.map(libro => ({
            ISBN: libro.isbn,
            Título: libro.titulo,
            Autor: libro.autor,
            Año: libro.anio,
            Disponible: libro.disponible ? "Sí" : "No",
            Estado: libro.activo ? "Activo" : "Inactivo"
        }))
    );
}

// Menú de gestión de libros
export async function menuLibros(db) {
    let opcion;

    do {
        console.log("\n================================");
        console.log("       GESTIÓN DE LIBROS");
        console.log("================================");
        console.log("1. Registrar libro");
        console.log("2. Listar libros activos");
        console.log("3. Buscar libro por ISBN");
        console.log("4. Modificar libro");
        console.log("5. Dar de baja libro");
        console.log("6. Reactivar libro");
        console.log("7. Listar libros inactivos");
        console.log("0. Volver");

        opcion = await leerEntero(
            "\nSeleccione una opción: ",
            0,
            7
        );

        try {
            switch (opcion) {
                case 1:
                    await registrarLibro(db);
                    break;

                case 2:
                    await listarLibros(db);
                    break;

                case 3:
                    await buscarLibro(db);
                    break;

                case 4:
                    await modificarLibro(db);
                    break;

                case 5:
                    await darBajaLibro(db);
                    break;

                case 6:
                    await reactivarLibro(db);
                    break;

                case 7:
                    await listarLibrosInactivos(db);
                    break;

                case 0:
                    console.log("Saliendo del menú de libros.");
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