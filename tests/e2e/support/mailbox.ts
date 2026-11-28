/**
 * El Mailpit que levanta `supabase start` (`[local_smtp]` en
 * `supabase/config.toml`): GoTrue deja ahí los emails de verificación.
 */

const MAILBOX = "http://127.0.0.1:54324/api/v1";

type Message = { ID: string };

/** Espera el email que le llegó a `para` y devuelve su primer enlace. */
export async function emailLink(recipient: string): Promise<string> {
  const query = encodeURIComponent(`to:"${recipient}"`);

  for (let attempt = 0; attempt < 40; attempt++) {
    const response = await fetch(`${MAILBOX}/search?query=${query}`);
    const { messages } = (await response.json()) as { messages: Message[] };

    if (messages.length > 0) {
      const message = await fetch(`${MAILBOX}/message/${messages[0].ID}`);
      const { HTML } = (await message.json()) as { HTML: string };
      const link = HTML.match(/href="([^"]+)"/)?.[1];
      if (!link) throw new Error(`El email a ${recipient} no trae enlace.`);
      return link.replaceAll("&amp;", "&");
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(`No llegó ningún email a ${recipient} en 10 segundos.`);
}

export async function clearMailbox(recipient: string): Promise<void> {
  const query = encodeURIComponent(`to:"${recipient}"`);
  await fetch(`${MAILBOX}/search?query=${query}`, { method: "DELETE" });
}
