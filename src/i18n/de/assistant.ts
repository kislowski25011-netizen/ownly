/** German texts of one area, see ./index.ts. Form of address: du. */
export const assistant = {
  // Daily limit for AI
  "You have used your AI answers for today, so this one was made without AI. More tomorrow.":
    "Deine KI-Antworten für heute sind aufgebraucht, deshalb kommt diese Antwort ohne KI. Morgen geht es weiter.",
  "AI has reached its limit for today, so this answer was made without it. More tomorrow.":
    "Die KI hat ihre Grenze für heute erreicht, deshalb kommt diese Antwort ohne sie. Morgen geht es weiter.",
  "Today's limit for AI is reached. Enter the details yourself, or try again tomorrow.":
    "Die KI hat ihre Grenze für heute erreicht. Trag die Angaben selbst ein oder versuch es morgen noch einmal.",

  // Answers without AI
  "Until when do I have a warranty?": "Bis wann habe ich Garantie?",
  "I cannot answer that yet. I only read what you saved here, and I understand questions like these:":
    "Das kann ich noch nicht beantworten. Ich lese nur, was du hier gespeichert hast, und verstehe Fragen wie diese:",
  "I found nothing saved for {words}.": "Zu {words} habe ich nichts Gespeichertes gefunden.",
  "Try the name of the product or the shop, the way you saved it.":
    "Versuch es mit dem Namen des Produkts oder des Shops, so wie du ihn gespeichert hast.",
  "{name}: the return window starts with the delivery.": "{name}: Die Rückgabefrist beginnt mit der Lieferung.",
  "{name}: no return date is known. Look in the order.":
    "{name}: Eine Rückgabefrist ist nicht bekannt. Schau in die Bestellung.",
  "{name}: the return window ended on {date}.": "{name}: Die Rückgabefrist endete am {date}.",
  "{name}: the return window ended on {date} (estimated).": "{name}: Die Rückgabefrist endete am {date} (geschätzt).",
  "{name}: you can probably return it until {date} (estimated).":
    "{name}: Rückgabe wahrscheinlich möglich bis {date} (geschätzt).",
  "{name}: you can return it until {date}.": "{name}: Rückgabe möglich bis {date}.",
  "{name}: {kind} until {date}.": "{name}: {kind} bis {date}.",
  "{name}: {kind}, ended on {date}.": "{name}: {kind}, endete am {date}.",
  "{name}: no warranty is saved.": "{name}: Es ist keine Garantie gespeichert.",
  "Your legal rights against {shop} usually last until at least {date} (estimated).":
    "Die gesetzliche Gewährleistung von {shop} läuft meist mindestens bis {date} (geschätzt).",
  "The 2 years of legal rights against {shop} probably ended on {date} (estimated).":
    "Die 2 Jahre gesetzliche Gewährleistung von {shop} endeten wahrscheinlich am {date} (geschätzt).",
  "{name}: no warranty is saved. The 2 years of legal rights usually start with the delivery.":
    "{name}: Es ist keine Garantie gespeichert. Die 2 Jahre gesetzliche Gewährleistung beginnen meist mit der Lieferung.",
  "{name}: no warranty is saved, and OWNLY AI cannot estimate anything here.":
    "{name}: Es ist keine Garantie gespeichert, und schätzen kann OWNLY AI hier nichts.",
  "What ends first is at the top:": "Was zuerst endet, steht oben:",
  "Estimated means: 2 years from delivery, for new goods from a business. The guarantee of a manufacturer is separate, and its papers say how long it lasts.":
    "Geschätzt heißt: 2 Jahre ab Lieferung, für neue Ware von einem Händler. Eine Garantie des Herstellers gilt extra. Wie lange, steht in ihren Unterlagen.",
  "What is broken? Name the product or the shop, and I look up until when it is covered and where the invoice is.":
    "Was ist kaputt? Nenn das Produkt oder den Shop, dann schaue ich nach, bis wann es abgesichert ist und wo die Rechnung liegt.",
  "For legal rights write to the shop, not to the manufacturer. The invoice is in the order, if you added one.":
    "Für die Gewährleistung schreib an den Shop, nicht an den Hersteller. Die Rechnung liegt bei der Bestellung, wenn du sie hinzugefügt hast.",
  "ordered on {date}": "bestellt am {date}",
  "If a parcel stays missing, write to the shop, not to the parcel service. Until you have the goods, the risk is usually with the shop.":
    "Bleibt ein Paket verschwunden, schreib an den Shop, nicht an den Paketdienst. Bis du die Ware hast, trägt meist der Shop das Risiko.",
  "I can only read, so please enter it yourself.": "Ich kann nur lesen, trag es deshalb bitte selbst ein.",
  "Money for something you sent back belongs to the return. Money without a return belongs to the order.":
    "Geld für etwas, das du zurückgeschickt hast, gehört zur Rücksendung. Geld ohne Rücksendung gehört zur Bestellung.",
  "These returns are still waiting for money:": "Diese Rücksendungen warten noch auf Geld:",

  // Search
  "{place}: {text}": "{place}: {text}",
  Year: "Jahr",
  Lists: "Listen",
  "All orders from {year}": "Alle Bestellungen aus {year}",
} as const;
