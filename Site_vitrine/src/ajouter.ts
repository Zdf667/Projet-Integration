import './style.css';
import type {
  AdminConfig,
  CatalogData,
  GitHubFileResponse,
  GitHubUpdateResponse,
  IngredientDose,
  Recette,
} from './types';
import { escapeHtml, getElement } from './utils';

const REPO = 'zdf667/Projet-Integration';
const BRANCH = 'main';
const CATALOG_PATH = 'Site_vitrine/public/api/catalog.json';
const ADMIN_PATH = 'Site_vitrine/public/api/admin.json';
const GITHUB_TOKEN = (import.meta.env.VITE_GITHUB_TOKEN as string | undefined)?.trim() ?? '';

const DEFAULT_PASSWORD = 'onecocktail2026';
const SESSION_KEY = 'oc_admin_unlocked';
const LOCAL_HASH_KEY = 'oc_admin_custom_hash';

let catalogData: CatalogData = { version: 3, ingredients: [], recettes: [] };
let activePasswordHash = '';
let editingIndex: number | null = null;

async function sha256Hex(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function showAlert(msg: string, isError = false): void {
  const alertBox = getElement<HTMLElement>('alert-box');
  alertBox.textContent = msg;
  alertBox.className = `alert-banner ${isError ? 'alert-err' : 'alert-ok'}`;
  alertBox.style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function hideAlert(): void {
  getElement<HTMLElement>('alert-box').style.display = 'none';
}

function setAuthenticated(unlocked: boolean): void {
  const gate = getElement<HTMLElement>('login-gate');
  const panel = getElement<HTMLElement>('admin-panel');

  if (unlocked) {
    sessionStorage.setItem(SESSION_KEY, '1');
    gate.style.display = 'none';
    panel.style.display = 'block';
    void loadCurrentCatalog();
  } else {
    sessionStorage.removeItem(SESSION_KEY);
    gate.style.display = 'block';
    panel.style.display = 'none';
  }
}

async function loadPasswordHash(): Promise<void> {
  activePasswordHash = await sha256Hex(DEFAULT_PASSWORD);

  const localCustom = localStorage.getItem(LOCAL_HASH_KEY);
  if (localCustom && localCustom.length === 64) {
    activePasswordHash = localCustom;
    return;
  }

  try {
    const res = await fetch(`./api/admin.json?t=${Date.now()}`);
    if (res.ok) {
      const data = (await res.json()) as AdminConfig;
      if (data.passwordHash && data.passwordHash.length === 64) {
        activePasswordHash = data.passwordHash;
      }
    }
  } catch {
    // Conserve le hash calculé depuis DEFAULT_PASSWORD
  }
}

function rebuildIngredientsList(recettes: Recette[]): string[] {
  const setIng = new Set<string>();
  for (const r of recettes) {
    for (const item of r.ingredients || []) {
      if (item.ingredient?.trim()) {
        setIng.add(item.ingredient.trim());
      }
    }
  }
  return Array.from(setIng);
}

function addIngredientRow(nom = '', ml = 50): void {
  const container = getElement<HTMLElement>('ingredients-list');
  const row = document.createElement('div');
  row.className = 'ing-row';
  row.innerHTML = `
    <input type="text" list="existing-ingredients" class="input-pop ing-nom" value="${escapeHtml(nom)}" placeholder="Ingrédient (ex: Vodka)" required />
    <input type="number" class="input-pop input-ml ing-ml" value="${ml}" min="5" max="500" step="5" required />
    <span style="font-weight:800; font-size:0.85rem;">ml</span>
    <button type="button" class="btn-del" title="Retirer">✕</button>
  `;

  row.querySelector<HTMLButtonElement>('.btn-del')?.addEventListener('click', () => {
    if (container.children.length > 1) row.remove();
  });

  container.appendChild(row);
}

function resetFormToCreateMode(): void {
  editingIndex = null;
  getElement<HTMLFormElement>('add-cocktail-form').reset();
  getElement<HTMLElement>('form-title').textContent = '1. Ajouter un nouveau cocktail';
  getElement<HTMLButtonElement>('btn-submit').textContent = 'Publier le cocktail sur le site';
  getElement<HTMLButtonElement>('btn-cancel-edit').style.display = 'none';

  const container = getElement<HTMLElement>('ingredients-list');
  container.innerHTML = '';
  addIngredientRow('', 50);
  addIngredientRow('', 150);
}

function startEditRecipe(index: number): void {
  const recette = catalogData.recettes[index];
  if (!recette) return;

  editingIndex = index;
  getElement<HTMLElement>('form-title').textContent = `1. Modifier le cocktail : ${recette.nom}`;
  getElement<HTMLButtonElement>('btn-submit').textContent = 'Enregistrer les modifications';
  getElement<HTMLButtonElement>('btn-cancel-edit').style.display = 'inline-block';

  getElement<HTMLInputElement>('c-nom').value = recette.nom || '';
  getElement<HTMLInputElement>('c-conseil').value = Array.isArray(recette.conseil)
    ? recette.conseil.join(', ')
    : '';

  const container = getElement<HTMLElement>('ingredients-list');
  container.innerHTML = '';
  const ings = Array.isArray(recette.ingredients) ? recette.ingredients : [];
  if (ings.length > 0) {
    for (const item of ings) {
      addIngredientRow(item.ingredient, item.ml);
    }
  } else {
    addIngredientRow('', 50);
  }

  getElement<HTMLElement>('form-section').scrollIntoView({ behavior: 'smooth' });
}

function renderAdminRecipesList(): void {
  const listEl = getElement<HTMLElement>('admin-recipes-list');
  const countEl = getElement<HTMLElement>('admin-count');
  const filter = getElement<HTMLInputElement>('admin-search').value.trim().toLowerCase();

  const recettes = catalogData.recettes || [];
  countEl.textContent = String(recettes.length);

  const itemsWithIndex = recettes
    .map((r, idx) => ({ r, idx }))
    .filter(({ r }) => !filter || (r.nom || '').toLowerCase().includes(filter));

  if (itemsWithIndex.length === 0) {
    listEl.innerHTML = `<p style="color:var(--ink-muted); font-weight:700;">Aucun cocktail trouvé.</p>`;
    return;
  }

  listEl.innerHTML = itemsWithIndex
    .map(({ r, idx }) => {
      const resumeIngs = (r.ingredients || [])
        .map((i) => `${escapeHtml(i.ingredient)} (${i.ml} ml)`)
        .join(' • ');

      return `
        <div class="admin-recipe-row">
          <div class="admin-recipe-info">
            <div class="admin-recipe-title">${escapeHtml(r.nom)}</div>
            <div class="admin-recipe-sub">${resumeIngs}</div>
          </div>
          <div class="admin-recipe-actions">
            <button type="button" class="btn-edit-row" data-edit-idx="${idx}">Modifier</button>
            <button type="button" class="btn-del-row" data-del-idx="${idx}">Supprimer</button>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll<HTMLButtonElement>('[data-edit-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.editIdx);
      startEditRecipe(idx);
    });
  });

  listEl.querySelectorAll<HTMLButtonElement>('[data-del-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delIdx);
      void deleteRecipe(idx);
    });
  });
}

function updateDatalist(): void {
  const dl = getElement<HTMLDataListElement>('existing-ingredients');
  dl.innerHTML = (catalogData.ingredients || [])
    .map((ing) => `<option value="${escapeHtml(ing)}">`)
    .join('');
}

async function commitGitHubFile(
  filePath: string,
  jsonContent: string,
  commitMessage: string
): Promise<string> {
  if (!GITHUB_TOKEN) {
    throw new Error('Token GitHub manquant dans la configuration (.env).');
  }

  let currentSha: string | undefined;

  const checkRes = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${filePath}?ref=${BRANCH}&t=${Date.now()}`,
    { headers: { Authorization: `Bearer ${GITHUB_TOKEN}` } }
  );
  if (checkRes.ok) {
    const info = (await checkRes.json()) as GitHubFileResponse;
    currentSha = info.sha;
  }

  const utf8Bytes = new TextEncoder().encode(jsonContent);
  let binary = '';
  utf8Bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  const base64Content = btoa(binary);

  const putRes = await fetch(`https://api.github.com/repos/${REPO}/contents/${filePath}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: commitMessage,
      content: base64Content,
      ...(currentSha ? { sha: currentSha } : {}),
      branch: BRANCH,
    }),
  });

  if (!putRes.ok) {
    const errData = (await putRes.json()) as { message?: string };
    throw new Error(errData.message || `Erreur HTTP ${putRes.status}`);
  }

  const resData = (await putRes.json()) as GitHubUpdateResponse;
  return resData.content.sha;
}

async function loadCurrentCatalog(): Promise<void> {
  if (GITHUB_TOKEN) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${REPO}/contents/${CATALOG_PATH}?ref=${BRANCH}&t=${Date.now()}`,
        {
          headers: {
            Authorization: `Bearer ${GITHUB_TOKEN}`,
            Accept: 'application/vnd.github.v3+json',
          },
        }
      );
      if (res.ok) {
        const data: GitHubFileResponse = await res.json();
        const binary = atob(data.content.replace(/\s/g, ''));
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        catalogData = JSON.parse(new TextDecoder('utf-8').decode(bytes)) as CatalogData;
        updateDatalist();
        renderAdminRecipesList();
        return;
      }
    } catch {
      // Fallback sur le fichier local
    }
  }

  try {
    const res = await fetch(`./api/catalog.json?t=${Date.now()}`);
    if (res.ok) {
      catalogData = (await res.json()) as CatalogData;
      updateDatalist();
      renderAdminRecipesList();
    }
  } catch {
    showAlert('Impossible de charger le catalogue actuel.', true);
  }
}

async function deleteRecipe(index: number): Promise<void> {
  const cible = catalogData.recettes[index];
  if (!cible) return;

  const confirme = window.confirm(`Supprimer définitivement le cocktail « ${cible.nom} » ?`);
  if (!confirme) return;

  const copie: CatalogData = structuredClone(catalogData);
  copie.recettes.splice(index, 1);
  copie.ingredients = rebuildIngredientsList(copie.recettes);

  try {
    const jsonStr = `${JSON.stringify(copie, null, 2)}\n`;
    await commitGitHubFile(
      CATALOG_PATH,
      jsonStr,
      `Suppression du cocktail ${cible.nom} depuis l'admin`
    );

    catalogData = copie;
    if (editingIndex === index) {
      resetFormToCreateMode();
    } else if (editingIndex !== null && editingIndex > index) {
      editingIndex -= 1;
    }

    updateDatalist();
    renderAdminRecipesList();
    showAlert(`Le cocktail « ${cible.nom} » a été supprimé.`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur inconnue';
    showAlert(`Échec de la suppression sur GitHub : ${message}`, true);
  }
}

function buildUpdatedCatalog(): { copie: CatalogData; nom: string; isEdit: boolean } {
  const nom = getElement<HTMLInputElement>('c-nom').value.trim();
  const conseilRaw = getElement<HTMLInputElement>('c-conseil').value.trim();
  const conseil = conseilRaw
    ? conseilRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const ingredients: IngredientDose[] = [];
  getElement<HTMLElement>('ingredients-list')
    .querySelectorAll('.ing-row')
    .forEach((row) => {
      const ingNom = row.querySelector<HTMLInputElement>('.ing-nom')?.value.trim() ?? '';
      const ingMl = Number.parseInt(
        row.querySelector<HTMLInputElement>('.ing-ml')?.value ?? '0',
        10
      );
      if (ingNom && ingMl > 0) {
        ingredients.push({ ingredient: ingNom, ml: ingMl });
      }
    });

  if (!nom || ingredients.length === 0) {
    throw new Error('Veuillez saisir un nom de cocktail et au moins un ingrédient.');
  }

  const doublon = (catalogData.recettes || []).some(
    (r, idx) =>
      idx !== editingIndex && (r.nom || '').trim().toLowerCase() === nom.toLowerCase()
  );
  if (doublon) {
    throw new Error(`Un autre cocktail porte déjà le nom « ${nom} ».`);
  }

  const copie: CatalogData = structuredClone(catalogData);
  const nouvelleRecette: Recette = { nom, ingredients, conseil };
  const isEdit = editingIndex !== null;

  if (isEdit && editingIndex !== null) {
    copie.recettes[editingIndex] = nouvelleRecette;
  } else {
    copie.recettes.push(nouvelleRecette);
  }

  copie.ingredients = rebuildIngredientsList(copie.recettes);
  return { copie, nom, isEdit };
}

// Événements Authentification
getElement<HTMLFormElement>('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAlert();

  const pwdInput = getElement<HTMLInputElement>('admin-pwd-input');
  const enteredHash = await sha256Hex(pwdInput.value);

  if (enteredHash === activePasswordHash) {
    pwdInput.value = '';
    setAuthenticated(true);
  } else {
    showAlert('Mot de passe incorrect.', true);
    pwdInput.select();
  }
});

getElement<HTMLButtonElement>('btn-logout').addEventListener('click', () => {
  hideAlert();
  resetFormToCreateMode();
  setAuthenticated(false);
});

// Événements Formulaire Cocktail
getElement<HTMLButtonElement>('btn-add-ing').addEventListener('click', () =>
  addIngredientRow('', 50)
);

getElement<HTMLButtonElement>('btn-cancel-edit').addEventListener('click', () => {
  hideAlert();
  resetFormToCreateMode();
});

getElement<HTMLInputElement>('admin-search').addEventListener('input', () => {
  renderAdminRecipesList();
});

getElement<HTMLFormElement>('add-cocktail-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  let updated: { copie: CatalogData; nom: string; isEdit: boolean };
  try {
    updated = buildUpdatedCatalog();
  } catch (err) {
    showAlert(err instanceof Error ? err.message : 'Erreur de validation.', true);
    return;
  }

  const btn = getElement<HTMLButtonElement>('btn-submit');
  btn.disabled = true;
  btn.textContent = 'Enregistrement en cours...';

  try {
    const jsonStr = `${JSON.stringify(updated.copie, null, 2)}\n`;
    const actionLabel = updated.isEdit ? 'Modification' : 'Ajout';
    await commitGitHubFile(
      CATALOG_PATH,
      jsonStr,
      `${actionLabel} du cocktail ${updated.nom} depuis l'admin`
    );

    catalogData = updated.copie;
    updateDatalist();
    renderAdminRecipesList();
    resetFormToCreateMode();

    showAlert(
      updated.isEdit
        ? `Le cocktail « ${updated.nom} » a été modifié avec succès !`
        : `Le cocktail « ${updated.nom} » a été publié ! Le site et le Pico W seront à jour dans ~30 secondes.`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur inconnue';
    showAlert(`Échec de l'enregistrement GitHub : ${message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent =
      editingIndex !== null
        ? 'Enregistrer les modifications'
        : 'Publier le cocktail sur le site';
  }
});

getElement<HTMLButtonElement>('btn-download-json').addEventListener('click', () => {
  try {
    const updated = buildUpdatedCatalog();
    const blob = new Blob([`${JSON.stringify(updated.copie, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catalog.json';
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    showAlert(err instanceof Error ? err.message : 'Erreur', true);
  }
});

// Événement Mot de passe
getElement<HTMLFormElement>('change-pwd-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const oldPwd = getElement<HTMLInputElement>('old-pwd').value;
  const newPwd = getElement<HTMLInputElement>('new-pwd').value;
  const confirmPwd = getElement<HTMLInputElement>('confirm-pwd').value;

  if (newPwd !== confirmPwd) {
    showAlert('La confirmation ne correspond pas au nouveau mot de passe.', true);
    return;
  }

  const oldHash = await sha256Hex(oldPwd);
  if (oldHash !== activePasswordHash) {
    showAlert('Le mot de passe actuel est incorrect.', true);
    return;
  }

  const newHash = await sha256Hex(newPwd);
  const btn = getElement<HTMLButtonElement>('btn-change-pwd');
  btn.disabled = true;
  btn.textContent = 'Enregistrement...';

  try {
    localStorage.setItem(LOCAL_HASH_KEY, newHash);
    activePasswordHash = newHash;

    if (GITHUB_TOKEN) {
      const adminPayload = `${JSON.stringify({ passwordHash: newHash }, null, 2)}\n`;
      await commitGitHubFile(
        ADMIN_PATH,
        adminPayload,
        'Mise à jour du mot de passe administrateur'
      );
      showAlert('Mot de passe mis à jour et synchronisé sur GitHub !');
    } else {
      showAlert('Mot de passe mis à jour dans ce navigateur.');
    }

    getElement<HTMLFormElement>('change-pwd-form').reset();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur inconnue';
    showAlert(`Mot de passe enregistré en local, mais erreur GitHub : ${message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Mettre à jour le mot de passe';
  }
});

async function init(): Promise<void> {
  addIngredientRow('', 50);
  addIngredientRow('', 150);

  await loadPasswordHash();

  if (sessionStorage.getItem(SESSION_KEY) === '1') {
    setAuthenticated(true);
  }
}

void init();