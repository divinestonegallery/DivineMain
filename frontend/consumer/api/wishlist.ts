import type { ProductCard } from "@/api/products";
import { fetchApi } from "@/api/services/api";

export async function getWishlist() {
  const response = await fetchApi<{ data: ProductCard[] }>("/wishlist", { requireAuth: true });
  return response.data;
}

export async function addToWishlist(slug: string) {
  const response = await fetchApi<{ data: ProductCard }>(`/wishlist/${encodeURIComponent(slug)}`, {
    method: "POST",
    requireAuth: true,
  });
  return response.data;
}

export async function removeFromWishlist(slug: string) {
  await fetchApi(`/wishlist/${encodeURIComponent(slug)}`, {
    method: "DELETE",
    requireAuth: true,
  });
}
