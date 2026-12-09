import type { Metadata } from "next";
import { CustomerPageShell } from "@/components/account/customer-page-shell";
import { WishlistView } from "@/components/wishlist/wishlist-view";

export const metadata: Metadata = {
  title: "Wishlist",
  robots: { index: false, follow: true },
};

export default function WishlistPage() {
  return (
    <CustomerPageShell title="Your Wishlist" intro="Find the moortis you’ve saved for later.">
      <WishlistView />
    </CustomerPageShell>
  );
}
