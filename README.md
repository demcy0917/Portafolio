# Portafolio de David Melgar

Un sistema solar en 3D donde cada planeta es un proyecto. El sol es el perfil, se viaja en nave y un copiloto con inteligencia artificial responde preguntas y lleva al visitante.

**Sitio:** <https://portafolio.davidmelgar28115.workers.dev>

Hecho con React, TypeScript, three.js, Tailwind CSS y Cloudflare Workers, con ayuda de Claude Code.

## Cómo se ejecuta

```bash
npm install
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Abre el sitio en desarrollo |
| `npm run copiloto` | Abre el sitio compilado con el servidor y el copiloto, en el puerto 8790 |
| `npm run build` | Revisa los tipos y compila en `dist/` |
| `npm run cv` | Convierte `cv/cv.html` en el PDF que se descarga del sitio |
| `npm run planetas` | Vuelve a calcular las superficies de los planetas |
| `npm run deploy` | Compila y publica en Cloudflare |

Al subir cambios a `main`, Cloudflare publica el sitio solo.

## Dónde está cada cosa

| Lugar | Contiene |
|---|---|
| `src/sistema/datos.ts` | Los textos, enlaces y videos de cada planeta |
| `src/sistema/` | La escena 3D, la nave, los paneles, la vista de lista y el chat |
| `src/perfume/` | El recorrido de cómo se crea un perfume (Venus) |
| `servidor/` | El copiloto, sus reglas y filtros, y la entrega de videos por partes |
| `cv/` | El CV en HTML |
| `public/` | Imágenes, videos y texturas |

## Cómo está pensado

- **Corre en equipos modestos.** Las superficies de los planetas se calculan una sola vez y se guardan como imágenes. La resolución baja sola si el equipo va lento, y hay una vista de lista para quien no puede usar 3D.
- **El copiloto se queda dentro de lo gratis.** Usa los modelos de Cloudflare, con un tope de gasto al día y otro de preguntas por persona, en `wrangler.jsonc`.
- **El copiloto solo sabe lo que es público.** Responde con lo que hay en `datos.ts` y `servidor/conocimiento.ts`, y cada respuesta pasa por un filtro antes de mostrarse.

## Versión anterior

El diseño anterior, con el escritorio en 3D, está en la etiqueta [`diseno-anterior`](https://github.com/demcy0917/Portafolio/tree/diseno-anterior).
