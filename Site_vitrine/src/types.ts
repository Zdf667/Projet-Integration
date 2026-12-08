export interface IngredientDose {
  ingredient: string;
  ml: number;
}

export interface Recette {
  nom: string;
  ingredients: IngredientDose[];
  conseil: string[];
}

export interface CatalogData {
  version: number;
  ingredients: string[];
  recettes: Recette[];
}

export interface GitHubFileResponse {
  sha: string;
  content: string;
}

export interface GitHubUpdateResponse {
  content: {
    sha: string;
  };
}

export interface AdminConfig {
  passwordHash: string;
}