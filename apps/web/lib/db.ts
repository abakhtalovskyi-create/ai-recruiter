import "server-only";
import { type Sql, connect } from "@air/db";

const g = globalThis as unknown as { __sql?: Sql };
/** One pool per server process, reused across hot reloads in dev. */
export const sql: Sql = g.__sql ?? (g.__sql = connect());
