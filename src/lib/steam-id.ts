// Validação do texto digitado. Fica separada de steam.ts porque é usada tanto
// no navegador (formulário) quanto no servidor, e não contém nenhum segredo.

/** SteamID64: exatamente 17 dígitos. */
export function isSteamId64(input: string): boolean {
  return /^\d{17}$/.test(input);
}

/** Aceita um SteamID64 ou um nome de URL personalizada (letras, números, _ e -). */
export function isValidSteamInput(input: string): boolean {
  return isSteamId64(input) || /^[A-Za-z0-9_-]{2,32}$/.test(input);
}
