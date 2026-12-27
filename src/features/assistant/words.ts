/** Words that never name a product or a shop. Everything else in a question is something to search for. */
const FILLERS = new Set(
  `a about after again all also an and any are arrived as at back be been bought broke broken but buy by can cannot could date deadline
  defect defective deliver delivered delivery did do does doesn't don't end ends enter euro expire expiration find for from get gets give go
  got guarantee had has have how i if in invoice invoices is isn't it its last latest long lost made me missing money month much my never
  newest next no not nothing now of off old on open or order ordered orders over package parcel parcels please purchase purchases receipt
  receipts received refund refunds return returned returns send sent shop show some still stop stopped than that the them then there these
  they this to today two until warranties warranty was were what what's when where which who why will with work working works would year
  years yet you your damaged claim complain approaching their expired longer keep
  ab aber alle alles alt am an angekommen angezeigt auch auf aus bald beim bei beleg belege bekomme bekommen bereits beschädigt bestellt
  bestellte bestellung bestellungen betrag bin bis bisher bitte da dann das dass datum dein dem den denn der des die dies diese diesen dieser
  dieses doch dokument dokumente dort du ein eine einem einen einer eines endet er erhalten erstattung erstattungen erstattet es etwa etwas
  euro finde finden für funktioniert garantie garantien gebracht gegangen geht gekauft gekommen geld geliefert gewährleistung gibt gilt ging
  gutschrift hab habe haben hat hatte hier ich ihn ihr im in ins ist ja jetzt kann kannst kaputt kaputtgegangen kaufte kein keine keinen
  komme kommen kommt können könnte lange läuft letzte letzten letzter lieferung mal man mehr mein meine meinem meinen meiner meines mich mir
  mit monat muss nach nicht nichts nie noch nun nur ob oder ohne paket pakete quittung reklamieren rechnung rechnungen rückgabe rückgabefrist
  schon seit sendung sich sie sind so soll sollte steht such suche suchen trage tun um umtauschen und uns unterwegs vom von vor wann war
  waren warum was weg welche welchen welcher welches wenn wer werden wie wieder wieviel viel viele wird wo woher wohin zeig zeige zu zum zur
  zurück zurückbekommen zurückgeben zurückgekommen zurückschicken zurücksenden defekt verloren verschwunden fehlt gekriegt kriege`.split(
    /\s+/,
  ),
);

/** What a question is about, in the order it was written: "Bis wann habe ich Garantie auf den Bohrschrauber?" gives "bohrschrauber". */
export const subjectWords = (question: string) => [
  ...new Set(
    question
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s&.-]/gu, " ")
      .split(/\s+/)
      .map((word) => word.replace(/^[.&-]+|[.&-]+$/g, ""))
      // Loose numbers are amounts, days or years, not names.
      .filter((word) => word.length > 1 && !FILLERS.has(word) && !/^[\d.,-]+$/.test(word)),
  ),
];

/** "Schuhe" also finds "Schuh": one shorter form without a common ending. */
export function shorterForm(word: string) {
  const short = word.replace(/(en|er|es|e|n|s)$/, "");
  return short !== word && short.length >= 4 ? short : null;
}

/**
 * All words together first. If nothing fits, the word that narrows it down most, because questions contain words that no
 * order knows. Null when nothing was found at all.
 */
export async function searchWords<T extends { total: number }>(words: string[], search: (query: string) => Promise<T>) {
  if (words.length === 0) return null;
  const all = await search(words.join(" "));
  if (all.total > 0) return { ...all, words: words.join(" ") };
  let best: (T & { words: string }) | null = null;
  for (const word of words.slice(0, 5))
    for (const form of [word, shorterForm(word)]) {
      if (!form || form.length < 3 || (words.length === 1 && form === word)) continue;
      const found = await search(form);
      if (found.total > 0 && (!best || found.total < best.total)) best = { ...found, words: form };
      if (found.total > 0) break;
    }
  return best;
}
