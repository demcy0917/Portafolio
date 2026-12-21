/**
 * Entrega los videos por partes. Cloudflare manda el archivo entero aunque el navegador pida solo un pedazo:
 * así no se puede adelantar un video y Safari puede negarse a reproducirlo.
 * Lee el archivo completo en memoria (Cloudflare no dice cuánto pesa), así que es para videos cortos, de pocos MB.
 */
export async function video(request: Request, env: Env): Promise<Response> {
  const archivo = await env.ASSETS.fetch(request);
  if (archivo.status !== 200 || !archivo.headers.get("Content-Type")?.startsWith("video/")) return archivo;

  const headers = new Headers(archivo.headers);
  headers.set("Accept-Ranges", "bytes");
  const pedido = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range")?.trim() ?? "");
  // Si el archivo cambió desde el pedazo anterior, hay que mandarlo entero.
  const version = request.headers.get("If-Range");
  if (request.method !== "GET" || !pedido || (!pedido[1] && !pedido[2]) || (version && version !== headers.get("ETag")))
    return new Response(archivo.body, { headers });

  const bytes = await archivo.arrayBuffer(), total = bytes.byteLength;
  // «bytes=-500» son los últimos 500; «bytes=500-» es de ahí hasta el final.
  const desde = pedido[1] ? Number(pedido[1]) : Math.max(total - Number(pedido[2]), 0);
  const hasta = pedido[1] && pedido[2] ? Math.min(Number(pedido[2]), total - 1) : total - 1;
  if (desde > hasta) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });

  headers.set("Content-Range", `bytes ${desde}-${hasta}/${total}`);
  return new Response(new Uint8Array(bytes, desde, hasta - desde + 1), { status: 206, headers });
}
