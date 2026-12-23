/**
 * CONTENIDO DEL SISTEMA SOLAR. Todo lo que se lee en el sitio se edita acá.
 * Cada planeta es un proyecto; el sol es David.
 */

export type Id =
  | "sol"
  | "mercurio"
  | "venus"
  | "tierra"
  | "marte"
  | "jupiter"
  | "saturno"
  | "urano"
  | "neptuno";

export type Paso = { titulo: string; texto: string };

export type Planeta = {
  id: Exclude<Id, "sol">;
  planeta: string;
  nombre: string;
  /** Nombre corto para la etiqueta que acompaña al planeta. */
  corto?: string;
  resumen: string;
  /** Cómo se hizo: qué se pidió, qué hizo la IA y qué decidió David. */
  bitacora: Paso[];
  imagen?: { src: string; alt: string };
  /** Clips cortos, cada uno con su título. Corren solos y sin sonido. */
  clips?: { titulo: string; detalle: string; src: string; poster: string; alt: string }[];
  enlace?: { href: string; texto: string };
  /** Colores del panel: fondo, texto y botón. */
  papel: string;
  tinta: string;
  acento: string;
};

export const WHATSAPP = `https://wa.me/50258744495?text=${encodeURIComponent("Hola David, vi tu portafolio.")}`;
export const INSTAGRAM = "https://www.instagram.com/demcy.ia/";

export const DAVID = {
  nombre: "David Melgar",
  titulo: "Full Stack Developer",
  especialidad: "AI Engineer",
  frase: "Arquitecto y orquestador de sistemas harness de IA.",
  presentacion: "Construyo lo que rodea a la inteligencia artificial para que trabaje de verdad: qué herramientas usa, qué pasos sigue y cuándo se detiene. También programo sus guardrails, las reglas que la mantienen dentro de su tarea.",
  /** Los pedazos con `a` llevan al planeta de ese proyecto. */
  facetas: [
    { titulo: "Por mi cuenta", texto: [
      "Soy experto en automatizaciones. Creo soluciones para empresas y negocios que automatizan procesos como ",
      { texto: "atender clientes", a: "saturno" },
      ", ",
      { texto: "recibir pedidos", a: "tierra" },
      " y ",
      { texto: "agendar reuniones", a: "urano" },
      ".",
    ] },
    { titulo: "En el banco", texto: ["Soy analista QA. Automatizo las pruebas de la web y de la app móvil, y también hago pruebas manuales."] },
  ] as { titulo: string; texto: (string | { texto: string; a: Planeta["id"] })[] }[],
  /** De lo más reciente a lo más antiguo. */
  trayectoria: [
    { puesto: "Analista QA", lugar: "Banco BI", fecha: "Actualidad", texto: "Pruebas manuales y pruebas automatizadas, tanto web como en la app móvil. Trabajo en equipo.",
      detalles: [
        { titulo: "Metodologías", texto: "Scrum y cascada" },
        { titulo: "Automatización web", texto: "Selenium con Python" },
        { titulo: "Automatización móvil", texto: "Appium con Java" },
      ] },
    { puesto: "AI Engineer", lugar: "Por mi cuenta", fecha: "Desde 2025", texto: "Diseño agentes y automatizaciones para negocios y proyectos propios: atienden clientes, reciben pedidos, agendan reuniones y producen contenido digital con Blender, del guion a la última toma. También hago automatizaciones y pruebas web con Playwright." },
    { puesto: "Soporte técnico", lugar: "ASEC - IGER", fecha: "2026", texto: "Servidores, usuarios y permisos, seguridad, equipos y bases de datos internas." },
  ] as { puesto: string; lugar: string; fecha: string; texto: string; detalles?: { titulo: string; texto: string }[] }[],
  estudios: [
    { titulo: "Ingeniería en Sistemas", lugar: "Universidad Mariano Gálvez", fecha: "4.º año" },
    { titulo: "Fullstack Developer", lugar: "Ingenio 360, certificado ING-2026-0493", fecha: "Abril de 2026" },
    { titulo: "Inteligencia Artificial", lugar: "Universidad Bi, Corporación Bi", fecha: "Octubre de 2026" },
  ],
  certificados: [
    { imagen: "/media/perfil/certificado-fullstack.webp", alt: "Certificado de Fullstack Developer de Ingenio 360, otorgado a David Melgar el 6 de abril de 2026" },
    { imagen: "/media/perfil/diploma-ia.webp", alt: "Diploma del programa Inteligencia Artificial de la Universidad Bi, de Corporación Bi, otorgado a David Melgar el 16 de octubre de 2026" },
  ],
  /** `icono` es el archivo de public/iconos. Son los logos oficiales, tomados de devicon, lobe-icons, simple-icons y las páginas de cada marca. */
  herramientas: [
    { grupo: "Agentes de IA", items: [
      { nombre: "Claude Code", icono: "claude-code.svg" },
      { nombre: "Codex", icono: "codex.svg" },
    ] },
    { grupo: "Lenguajes y frameworks", items: [
      { nombre: "JavaScript", icono: "javascript.svg" },
      { nombre: "TypeScript", icono: "typescript.svg" },
      { nombre: "Python", icono: "python.svg" },
      { nombre: "Java", icono: "java.svg" },
      { nombre: "Node.js", icono: "nodejs.svg" },
      { nombre: "NestJS", icono: "nestjs.svg" },
      { nombre: "Hono", icono: "hono.svg" },
      { nombre: "React", icono: "react.svg" },
      { nombre: "Next.js", icono: "nextjs.svg" },
    ] },
    { grupo: "Nube", items: [
      { nombre: "Cloudflare", icono: "cloudflare.svg" },
      { nombre: "Cloudflare Workers", icono: "cloudflare-workers.svg" },
      { nombre: "AWS", icono: "aws.svg" },
      { nombre: "Railway", icono: "railway.svg" },
    ] },
    { grupo: "Bases de datos", items: [
      { nombre: "PostgreSQL", icono: "postgresql.svg" },
      { nombre: "Supabase", icono: "supabase.svg" },
      { nombre: "SQLite", icono: "sqlite.svg" },
      { nombre: "Cloudflare D1", icono: "cloudflare-d1.svg" },
    ] },
    { grupo: "Pruebas automatizadas", items: [
      { nombre: "Selenium", icono: "selenium.svg" },
      { nombre: "Appium", icono: "appium.svg" },
      { nombre: "Playwright", icono: "playwright.svg" },
    ] },
    { grupo: "Automatizaciones", items: [
      { nombre: "n8n", icono: "n8n.svg" },
      { nombre: "Workers con Claude Code", icono: "cloudflare-workers.svg" },
      { nombre: "Claude Duet", icono: "claude-duet.webp" },
      { nombre: "Dots de ChatGPT", icono: "dots.webp" },
      { nombre: "Hermes Agent", icono: "hermes-agent.svg" },
    ] },
    { grupo: "Herramientas", items: [
      { nombre: "Git", icono: "git.svg" },
      { nombre: "GitHub", icono: "github.svg" },
      { nombre: "Docker", icono: "docker.svg" },
      { nombre: "Postman", icono: "postman.svg" },
      { nombre: "Jira", icono: "jira.svg" },
      { nombre: "VS Code", icono: "vscode.svg" },
      { nombre: "Terminal", icono: "terminal.svg" },
      { nombre: "Blender", icono: "blender.svg" },
    ] },
  ],
  foto: "/media/perfil/retrato.webp",
  /** Se edita en cv/cv.html; `npm run cv` genera el PDF y la hoja que se ve en #cv. */
  cv: { href: "/cv.pdf", archivo: "CV David Melgar.pdf", hoja: "/media/perfil/cv.webp" },
  contacto: [
    { texto: "WhatsApp", accion: "Escríbeme por WhatsApp", valor: "+502 5874-4495", href: WHATSAPP },
    { texto: "Correo", accion: "Mándame un correo", valor: "davidmelgar28115@gmail.com", href: "mailto:davidmelgar28115@gmail.com", copiar: true },
    { texto: "Teléfono", accion: "Llámame", valor: "+502 5874-4495", href: "tel:+50258744495", copiar: true },
    { texto: "LinkedIn", accion: "LinkedIn", valor: "david-melgar-833974337", href: "https://www.linkedin.com/in/david-melgar-833974337" },
    { texto: "GitHub", accion: "GitHub", valor: "demcy0917", href: "https://github.com/demcy0917" },
    { texto: "Instagram", accion: "Instagram", valor: "@demcy.ia", href: INSTAGRAM },
  ] as { texto: string; accion: string; valor: string; href: string; copiar?: boolean }[],
};

/** En orden desde el sol. */
export const PLANETAS: Planeta[] = [
  {
    id: "mercurio",
    planeta: "Mercurio",
    nombre: "Látigo",
    resumen:
      "Aplaudes y un domador le da un latigazo al cangrejo de Claude. Es un mod para Claude Code, con versión normal y versión chapina.",
    bitacora: [
      { titulo: "Cómo funciona", texto: "El micrófono escucha los aplausos y cada uno dispara la animación dentro de la app. Con /latigo se activa la versión normal y con /latigo-chapin, la chapina." },
    ],
    clips: [
      { titulo: "/latigo", detalle: "Versión normal", src: "/media/latigo/latigo-normal.mp4", poster: "/media/latigo/latigo-normal.webp", alt: "El domador grita «Faster!!!» y le da un latigazo al cangrejo mientras Claude trabaja" },
      { titulo: "/latigo-chapin", detalle: "Versión chapina", src: "/media/latigo/latigo-chapin.mp4", poster: "/media/latigo/latigo-chapin.webp", alt: "El domador apura al cangrejo en chapín y le da un riatazo mientras Claude trabaja" },
    ],
    papel: "#e6e1da",
    tinta: "#2b2622",
    acento: "#8a4b1f",
  },
  {
    id: "venus",
    planeta: "Venus",
    nombre: "La historia de un perfume",
    corto: "El perfume",
    resumen:
      "Un viaje por las tres notas de un perfume: salida, corazón y base. La cámara avanza y retrocede con tu scroll.",
    bitacora: [
      { titulo: "Qué hizo la IA", texto: "Las cuatro maquetas de papel y los vuelos de cámara entre ellas, generados en Higgsfield." },
      { titulo: "Qué ajusté yo", texto: "En iPhone el video avanzaba a saltos. Ahora el celular pinta cada cuadro en un lienzo y se mueve con el dedo." },
    ],
    imagen: { src: "/perfume/atelier.webp", alt: "Maqueta de papel de un taller de perfumes" },
    enlace: { href: "#perfume", texto: "Recorrer la historia" },
    papel: "#f6e9cb",
    tinta: "#3a2810",
    acento: "#855a1f",
  },
  {
    id: "tierra",
    planeta: "Tierra",
    nombre: "Detalles Jutiapa",
    resumen:
      "Una floristería de Jutiapa vendía por WhatsApp y anotaba los pedidos a mano. Ahora tiene catálogo en línea, un panel para cambiar precios y un bot que recibe los pedidos.",
    bitacora: [
      { titulo: "El resultado", texto: "La dueña sube productos y cambia precios sin tocar código. Agregar un arreglo floral toma menos de un minuto." },
    ],
    imagen: { src: "/media/proyectos/detalles-jutiapa/portada.jpg", alt: "Sitio de Detalles Jutiapa" },
    enlace: { href: "https://floristeria-jutiapa.com", texto: "Ver la floristería" },
    papel: "#dcebf5",
    tinta: "#0c2a3f",
    acento: "#1a5c3c",
  },
  {
    id: "marte",
    planeta: "Marte",
    nombre: "Mundo IA",
    resumen:
      "Un videojuego 3D en el navegador. Pides algo por chat y unas mascotas con inteligencia artificial lo construyen frente a ti.",
    bitacora: [
      { titulo: "Qué hace la IA", texto: "Convierte cada pedido en planos, y las mascotas los levantan pieza por pieza." },
      { titulo: "Qué decidí yo", texto: "La IA nunca ejecuta código: solo usa un lenguaje de planos propio. Y cada jugador usa su propia cuenta de IA." },
    ],
    imagen: { src: "/media/proyectos/mundo-ia/castillo.webp", alt: "Una mascota de Mundo IA construye un castillo frente al jugador" },
    enlace: { href: "https://mundo-ia.davidmelgar28115.workers.dev", texto: "Jugar" },
    papel: "#f7ddca",
    tinta: "#3b1608",
    acento: "#9a3412",
  },
  {
    id: "jupiter",
    planeta: "Júpiter",
    nombre: "Una fábrica de videos",
    corto: "Los videos",
    resumen:
      "Dieciséis videos cortos de historia, ciencia y tecnología. Cada pantalla que gira alrededor de Júpiter es uno de ellos.",
    bitacora: [
      { titulo: "Qué pedí", texto: "Videos verticales en 3D, con datos verificados, que se pudieran producir a diario." },
      { titulo: "Qué hace la IA", texto: "Busca el tema, escribe el guion y programa cada toma en Blender. Un agente revisa los datos contra su fuente y otro revisa las tomas. La voz también es sintética." },
      { titulo: "Qué decido yo", texto: "El estilo y qué se publica. El de Yamaguchi se rehízo completo porque la primera versión no me gustó, y en el del gato se corrigieron cinco tomas donde caminaba de reversa." },
    ],
    enlace: { href: INSTAGRAM, texto: "Ver en Instagram" },
    papel: "#f3e4d1",
    tinta: "#3a1d10",
    acento: "#8d3f1f",
  },
  {
    id: "saturno",
    planeta: "Saturno",
    nombre: "SynQ Corporation",
    resumen:
      "Un sitio con asistente de inteligencia artificial: preguntas por servicios o precios en la misma página y responde al momento, a cualquier hora.",
    bitacora: [
      { titulo: "Qué decidí yo", texto: "Un modelo pequeño en lugar del más caro, y un límite de mensajes por persona. Así el costo lo puede sostener un negocio pequeño." },
    ],
    imagen: { src: "/media/proyectos/synq-corporation/portada.jpg", alt: "Sitio de SynQ Corporation" },
    enlace: { href: "https://aiflowgt.com/", texto: "Hablar con el asistente" },
    papel: "#f5ebcf",
    tinta: "#352a0d",
    acento: "#75560f",
  },
  {
    id: "urano",
    planeta: "Urano",
    nombre: "@demcybot",
    resumen:
      "Un asesor en Telegram que responde dudas de precios y agenda la reunión cuando la persona está lista para comprar.",
    bitacora: [
      { titulo: "Qué hace la IA", texto: "Sostiene la conversación y decide cuándo agendar. Entiende un «dale» o un «me interesa» sin buscar palabras exactas." },
      { titulo: "Qué decidí yo", texto: "Que el cerebro del bot no dependa de Telegram. Llevarlo a WhatsApp es agregar un adaptador, no rehacerlo." },
    ],
    enlace: { href: "https://t.me/demcybot", texto: "Escribirle al bot" },
    papel: "#daf1f1",
    tinta: "#0b3036",
    acento: "#0f6470",
  },
  {
    id: "neptuno",
    planeta: "Neptuno",
    nombre: "Tu proyecto",
    resumen: "Este planeta está vacío a propósito. Cuéntame qué te quita tiempo y vemos qué se puede construir.",
    bitacora: [],
    enlace: { href: WHATSAPP, texto: "Escribirme por WhatsApp" },
    papel: "#dbe5ff",
    tinta: "#0d1f5c",
    acento: "#1d3fae",
  },
];

export type Video = {
  slug: string;
  titulo: string;
  segundos: number;
  tema: "Historia y ciencia" | "Tecnología" | "Curiosidades";
  /** Solo los que se pueden ver completos en el sitio. */
  video?: string;
  /** El código de su publicación en Instagram. Sin él, el botón lleva al perfil. */
  reel?: string;
};

/** Las pantallas que giran alrededor de Júpiter; la primera es la que se ve al llegar. Imagen en /media/lunas/<slug>.webp */
export const VIDEOS: Video[] = [
  { slug: "bomba", titulo: "La bomba de agujero negro", segundos: 58, tema: "Historia y ciencia", video: "/media/shorts/bomba.mp4", reel: "Dg8Se6-hJyw" },
  { slug: "gatos", titulo: "Tu gato no es flojo: está ahorrando batería", segundos: 48, tema: "Historia y ciencia", video: "/media/shorts/gatos.mp4", reel: "Dg-yZNThlPh" },
  { slug: "voyager", titulo: "La nave que arreglaron a un día luz", segundos: 56, tema: "Historia y ciencia", reel: "Dg8utPQhGci" },
  { slug: "pisa", titulo: "Cómo enderezaron la Torre de Pisa quitándole tierra", segundos: 52, tema: "Historia y ciencia", reel: "Dg49F80BNoe" },
  { slug: "esclusas", titulo: "Cómo sube un barco 26 metros sin bombas", segundos: 48, tema: "Historia y ciencia", reel: "Dgz3OpPBvu6" },
  { slug: "dos-bombas", titulo: "El hombre que sobrevivió a dos bombas atómicas", segundos: 47, tema: "Historia y ciencia", reel: "DgyVihwhnbt" },
  { slug: "medio-segundo", titulo: "El medio segundo que salvó internet", segundos: 82, tema: "Tecnología" },
  { slug: "marte-receta", titulo: "La receta que estrelló una nave en Marte", segundos: 82, tema: "Tecnología", reel: "DgrAHg6ueRz" },
  { slug: "robo-domino", titulo: "El robo de las dos palabras", segundos: 85, tema: "Tecnología", reel: "Dggu3JshWrm" },
  { slug: "snowden-cubo", titulo: "El cubo de Snowden", segundos: 91, tema: "Tecnología", reel: "DggHBOOMVvp" },
  { slug: "parche-eterno", titulo: "El pantalón que Microsoft no termina de parchar", segundos: 83, tema: "Tecnología", reel: "DguzZ-kRTm1" },
  { slug: "alberca-ia", titulo: "Europa prohíbe los desnudos falsos con IA", segundos: 74, tema: "Tecnología", reel: "DguzXctBK1e" },
  { slug: "freno-ia", titulo: "La empresa de IA que pisó el freno", segundos: 74, tema: "Tecnología", reel: "DguzKa1hati" },
  { slug: "enchufe-ia", titulo: "El enchufe universal de los asistentes de IA", segundos: 75, tema: "Tecnología", reel: "DguzTzGvlgL" },
  { slug: "cena", titulo: "Lo que le pasa a tu cuerpo en la cena de Navidad", segundos: 44, tema: "Curiosidades", reel: "Dgvtz6chd3r" },
  { slug: "once-dias", titulo: "El chavo que no durmió en 11 días", segundos: 47, tema: "Curiosidades", reel: "Dgvt2Hehgke" },
];
