/**
 * LO QUE EL COPILOTO SABE ADEMÁS DE `datos.ts`.
 * Todo lo de aquí es público: el copiloto lo puede decir tal cual. No escribas nada privado
 * (dirección, NIT, teléfonos, proyectos sin publicar): lo que no está aquí, no lo puede contar.
 */

/** Cómo se usa el sitio. Si cambian los controles en Mundo.ts o Sistema.tsx, cámbialo aquí. */
export const SITIO = `Con mouse: haz clic en un planeta, o en su nombre, y la nave viaja hasta ahí y abre su panel. Arrastra para girar la vista y usa la rueda para acercar o alejar. En el teclado, las flechas izquierda y derecha pasan de un lugar al siguiente y Esc vuelve a la vista general.
En pantalla táctil: toca un planeta, o su nombre, y la nave viaja hasta ahí y abre su panel. Arrastra con un dedo para girar la vista y pellizca con dos para acercar o alejar.
El sol abre el perfil de David.
En el panel: las flechas de arriba van al lugar anterior o al siguiente, y "Ver todo el sistema" regresa.
En Júpiter: cada pantalla que gira es un video. Toca una o elígela en la lista del panel.
Sin 3D: "Ver como lista", arriba a la derecha ("Lista" en el celular), muestra todo en una página normal. Sirve si el equipo va lento.
CV: el enlace "CV", arriba a la derecha, o el botón "CV" en el perfil de David, al tocar el sol. Se lee ahí mismo en la página, y arriba está el botón "Descargar CV" para bajar el PDF.
Contacto: el botón "Contáctame", arriba a la derecha, abre una ventana con el número de David, su WhatsApp, su correo, su LinkedIn, su GitHub y su Instagram. Desde ahí se le escribe o se le llama.
Este chat: escribes lo que buscas y la nave te lleva. En el celular se esconde mientras hay un panel abierto y vuelve con "Ver todo el sistema".
Privacidad: el sitio no guarda lo que se escribe en este chat, solo cuenta cuántas preguntas hace cada conexión al día.
Hecho con React, TypeScript, three.js y Cloudflare, con ayuda de Claude Code. El copiloto funciona con la IA de Cloudflare.`;

/** Sale de cv/cv.html, sin la dirección, el NIT, los teléfonos ni las referencias: eso solo va en el PDF. */
export const CV = `Vive en Guatemala. Habla español (nativo) e inglés avanzado.
En la universidad va en 7.º semestre, que es su 4.º año, en plan fin de semana.
También estudió: Bachillerato con Orientación en Computación, CED, 2022 a 2023.
También maneja: C# y .NET, Express, FastAPI, Prisma, MongoDB, SQL Server, Ollama, las API de Claude y de OpenAI, Active Directory y Excel avanzado.
En soporte técnico administró servidores, usuarios y permisos en Active Directory, firewall y antivirus.
Con qué se hizo cada proyecto: Detalles Jutiapa con React, NestJS, Prisma y Supabase. SynQ Corporation con React, Hono, Cloudflare Workers y OpenAI. @demcybot con Cloudflare Workers, Hono y OpenAI.`;
