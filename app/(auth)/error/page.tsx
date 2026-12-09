import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** Nunca el mensaje crudo del proveedor: el motivo llega como clave. */
const REASONS: Record<string, { title: string; detail: string }> = {
  "enlace-vencido": {
    title: "Ese enlace ya venció",
    detail:
      "Los enlaces de confirmación duran poco tiempo por seguridad. Pedí uno nuevo y volvé a intentar.",
  },
  "enlace-invalido": {
    title: "Ese enlace no es válido",
    detail:
      "Puede que se haya cortado al copiarlo. Probá abrirlo de nuevo desde el email, sin modificarlo.",
  },
  "alta-fallida": {
    title: "No pudimos crear tu cuenta",
    detail:
      "Algo salió mal de nuestro lado al entrar con Google. Probá entrar de nuevo en un momento.",
  },
};

const DEFAULT_REASON = {
  title: "No pudimos completar el paso",
  detail: "Algo salió mal de nuestro lado. Probá de nuevo en un momento.",
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ motivo?: string }>;
}) {
  const { motivo: reason } = await searchParams;
  const { title, detail } = (reason && REASONS[reason]) || DEFAULT_REASON;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{detail}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row">
        <Button asChild variant="brand" size="lg">
          <Link href="/ingresar">Ir a ingresar</Link>
        </Button>
        <Button asChild variant="tertiary" size="lg">
          <Link href="/">Volver a la tienda</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
