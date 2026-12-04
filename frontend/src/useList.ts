import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export function useList<T>(path: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const reload = useCallback(
    () => api.get<T[]>(path)
      .then((data) => { setItems(data); setError(null); })
      .catch(setError)
      .finally(() => setLoading(false)),
    [path],
  );
  useEffect(() => { reload(); }, [reload]);
  return { items, loading, error, reload };
}
