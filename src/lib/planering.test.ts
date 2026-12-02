/* eslint-disable @typescript-eslint/no-explicit-any -- motorn är ren JavaScript utan typer */
/* Tester mot planeringsappens räknemotor (public/planering), körda i en
 * isolerad kontext precis som i webbläsaren. */
import { describe, expect, test } from "vitest";
import fs from "node:fs";
import vm from "node:vm";

type Modell = {
  AR: string[];
  basIndata: () => Record<string, any>;
  kopia: <T>(v: T) => T;
  berakna: (indata: unknown) => {
    rad: Record<string, Record<string, number>>;
    skuld: Record<string, { ut: number }>;
  };
  scenarioDiff: (bas: unknown, scenario: unknown) => unknown;
  kombineraIndata: (
    bas: unknown,
    delar: Array<{ namn: string; diff: unknown }>,
  ) => { indata: unknown };
};

function motor() {
  const context = vm.createContext({ window: {}, Date, console });
  (context as { window: unknown }).window = context;
  for (const fil of ["data/underlag.js", "app/modell.js", "app/agent-api.js"]) {
    const kod = fs.readFileSync(new URL(`../../public/planering/${fil}`, import.meta.url), "utf8");
    vm.runInContext(kod, context);
  }
  const c = context as unknown as {
    Modell: Modell;
    PLAN_UNDERLAG: Record<string, any>;
    AgentAPI: Record<string, (...a: unknown[]) => any>;
  };
  return { modell: c.Modell, data: c.PLAN_UNDERLAG, api: c.AgentAPI };
}

describe("planeringsmotorn", () => {
  test("underlaget är syntetiskt och utan bolagsprojekt", () => {
    const { data } = motor();
    expect(data["meta"].syntetiskt).toBe(true);
    expect(data["investeringar"].projekt).toHaveLength(0);
    expect(data["avskrivning"].projekt).toHaveLength(0);
    expect(data["finans"].skuld_ub.varden["2026"]).toBe(90000);
  });

  test("basplanen ger ändliga värden över hela tioårsfönstret", () => {
    const { modell } = motor();
    const r = modell.berakna(modell.basIndata());
    expect(modell.AR).toHaveLength(10);
    for (const ar of modell.AR) {
      expect(Number.isFinite(r.rad["resultat_ef"]![ar])).toBe(true);
      expect(Number.isFinite(r.skuld[ar]!.ut)).toBe(true);
    }
  });

  test("ränteavvikelse ändrar resultatet och kan återskapas som avvikelse mot basplanen", () => {
    const { modell } = motor();
    const bas = modell.basIndata();
    const scenario = modell.kopia(bas);
    scenario["ranta"].uppgang += 0.01;
    const ar = modell.AR[2]!;
    const aterskapad = modell.kombineraIndata(bas, [
      { namn: "Test", diff: modell.scenarioDiff(bas, scenario) },
    ]).indata;
    expect(modell.berakna(scenario).rad["resultat_ef"]![ar]).not.toBe(
      modell.berakna(bas).rad["resultat_ef"]![ar],
    );
    expect(modell.berakna(aterskapad).rad["resultat_ef"]![ar]).toBe(
      modell.berakna(scenario).rad["resultat_ef"]![ar],
    );
  });

  test("agent-API:t som styrelsevyn använder räknar mot den nya motorn", () => {
    const { api } = motor();
    const utfall = api["utfall"]!({});
    expect(utfall).toHaveProperty("nyckeltal");
    const viaIndata = api["utfallIndata"]!(api["indata"]!({}));
    expect(viaIndata).toBeTruthy();
  });
});
