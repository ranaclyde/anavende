import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormularioDeDireccion } from "@/components/shop/direcciones/formulario";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getIdentity, getSession } from "@/lib/session";
import { localPhone } from "@/lib/phone";
import { MAX_ADDRESSES } from "@/modules/users/addresses/constants";
import { listAddresses } from "@/modules/users/addresses/operations";

export const metadata: Metadata = { title: "Nueva dirección" };

/**
 * Con el tope de direcciones no hay formulario: vuelve a la lista, que dice
 * por qué.
 */
export default async function NuevaDireccion() {
  const sesion = await getSession();

  if (!sesion) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect("/ingresar?volver=/mi-cuenta/direcciones/nueva");
  }

  const { profile } = sesion;

  // Con la baja pedida la libreta se mira y no se cambia; guardar lo
  // rechazaría igual el envoltorio de acciones.
  if (profile.closureRequestedAt) redirect("/mi-cuenta/direcciones");

  const direcciones = await listAddresses(profile.id);
  if (direcciones.length >= MAX_ADDRESSES) {
    redirect("/mi-cuenta/direcciones");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nueva dirección</CardTitle>
        <CardDescription>
          {direcciones.length === 0
            ? "Va a ser tu dirección predeterminada"
            : "La vas a poder elegir al comprar, o hacerla predeterminada desde la lista"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FormularioDeDireccion
          inicial={{
            label: "",
            recipientName: profile.fullName,
            phone: localPhone(profile.phone),
            street: "",
            number: "",
            apartment: "",
            locality: "",
            otherLocality: "",
            otherProvince: "",
            notes: "",
          }}
        />
      </CardContent>
    </Card>
  );
}
