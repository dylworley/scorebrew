/** Tidies what was typed in the log in box. Phone numbers lose their spaces and brackets */
export function normaliseIdentifier(input: string) {
  const trimmed = input.trim();
  if (/^\+[\d\s()-]+$/.test(trimmed)) return `+${trimmed.replace("(0)", "").replace(/\D/g, "")}`; // "+44 (0)7700" has no 0 when dialled
  return trimmed;
}
