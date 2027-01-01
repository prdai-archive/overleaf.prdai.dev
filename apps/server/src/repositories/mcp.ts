import { and, eq, gt } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { session, user } from "../db/schema.ts";

export async function activeMcpSession(db: Db, sessionId: string, userId: string) {
	const [row] = await db
		.select({ session, user })
		.from(session)
		.innerJoin(user, eq(user.id, session.userId))
		.where(
			and(
				eq(session.id, sessionId),
				eq(user.id, userId),
				gt(session.expiresAt, new Date()),
				eq(user.banned, false),
				eq(user.emailVerified, true)
			)
		)
		.limit(1);
	return row;
}
