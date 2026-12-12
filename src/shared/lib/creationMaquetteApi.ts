// Façade typée du parcours « Créer mon entreprise » (creationMaquette.ts est
// un portage du script de la maquette, non typé).
import * as M from "./creationMaquette";

export interface MkFile {
  name: string;
  path: string;
  at?: string | undefined;
}
export interface MkAdmin {
  suivi: number;
  jwSign: string | null;
  jwAt: Record<string, string>;
  optPaid: Record<string, string>;
  optSent: Record<string, string>;
}
export interface MkServer {
  paymentStatus: "unpaid" | "deposit_paid" | "paid";
  status: string;
  files: Record<string, MkFile>;
  jwFiles: Record<string, MkFile>;
  admin: MkAdmin;
  returning: boolean;
}
export interface MkApi {
  save(state: unknown): void;
  confirm(msg: string): boolean;
  upload(
    pieceId: string,
    file: File,
  ): Promise<{ ok: boolean; name?: string; path?: string; message?: string }>;
  viewFile(pieceId: string): void;
  viewJw(docId: string, download: boolean): void;
  payDeposit(state: unknown): Promise<string | null>;
  payBalance(): Promise<string | null>;
}
export interface MkApp {
  update(server: MkServer): void;
  getState(): unknown;
  destroy(): void;
}
export interface MkPiece {
  k: "client" | "gen" | "jw";
  id: string;
  l: string;
  d: string;
  opt?: number;
  later?: number;
  jwOk?: number;
  stage?: number;
}
export interface MkDoc {
  id: string;
  t: string;
  d: string;
  html: string;
}
export interface MkState {
  residence: string | null;
  nat: string | null;
  nb: string | null;
  forme: string | null;
  formule: string | null;
  soc: {
    denom: string;
    activite: string;
    objet: string;
    banque: string;
    duree: string;
    sigle: string;
  };
  siege: {
    type: string | null;
    adresse: string;
    cp: string;
    ville: string;
    occup: string;
    hebNom: string;
  };
  dir: { civ: string; prenom: string; nom: string; email: string; nat: string; pays: string };
  files: Record<string, string>;
  sign: string | null;
  signAt: string | null;
  hebSign: string | null;
  hebSignAt: string | null;
  optSent: Record<string, string>;
  step: number;
  max: number;
}
export interface MkView {
  state: MkState;
  category: string;
  company: string;
  forme: string | null;
  capital: number;
  director: string;
  siege: string;
  formule: { id: string; n: string; p: number } | null;
  docs: MkDoc[];
  pieces: MkPiece[];
  hosted: boolean;
  price: MkPrice | null;
}

export const mountCreation = M.mountCreation as (
  root: HTMLElement,
  api: MkApi,
  state: unknown,
  server: MkServer,
) => MkApp;
export const blankServer = M.blankServer as () => MkServer;
export const blankAdmin = M.blankAdmin as () => MkAdmin;
export const sanitizeAdmin = M.sanitizeAdmin as (raw: unknown) => MkAdmin;
export const sanitizeState = M.sanitize as (raw: unknown) => MkState;
export const flatAnswers = M.flatAnswers as (state: unknown) => Record<string, string>;
export const dossierView = M.dossierView as (state: unknown, server: MkServer) => MkView;
export const printDocs = M.printDocs as (docs: { t: string; html: string }[]) => void;
export interface MkPrice {
  nr: boolean;
  formule: { id: string; n: string; p: number };
  honoHT: number;
  honoTotal: number;
  vat: number;
  lines: [string, number][];
  frais: number;
  first: number;
  second: number;
  total: number;
}
export const formulePriceCents = M.formulePriceCents as (state: unknown) => number;
export const SUIVI = M.SUIVI as [string, string][];
export const OPTIONS = M.OPTIONS as Record<string, { l: string; p: number | null; d: string }>;
export const FORM_RES = M.FORM_RES as { id: string; n: string; p: number }[];
export const FORM_NR = M.FORM_NR as { id: string; n: string; p: number }[];
