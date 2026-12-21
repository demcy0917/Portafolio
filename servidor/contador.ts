import { DurableObject } from "cloudflare:workers";

const DOS_DIAS = 2 * 24 * 60 * 60 * 1000;

/** Lleva la cuenta de un día: cuánto gastó la IA y cuántas preguntas hizo cada persona. Se borra solo. */
export class Contador extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS usos (persona TEXT PRIMARY KEY, n INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS gasto (id INTEGER PRIMARY KEY, neuronas REAL NOT NULL);
      CREATE TABLE IF NOT EXISTS llave (id INTEGER PRIMARY KEY CHECK (id = 1), bytes BLOB NOT NULL);
    `);
  }

  /** Anota la pregunta. Devuelve la llave del día para firmar respuestas, o null si la persona ya llegó a su límite. */
  async anotar(persona: string, porPersona: number): Promise<ArrayBuffer | null> {
    const { sql } = this.ctx.storage;
    const [suyos] = sql.exec<{ n: number }>("SELECT n FROM usos WHERE persona = ?", persona).toArray();
    if ((suyos?.n ?? 0) >= porPersona) return null;
    sql.exec("INSERT INTO usos VALUES (?, 1) ON CONFLICT (persona) DO UPDATE SET n = n + 1", persona);
    const [guardada] = sql.exec<{ bytes: ArrayBuffer }>("SELECT bytes FROM llave").toArray();
    if (guardada) return guardada.bytes;
    const nueva = crypto.getRandomValues(new Uint8Array(32)).buffer;
    sql.exec("INSERT INTO llave VALUES (1, ?)", nueva);
    await this.ctx.storage.setAlarm(Date.now() + DOS_DIAS);
    return nueva;
  }

  /** Aparta lo que podría gastar una pregunta, para que dos al mismo tiempo no se pasen del tope. */
  apartar(reserva: number, hasta: number): number | null {
    const { sql } = this.ctx.storage;
    const { total } = sql.exec<{ total: number }>("SELECT COALESCE(SUM(neuronas), 0) AS total FROM gasto").one();
    if (total + reserva > hasta) return null;
    return sql.exec<{ id: number }>("INSERT INTO gasto (neuronas) VALUES (?) RETURNING id", reserva).one().id;
  }

  /** Cambia lo apartado por lo que gastó de verdad. */
  cobrar(id: number, neuronas: number): void {
    this.ctx.storage.sql.exec("UPDATE gasto SET neuronas = ? WHERE id = ?", neuronas, id);
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
