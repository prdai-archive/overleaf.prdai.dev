import { jwtVerify, SignJWT } from "jose";
import type { AuthSession } from "../auth/auth.ts";
import type { Deps } from "../context.ts";
import { activeMcpSession } from "../repositories/mcp.ts";

const audience = "overleaf-document-mcp";
const key = (secret: string) => new TextEncoder().encode(secret);

export async function issueToken(secret: string, session: AuthSession, gateExpiry: number) {
	const expiry = Math.floor(Math.min(session.expiresAt.getTime(), gateExpiry) / 1000);
	const token = await new SignJWT({ sid: session.id })
		.setProtectedHeader({ alg: "HS256", typ: "mcp+jwt" })
		.setSubject(session.userId)
		.setAudience(audience)
		.setIssuedAt()
		.setExpirationTime(expiry)
		.sign(key(secret));
	return { token, expiresAt: new Date(expiry * 1000).toISOString() };
}

export async function mcpSession(deps: Deps, request: Request) {
	const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
	if (!token) return null;
	const result = await jwtVerify(token, key(deps.config.authSecret), {
		algorithms: ["HS256"],
		audience,
		typ: "mcp+jwt",
		requiredClaims: ["exp", "sub", "sid"]
	}).catch(() => null);
	const payload = result?.payload;
	if (!payload?.sub || typeof payload.sid !== "string") return null;
	return activeMcpSession(deps.db, payload.sid, payload.sub);
}
