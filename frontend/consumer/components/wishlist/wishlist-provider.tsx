"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ProductCard } from "@/api/products";
import { addToWishlist, getWishlist, removeFromWishlist } from "@/api/wishlist";
import { useAuth } from "@/components/auth/auth-facade";

type WishlistState = {
  products: ProductCard[] | null;
  savedSlugs: ReadonlySet<string>;
  loadError: boolean;
  pending: ReadonlySet<string>;
  retry: () => void;
  toggle: (slug: string) => Promise<void>;
};

const WishlistContext = createContext<WishlistState | null>(null);

export function useWishlist() {
  return useContext(WishlistContext);
}

export function openWishlistLogin() {
  window.dispatchEvent(new CustomEvent("dsg:open-auth", { detail: { reason: "wishlist" } }));
}

type WishlistSession = {
  products: ProductCard[] | null;
  loadError: boolean;
  pending: ReadonlySet<string>;
};

const emptySession: WishlistSession = { products: null, loadError: false, pending: new Set() };

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const customerId = isLoaded && isSignedIn ? userId : null;
  const session = useMemo(() => ({ customerId, inFlight: new Set<string>() }), [customerId]);
  const [state, setState] = useState({ owner: session, ...emptySession });
  const [attempt, setAttempt] = useState(0);
  const { products, loadError, pending } = state.owner === session ? state : emptySession;
  const savedSlugs = useMemo(() => new Set(products?.map((product) => product.slug)), [products]);

  const retry = useCallback(() => {
    setState({ owner: session, ...emptySession });
    setAttempt((value) => value + 1);
  }, [session]);

  useEffect(() => {
    if (!session.customerId) return;

    let active = true;
    getWishlist().then(
      (items) => { if (active) setState({ owner: session, ...emptySession, products: items }); },
      () => { if (active) setState({ owner: session, ...emptySession, loadError: true }); },
    );
    return () => { active = false; };
  }, [attempt, session]);

  async function toggle(slug: string) {
    if (!products || session.inFlight.has(slug)) return;

    session.inFlight.add(slug);
    setState((current) => current.owner === session
      ? { ...current, pending: new Set(session.inFlight) }
      : current);

    try {
      if (savedSlugs.has(slug)) {
        await removeFromWishlist(slug);
        setState((current) => current.owner === session
          ? { ...current, products: current.products?.filter((product) => product.slug !== slug) ?? null }
          : current);
      } else {
        const product = await addToWishlist(slug);
        setState((current) => current.owner === session
          ? { ...current, products: [product, ...(current.products ?? []).filter((item) => item.slug !== slug)] }
          : current);
      }
    } finally {
      session.inFlight.delete(slug);
      setState((current) => current.owner === session
        ? { ...current, pending: new Set(session.inFlight) }
        : current);
    }
  }

  return (
    <WishlistContext.Provider value={{ products, savedSlugs, loadError, pending, retry, toggle }}>
      {children}
    </WishlistContext.Provider>
  );
}
