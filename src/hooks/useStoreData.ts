import { useEffect, useState } from "react";
import { loadStoreData } from "../api/store";
import type { StoreData } from "../types/content";
export function useStoreData() {
  const [data, setData] = useState<StoreData | null>(null);
  useEffect(() => { let active = true; loadStoreData().then((value) => { if (active) setData(value); }); return () => { active = false; }; }, []);
  return data;
}
