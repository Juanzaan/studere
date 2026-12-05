import { describe, expect, it } from "vitest";
import { createStudySession } from "@/lib/study-generator";
import { talkedAboutFrom } from "@/lib/sentences";

describe("talkedAboutFrom", () => {
  it("takes the first sentence of the summary", () => {
    expect(talkedAboutFrom("La entropía mide el desorden. Después vimos ejemplos.")).toBe("La entropía mide el desorden.");
  });

  it("skips markdown headings and drops emphasis", () => {
    expect(talkedAboutFrom("## Resumen\n\n**Kirchhoff** explica las mallas. Y más.")).toBe("Kirchhoff explica las mallas.");
    expect(talkedAboutFrom("# Clase 3\n- Leyes de Newton aplicadas al plano.")).toBe("Leyes de Newton aplicadas al plano.");
  });

  it("caps the text at 140 characters on a word boundary", () => {
    const long = `${"palabra ".repeat(40).trim()}.`;
    const result = talkedAboutFrom(long);
    expect(result.length).toBeLessThanOrEqual(140);
    expect(result.endsWith("…")).toBe(true);
    expect(result).not.toMatch(/\s…$/);
  });

  it("is empty for an empty summary", () => {
    expect(talkedAboutFrom("")).toBe("");
    expect(talkedAboutFrom("## Solo un título")).toBe("");
  });
});

describe("createStudySession with a materia", () => {
  it("copies the materia, class date and week, and fills talkedAbout", () => {
    const session = createStudySession({
      title: "Clase 4",
      course: "Física I",
      materiaId: "m1",
      classDate: "2026-03-12",
      weekId: "w2",
      weekPlacement: "user",
      notes: "La segunda ley de Newton relaciona fuerza y aceleración. Vimos ejemplos con planos inclinados.",
    });
    expect(session.materiaId).toBe("m1");
    expect(session.course).toBe("Física I");
    expect(session.classDate).toBe("2026-03-12");
    expect(session.weekId).toBe("w2");
    expect(session.weekPlacement).toBe("user");
    expect(session.talkedAbout).toBe("La segunda ley de Newton relaciona fuerza y aceleración.");
  });

  it('writes "Sin materia" explicitly as an empty id, with no week', () => {
    const session = createStudySession({ title: "Suelta", course: "", materiaId: "", classDate: "2026-03-12" });
    expect(session).toHaveProperty("materiaId", "");
    expect(session.weekId).toBeUndefined();
    expect(session.weekPlacement).toBe("ai");
  });
});
