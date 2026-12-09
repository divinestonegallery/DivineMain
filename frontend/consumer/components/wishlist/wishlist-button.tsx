"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { useAuth } from "@/components/auth/auth-facade";
import { openWishlistLogin, useWishlist } from "./wishlist-provider";
import styles from "./wishlist.module.css";

export function WishlistButton({ slug, name }: { slug: string; name: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const wishlist = useWishlist();
  const [error, setError] = useState(false);
  const saved = wishlist?.savedSlugs.has(slug) ?? false;
  const loading = isSignedIn && !wishlist?.products && !wishlist?.loadError;
  const pending = wishlist?.pending.has(slug) ?? false;
  const action = saved ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`;

  async function onClick() {
    if (!isSignedIn) {
      openWishlistLogin();
      return;
    }

    if (wishlist?.loadError) {
      wishlist.retry();
      return;
    }

    setError(false);
    try {
      await wishlist?.toggle(slug);
    } catch {
      setError(true);
    }
  }

  return (
    <div className={styles.control}>
      <button
        type="button"
        className={styles.heart}
        aria-label={wishlist?.loadError ? "Retry loading wishlist" : action}
        aria-pressed={saved}
        title={wishlist?.loadError ? "Retry loading wishlist" : action}
        disabled={!isLoaded || loading || pending}
        onClick={onClick}
      >
        <Heart size={20} aria-hidden="true" />
      </button>
      {error ? <span className={styles.error} role="alert">Couldn’t update wishlist. Try again.</span> : null}
    </div>
  );
}
