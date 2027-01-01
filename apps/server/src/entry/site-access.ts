import { parseSigned, serializeSigned } from "hono/utils/cookie";

const cookie = "__Secure-overleaf-access";
const week = 7 * 86400;

export async function accessExpiry(request: Request, key: string) {
	const header = request.headers.get("cookie");
	if (!header || !key) return 0;
	const values = await parseSigned(header, key, cookie);
	const expiry = Number(values[cookie]);
	return expiry > Date.now() ? expiry : 0;
}

export async function hasAccess(request: Request, key: string) {
	return (await accessExpiry(request, key)) !== 0;
}

export function accessCookie(key: string) {
	return serializeSigned(cookie, String(Date.now() + week * 1000), key, {
		domain: "overleaf.prdai.dev",
		path: "/",
		secure: true,
		httpOnly: true,
		sameSite: "Lax",
		maxAge: week
	});
}
