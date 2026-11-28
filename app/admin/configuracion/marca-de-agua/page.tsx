import type { Metadata } from "next";

import { EditorDeMarcaDeAgua } from "@/components/admin/marca-de-agua/editor";
import { readWatermark } from "@/modules/watermark/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Marca de agua" };

export default async function MarcaDeAgua() {
  await requireAdmin();
  const marca = await readWatermark();

  // El encabezado lo pinta el editor: su interruptor tiene que saber si hay
  // cambios sin guardar.
  return <EditorDeMarcaDeAgua marca={marca} />;
}
