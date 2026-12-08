import './style.css';
import type { CatalogData } from './types';

async function initHome(): Promise<void> {
  const countEl = document.getElementById('home-count');
  if (!countEl) return;

  try {
    const res = await fetch(`./api/catalog.json?t=${Date.now()}`);
    if (!res.ok) return;
    const data: CatalogData = await res.json();
    if (Array.isArray(data.recettes)) {
      countEl.textContent = String(data.recettes.length);
    }
  } catch {
    // Fallback sur la valeur affichée par défaut en HTML
  }
}

initHome();