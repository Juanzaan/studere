/** Map whatever grade string the model returns onto correct | partial | incorrect. */
export function normalizeGrade(grade: unknown): "correct" | "partial" | "incorrect" {
  if (typeof grade !== "string") return "partial";
  const g = grade.toLowerCase().trim();
  if (g.includes("parcial") || g.includes("partial")) return "partial";
  if (g.includes("incorrect") || g.includes("wrong") || g.includes("error")) return "incorrect";
  if (g.includes("correct")) return "correct";
  return "partial";
}
