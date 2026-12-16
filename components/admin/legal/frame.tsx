"use client";

import { usePathname } from "next/navigation";

import { LegalTabs, SELLER_HREF } from "@/components/admin/legal/tabs";
import { cn } from "@/lib/utils";

/**
 * Quién vende vive en el layout para no volver a montarse al cambiar de
 * solapa: en la computadora ancha, al costado del texto; en su solapa, como
 * contenido.
 */
export function LegalFrame({
  header,
  seller,
  children,
}: {
  header: React.ReactNode;
  seller: React.ReactNode;
  children: React.ReactNode;
}) {
  const onSellerTab = usePathname() === SELLER_HREF;

  return (
    <div
      className={cn(
        "flex w-full max-w-admin-form flex-col gap-4",
        !onSellerTab && "xl:max-w-none",
      )}
    >
      {header}
      <div
        className={cn(
          "grid gap-4",
          !onSellerTab && "xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start",
        )}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <LegalTabs />
          {onSellerTab ? seller : children}
        </div>
        {onSellerTab ? null : <div className="max-xl:hidden">{seller}</div>}
      </div>
    </div>
  );
}
