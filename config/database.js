import "dotenv/config";
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const nombreBD = process.env.MONGODB_DB;

let client;
let db;

// Establecer conexión con MongoDB Atlas
export async function conectarBD() {
    if (!uri || !nombreBD) {
        throw new Error(
            "Faltan variables de entorno en el archivo .env"
        );
    }

    if (db) {
        return db;
    }

    client = new MongoClient(uri);

    await client.connect();

    db = client.db(nombreBD);

    return db;
}

// Cerrar conexión con MongoDB Atlas
export async function cerrarBD() {
    if (client) {
        await client.close();

        client = undefined;
        db = undefined;
    }
}