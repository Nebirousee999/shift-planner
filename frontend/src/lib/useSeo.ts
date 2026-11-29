import { useEffect } from "react";

export function useSeo(title: string, description: string, canonicalPath?: string) {
  useEffect(() => {
    document.title = title;
    
    // Мета description
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", description);

    // Canonical
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    
    const baseUrl = "https://shift-planner.ru";
    // Если путь не передан, берем текущий URL из браузера (без query-параметров)
    const path = canonicalPath !== undefined ? canonicalPath : window.location.pathname;
    canonical.setAttribute("href", `${baseUrl}${path}`);
    
  }, [title, description, canonicalPath]);
}
