import dotenv from "dotenv";

dotenv.config({ quiet: true });

const restaurar = process.argv.includes("--restore");

const uri = restaurar
    ? process.env.MONGODB_RESTORE_URI
    : process.env.MONGODB_URI;

const nombreBD = restaurar
    ? process.env.MONGODB_RESTORE_DB
    : process.env.MONGODB_DB;

if (!uri || !nombreBD) {
    console.error(
        "Error: faltan variables de entorno en el archivo .env."
    );

    process.exit(1);
}

const configuracion = {
    uri,
    nombreBD
};

console.log(JSON.stringify(configuracion));