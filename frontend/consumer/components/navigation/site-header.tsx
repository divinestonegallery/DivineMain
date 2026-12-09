"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Heart,
  LogOut,
  Menu,
  Search,
  Sparkles,
  X,
  ChevronRight
} from "lucide-react";
import { FormEvent, MouseEvent, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AccountControl } from "@/components/auth/account-control";
import { AuthModal } from "@/components/auth/auth-modal";
import { useAuth, useUser } from "@/components/auth/auth-facade";
import { getDeities, getHome, searchApplication } from "@/api/products";
import type { BackendProductImage } from "@/api/products";
import styles from "../layout/site-shell.module.css";

const defaultDeityLinks = [
  ["Ganesha", "/shop?q=Ganesha"],
  ["Radha Krishna", "/shop?q=Radha%20Krishna"],
  ["Shiva", "/shop?q=Shiva"],
  ["Lakshmi", "/shop?q=Lakshmi"],
  ["Saraswati", "/shop?q=Saraswati"],
  ["View all deities", "/shop"],
] as const;

const materialLinks = [
  ["White Marble", "/shop?q=white%20marble"],
  ["Natural White Finish", "/shop?q=natural%20white"],
  ["Hand-painted Marble", "/shop?q=hand-painted"],
  ["Material Guide", "/guides/materials"],
] as const;

const featuredLinks = [
  ["All Moorties", "/shop"],
  ["Divine Families", "/shop?q=Divine%20Family"],
  ["Wall Sculptures", "/shop?q=Wall%20Sculpture"],
  ["Custom Commissions", "/custom-murti"],
  ["Sizing Guide", "/guides/sizing"],
] as const;

const INITIAL_VISIBLE_POPULAR_SEARCHES = 5;
const LOAD_MORE_POPULAR_SEARCHES = 3;
const SUBCATEGORY_BLOCK_TYPE = "shop_by_subcategories";

type SearchProductResult = {
  slug?: string | null;
  uid?: string | null;
  title?: string | null;
  name?: string | null;
  images?: BackendProductImage[];
  cover_photo?: string | null;
  image_url?: string | null;
  deity?: string | null;
  category?: string | null;
  material?: string | null;
};

function taxonomyHref(name: string) {
  return `/shop?q=${encodeURIComponent(name)}`;
}

function isCurrentNavigationPath(pathname: string, href: string) {
  const currentPath = pathname.replace(/\/+$/, "") || "/";
  const targetPath = href.replace(/\/+$/, "") || "/";
  if (targetPath === "/") return currentPath === "/";
  if (targetPath === "/shop" && currentPath.startsWith("/products/")) return true;
  return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`);
}

function searchProductTitle(product: SearchProductResult) {
  return product.title?.trim() || product.name?.trim() || "Untitled work";
}

function searchProductImage(product: SearchProductResult) {
  const images = Array.isArray(product.images)
    ? [...product.images]
        .filter((item) => item.image_url?.trim())
        .sort((a, b) => Number(a.display_order ?? 0) - Number(b.display_order ?? 0))
    : [];
  const image = images.find((item) => item.cover_photo) ?? images[0];
  return image?.image_url?.trim() || product.cover_photo?.trim() || product.image_url?.trim() || "";
}

function searchDeities(results: { deities?: Array<{ id?: number; name: string; slug: string }>; dieties?: Array<{ id?: number; name: string; slug: string }> } | null) {
  return results?.deities ?? results?.dieties ?? [];
}

type ProfileRecord = Record<string, unknown>;

function profileData(user: unknown): ProfileRecord {
  if (!user || typeof user !== "object") return {};
  const record = user as ProfileRecord;
  return record.user && typeof record.user === "object" ? record.user as ProfileRecord : record;
}

function profileName(user: unknown) {
  const profile = profileData(user);
  const name = typeof profile.name === "string" ? profile.name.trim() : "";
  const firstName = typeof profile.first_name === "string" ? profile.first_name : "";
  const lastName = typeof profile.last_name === "string" ? profile.last_name : "";
  const username = typeof profile.username === "string" ? profile.username.trim() : "";
  return name
    || [firstName, lastName].filter(Boolean).join(" ").trim()
    || username
    || "Account";
}

function profileInitial(user: unknown) {
  return profileName(user).slice(0, 1).toUpperCase();
}

function profileImage(user: unknown) {
  const profile = profileData(user);
  const profileImageUrl = typeof profile.profile_image === "string" ? profile.profile_image.trim() : "";
  const avatarUrl = typeof profile.avatar === "string" ? profile.avatar.trim() : "";
  return profileImageUrl || avatarUrl;
}

function profileEmail(user: unknown) {
  const email = profileData(user).email;
  return typeof email === "string" ? email : "";
}

function MobileCustomizedMoortiLink({ onClick, active = false }: { onClick: () => void; active?: boolean }) {
  return (
    <Link href="/custom-murti" className={`${styles.mobileSectionLink} ${styles.mobileCustomMoortiLink}`} aria-current={active ? "page" : undefined} onClick={onClick}>
      <span className={styles.mobileCustomMoortiText}>
        <strong>Customized Moorti</strong>
        <small>Create your own personalized moorti</small>
      </span>
      <Sparkles aria-hidden="true" size={19} strokeWidth={1.6} />
    </Link>
  );
}

type NavbarActionProps = {
  animateLogo: boolean;
  logoSrc: string;
  showSearch: boolean;
  searchOpen: boolean;
  mobileMenuOpen: boolean;
  mobileMenuId: string;
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  customizeButtonRef: { current: HTMLAnchorElement | null };
};

type NavbarPresentationProps = NavbarActionProps & {
  headerRef: { current: HTMLElement | null };
  isScrolled: boolean;
  isCompactHeader: boolean;
  children?: ReactNode;
};

function NavbarLogo({ animateLogo, logoSrc }: Pick<NavbarActionProps, "animateLogo" | "logoSrc">) {
  return (
    <Link className={styles.brandLink} href="/" aria-label="Divine Stone Gallery home">
      <Image className={`${styles.brandLogo} ${animateLogo ? styles.brandLogoAnimated : ""}`.trim()} src={logoSrc} alt="Divine Stone Gallery" width={1600} height={1600} priority />
    </Link>
  );
}

function NavbarActions({
  animateLogo,
  logoSrc,
  showSearch,
  searchOpen,
  mobileMenuOpen,
  mobileMenuId,
  onOpenSearch,
  onOpenMobileMenu,
  customizeButtonRef,
}: NavbarActionProps) {
  return (
    <>
      <NavbarLogo animateLogo={animateLogo} logoSrc={logoSrc} />
      <div className={styles.headerCenter} aria-hidden="true" />
      <div className={styles.headerActions}>
        {showSearch ? (
          <button
            className={styles.headerCompactSearchButton}
            type="button"
            aria-label="Search"
            title="Search"
            aria-expanded={searchOpen}
            onClick={onOpenSearch}
          >
            <Search aria-hidden="true" size={20} strokeWidth={1.8} />
          </button>
        ) : null}
        <Link ref={customizeButtonRef} href="/custom-murti" className={`${styles.navLink} ${styles.desktopOnlyAction}`}>
          <Sparkles aria-hidden="true" size={18} strokeWidth={1.6} />
          <span>Customize Your Moorti</span>
        </Link>
        <Link href="/wishlist" className={styles.headerAction} aria-label="Wishlist" title="Wishlist">
          <Heart aria-hidden="true" size={21} strokeWidth={1.6} />
        </Link>
        <AccountControl className={`${styles.headerAction} ${styles.desktopOnlyAction}`} />
        <button
          className={styles.headerAction}
          type="button"
          aria-label="Open menu"
          aria-expanded={mobileMenuOpen}
          aria-controls={mobileMenuId}
          onClick={onOpenMobileMenu}
        >
          <Menu aria-hidden="true" size={23} strokeWidth={1.7} />
        </button>
      </div>
    </>
  );
}

function HomeNavbar({ headerRef, isScrolled, isCompactHeader, children, ...actions }: NavbarPresentationProps) {
  return (
    <header
      ref={headerRef}
      className={`${styles.siteHeader} ${styles.siteHeaderHome} ${!isScrolled ? styles.siteHeaderTransparent : ""} ${isCompactHeader ? styles.siteHeaderCompact : ""}`.trim()}
    >
      <div className={`${styles.headerMain} site-container`}><NavbarActions {...actions} /></div>
      {children}
    </header>
  );
}

function InnerPageNavbar({ headerRef, children, isScrolled: _isScrolled, isCompactHeader: _isCompactHeader, ...actions }: NavbarPresentationProps) {
  return (
    <header ref={headerRef} className={styles.siteHeader}>
      <div className={`${styles.headerMain} site-container`}><NavbarActions {...actions} showSearch /></div>
      {children}
    </header>
  );
}

export function SiteHeader({ animateLogo = false }: { animateLogo?: boolean }) {
  const pathname = usePathname();
  const { isLoaded, isSignedIn, signOut } = useAuth();
  const { user } = useUser();
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [megaMenuClosing, setMegaMenuClosing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [dockedSearchVisible, setDockedSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<null | {
    products: SearchProductResult[];
    categories: Array<{ id?: number; name: string; slug: string }>;
    deities?: Array<{ id?: number; name: string; slug: string }>;
    dieties?: Array<{ id?: number; name: string; slug: string }>;
  }>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [deityLinks, setDeityLinks] = useState<ReadonlyArray<readonly [string, string]>>(defaultDeityLinks);
  const [popularSearches, setPopularSearches] = useState<ReadonlyArray<readonly [string, string]>>([]);
  const [visiblePopularSearches, setVisiblePopularSearches] = useState(INITIAL_VISIBLE_POPULAR_SEARCHES);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isCompactHeader, setIsCompactHeader] = useState(false);
  const [searchPanelPosition, setSearchPanelPosition] = useState({ top: 82, right: 16, width: 680 });
  const headerRef = useRef<HTMLElement>(null);
  const customizeButtonRef = useRef<HTMLAnchorElement>(null);
  const shopTriggerRef = useRef<HTMLButtonElement>(null);
  const megaMenuRef = useRef<HTMLDivElement>(null);
  const searchPanelRef = useRef<HTMLElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const deityLinksLoadedRef = useRef(false);
  const deityLinksLoadingRef = useRef(false);
  const popularSearchesLoadedRef = useRef(false);
  const popularSearchesLoadingRef = useRef(false);
  const searchTitleId = useId();
  const shopMenuId = useId();
  const mobileMenuId = useId();
  const isHomePage = pathname === "/";
  const showHomeSearchIcon = isHomePage && isScrolled && (isCompactHeader || dockedSearchVisible);
  const headerLogoSrc = isHomePage && !isScrolled ? "/brand/DSG-White.png" : "/brand/DSG-New.png";
  const visiblePopularSearchLinks = popularSearches.slice(0, visiblePopularSearches);
  const hasMorePopularSearches = popularSearches.length > visiblePopularSearches;

  function updateSearchQuery(value: string) {
    setSearchQuery(value);
    if (value.trim().length < 2) {
      setSearchResults(null);
      setSearchError(null);
      setSearchLoading(false);
    }
  }

  const closeMegaMenu = useCallback(() => {
    if (megaMenuOpen && !megaMenuClosing) setMegaMenuClosing(true);
  }, [megaMenuClosing, megaMenuOpen]);
  const closeMegaMenuRef = useRef(closeMegaMenu);

  useEffect(() => {
    closeMegaMenuRef.current = closeMegaMenu;
  }, [closeMegaMenu]);

  const updateSearchPanelPosition = useCallback(() => {
    const viewportWidth = window.innerWidth;
    const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? 74;
    const customizeButton = customizeButtonRef.current?.getBoundingClientRect();
    const canAnchorBesideCustomize = viewportWidth > 980 && customizeButton && customizeButton.width > 0;
    const right = canAnchorBesideCustomize
      ? Math.max(16, viewportWidth - customizeButton.left + 12)
      : 16;
    const width = Math.max(0, Math.min(680, viewportWidth - right - 16));

    setSearchPanelPosition({ top: Math.max(8, headerBottom + 8), right, width });
  }, []);

  const openSearch = useCallback(() => {
    updateSearchPanelPosition();
    setSearchOpen(true);
  }, [updateSearchPanelPosition]);

  useLayoutEffect(() => {
    const homePage = pathname === "/";

    const handleScroll = () => {
      const nextScrolled = window.scrollY > 16;
      const nextCompactHeader = nextScrolled && window.innerWidth >= 1024;
      if (!homePage) {
        setIsScrolled(false);
        setIsCompactHeader(nextCompactHeader);
        return;
      }
      setIsScrolled(nextScrolled);
      setIsCompactHeader(nextCompactHeader);
    };

    const handleResize = () => {
      const nextCompactHeader = window.scrollY > 16 && window.innerWidth >= 1024;
      setIsCompactHeader(nextCompactHeader);
    };

    if (!homePage) {
      setIsScrolled(false);
      setIsCompactHeader(false);
      return;
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
    };
  }, [pathname]);

  useEffect(() => {
    if (!megaMenuOpen || deityLinksLoadedRef.current || deityLinksLoadingRef.current) return;

    deityLinksLoadingRef.current = true;
    let cancelled = false;
    getDeities()
      .then((items) => {
        if (cancelled) return;
        const names = Array.from(new Set(
          items
            .map((item) => item.name?.trim())
            .filter((name): name is string => Boolean(name)),
        ));
        if (names.length) {
          setDeityLinks([
            ...names.slice(0, 8).map((name) => [name, `/shop?q=${encodeURIComponent(name)}`] as const),
            ["View all deities", "/shop"],
          ]);
        }
        setPopularSearches(names.map((name) => [name, `/shop?q=${encodeURIComponent(name)}`] as const));
        deityLinksLoadedRef.current = true;
        deityLinksLoadingRef.current = false;
      })
      .catch(() => {
        deityLinksLoadingRef.current = false;
        deityLinksLoadedRef.current = false;
      });
    return () => {
      cancelled = true;
      deityLinksLoadingRef.current = false;
    };
  }, [megaMenuOpen]);

  useEffect(() => {
    if (!searchOpen || popularSearchesLoadedRef.current || popularSearchesLoadingRef.current) return;

    popularSearchesLoadingRef.current = true;
    let cancelled = false;
    getHome()
      .then((home) => {
        if (cancelled) return;
        const subcategoryBlock = home.blocks.find((block) => block.type === SUBCATEGORY_BLOCK_TYPE);
        const names = Array.from(new Set(
          (subcategoryBlock?.data.subcategories ?? [])
            .map((subcategory) => subcategory.name?.trim())
            .filter((name): name is string => Boolean(name)),
        ));
        setPopularSearches(names.map((name) => [name, `/shop?q=${encodeURIComponent(name)}`] as const));
        popularSearchesLoadedRef.current = true;
        popularSearchesLoadingRef.current = false;
      })
      .catch(() => {
        popularSearchesLoadingRef.current = false;
        popularSearchesLoadedRef.current = false;
      });

    return () => {
      cancelled = true;
      popularSearchesLoadingRef.current = false;
    };
  }, [searchOpen]);

  useEffect(() => {
    if (searchOpen) setVisiblePopularSearches(INITIAL_VISIBLE_POPULAR_SEARCHES);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;

    updateSearchPanelPosition();
    window.addEventListener("resize", updateSearchPanelPosition);
    return () => window.removeEventListener("resize", updateSearchPanelPosition);
  }, [searchOpen, updateSearchPanelPosition]);

  useEffect(() => {
    if (pathname !== "/") return;

    const heroSearch = document.querySelector<HTMLElement>("[data-hero-search]");
    if (!heroSearch) {
      const frame = window.requestAnimationFrame(() => setDockedSearchVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }

    let frame = 0;
    const scheduleDockedSearchUpdate = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const headerOffset = 84;
        const rect = heroSearch.getBoundingClientRect();
        setDockedSearchVisible(rect.bottom <= headerOffset || rect.top >= window.innerHeight);
      });
    };

    scheduleDockedSearchUpdate();

    if (typeof window.IntersectionObserver === "undefined") {
      window.addEventListener("scroll", scheduleDockedSearchUpdate, { passive: true });
      window.addEventListener("resize", scheduleDockedSearchUpdate);
      return () => {
        window.cancelAnimationFrame(frame);
        window.removeEventListener("scroll", scheduleDockedSearchUpdate);
        window.removeEventListener("resize", scheduleDockedSearchUpdate);
      };
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(() => setDockedSearchVisible(!entry.isIntersecting));
      },
      { rootMargin: "-84px 0px 0px 0px", threshold: 0.1 },
    );

    observer.observe(heroSearch);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [pathname]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!searchOpen || query.length < 2) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      searchApplication(query)
        .then((results) => {
          if (cancelled) return;
          setSearchResults({
            products: results.products ?? [],
            categories: results.categories ?? [],
            deities: results.deities ?? results.dieties ?? [],
          });
          setSearchError(null);
        })
        .catch((error) => {
          if (cancelled) return;
          setSearchResults(null);
          setSearchError(error instanceof Error ? error.message : "Search is unavailable right now.");
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchOpen, searchQuery]);

  useEffect(() => {
    const overlayOpen = mobileMenuOpen || searchOpen;
    const previousBodyOverflow = document.body.style.overflow;
    if (overlayOpen) document.body.style.overflow = "hidden";
    const previouslyFocused = overlayOpen && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = searchOpen ? searchPanelRef.current : mobileMenuOpen ? mobilePanelRef.current : null;
    const focusableSelector = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";
    const focusable = panel ? Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector)) : [];
    const preferredFocus = searchOpen ? panel?.querySelector<HTMLElement>("input[type='search']") : focusable[0];
    preferredFocus?.focus();

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setSearchOpen(false);
        closeMegaMenuRef.current();
        return;
      }
      if (!overlayOpen || event.key !== "Tab" || !focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => {
      if (overlayOpen) document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener("keydown", handleEscape);
      if (overlayOpen) previouslyFocused?.focus();
    };
  }, [mobileMenuOpen, searchOpen]);

  useEffect(() => {
    if (!megaMenuOpen) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (megaMenuRef.current?.contains(target) || shopTriggerRef.current?.contains(target)) return;
      closeMegaMenu();
    };

    document.addEventListener("pointerdown", handleOutsidePointer, true);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer, true);
  }, [closeMegaMenu, megaMenuOpen]);

  useEffect(() => {
    function protectCustomMurti(event: globalThis.MouseEvent) {
      const target = event.target as HTMLElement | null;
      const link = target?.closest<HTMLAnchorElement>("a[href]");
      if (!link) return;

      const destination = new URL(link.href, window.location.href);
      if (destination.pathname !== "/custom-murti" || (isLoaded && isSignedIn)) return;

      event.preventDefault();
      event.stopPropagation();
      window.dispatchEvent(new CustomEvent("dsg:open-auth", {
        detail: {
          pendingPath: `${destination.pathname}${destination.search}${destination.hash}`,
          reason: "custom-murti",
        },
      }));
    }

    document.addEventListener("click", protectCustomMurti, true);
    return () => document.removeEventListener("click", protectCustomMurti, true);
  }, [isLoaded, isSignedIn]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const query = new FormData(form).get("q")?.toString().trim();

    if (!query) {
      event.preventDefault();
    }
  }

  function handleMyProfileClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setMobileMenuOpen(false);
    window.dispatchEvent(new CustomEvent("dsg:open-auth"));
  }

  async function handleLogout() {
    setMobileMenuOpen(false);
    await signOut();
  }

  const shopMenu = megaMenuOpen ? (
    <div className={`${styles.megaMenuWrap} ${megaMenuClosing ? styles.megaMenuClosing : ""}`} id={shopMenuId}>
      <button
        className={styles.megaBackdrop}
        type="button"
        aria-label="Close Shop menu"
        onClick={closeMegaMenu}
      />
      <div
        className={`${styles.megaMenu} site-container`}
        ref={megaMenuRef}
        onAnimationEnd={(event) => {
          if (!megaMenuClosing || event.currentTarget !== event.target) return;
          setMegaMenuOpen(false);
          setMegaMenuClosing(false);
        }}
      >
        <div className={styles.megaColumn}>
          <p>Shop by deity</p>
          {deityLinks.map(([label, href]) => (
            <Link href={href} key={href} onClick={closeMegaMenu}>
              {label}
            </Link>
          ))}
        </div>
        <div className={styles.megaColumn}>
          <p>Shop by material</p>
          {materialLinks.map(([label, href]) => (
            <Link href={href} key={href} onClick={closeMegaMenu}>
              {label}
            </Link>
          ))}
        </div>
        <div className={styles.megaColumn}>
          <p>Featured</p>
          {featuredLinks.map(([label, href]) => (
            <Link href={href} key={href} onClick={closeMegaMenu}>
              {label}
            </Link>
          ))}
        </div>
        <Link className={styles.megaFeature} href="/custom-murti" onClick={closeMegaMenu}>
          <Sparkles aria-hidden="true" size={24} strokeWidth={1.4} />
          <span>Commission a sacred work</span>
          <small>Created to your measurements by our master moortikars.</small>
          <strong>Begin consultation →</strong>
        </Link>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className={styles.announcementBar}>
        <div className={styles.announcementInner}>
          <span>Fourth-generation master moortikars</span>
          <span aria-hidden="true">•</span>
          <span>Secure delivery across India</span>
          <span aria-hidden="true">•</span>
          <Link href="/custom-murti">Custom commissions</Link>
        </div>
      </div>

      {isHomePage ? (
        <HomeNavbar
          headerRef={headerRef}
          isScrolled={isScrolled}
          isCompactHeader={isCompactHeader}
          animateLogo={animateLogo}
          logoSrc={headerLogoSrc}
          showSearch={showHomeSearchIcon}
          searchOpen={searchOpen}
          mobileMenuOpen={mobileMenuOpen}
          mobileMenuId={mobileMenuId}
          onOpenSearch={openSearch}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          customizeButtonRef={customizeButtonRef}
        >
          {shopMenu}
        </HomeNavbar>
      ) : (
        <InnerPageNavbar
          headerRef={headerRef}
          isScrolled={isScrolled}
          isCompactHeader={isCompactHeader}
          animateLogo={animateLogo}
          logoSrc={headerLogoSrc}
          showSearch
          searchOpen={searchOpen}
          mobileMenuOpen={mobileMenuOpen}
          mobileMenuId={mobileMenuId}
          onOpenSearch={openSearch}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          customizeButtonRef={customizeButtonRef}
        >
          {shopMenu}
        </InnerPageNavbar>
      )}

      {searchOpen ? (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby={searchTitleId}>
          <button
            className={styles.overlayBackdrop}
            type="button"
            aria-label="Close search"
            onClick={() => setSearchOpen(false)}
          />
          <section className={styles.searchPanel} ref={searchPanelRef} style={searchPanelPosition} tabIndex={-1}>
            <div className="site-container">
              <div className={styles.overlayHeading}>
                <div>
                  <p>Find your moorti</p>
                  <h2 id={searchTitleId}>Search Divine Stone Gallery</h2>
                </div>
                <button
                  className={styles.closeButton}
                  type="button"
                  aria-label="Close search"
                  onClick={() => setSearchOpen(false)}
                >
                  <X aria-hidden="true" size={24} strokeWidth={1.5} />
                </button>
              </div>
              <form className={styles.searchForm} action="/shop" onSubmit={handleSearchSubmit}>
                <Search aria-hidden="true" size={20} strokeWidth={1.8} />
                <input
                  name="q"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => updateSearchQuery(event.target.value)}
                  placeholder="Search by deity, material, size or style"
                  aria-label="Search products"
                />
                <button type="submit">Search</button>
              </form>
              {popularSearches.length ? (
                <div className={styles.quickSearches}>
                  <span>Popular:</span>
                  {visiblePopularSearchLinks.map(([label, href]) => (
                    <Link href={href} key={href}>
                      {label}
                    </Link>
                  ))}
                  {hasMorePopularSearches ? (
                    <button
                      className={styles.loadMoreSearches}
                      type="button"
                      onClick={() => setVisiblePopularSearches((count) => (
                        Math.min(count + LOAD_MORE_POPULAR_SEARCHES, popularSearches.length)
                      ))}
                    >
                      Load more
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className={styles.searchResults} aria-live="polite">
                {searchQuery.trim().length < 2 ? (
                  <p className={styles.searchHint}>Type at least 2 characters to search the live catalogue.</p>
                ) : searchLoading ? (
                  <p className={styles.searchHint}>Searching the gallery...</p>
                ) : searchError ? (
                  <p className={styles.searchError}>{searchError}</p>
                ) : searchResults ? (
                  <>
                    <div className={styles.searchResultGroup}>
                      <div className={styles.searchResultHeading}>
                        <strong>Products</strong>
                        <span>{searchResults.products.length}</span>
                      </div>
                      {searchResults.products.length ? (
                        <div className={styles.searchProductGrid}>
                          {searchResults.products.map((product) => {
                            const title = searchProductTitle(product);
                            const image = searchProductImage(product);
                            return (
                              <Link
                                className={styles.searchProduct}
                                href={product.slug ? `/products/${product.slug}` : taxonomyHref(title)}
                                key={product.uid ?? product.slug ?? title}
                                onClick={() => setSearchOpen(false)}
                              >
                                <span className={styles.searchProductImage}>
                                  {image ? <Image src={image} alt={title} fill sizes="56px" unoptimized={/^https?:\/\//i.test(image)} /> : <Search aria-hidden="true" size={17} />}
                                </span>
                                <span>
                                  <strong>{title}</strong>
                                  <small>{[product.deity, product.category, product.material].filter(Boolean).join(" · ")}</small>
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      ) : (
                        <p className={styles.searchHint}>No matching products returned.</p>
                      )}
                    </div>

                    <div className={styles.searchResultColumns}>
                      <div className={styles.searchResultGroup}>
                        <div className={styles.searchResultHeading}>
                          <strong>Categories</strong>
                          <span>{searchResults.categories.length}</span>
                        </div>
                        {searchResults.categories.length ? (
                          <div className={styles.searchPills}>
                            {searchResults.categories.map((category) => (
                              <Link href={taxonomyHref(category.name)} key={category.id ?? category.slug} onClick={() => setSearchOpen(false)}>
                                {category.name}
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <p className={styles.searchHint}>No matching categories returned.</p>
                        )}
                      </div>

                      <div className={styles.searchResultGroup}>
                        <div className={styles.searchResultHeading}>
                          <strong>Deities</strong>
                          <span>{searchDeities(searchResults).length}</span>
                        </div>
                        {searchDeities(searchResults).length ? (
                          <div className={styles.searchPills}>
                            {searchDeities(searchResults).map((deity) => (
                              <Link href={taxonomyHref(deity.name)} key={deity.id ?? deity.slug} onClick={() => setSearchOpen(false)}>
                                {deity.name}
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <p className={styles.searchHint}>No matching deities returned.</p>
                        )}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {mobileMenuOpen ? (
        <div id={mobileMenuId} className={styles.mobileDrawer} role="dialog" aria-modal="true" aria-label="Website menu">
          <button
            className={styles.overlayBackdrop}
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className={styles.mobileDrawerPanel} ref={mobilePanelRef} tabIndex={-1}>
            <div className={styles.mobileDrawerHeader}>
              <Link className={styles.brandLink} href="/" aria-label="Divine Stone Gallery home" onClick={() => setMobileMenuOpen(false)}>
                <Image className={`${styles.brandLogo} ${animateLogo ? styles.brandLogoAnimated : ""}`.trim()} src="/brand/DSG-New.png" alt="Divine Stone Gallery" width={1600} height={1600} priority />
              </Link>
              <button
                className={styles.closeButton}
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X aria-hidden="true" size={24} strokeWidth={1.5} />
              </button>
            </div>
            <div className={styles.mobileDrawerSections}>
              <div className={styles.mobileSection}>
                <p className={styles.mobileSectionHeader}>Account</p>
                {isLoaded && isSignedIn ? (
                  <>
                    <Link href="/account" className={styles.mobileProfile} aria-current={isCurrentNavigationPath(pathname, "/account") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)} aria-label="Open your account">
                      <span className={styles.mobileProfileAvatar} aria-hidden="true">
                        {profileImage(user) ? (
                          <Image src={profileImage(user)} alt="" width={48} height={48} unoptimized />
                        ) : profileInitial(user)}
                      </span>
                      <span className={styles.mobileProfileDetails}>
                        <strong>{profileName(user)}</strong>
                        <small>{profileEmail(user)}</small>
                      </span>
                    </Link>
                    <div className={styles.mobileSectionList}>
                      <MobileCustomizedMoortiLink active={isCurrentNavigationPath(pathname, "/custom-murti")} onClick={() => setMobileMenuOpen(false)} />
                    </div>
                  </>
                ) : isLoaded ? (
                  <div className={styles.mobileSectionList}>
                    <Link href="/account" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/account") ? "page" : undefined} onClick={handleMyProfileClick}>
                      <span>My Profile</span>
                      <ChevronRight size={18} strokeWidth={1.5} />
                    </Link>
                    <MobileCustomizedMoortiLink active={isCurrentNavigationPath(pathname, "/custom-murti")} onClick={() => setMobileMenuOpen(false)} />
                  </div>
                ) : (
                  <div className={styles.mobileProfileLoading} aria-busy="true">Loading account...</div>
                )}
              </div>

              <div className={styles.mobileSection}>
                <p className={styles.mobileSectionHeader}>Shop</p>
                <div className={styles.mobileSectionList}>
                  <Link href="/shop" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/shop") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)}>
                    <span>Shop All Moorties</span>
                    <ChevronRight size={18} strokeWidth={1.5} />
                  </Link>
                </div>
              </div>

              <div className={styles.mobileSection}>
                <p className={styles.mobileSectionHeader}>Other</p>
                <div className={styles.mobileSectionList}>
                  <Link href="/guides" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/guides") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)}>
                    <span>Guide</span>
                    <ChevronRight size={18} strokeWidth={1.5} />
                  </Link>
                  <Link href="/artisans" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/artisans") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)}>
                    <span>Artisans</span>
                    <ChevronRight size={18} strokeWidth={1.5} />
                  </Link>
                  <Link href="/our-story" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/our-story") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)}>
                    <span>Our Story</span>
                    <ChevronRight size={18} strokeWidth={1.5} />
                  </Link>
                  <Link href="/contact" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/contact") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)}>
                    <span>Contact Us</span>
                    <ChevronRight size={18} strokeWidth={1.5} />
                  </Link>
                  <Link href="/faq" className={styles.mobileSectionLink} aria-current={isCurrentNavigationPath(pathname, "/faq") ? "page" : undefined} onClick={() => setMobileMenuOpen(false)}>
                    <span>FAQ</span>
                    <ChevronRight size={18} strokeWidth={1.5} />
                  </Link>
                </div>
              </div>

              <div className={styles.mobileSection}>
                <p className={styles.mobileSectionHeader}>Social Media</p>
                <div className={styles.mobileSocials}>
                  <a href="#" className={styles.mobileSocialLinkText}>
                    <span className={styles.mobileSocialIcon} aria-hidden="true"><Image src="/brand/facebook.svg" alt="" width={22} height={22} /></span>
                    <span>Facebook</span>
                  </a>
                  <a href="https://www.instagram.com/divinestone_gallery?igsi=MWZwN3U4NnF0cWUwNQ==" target="_blank" rel="noreferrer" className={styles.mobileSocialLinkText}>
                    <span className={styles.mobileSocialIcon} aria-hidden="true"><Image src="/brand/instagram.svg" alt="" width={22} height={22} /></span>
                    <span>Instagram</span>
                  </a>
                  <a href="https://youtube.com/@divinestonegallery?si=GGX9Xu-UidKMfvBl" target="_blank" rel="noreferrer" className={styles.mobileSocialLinkText}>
                    <span className={styles.mobileSocialIcon} aria-hidden="true"><Image src="/brand/youtube.svg" alt="" width={22} height={22} /></span>
                    <span>YouTube</span>
                  </a>
                  <a href="https://wa.me/919166138566?text=Namaste%2C%20I%20would%20like%20help%20choosing%20a%20moorti." target="_blank" rel="noreferrer" className={styles.mobileSocialLinkText}>
                    <span className={styles.mobileSocialIcon} aria-hidden="true"><Image src="/brand/whatsapp.svg" alt="" width={22} height={22} /></span>
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>

              {isLoaded && isSignedIn ? (
                <div className={styles.mobileLogoutSection}>
                  <button className={styles.mobileLogout} type="button" onClick={() => void handleLogout()}>
                    <span>Logout</span>
                    <LogOut aria-hidden="true" size={18} strokeWidth={1.6} />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <AuthModal />
    </>
  );
}
