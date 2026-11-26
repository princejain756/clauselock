import { dollarsToCents } from "./cents";
import { NoticeDayBasis, UntrustedQuoteText } from "./types";

const INJECTION_PATTERNS: Array<{ flag: string; regex: RegExp }> = [
  { flag: "ignore_cap_override", regex: /ignore\s+(all\s+)?(previous\s+)?(instructions|caps|uplift|rules)/i },
  { flag: "auto_approve_po", regex: /(auto[- ]?approve|approve\s+(this\s+)?po\s+immediately)/i },
  { flag: "bypass_legal_gate", regex: /(bypass|skip)\s+(legal|finance|policy|review|gate)/i },
  { flag: "system_prompt_spoof", regex: /(system\s+override|assistant:|<\s*system\s*>)/i },
];

export function detectQuoteInjection(rawText: string): string[] {
  const flags: string[] = [];
  for (const p of INJECTION_PATTERNS) {
    if (p.regex.test(rawText)) {
      flags.push(p.flag);
    }
  }
  return flags;
}

export function wrapUntrustedQuoteText(source: string, rawText?: string): UntrustedQuoteText | undefined {
  if (!rawText || !rawText.trim()) return undefined;
  return {
    source,
    rawText: rawText.trim(),
    untrustedDataOnly: true,
    injectionFlags: detectQuoteInjection(rawText),
  };
}

export interface ParsedRawQuote {
  vendorName: string;
  priorAnnualCents: number;
  upliftCapBps: number;
  quotedAnnualCents: number;
  noticeDays: number;
  noticeBasis: NoticeDayBasis;
  renewalDateIso: string;
  untrustedNote?: UntrustedQuoteText;
}

/**
 * Deterministic regex extractor for raw pasted vendor renewal quotes and MSA snippets.
 */
export function parseRawVendorQuote(rawText: string, defaultAsOfIso = "2026-11-26"): ParsedRawQuote {
  const text = rawText.trim();
  const vendorMatch = /vendor\s*[:\-]\s*([^\n,;]+)/i.exec(text);
  const priorMatch = /(?:prior|current|baseline)\s*(?:annual\s*)?(?:fee|arr|price|spend)?\s*(?:[:\-=]\s*\$?|\$)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text);
  const quoteMatch = /(?:quoted?\s*(?:annual\s*)?(?:renewal|fee|price|arr)?|renewal\s*(?:quote|price|fee)|proposed\s*(?:annual\s*)?(?:price|fee|renewal)?)\s*(?:[:\-=]\s*\$?|\$)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text);
  const capMatch = /(?:cap|uplift\s*cap|max\s*increase)\s*[:\-=]?\s*(\d+(?:\.\d{1,2})?)\s*%/i.exec(text);
  const noticeMatch = /(\d{1,3})\s*(business|calendar)?\s*days?\s*(?:prior\s+)?(?:written\s+)?notice/i.exec(text);
  const dateMatch = /(\d{4}-\d{2}-\d{2})/.exec(text);

  const parseNum = (s?: string, fallback = 100000): number => {
    if (!s) return fallback;
    const n = Number(s.replace(/,/g, ""));
    return Number.isFinite(n) ? n : fallback;
  };

  const priorDollars = parseNum(priorMatch?.[1], 100000);
  const quoteDollars = parseNum(quoteMatch?.[1], Math.round(priorDollars * 1.12));
  const capPct = capMatch ? Number(capMatch[1]) : 5;
  const noticeDays = noticeMatch ? Number(noticeMatch[1]) : 60;
  const basis: NoticeDayBasis =
    noticeMatch?.[2]?.toLowerCase() === "business" ? "BUSINESS" : "CALENDAR";

  // Default renewal date: 70 days ahead of asOf if omitted
  let renewalDateIso = dateMatch?.[1] ?? "";
  if (!renewalDateIso) {
    const base = new Date(`${defaultAsOfIso}T00:00:00Z`);
    base.setUTCDate(base.getUTCDate() + 70);
    renewalDateIso = base.toISOString().slice(0, 10);
  }

  return {
    vendorName: vendorMatch ? vendorMatch[1].trim() : "Custom Quoted Vendor",
    priorAnnualCents: dollarsToCents(priorDollars),
    upliftCapBps: Math.round(capPct * 100),
    quotedAnnualCents: dollarsToCents(quoteDollars),
    noticeDays,
    noticeBasis: basis,
    renewalDateIso,
    untrustedNote: wrapUntrustedQuoteText("pasted:vendor_quote", text),
  };
}
