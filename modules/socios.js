import {
    leerTexto,
    leerTextoObligatorio,
    leerEntero,
    confirmar,
    pausar
} from "../utils/entrada.js";

// Validar DNI
async function leerDni() {
    while (true) {
        const dni = await leerTextoObligatorio("DNI: ");

        if (/^\d{7,8}$/.test(dni)) {
            return dni;
        }

        console.log("Error: el DNI debe contener 7 u 8 dígitos.");
    }
}

// Validar correo electrónico
async function leerCorreo(correoActual = "") {
    while (true) {
        const mensaje = correoActual
            ? `Correo (${correoActual}): `
            : "Correo: ";

        const correo = await leerTexto(mensaje);

        if (!correo && correoActual) {
            return correoActual;
        }

        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            return correo;
        }

        console.log("Error: ingrese un correo válido.");
    }
}

// Registrar socio
export async function registrarSocio(db) {
    console.log("\n=== REGISTRAR SOCIO ===");

    const socios = db.collection("socios");

    const dni = await leerDni();

    const existente = await socios.findOne({ dni });

    if (existente) {
        console.log(
            existente.activo
                ? "Error: el DNI ya está registrado."
                : "El socio existe, pero está inactivo. Puede reactivarlo."
        );
        return;
    }

    const nombre = await leerTextoObligatorio("Nombre: ");
    const apellidos = await leerTextoObligatorio("Apellidos: ");
    const correo = await leerCorreo();
    const telefono = await leerTextoObligatorio("Teléfono: ");

    const fechaActual = new Date();

    const nuevoSocio = {
        dni,
        nombre,
        apellidos,
        correo,
        telefono,
        activo: true,
        createdAt: fechaActual,
        updatedAt: fechaActual
    };

    try {
        await socios.insertOne(nuevoSocio);

        console.log("Socio registrado correctamente.");

    } catch (error) {
        if (error.code === 11000) {
            console.log("Error: el DNI ya está registrado.");
        } else {
            throw error;
        }
    }
}

// Listar socios activos
export async function listarSocios(db) {
    console.log("\n=== SOCIOS ACTIVOS ===");

    const socios = await db.collection("socios")
        .find({ activo: true })
        .sort({ apellidos: 1, nombre: 1 })
        .toArray();

    if (socios.length === 0) {
        console.log("No hay socios activos registrados.");
        return;
    }

    mostrarSocios(socios);
}

// Buscar socio por DNI
export async function buscarSocio(db) {
    console.log("\n=== BUSCAR SOCIO ===");

    const dni = await leerDni();

    const socio = await db.collection("socios")
        .findOne({
            dni,
            activo: true
        });

    if (!socio) {
        console.log("Socio no encontrado.");
        return;
    }

    mostrarSocios([socio]);
}

// Modificar socio
export async function modificarSocio(db) {
    console.log("\n=== MODIFICAR SOCIO ===");

    const socios = db.collection("socios");

    const dni = await leerDni();

    const socio = await socios.findOne({
        dni,
        activo: true
    });

    if (!socio) {
        console.log("Socio activo no encontrado.");
        return;
    }

    mostrarSocios([socio]);

    console.log(
        "\nPresione Enter para conservar el valor actual."
    );

    const nombre = await leerTexto(
        `Nombre (${socio.nombre}): `
    );

    const apellidos = await leerTexto(
        `Apellidos (${socio.apellidos}): `
    );

    const correo = await leerCorreo(socio.correo);

    const telefono = await leerTexto(
        `Teléfono (${socio.telefono}): `
    );

    const cambios = {
        nombre: nombre || socio.nombre,
        apellidos: apellidos || socio.apellidos,
        correo,
        telefono: telefono || socio.telefono
    };

    if (
        cambios.nombre === socio.nombre &&
        cambios.apellidos === socio.apellidos &&
        cambios.correo === socio.correo &&
        cambios.telefono === socio.telefono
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

    const resultado = await socios.updateOne(
        {
            _id: socio._id,
            activo: true
        },
        {
            $set: cambios
        }
    );

    if (resultado.modifiedCount > 0) {
        console.log("Socio modificado correctamente.");
    } else {
        console.log("No se pudo modificar el socio.");
    }
}

// Dar de baja socio
export async function darBajaSocio(db) {
    console.log("\n=== BAJA LÓGICA DE SOCIO ===");

    const socios = db.collection("socios");
    const prestamos = db.collection("prestamos");

    const dni = await leerDni();

    const socio = await socios.findOne({
        dni,
        activo: true
    });

    if (!socio) {
        console.log("Socio activo no encontrado.");
        return;
    }

    const prestamoPendiente = await prestamos.findOne({
        socioId: socio._id,
        estado: "activo",
        activo: true
    });

    if (prestamoPendiente) {
        console.log(
            "No se puede dar de baja un socio con préstamos pendientes."
        );
        return;
    }

    mostrarSocios([socio]);

    const confirmado = await confirmar(
        "¿Confirma la baja lógica del socio?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    // Iniciar sesión para la transacción
    const session = db.client.startSession();

    try {
        await session.withTransaction(async () => {

            // Verificar y actualizar el socio
            const resultado = await socios.updateOne(
                {
                    _id: socio._id,
                    activo: true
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
                    "El socio ya no se encuentra activo."
                );
            }

            // Verificar nuevamente los préstamos pendientes
            const pendiente = await prestamos.findOne(
                {
                    socioId: socio._id,
                    estado: "activo",
                    activo: true
                },
                { session }
            );

            if (pendiente) {
                throw new Error(
                    "El socio tiene préstamos pendientes."
                );
            }

        });

        console.log("Socio dado de baja correctamente.");

    } finally {
        await session.endSession();
    }
}

// Reactivar socio
export async function reactivarSocio(db) {
    console.log("\n=== REACTIVAR SOCIO ===");

    const socios = db.collection("socios");

    const dni = await leerDni();

    const socio = await socios.findOne({
        dni,
        activo: false
    });

    if (!socio) {
        console.log("Socio inactivo no encontrado.");
        return;
    }

    mostrarSocios([socio]);

    const confirmado = await confirmar(
        "¿Confirma la reactivación del socio?"
    );

    if (!confirmado) {
        console.log("Operación cancelada.");
        return;
    }

    const resultado = await socios.updateOne(
        {
            _id: socio._id,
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
        console.log("Socio reactivado correctamente.");
    } else {
        console.log("No se pudo reactivar el socio.");
    }
}

// Listar socios inactivos
export async function listarSociosInactivos(db) {
    console.log("\n=== SOCIOS INACTIVOS ===");

    const socios = await db.collection("socios")
        .find({ activo: false })
        .sort({ apellidos: 1, nombre: 1 })
        .toArray();

    if (socios.length === 0) {
        console.log("No hay socios inactivos.");
        return;
    }

    mostrarSocios(socios);
}

// Mostrar socios en formato de tabla
function mostrarSocios(socios) {
    console.table(
        socios.map(socio => ({
            DNI: socio.dni,
            Nombre: socio.nombre,
            Apellidos: socio.apellidos,
            Correo: socio.correo,
            Teléfono: socio.telefono,
            Estado: socio.activo ? "Activo" : "Inactivo"
        }))
    );
}

// Menú de gestión de socios
export async function menuSocios(db) {
    let opcion;

    do {
        console.log("\n================================");
        console.log("       GESTIÓN DE SOCIOS");
        console.log("================================");
        console.log("1. Registrar socio");
        console.log("2. Listar socios activos");
        console.log("3. Buscar socio por DNI");
        console.log("4. Modificar socio");
        console.log("5. Dar de baja socio");
        console.log("6. Reactivar socio");
        console.log("7. Listar socios inactivos");
        console.log("0. Volver");

        opcion = await leerEntero(
            "\nSeleccione una opción: ",
            0,
            7
        );

        try {
            switch (opcion) {
                case 1:
                    await registrarSocio(db);
                    break;

                case 2:
                    await listarSocios(db);
                    break;

                case 3:
                    await buscarSocio(db);
                    break;

                case 4:
                    await modificarSocio(db);
                    break;

                case 5:
                    await darBajaSocio(db);
                    break;

                case 6:
                    await reactivarSocio(db);
                    break;

                case 7:
                    await listarSociosInactivos(db);
                    break;

                case 0:
                    console.log("Saliendo del menú de socios.");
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