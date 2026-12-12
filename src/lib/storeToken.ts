import "server-only";
import { createHash, randomBytes } from "node:crypto";

// Código de la PC del local: "ut_" + 32 bytes aleatorios. En la base solo queda el hash.
export const newStoreToken = () => `ut_${randomBytes(32).toString("base64url")}`;
export const hashStoreToken = (token: string) => createHash("sha256").update(token.trim()).digest("hex");
