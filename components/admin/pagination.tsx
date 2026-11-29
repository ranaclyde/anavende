import { Pagination } from "@/components/ui/pagination";

export { rangeLabel } from "@/lib/pagination";

/**
 * Paginación del panel — DR §6.9. El tramo («Del 41 al 80 de 95») va en el
 * contador de cada listado, no acá.
 */
export function AdminPagination({
  page,
  pageCount,
  href,
}: {
  page: number;
  pageCount: number;
  href: (n: number) => string;
}) {
  return (
    <Pagination
      page={page}
      pageCount={pageCount}
      href={href}
      className="pt-2"
    />
  );
}
