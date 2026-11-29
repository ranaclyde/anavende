"use server";

import { refresh } from "next/cache";

import { action } from "@/lib/action";
import {
  addAddress,
  editAddress,
  deleteAddress,
  setDefault,
} from "@/modules/users/addresses/operations";
import {
  toAddressData,
  addressSchema,
  editAddressSchema,
  idOnlySchema,
} from "@/modules/users/addresses/schemas";

/**
 * El `userId` sale de la sesión y nunca de la entrada (§13.8). Agregar y
 * editar no refrescan: el formulario vuelve a la lista, que se dibuja de nuevo.
 */

export const saveNewAddress = action
  .input(addressSchema)
  .auth("customer")
  .handler(async ({ input, ctx }) =>
    addAddress(ctx.session.profile.id, toAddressData(input)),
  );

export const saveAddressChanges = action
  .input(editAddressSchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const { id, ...rest } = input;
    await editAddress(ctx.session.profile.id, id, toAddressData(rest));
    return { saved: true };
  });

export const makeDefault = action
  .input(idOnlySchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    await setDefault(ctx.session.profile.id, input.id);
    refresh();
    return { isDefault: true };
  });

export const deleteTheAddress = action
  .input(idOnlySchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    await deleteAddress(ctx.session.profile.id, input.id);
    refresh();
    return { deleted: true };
  });
