/** A partner said no. Its answer may quote what a player said, so that part stays in our own log and only the status travels on, to Sentry too. */
export async function refusal(who: string, res: Response): Promise<Error> {
  console.warn(`${who}: ${(await res.text()).slice(0, 200)}`);
  return new Error(`${who}: ${res.status}`);
}
