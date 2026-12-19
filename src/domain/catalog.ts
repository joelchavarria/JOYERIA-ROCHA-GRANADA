export type SortOption = "featured" | "price-asc" | "price-desc" | "name";

type CatalogFilters = {
  query: string;
  activeCategory: string;
  activeMaterial: string;
  availability: string;
  sort: SortOption;
  maxPrice: number | null;
};

type CatalogFilterAction =
  | { type: "query"; value: string }
  | { type: "category"; value: string }
  | { type: "material"; value: string }
  | { type: "availability"; value: string }
  | { type: "sort"; value: SortOption }
  | { type: "maxPrice"; value: number }
  | { type: "reset" };

export const initialCatalogFilters: CatalogFilters = {
  query: "",
  activeCategory: "todos",
  activeMaterial: "todos",
  availability: "todos",
  sort: "featured",
  maxPrice: null,
};

export function catalogFilterReducer(state: CatalogFilters, action: CatalogFilterAction): CatalogFilters {
  switch (action.type) {
    case "query":
      return { ...state, query: action.value };
    case "category":
      return { ...state, activeCategory: action.value };
    case "material":
      return { ...state, activeMaterial: action.value };
    case "availability":
      return { ...state, availability: action.value };
    case "sort":
      return { ...state, sort: action.value };
    case "maxPrice":
      return { ...state, maxPrice: action.value };
    case "reset":
      return initialCatalogFilters;
    default:
      return state;
  }
}

export const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

