/** Renvoie la valeur, ou s'arrête avec un message clair si elle manque. */
export function exiger<T>(valeur: T | null | undefined, message: string): T {
  if (valeur === null || valeur === undefined) throw new Error(message);

  return valeur;
}
