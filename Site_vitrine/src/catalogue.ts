import './style.css';
import type { CatalogData, Recette } from './types';
import { escapeHtml, getElement } from './utils';

const PILL_COLORS = ['pill-blue', 'pill-orange', 'pill-yellow', 'pill-green'] as const;

let allRecettes: Recette[] = [];

function renderGrid(list: Recette[]): void {
  const grid = getElement<HTMLElement>('catalog-grid');
  const countEl = getElement<HTMLElement>('count-recettes');
  countEl.textContent = String(list.length);

  if (list.length === 0) {
    grid.innerHTML = `
      <div class="pop-card" style="grid-column: 1 / -1;">
        <div class="pop-card-body">
          <p style="font-weight:700;color:#475569;">Aucun cocktail ne correspond à votre recherche.</p>
        </div>
      </div>`;
    return;
  }

  grid.innerHTML = list
    .map((r) => {
      const ings = Array.isArray(r.ingredients) ? r.ingredients : [];
      const totalMl = ings.reduce((sum, item) => sum + Number(item.ml || 0), 0);

      const pillsHtml = ings
        .map((item, idx) => {
          const colorClass = PILL_COLORS[idx % PILL_COLORS.length];
          return `<span class="pill ${colorClass}">${escapeHtml(item.ingredient)} <strong>${Number(item.ml || 0)} ml</strong></span>`;
        })
        .join('');

      const conseils = Array.isArray(r.conseil) ? r.conseil : [];
      const conseilHtml = conseils.length
        ? `<div class="conseil-dashed">À ajouter : ${escapeHtml(conseils.join(', '))}</div>`
        : '';

      return `
        <article class="cocktail-item">
          <div>
            <div class="cocktail-top">
              <h2 class="cocktail-title">${escapeHtml(r.nom || 'Sans nom')}</h2>
              <span class="cocktail-ml">${totalMl} ml</span>
            </div>
            <div class="pills-wrap">${pillsHtml}</div>
          </div>
          ${conseilHtml}
        </article>`;
    })
    .join('');
}

function applyFilters(): void {
  const query = getElement<HTMLInputElement>('search-input').value.trim().toLowerCase();
  const ingFilter = getElement<HTMLSelectElement>('filter-ingredient').value;

  const filtered = allRecettes.filter((r) => {
    const ings = Array.isArray(r.ingredients) ? r.ingredients : [];
    const nom = (r.nom || '').toLowerCase();
    const matchText =
      !query ||
      nom.includes(query) ||
      ings.some((i) => (i.ingredient || '').toLowerCase().includes(query));
    const matchIng = !ingFilter || ings.some((i) => i.ingredient === ingFilter);
    return matchText && matchIng;
  });

  renderGrid(filtered);
}

async function loadCatalog(): Promise<void> {
  const grid = getElement<HTMLElement>('catalog-grid');
  try {
    const res = await fetch(`./api/catalog.json?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data: CatalogData = await res.json();
    allRecettes = Array.isArray(data.recettes) ? data.recettes : [];

    const select = getElement<HTMLSelectElement>('filter-ingredient');
    const ingredients = Array.isArray(data.ingredients) ? data.ingredients : [];
    ingredients.forEach((ing) => {
      const opt = document.createElement('option');
      opt.value = ing;
      opt.textContent = ing;
      select.appendChild(opt);
    });

    renderGrid(allRecettes);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur inconnue';
    grid.innerHTML = `
      <div class="pop-card" style="grid-column: 1 / -1;">
        <div class="pop-card-body">
          <p style="color:#dc2626;font-weight:800;">Erreur lors du chargement du catalogue JSON (${escapeHtml(message)}).</p>
        </div>
      </div>`;
  }
}

getElement<HTMLInputElement>('search-input').addEventListener('input', applyFilters);
getElement<HTMLSelectElement>('filter-ingredient').addEventListener('change', applyFilters);
getElement<HTMLButtonElement>('btn-reset').addEventListener('click', () => {
  getElement<HTMLInputElement>('search-input').value = '';
  getElement<HTMLSelectElement>('filter-ingredient').value = '';
  renderGrid(allRecettes);
});

loadCatalog();