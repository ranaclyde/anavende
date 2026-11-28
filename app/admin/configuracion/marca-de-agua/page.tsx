import type { Metadata } from "next";

import { WatermarkEditor } from "@/components/admin/watermark/editor";
import { readWatermark } from "@/modules/watermark/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Marca de agua" };

export default async function WatermarkPage() {
  await requireAdmin();
  const watermark = await readWatermark();

  // El encabezado lo pinta el editor: su interruptor tiene que saber si hay
  // cambios sin guardar.
  return <WatermarkEditor watermark={watermark} />;
}
