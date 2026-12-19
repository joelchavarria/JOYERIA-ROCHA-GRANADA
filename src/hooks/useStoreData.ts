import { useEffect, useState } from "react";
import { loadStoreData } from "../api/store";
import type { StoreData } from "../types/content";

function releaseImages(data: StoreData) {
  for (const url of new Set(data.products.flatMap(product => product.imageUrls ?? []))) {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}
export function useStoreData() {
  const [data, setData] = useState<StoreData | null>(null);
  useEffect(() => {
    let active = true;
    let loaded: StoreData | null = null;
    loadStoreData().then(value => {
      if (!active) releaseImages(value);
      else { loaded = value; setData(value); }
    });
    return () => { active = false; if (loaded) releaseImages(loaded); };
  }, []);
  return data;
}
