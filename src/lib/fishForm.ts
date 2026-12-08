import { ApiError, num, str } from "@/lib/apiError";
import { uploadToStorage } from "@/lib/supabase";

const CATEGORIES = ["SEA", "RIVER", "PRAWNS_CRAB"] as const;
type Category = (typeof CATEGORIES)[number];

export async function parseFishForm(req: Request) {
  const form = await req.formData();
  const name = str(form, "name", 80);
  if (!name) throw new ApiError("Name is required");
  const price = num(form.get("price"), "Price", 0.01, 1_000_000);
  const stockQty = num(form.get("stockQty"), "Stock", 0, 1_000_000, 0);
  const lowStockAt = num(form.get("lowStockAt"), "Low stock level", 0, 1_000_000, 5);
  const unit = form.get("unit") === "PIECE" ? "PIECE" : "KG";
  const raw = form.get("category") as string;
  const category: Category = (CATEGORIES as readonly string[]).includes(raw) ? (raw as Category) : "SEA";

  const image = form.get("image");
  let imageUrl: string | undefined;
  if (image instanceof File && image.size > 0) imageUrl = await uploadToStorage(image, "fish", 3 * 1024 * 1024);

  return { name, price, stockQty, lowStockAt, unit: unit as "KG" | "PIECE", category, imageUrl };
}
