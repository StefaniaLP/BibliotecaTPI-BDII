import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const rl = createInterface({
    input: stdin,
    output: stdout
});

// Leer texto
export async function leerTexto(mensaje) {
    return (await rl.question(mensaje)).trim();
}

// Leer texto obligatorio
export async function leerTextoObligatorio(mensaje) {
    while (true) {
        const valor = await leerTexto(mensaje);

        if (valor.length > 0) {
            return valor;
        }

        console.log("Error: el campo no puede estar vacío.");
    }
}

// Leer un número entero dentro de un rango
export async function leerEntero(
    mensaje,
    minimo = Number.MIN_SAFE_INTEGER,
    maximo = Number.MAX_SAFE_INTEGER
) {
    while (true) {
        const entrada = await leerTexto(mensaje);
        const valor = Number(entrada);

        if (
            /^-?\d+$/.test(entrada) &&
            Number.isSafeInteger(valor) &&
            valor >= minimo &&
            valor <= maximo
        ) {
            return valor;
        }

        console.log(
            `Error: ingrese un número entero entre ${minimo} y ${maximo}.`
        );
    }
}

// Solicitar confirmación
export async function confirmar(mensaje) {
    while (true) {
        const respuesta = (
            await leerTexto(`${mensaje} (s/n): `)
        ).toLowerCase();

        if (respuesta === "s") {
            return true;
        }

        if (respuesta === "n") {
            return false;
        }

        console.log("Error: ingrese s o n.");
    }
}

// Pausar la ejecución
export async function pausar() {
    await rl.question("\nPresione Enter para continuar...");
}

// Cerrar la interfaz de entrada
export function cerrarEntrada() {
    rl.close();
}