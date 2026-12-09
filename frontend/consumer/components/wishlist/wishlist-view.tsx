"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/auth-facade";
import { ProductCard } from "@/components/product/product-card";
import { buttonClassName } from "@shared/components/button";
import { openWishlistLogin, useWishlist } from "./wishlist-provider";
import styles from "./wishlist.module.css";

export function WishlistView() {
  const { isLoaded, isSignedIn } = useAuth();
  const wishlist = useWishlist();

  return (
    <section className={`site-container ${styles.page}`} aria-label="Saved products">
      {!isLoaded ? <p role="status">Loading wishlist…</p> : !isSignedIn ? (
        <button className={buttonClassName({ size: "md" })} type="button" onClick={openWishlistLogin}>
          Sign in to view your wishlist
        </button>
      ) : wishlist?.loadError ? (
        <>
          <p role="alert">Couldn’t load your wishlist.</p>
          <button className={buttonClassName({ size: "md" })} type="button" onClick={wishlist.retry}>Try again</button>
        </>
      ) : !wishlist?.products ? <p role="status">Loading wishlist…</p> : wishlist.products.length ? (
        <div className={styles.grid}>
          {wishlist.products.map((product) => <ProductCard key={product.slug} product={product} />)}
        </div>
      ) : (
        <>
          <p>Your wishlist is empty.</p>
          <Link className={buttonClassName({ size: "md" })} href="/shop">Browse the gallery</Link>
        </>
      )}
    </section>
  );
}
