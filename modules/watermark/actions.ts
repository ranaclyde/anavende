"use server";

import { revalidatePath } from "next/cache";

import { action } from "@/lib/action";
import {
  switchWatermark,
  deleteWatermarkImage,
  saveLayers,
} from "@/modules/watermark/service";
import {
  watermarkSwitchInput,
  saveLayersInput,
  imageIdInput,
} from "@/modules/watermark/schemas";

/** Todo `/admin`: el aviso «Marca de agua activada» vive en el editor de productos. */
function revalidateAdmin() {
  revalidatePath("/admin", "layout");
}

export const setWatermarkEnabled = action
  .input(watermarkSwitchInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const enabled = await switchWatermark(input.enabled);
    revalidateAdmin();
    return { enabled };
  });

export const saveWatermarkLayers = action
  .input(saveLayersInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const result = await saveLayers(input.layers);
    revalidateAdmin();
    return result;
  });

export const deleteFromLibrary = action
  .input(imageIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const result = await deleteWatermarkImage(input.id);
    revalidateAdmin();
    return result;
  });
