import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";

import { cn } from "@/lib/utils";
import { optimizeAvatarUrl, withAvatarCacheBuster } from "@/lib/avatar-url";
import { getAvatarCacheStatus, getCachedAvatarSrc, preloadAvatar, subscribeToAvatar } from "@/lib/avatar-preloader";

// borda roxa em toda foto redonda (igual à do topo); vem depois do className para nenhuma tela trocar a cor
const PHOTO_RING = "ring-2 ring-[var(--brand-color-hex,#6236c4)]";

type AvatarStatus = "idle" | "loading" | "loaded" | "error";

const AvatarStatusContext = React.createContext<AvatarStatus>("idle");

const Avatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => {
  const [status, setStatus] = React.useState<AvatarStatus>("idle");

  return (
    <AvatarStatusContext.Provider value={status}>
      <AvatarPrimitive.Root
        ref={ref}
        className={cn("relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full ring-offset-1 ring-offset-background", className, PHOTO_RING)}
        {...props}
        data-avatar-status={status}
      />
    </AvatarStatusContext.Provider>
  );
});
Avatar.displayName = AvatarPrimitive.Root.displayName;

// We need a way for AvatarImage to set status on the parent Avatar context.
// Using a separate inner context for the setter.
const AvatarSetStatusContext = React.createContext<React.Dispatch<React.SetStateAction<AvatarStatus>> | null>(null);

// Rewrap Avatar to provide both contexts
const AvatarWrapper = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => {
  const [status, setStatus] = React.useState<AvatarStatus>("idle");

  return (
    <AvatarSetStatusContext.Provider value={setStatus}>
      <AvatarStatusContext.Provider value={status}>
        <AvatarPrimitive.Root
          ref={ref}
          className={cn("relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full ring-offset-1 ring-offset-background", className, PHOTO_RING)}
          {...props}
        />
      </AvatarStatusContext.Provider>
    </AvatarSetStatusContext.Provider>
  );
});
AvatarWrapper.displayName = "Avatar";

/**
 * Custom AvatarImage that bypasses Radix's internal `new Image()` pre-check.
 * Communicates loading status to parent Avatar via context so AvatarFallback
 * can show a skeleton during loading instead of initials.
 */
const AvatarImage = React.forwardRef<
  HTMLImageElement,
  React.ImgHTMLAttributes<HTMLImageElement> & { onLoadingStatusChange?: (status: string) => void }
>(({ className, src, onError, onLoadingStatusChange, ...props }, ref) => {
  const setParentStatus = React.useContext(AvatarSetStatusContext);
  // Routes through the image-transform endpoint (not just the plain object endpoint) so
  // every avatar gets this regardless of whether the data it came from already ran
  // optimizeAvatarUrl upstream — calling it twice is harmless (idempotent past the first
  // rewrite). See optimizeAvatarUrl's own comment for why this specifically matters: the
  // plain object endpoint's edge cache got stuck serving a bad content-type for a batch of
  // files, and the transform endpoint is a separate cache that doesn't have that problem.
  const normalizedSrc = React.useMemo(
    () => optimizeAvatarUrl(typeof src === "string" ? src : undefined),
    [src]
  );

  const [resolvedSrc, setResolvedSrc] = React.useState<string | undefined>(() =>
    getCachedAvatarSrc(normalizedSrc) ?? normalizedSrc
  );
  const [status, setStatus] = React.useState<AvatarStatus>(() => {
    if (!normalizedSrc) return "error";
    return getAvatarCacheStatus(normalizedSrc) === "loaded" ? "loaded" : "loading";
  });
  const retriesRef = React.useRef(0);

  // Sync before paint to prevent initials flicker on first frame.
  React.useLayoutEffect(() => {
    setParentStatus?.(status);
  }, [status, setParentStatus]);

  React.useEffect(() => {
    retriesRef.current = 0;
    setResolvedSrc(getCachedAvatarSrc(normalizedSrc) ?? normalizedSrc);
    setStatus(
      !normalizedSrc
        ? "error"
        : getAvatarCacheStatus(normalizedSrc) === "loaded"
          ? "loaded"
          : "loading"
    );
  }, [normalizedSrc]);

  React.useEffect(() => {
    if (!normalizedSrc) return;

    const syncFromCache = () => {
      const cachedSrc = getCachedAvatarSrc(normalizedSrc);
      const cacheStatus = getAvatarCacheStatus(normalizedSrc);
      if (cachedSrc) setResolvedSrc(cachedSrc);
      if (cacheStatus === "loaded") setStatus("loaded");
      else if (cacheStatus === "error") setStatus("error");
      else setStatus("loading");
    };

    syncFromCache();
    const unsubscribe = subscribeToAvatar(normalizedSrc, syncFromCache);
    void preloadAvatar(normalizedSrc);

    return unsubscribe;
  }, [normalizedSrc]);

  React.useEffect(() => {
    onLoadingStatusChange?.(status);
  }, [status, onLoadingStatusChange]);

  const handleError: React.ReactEventHandler<HTMLImageElement> = (event) => {
    if (resolvedSrc && retriesRef.current < 2) {
      retriesRef.current += 1;
      setResolvedSrc(withAvatarCacheBuster(resolvedSrc));
      setStatus("loading");
      return;
    }
    setStatus("error");
    onError?.(event);
  };

  if (status === "error" || !resolvedSrc) {
    return null;
  }

  return (
    <img
      ref={ref}
      src={resolvedSrc}
      onError={handleError}
      onLoad={() => setStatus("loaded")}
      className={cn(
        "absolute inset-0 z-10 h-full w-full object-cover transition-opacity duration-200",
        status === "loaded" ? "opacity-100" : "opacity-0",
        className
      )}
      referrerPolicy="no-referrer"
      draggable={false}
      {...props}
    />
  );
});
AvatarImage.displayName = "AvatarImage";

/**
 * AvatarFallback that is aware of loading status:
 * - During "loading": shows a skeleton pulse (no initials)
 * - During "error" or "idle" with no src: shows children (initials)
 */
const AvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, children, ...props }, ref) => {
  const status = React.useContext(AvatarStatusContext);
  const isLoading = status === "loading";

  return (
    <AvatarPrimitive.Fallback
      ref={ref}
      delayMs={0}
      className={cn(
        "absolute inset-0 z-0 flex h-full w-full items-center justify-center rounded-full bg-muted",
        isLoading && "animate-pulse",
        className
      )}
      {...props}
    >
      {isLoading ? null : children}
    </AvatarPrimitive.Fallback>
  );
});
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

export { AvatarWrapper as Avatar, AvatarImage, AvatarFallback };
