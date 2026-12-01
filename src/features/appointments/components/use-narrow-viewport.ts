"use client";

import { useEffect, useState } from "react";

export function useNarrowViewport(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    function update(): void {
      setNarrow(query.matches);
    }
    update();
    query.addEventListener("change", update);
    return (): void => query.removeEventListener("change", update);
  }, []);
  return narrow;
}
