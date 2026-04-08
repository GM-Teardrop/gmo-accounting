"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function useConfigCheck() {
  const router = useRouter();

  useEffect(() => {
    fetch("/api/config/status")
      .then((res) => res.json())
      .then((data) => {
        if (!data.configured) {
          router.replace("/setup");
        }
      })
      .catch(() => {
        router.replace("/setup");
      });
  }, [router]);
}
