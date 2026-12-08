import { createClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/apiError";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

export const UPLOADS_BUCKET = "uploads";

/** Identify the real image type from file bytes (never trust the client-sent MIME type). */
function sniffImage(b: Buffer): { type: string; ext: string } | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { type: "image/png", ext: "png" };
  }
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    return { type: "image/webp", ext: "webp" };
  }
  return null;
}

export async function uploadToStorage(file: File, prefix: string, maxBytes = 5 * 1024 * 1024): Promise<string> {
  if (file.size > maxBytes) throw new ApiError(`Image too large (max ${Math.round(maxBytes / 1024 / 1024)} MB)`);
  const buffer = Buffer.from(await file.arrayBuffer());
  const real = sniffImage(buffer);
  if (!real) throw new ApiError("File must be a JPG, PNG or WebP image");

  const filename = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${real.ext}`;
  const { error } = await supabaseAdmin.storage.from(UPLOADS_BUCKET).upload(filename, buffer, {
    contentType: real.type,
    upsert: false,
  });

  if (error) {
    console.error("Storage upload failed:", error.message);
    throw new ApiError("Image upload failed, please try again", 502);
  }

  const { data } = supabaseAdmin.storage.from(UPLOADS_BUCKET).getPublicUrl(filename);
  return data.publicUrl;
}
