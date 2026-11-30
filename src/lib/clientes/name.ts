/**
 * Cleans a client or certificate holder name that came from an imported file name.
 * Removes the numeric prefix, underscores, "eCNPJ A1 -", the CNPJ and long serial numbers,
 * and everything from the password fragment on. Returns "" when nothing readable is left.
 */
export function cleanClientName(value: string | null | undefined, cnpj?: string | null): string {
  if (!value) return "";
  const cnpjDigits = cnpj?.replace(/\D/g, "") ?? "";
  let name = value
    .replace(/\.(pfx|p12|txt)$/i, "")
    .replace(/_/g, " ")
    // Password fragment and anything after it, also when glued to digits: "...0199SENHA(abc)".
    .replace(/(?<![a-zà-ÿ])senha(?![a-zà-ÿ]).*$/i, "")
    .replace(/[\s\-–]+(?:sen|pin)(?![a-zà-ÿ])[\s:\-–]*\S*\s*$/i, "")
    .replace(/\be-?CNPJ\s*A[13]\b\s*[-–:]?\s*/gi, " ");

  if (cnpjDigits.length === 14) {
    const formatted = cnpjDigits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1\\.$2\\.$3\\/$4-$5");
    name = name.replace(new RegExp(`${cnpjDigits}|${formatted}`, "g"), " ");
  }

  name = name
    // Any formatted CNPJ, and runs of 11+ digits (CNPJ, CPF, serials), even glued to a word.
    .replace(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g, " ")
    .replace(/\d{4}-\d{9,}/g, " ")
    .replace(/\d{11,}/g, " ")
    // Numeric prefix: "123 - ", "123456789 12 345 678 ", "12.345.678 ".
    .replace(/^(?:[\d.\-–/]+\s+)+(?:[-–.)]\s+)?/, "")
    .replace(/\s+\(\d+\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[\s:\-–.]+$/, "")
    .replace(/^[\s:\-–.]+/, "")
    .trim();

  return name;
}

/** Client notes without the old bulk-import folder line, which belongs to an internal field. */
export function visibleClientNotes(value: string | null | undefined): string {
  return (value ?? "").replace(/^Importado em massa da pasta: .*$/gm, "").trim();
}
