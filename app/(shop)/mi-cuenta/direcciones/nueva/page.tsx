import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AddressForm } from "@/components/shop/addresses/form";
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
export default async function NewAddressPage() {
  const session = await getSession();

  if (!session) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect("/ingresar?volver=/mi-cuenta/direcciones/nueva");
  }

  const { profile } = session;

  // Con la baja pedida la libreta se mira y no se cambia; guardar lo
  // rechazaría igual el envoltorio de acciones.
  if (profile.closureRequestedAt) redirect("/mi-cuenta/direcciones");

  const addresses = await listAddresses(profile.id);
  if (addresses.length >= MAX_ADDRESSES) {
    redirect("/mi-cuenta/direcciones");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nueva dirección</CardTitle>
        <CardDescription>
          {addresses.length === 0
            ? "Va a ser tu dirección predeterminada"
            : "La vas a poder elegir al comprar, o hacerla predeterminada desde la lista"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AddressForm
          initialValues={{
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
