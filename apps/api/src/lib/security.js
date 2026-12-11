import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { SignJWT, jwtVerify } from "jose";

const scrypt = promisify(scryptCb);

/** Passwords are stored as salted scrypt hashes, never in clear text (NFR-11). */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltHex, keyHex] = String(stored).split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

export const sha256 = (text) => createHash("sha256").update(text).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("hex");
export const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

const ACCESS_TTL = "15m";
const key = (secret) => new TextEncoder().encode(secret);

export async function signAccessToken(secret, user) {
  return new SignJWT({ roles: [...user.roles], sv: user.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user._id ?? user.id))
    .setIssuedAt()
    .setExpirationTime(ACCESS_TTL)
    .sign(key(secret));
}

export async function verifyAccessToken(secret, token) {
  const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
  return payload;
}
