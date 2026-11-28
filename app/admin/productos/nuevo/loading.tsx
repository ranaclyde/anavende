import { HeaderSkeleton } from "@/components/admin/header";

import { ProductFormSkeleton } from "@/components/admin/products/skeleton";

export default function NewProductLoading() {
  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <HeaderSkeleton title="w-48" subtitle="w-full max-w-xl" back="w-28" />
      <ProductFormSkeleton />
    </div>
  );
}
