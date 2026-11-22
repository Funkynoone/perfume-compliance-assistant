import type { Analysis, Packs, Project } from './analysis';
import { docCpsrA, docCpsrB, docIfraSummary, docLabelPack, inputHash, type DocModel } from './report';
import { docSignoff } from './review';
import { docCpnp, docPif, docStages, docSupplierTracker } from './reportExtra';

export async function buildAll(a: Analysis, p: Project, packs: Packs, generated = new Date().toISOString().slice(0, 10)): Promise<DocModel[]> {
  const hash = await inputHash(p, packs);
  return [docCpsrA, docCpsrB, docIfraSummary, docLabelPack, docPif, docCpnp, docSupplierTracker, docSignoff, docStages].map((f) => f(a, p, packs, hash, generated));
}
