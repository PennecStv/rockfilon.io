// La coupe du terrain. Purement visuel : les points et les mètres viennent de l'API (/api/daily).

export type PatternId = "humus" | "argile" | "calcaire" | "gres" | "schiste" | "granite" | "magma";

export type Stratum = {
  name: string;
  from: number; // mètres
  to: number;
  ramp: string[]; // six tons, du plus sombre au plus clair, teinte décalée (ombres froides, reflets chauds)
  pattern: PatternId;
};

export const STRATA: Stratum[] = [
  { name: "Terre végétale", from: 0, to: 60, pattern: "humus", ramp: ["#140c0a", "#22150e", "#311f14", "#432b1b", "#5a3a24", "#785033"] },
  { name: "Argile", from: 60, to: 250, pattern: "argile", ramp: ["#2a120d", "#461e14", "#632f1d", "#834128", "#a35636", "#c4744b"] },
  { name: "Calcaire", from: 250, to: 600, pattern: "calcaire", ramp: ["#29262b", "#433e3e", "#615952", "#81776b", "#a29583", "#c6b89f"] },
  { name: "Grès", from: 600, to: 1000, pattern: "gres", ramp: ["#311b16", "#55311f", "#7a4829", "#9f6434", "#c08345", "#dca663"] },
  { name: "Schiste", from: 1000, to: 1500, pattern: "schiste", ramp: ["#0f121c", "#1a202f", "#273143", "#35445a", "#485c75", "#637c96"] },
  { name: "Granite", from: 1500, to: 2200, pattern: "granite", ramp: ["#1c161c", "#2e252c", "#43373f", "#5b4b52", "#766269", "#937d81"] },
  { name: "Roche profonde", from: 2200, to: 3400, pattern: "magma", ramp: ["#0d080b", "#190f14", "#25151c", "#331c24", "#44252e", "#5a313b"] },
];

export const stratumAt = (m: number) => STRATA.find((s) => m < s.to) ?? STRATA[STRATA.length - 1];

// Palier -> minerai (noms et points : config serveur ; ici seulement l'apparence)
export type Tier = 1 | 2 | 3 | 4 | 5 | 6;
export const ORE_NAMES: Record<Tier, string> = {
  1: "Charbon",
  2: "Fer",
  3: "Or",
  4: "Émeraude",
  5: "Diamant",
  6: "Béryl rouge",
};

/** Couleur d'accent de chaque minerai (textes, lignes de palier, éclats). */
export const TIER_COLOR: Record<Tier, string> = {
  1: "#a29cad",
  2: "#eba574",
  3: "#f7d44c",
  4: "#2fd07e",
  5: "#bdeeff",
  6: "#ff3f76",
};

/** Repères réels le long du puits (vérifiés ; à tenir à jour si un record change). */
export const FACTS: { m: number; text: string }[] = [
  { m: 20, text: "les catacombes de Paris" },
  { m: 36, text: "les quais d'Abbesses, parmi les plus profonds du métro parisien" },
  { m: 50, text: "l'Arc de triomphe, posé à l'envers" },
  { m: 103, text: "la rivière souterraine du gouffre de Padirac" },
  { m: 175, text: "le point le plus profond du LHC, au CERN" },
  { m: 210, text: "la tour Montparnasse, à l'envers" },
  { m: 310, text: "le fond du lac Léman" },
  { m: 330, text: "la tour Eiffel, à l'envers" },
  { m: 490, text: "les galeries du laboratoire de Bure, dans la Meuse" },
  { m: 828, text: "le Burj Khalifa, à l'envers" },
  { m: 1000, text: "le gouffre Berger, premier exploré au-delà de 1 000 m (1956)" },
  { m: 1500, text: "la roche avoisine ici 55 °C" },
  { m: 1642, text: "le fond du lac Baïkal, le plus profond du monde" },
  { m: 1700, text: "sous autant de roche : le laboratoire souterrain de Modane" },
  { m: 2209, text: "le fond du gouffre Veryovkina, l'une des grottes les plus profondes connues" },
  { m: 2300, text: "sous autant de roche : le tunnel de base du Saint-Gothard" },
  { m: 2480, text: "sous autant de roche : le tunnel du Mont-Blanc" },
  { m: 2800, text: "le fond d'une plongée parfaite : sept béryls rouges" },
];
