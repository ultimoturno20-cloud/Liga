import { SUPABASE_URL } from "./supabase/env";

/** URL pública del avatar guardado en el bucket "avatars". */
export const avatarUrl = (path: string | null | undefined) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}` : null;
