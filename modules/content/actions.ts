"use server";

import { revalidatePath } from "next/cache";

import { action } from "@/lib/action";
import { writeLegalText } from "@/modules/content/legal-text";
import { legalPage } from "@/modules/content/legal-pages";
import { legalText } from "@/modules/content/schemas.server";

export const saveLegalText = action
  .input(legalText)
  .auth("admin")
  .handler(async ({ input }) => {
    // El enum del esquema garantiza que existe.
    const { title } = legalPage(input.slug)!;

    const { updatedAt } = await writeLegalText({
      slug: input.slug,
      title,
      content: input.content,
    });

    revalidatePath(`/legales/${input.slug}`);
    revalidatePath(`/admin/legales/${input.slug}`);
    return { updatedAt };
  });
