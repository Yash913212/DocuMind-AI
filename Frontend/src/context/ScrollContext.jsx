import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

const ScrollEngineContext = createContext({
  lenis: null,
  registerScroller: () => {},
  unregisterScroller: () => {},
  scrollTo: () => {},
  scrollToTop: () => {},
  scrollToBottom: () => {},
  isReady: false,
});

export function ScrollEngineProvider({ children }) {
  const [lenisInstance, setLenisInstance] = useState(null);
  const lenisRef = useRef(null);
  const activeScrollerRef = useRef(null);
  const tickerRef = useRef(null);
  const observersCleanupRef = useRef(null);
  const [isReady, setIsReady] = useState(false);

  // Register GSAP ScrollTrigger plugin once on mount (client-side only)
  useEffect(() => {
    if (typeof window === "undefined") return;
    gsap.registerPlugin(ScrollTrigger);
  }, []);

  // Teardown helper for active Lenis instance
  const destroyCurrentInstance = useCallback(() => {
    if (observersCleanupRef.current) {
      observersCleanupRef.current();
      observersCleanupRef.current = null;
    }
    if (tickerRef.current) {
      gsap.ticker.remove(tickerRef.current);
      tickerRef.current = null;
    }
    if (lenisRef.current) {
      try {
        lenisRef.current.destroy();
      } catch {
        // Safe disposal
      }
      lenisRef.current = null;
      setLenisInstance(null);
      setIsReady(false);
    }
  }, []);

  const unregisterScroller = useCallback((element) => {
    if (element && activeScrollerRef.current !== element) return;
    activeScrollerRef.current = null;
    destroyCurrentInstance();
  }, [destroyCurrentInstance]);

  // Register a scroll container (DOM node) to be powered by Lenis + GSAP
  const registerScroller = useCallback((element) => {
    if (typeof window === "undefined" || !element) return;

    // Avoid duplicate initialization on the exact same element
    if (activeScrollerRef.current === element && lenisRef.current) {
      lenisRef.current.resize();
      ScrollTrigger.refresh();
      return;
    }

    destroyCurrentInstance();
    activeScrollerRef.current = element;

    // Respect reduced-motion accessibility preference
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setIsReady(true);
      return;
    }

    try {
      // Initialize Lenis on window targets only; nested overflow-y workspace
      // containers scroll natively so Lenis smoothWheel never clamps dynamic
      // flex content height or intercepts wheel events.
      const isWindowTarget = element === window || element === document.documentElement || element === document.body;
      if (!isWindowTarget) {
        setLenisInstance(null);
        setIsReady(true);
        return;
      }

      const options = {
        duration: 1.1,
        easing: (t) => 1 - Math.pow(1 - t, 4), // Smooth quintic ease-out curve
        smoothWheel: true,
        syncTouch: false,
        touchMultiplier: 1.15,
        wheelMultiplier: 1.0,
      };

      const lenis = new Lenis(options);
      lenisRef.current = lenis;
      setLenisInstance(lenis);

      // Observe container children so dynamic content (e.g. comparison results)
      // updates Lenis's scrollHeight limit even when the outer wrapper stays h-full.
      if (!isWindowTarget && element instanceof Element) {
        let rafId = 0;
        const scheduleResize = () => {
          if (rafId) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            if (lenisRef.current === lenis) {
              lenis.resize();
              ScrollTrigger.refresh();
            }
          });
        };

        const resizeObserver = new ResizeObserver(scheduleResize);
        const observeChildren = () => {
          resizeObserver.disconnect();
          resizeObserver.observe(element);
          Array.from(element.children).forEach((child) => resizeObserver.observe(child));
        };
        observeChildren();

        const mutationObserver = new MutationObserver(() => {
          observeChildren();
          scheduleResize();
        });
        mutationObserver.observe(element, { childList: true, subtree: true });

        observersCleanupRef.current = () => {
          if (rafId) window.cancelAnimationFrame(rafId);
          resizeObserver.disconnect();
          mutationObserver.disconnect();
        };
      }

      // Connect Lenis to GSAP ScrollTrigger
      lenis.on("scroll", () => {
        ScrollTrigger.update();
      });

      // Synchronize Lenis raf loop with GSAP ticker
      const tick = (time) => {
        lenis.raf(time * 1000);
      };
      tickerRef.current = tick;
      gsap.ticker.add(tick);
      // Keep GSAP lag smoothing enabled so a stalled frame does not jump the timeline.

      // Lenis uses native scrollTop; ScrollTrigger can read the container directly.
      ScrollTrigger.refresh();
      setIsReady(true);
    } catch (err) {
      console.warn("Failed to mount Lenis scroll engine on container:", err);
      setIsReady(true);
    }
  }, [destroyCurrentInstance]);

  // Respond if the OS motion preference changes while the workspace is open.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const element = activeScrollerRef.current;
      destroyCurrentInstance();
      if (element === window || element?.isConnected) registerScroller(element);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [registerScroller, destroyCurrentInstance]);

  // Programmatic scroll-to target (element, selector, or position in px)
  const scrollTo = useCallback((target, options = {}) => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, {
        offset: options.offset ?? 0,
        duration: options.duration ?? 1.1,
        immediate: options.immediate ?? false,
        lock: options.lock ?? false,
      });
    } else if (activeScrollerRef.current) {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      if (typeof target === "number") {
        activeScrollerRef.current.scrollTo({ top: target, behavior });
      } else if (target instanceof HTMLElement) {
        target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      }
    } else if (typeof window !== "undefined") {
      if (typeof target === "number") {
        window.scrollTo({ top: target, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      } else if (target instanceof HTMLElement) {
        target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      }
    }
  }, []);

  const scrollToTop = useCallback((options) => scrollTo(0, options), [scrollTo]);
  const scrollToBottom = useCallback((options) => {
    if (lenisRef.current) {
      scrollTo(lenisRef.current.limit, options);
    } else if (activeScrollerRef.current) {
      scrollTo(activeScrollerRef.current.scrollHeight, options);
    }
  }, [scrollTo]);

  // Cleanup on provider unmount
  useEffect(() => {
    return () => {
      destroyCurrentInstance();
    };
  }, [destroyCurrentInstance]);

  const value = {
    lenis: lenisInstance,
    registerScroller,
    unregisterScroller,
    scrollTo,
    scrollToTop,
    scrollToBottom,
    isReady,
  };

  return (
    <ScrollEngineContext.Provider value={value}>
      {children}
    </ScrollEngineContext.Provider>
  );
}

/**
 * Hook to access the Lenis + GSAP Scroll Engine
 */
export function useScrollEngine() {
  return useContext(ScrollEngineContext);
}

/**
 * Convenient React ref hook for views to bind their main scrollable section
 */
export function useScrollerRef() {
  const { registerScroller, unregisterScroller } = useScrollEngine();
  const scrollerElementRef = useRef(null);

  const setScrollerRef = useCallback((node) => {
    const previous = scrollerElementRef.current;
    scrollerElementRef.current = node;
    if (node) {
      registerScroller(node);
    } else if (previous) {
      unregisterScroller(previous);
    }
  }, [registerScroller, unregisterScroller]);

  return [setScrollerRef, scrollerElementRef];
}

