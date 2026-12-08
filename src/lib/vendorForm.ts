import { prisma } from "@/lib/prisma";
import { normalizePhone, PHONE_ERROR } from "@/lib/phone";
import { uploadToStorage } from "@/lib/supabase";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/image";
import { ApiError, errorResponse, str } from "@/lib/apiError";

export { ApiError, errorResponse };

export async function parseVendorForm(req: Request, excludeId?: number) {
  const form = await req.formData();
  const name = str(form, "name", 80);
  const phone = normalizePhone(form.get("phone") as string | null);
  const address = str(form, "address", 200) || null;
  const photo = form.get("photo");

  if (!name) throw new ApiError("Name is required");
  if (!phone) throw new ApiError(PHONE_ERROR);

  const dup = await prisma.vendor.findFirst({
    where: { phone, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { name: true },
  });
  if (dup) throw new ApiError(`Phone number already used by ${dup.name}`, 409);

  let photoUrl: string | undefined;
  if (photo instanceof File && photo.size > 0) {
    if (!ALLOWED_IMAGE_TYPES.includes(photo.type)) throw new ApiError("Photo must be JPG, PNG or WebP");
    if (photo.size > MAX_UPLOAD_BYTES) throw new ApiError("Photo too large (max 2 MB after compression)");
    photoUrl = await uploadToStorage(photo, "vendor", MAX_UPLOAD_BYTES);
  }
  const removePhoto = form.get("removePhoto") === "1";

  return { name, phone, address, photoUrl, removePhoto, form };
}
