"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DriveDirectoryRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/mis-search");
  }, [router]);
  return null;
}
