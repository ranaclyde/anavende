"use server";

import { refresh } from "next/cache";

import { action } from "@/lib/action";
import {
  requestAccountClosure,
  withdrawClosure,
} from "@/modules/users/closure/operations";
import { closureRequestInput, noInput } from "@/modules/users/closure/schemas";

// Pedir no refresca: el formulario navega a «Mis datos» y refresca desde ahí.

export const requestClosure = action
  .input(closureRequestInput)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    return requestAccountClosure(ctx.session.profile.id, input.reason);
  });

export const withdrawClosureRequest = action
  .input(noInput)
  .auth("customer")
  .evenWithPendingClosure()
  .handler(async ({ ctx }) => {
    const result = await withdrawClosure(ctx.session.profile.id);
    refresh();
    return result;
  });
