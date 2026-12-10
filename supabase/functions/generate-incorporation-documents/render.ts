// Block -> PDF renderer for the incorporation document pack.
//
// Why this exists: every document JurisWoo files at the Greffe is fixed
// legal text with merge fields. It has to be produced deterministically.
// generate-document/index.ts (OpenAI) is the right tool for a commercial
// contract and the wrong one for statuts constitutifs — a model that
// rewords an article produces a dossier that gets rejected, so nothing in
// this file calls a model.
//
// Encoding note: pdf-lib's StandardFonts are WinAnsi (CP1252). Every
// character of the client's own template is CP1252-encodable, so the
// standard fonts cover the template itself and no font has to be
// embedded. Client-entered values are not safe that way — a company name
// or an address can hold anything — so everything drawn goes through
// winAnsi() below, which folds what it can and strips what it cannot,
// rather than throwing part-way through a document.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";

/** Marks a bold run inside a block's text. Paired, never nested. */
export const B0 = "\u0001";
export const B1 = "\u0002";

/** Wrap `s` so the renderer draws it bold. */
export const bold = (s: string): string => `${B0}${s}${B1}`;

export interface RenderTable {
  /** Column headers, in order. */
  head: string[];
  /** Body rows. A row shorter than `head` is padded with empty cells. */
  rows: string[][];
  /** Rendered last, in bold, with a rule above it. */
  total?: string[];
  /**
   * Relative column widths. Defaults to equal columns. The values are
   * normalised, so [3,1,1] and [0.6,0.2,0.2] mean the same thing.
   */
  widths?: number[];
  /** Columns to right-align, 0-based. Figures want this; names do not. */
  alignRight?: number[];
}

export interface RenderBlock {
  tag: "p" | "h1" | "h2" | "h3" | "li" | "center" | "spacer" | "table";
  text?: string;
  /** Required when `tag` is "table", ignored otherwise. */
  table?: RenderTable;
}

export interface SignatureSlot {
  /** Printed under the line, e.g. "Marie Dupont, Associe unique". */
  name: string;
  /** Optional italic note, e.g. "Bon pour acceptation des fonctions". */
  note?: string;
}

export interface RenderDocumentInput {
  title: string;
  /** Centred company block under the title: denomination, form, capital, siege. */
  headerLines?: string[];
  blocks: readonly RenderBlock[];
  signatures?: SignatureSlot[];
  /** Rendered after a rule, on the page where it fits. */
  annex?: { title: string; headerLines?: string[]; blocks: readonly RenderBlock[] };
}

export interface RenderedDocument {
  bytes: Uint8Array;
  pageCount: number;
  /**
   * 1-based page and top-down y (PDF points) of each signature slot, for
   * the e-signature provider's field placement. Top-down because both
   * SignWell and Yousign measure from the top edge — see
   * create-signwell-request/index.ts's header comment.
   */
  signatureFields: { page: number; x: number; y: number; width: number; height: number }[];
}

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const ML = 56;
const MR = 56;
const TOP = 790;
const BOTTOM = 72;
const CONTENT_W = PAGE_W - ML - MR;

const SIZE = { p: 10, h1: 17, h2: 11.5, h3: 10.5, li: 10, center: 10 } as const;
const LEAD = { p: 14.5, h1: 24, h2: 17, h3: 15, li: 14.5, center: 14.5 } as const;

// --- CP1252 folding ----------------------------------------------------
// Characters a client can type that WinAnsi cannot encode. Anything not
// listed and not CP1252 is stripped, because a missing accent is a
// cosmetic defect while a thrown error is a dossier that never generates.
const FOLD: Record<string, string> = {
  " ": " ", // narrow no-break space - French spacing before guillemets, : ; ! ?
  " ": " ",
  " ": " ",
  "‑": "-",
  "‒": "-",
  "―": "—",
  "′": "'",
  "″": '"',
  "­": "",
  "﻿": "",
  "\n": " ",
  "\t": " ",
  "\r": "",
};

// The CP1252 0x80-0x9F block, which is not Latin-1 and so needs listing.
const CP1252_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ" + "‘’“”•–—˜™š›œžŸ");

// Line breaks are a layout decision, never a character: a block is one
// paragraph and a table cell splits on "\n" before it gets here. pdf-lib
// throws on a newline inside drawText, so they are dropped rather than
// passed through.
const encodable = (ch: string): boolean => {
  const c = ch.codePointAt(0)!;
  if (c >= 0x20 && c <= 0x7e) return true;
  if (c >= 0xa0 && c <= 0xff) return true;
  return CP1252_EXTRA.has(ch);
};

/** Make `s` safe for a WinAnsi standard font, losing as little as possible. */
export function winAnsi(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    const folded = FOLD[ch] ?? ch;
    for (const c of folded) {
      if (encodable(c)) {
        out += c;
        continue;
      }
      // Last resort: drop the accent and keep the base letter.
      const base = c.normalize("NFD").replace(/[̀-ͯ]/g, "");
      for (const b of base) if (encodable(b)) out += b;
    }
  }
  return out;
}

// --- inline runs -------------------------------------------------------
interface Run {
  text: string;
  bold: boolean;
}

function toRuns(text: string): Run[] {
  const runs: Run[] = [];
  let rest = text;
  while (rest.length) {
    const open = rest.indexOf(B0);
    if (open === -1) {
      runs.push({ text: rest, bold: false });
      break;
    }
    if (open > 0) runs.push({ text: rest.slice(0, open), bold: false });
    const close = rest.indexOf(B1, open + 1);
    if (close === -1) {
      runs.push({ text: rest.slice(open + 1), bold: true });
      break;
    }
    runs.push({ text: rest.slice(open + 1, close), bold: true });
    rest = rest.slice(close + 1);
  }
  return runs.filter((r) => r.text.length > 0);
}

/** Break runs into lines that fit `maxWidth`, keeping bold spans intact. */
function wrapRuns(
  runs: Run[],
  regular: PDFFont,
  boldFont: PDFFont,
  size: number,
  maxWidth: number,
): Run[][] {
  const lines: Run[][] = [];
  let line: Run[] = [];
  let lineW = 0;

  const widthOf = (r: Run, t: string) =>
    (r.bold ? boldFont : regular).widthOfTextAtSize(winAnsi(t), size);

  for (const run of runs) {
    // Keep the separators, so spacing survives the round trip.
    const parts = run.text.split(/(\s+)/).filter((p) => p.length > 0);
    for (const part of parts) {
      const isSpace = /^\s+$/.test(part);
      const w = widthOf(run, part);
      if (lineW + w > maxWidth && line.length > 0) {
        if (isSpace) continue; // trailing space never starts a line
        lines.push(line);
        line = [];
        lineW = 0;
      }
      if (isSpace && line.length === 0) continue;
      const last = line[line.length - 1];
      if (last && last.bold === run.bold) last.text += part;
      else line.push({ text: part, bold: run.bold });
      lineW += w;
    }
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[{ text: "", bold: false }]];
}

export async function renderDocument(input: RenderDocumentInput): Promise<RenderedDocument> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const ink = rgb(0.06, 0.1, 0.18);
  const muted = rgb(0.29, 0.33, 0.41);
  const rule = rgb(0.8, 0.84, 0.88);

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let pageNumber = 1;
  let y = TOP;

  const newPage = () => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    pageNumber += 1;
    y = TOP;
  };
  const ensure = (need: number) => {
    if (y - need < BOTTOM) newPage();
  };

  function drawLine(runs: Run[], x: number, size: number, align: "left" | "center", color = ink) {
    const total = runs.reduce(
      (w, r) => w + (r.bold ? boldFont : regular).widthOfTextAtSize(winAnsi(r.text), size),
      0,
    );
    let cx = align === "center" ? ML + (CONTENT_W - total) / 2 : x;
    for (const r of runs) {
      const t = winAnsi(r.text);
      const font = r.bold ? boldFont : regular;
      page.drawText(t, { x: cx, y, size, font, color });
      cx += font.widthOfTextAtSize(t, size);
    }
  }

  /**
   * Lays a table out as a grid of wrapped cells. Row heights follow the
   * tallest cell, and a row that will not fit moves to the next page with
   * the header repeated above it — a subscriber list that runs over a
   * page break has to stay readable as a filing.
   */
  function writeTable(table: RenderTable) {
    const CELL_SIZE = 8.5;
    const CELL_LEAD = 11;
    const PAD_X = 5;
    const PAD_Y = 5;
    const cols = table.head.length;
    const rawWidths = table.widths?.length === cols ? table.widths : new Array(cols).fill(1);
    const sum = rawWidths.reduce((a, b) => a + b, 0) || 1;
    const colW = rawWidths.map((w) => (w / sum) * CONTENT_W);
    const colX: number[] = [];
    colW.reduce((x, w, i) => {
      colX[i] = x;
      return x + w;
    }, ML);
    const rightAligned = new Set(table.alignRight ?? []);

    // A cell may carry explicit line breaks (the subscriber's name on one
    // line, their address on the next); each part wraps on its own.
    const cellLines = (text: string, col: number, isBold: boolean) =>
      text.split("\n").flatMap((part) =>
        wrapRuns(
          toRuns(part).map((r) => ({ ...r, bold: r.bold || isBold })),
          regular,
          boldFont,
          CELL_SIZE,
          colW[col] - PAD_X * 2,
        ),
      );

    const drawRow = (cells: string[], isBold: boolean, ruleAbove: boolean) => {
      const padded = Array.from({ length: cols }, (_, i) => cells[i] ?? "");
      const wrapped = padded.map((c, i) => cellLines(c, i, isBold));
      const height = Math.max(...wrapped.map((w) => w.length)) * CELL_LEAD + PAD_Y * 2;
      if (y - height < BOTTOM) {
        newPage();
        drawRow(table.head, true, false); // repeat the header on the new page
      }
      const top = y;
      if (ruleAbove) {
        page.drawLine({
          start: { x: ML, y: top + PAD_Y - 2 },
          end: { x: ML + CONTENT_W, y: top + PAD_Y - 2 },
          thickness: 1,
          color: ink,
        });
      }
      wrapped.forEach((lines, i) => {
        let ly = top - PAD_Y;
        for (const lineRuns of lines) {
          const w = lineRuns.reduce(
            (acc, r) =>
              acc + (r.bold ? boldFont : regular).widthOfTextAtSize(winAnsi(r.text), CELL_SIZE),
            0,
          );
          let cx = colX[i] + PAD_X;
          if (rightAligned.has(i)) cx = colX[i] + colW[i] - PAD_X - w;
          for (const r of lineRuns) {
            const t = winAnsi(r.text);
            const font = r.bold ? boldFont : regular;
            page.drawText(t, { x: cx, y: ly, size: CELL_SIZE, font, color: ink });
            cx += font.widthOfTextAtSize(t, CELL_SIZE);
          }
          ly -= CELL_LEAD;
        }
      });
      y = top - height;
      page.drawLine({
        start: { x: ML, y: y + PAD_Y - 2 },
        end: { x: ML + CONTENT_W, y: y + PAD_Y - 2 },
        thickness: 0.5,
        color: rule,
      });
    };

    ensure(60);
    y -= 6;
    drawRow(table.head, true, false);
    for (const row of table.rows) drawRow(row, false, false);
    if (table.total) drawRow(table.total, true, true);
    y -= 10;
  }

  function writeBlock(block: RenderBlock, indent = 0) {
    if (block.tag === "spacer") {
      y -= 10;
      return;
    }
    if (block.tag === "table") {
      if (block.table) writeTable(block.table);
      return;
    }
    const key = block.tag;
    const size = SIZE[key];
    const lead = LEAD[key];
    const isHeading = key === "h1" || key === "h2" || key === "h3";
    const align = key === "h1" || key === "center" ? "center" : "left";
    const bulletIndent = key === "li" ? 16 : 0;
    const x = ML + indent + bulletIndent;
    const width = CONTENT_W - indent - bulletIndent;

    let runs = toRuns(block.text ?? "");
    // Headings are bold throughout, whatever the inline marks say.
    if (isHeading) runs = runs.map((r) => ({ ...r, bold: true }));

    const lines = wrapRuns(runs, regular, boldFont, size, width);

    // Never leave a heading stranded at the foot of a page.
    ensure(isHeading ? lead * (lines.length + 1) + 6 : lead);
    if (key === "h2" || key === "h3") y -= 6;

    lines.forEach((lineRuns, i) => {
      ensure(lead);
      if (key === "li" && i === 0) {
        page.drawText("•", { x: ML + indent, y, size, font: regular, color: ink });
      }
      drawLine(lineRuns, x, size, align, key === "center" ? muted : ink);
      y -= lead;
    });
    if (isHeading) y -= 2;
  }

  function writeSection(
    title: string,
    headerLines: string[] | undefined,
    blocks: readonly RenderBlock[],
  ) {
    if (headerLines?.length) {
      for (const line of headerLines) writeBlock({ tag: "center", text: line });
      y -= 10;
    }
    // A title may carry its own line breaks, e.g. the attestation's
    // two-line heading. Nothing else in a block is allowed newlines.
    for (const line of title.split("\n")) writeBlock({ tag: "h1", text: line });
    y -= 8;
    for (const b of blocks) writeBlock(b);
  }

  writeSection(input.title, input.headerLines, input.blocks);

  // --- signatures ------------------------------------------------------
  const signatureFields: RenderedDocument["signatureFields"] = [];
  if (input.signatures?.length) {
    const SLOT_W = 200;
    const SLOT_H = 54;
    const perRow = Math.max(1, Math.floor(CONTENT_W / SLOT_W));
    y -= 18;
    for (let i = 0; i < input.signatures.length; i += perRow) {
      const row = input.signatures.slice(i, i + perRow);
      ensure(SLOT_H + 34);
      const rowTop = y;
      row.forEach((slot, col) => {
        const x = ML + col * SLOT_W;
        signatureFields.push({
          page: pageNumber,
          x,
          y: PAGE_H - rowTop, // top-down, as the signing providers expect
          width: SLOT_W - 16,
          height: SLOT_H,
        });
        page.drawLine({
          start: { x, y: rowTop - SLOT_H },
          end: { x: x + SLOT_W - 16, y: rowTop - SLOT_H },
          thickness: 0.75,
          color: rule,
        });
        page.drawText(winAnsi(slot.name), {
          x,
          y: rowTop - SLOT_H - 13,
          size: 9,
          font: regular,
          color: ink,
        });
        if (slot.note) {
          page.drawText(winAnsi(slot.note), {
            x,
            y: rowTop - SLOT_H - 25,
            size: 8,
            font: italic,
            color: muted,
          });
        }
      });
      y = rowTop - SLOT_H - (row.some((s) => s.note) ? 38 : 26);
    }
  }

  // --- annexe ----------------------------------------------------------
  if (input.annex) {
    ensure(140);
    y -= 16;
    page.drawLine({
      start: { x: ML, y },
      end: { x: PAGE_W - MR, y },
      thickness: 1,
      color: rule,
    });
    y -= 22;
    writeSection(input.annex.title, input.annex.headerLines, input.annex.blocks);
  }

  // --- page numbers ----------------------------------------------------
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = `${i + 1} / ${pages.length}`;
    p.drawText(label, {
      x: PAGE_W - MR - regular.widthOfTextAtSize(label, 8),
      y: 40,
      size: 8,
      font: regular,
      color: muted,
    });
  });

  return { bytes: await pdf.save(), pageCount: pages.length, signatureFields };
}
