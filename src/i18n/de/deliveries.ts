/** German texts of one area, see ./index.ts. Form of address: du. */
export const deliveries = {
  "Everything has arrived.": "Alles ist angekommen.",
  "Choose a delivery": "Lieferung auswählen",
  "The van shows the saved status, not a live position.":
    "Der Wagen zeigt den gespeicherten Status, keinen Live-Standort.",
  "Pull it back and let go.": "Zieh ihn zurück und lass los.",
  "Way of the parcel": "Weg des Pakets",
  "Watch the whole way": "Ganze Fahrt ansehen",
  "Arrived {date}": "Angekommen {date}",
  "{date}, estimated": "{date}, geschätzt",
  Arrived: "Angekommen",
  "At your door": "Bei dir",
  "Unknown status: {status}": "Unbekannter Status: {status}",

  // What a status means
  "The shop has your order. Nothing says yet that it was sent.":
    "Der Shop hat deine Bestellung. Dass sie verschickt wurde, ist noch nicht bekannt.",
  "The shop has told the carrier about the parcel. The carrier may not have it yet.":
    "Der Shop hat das Paket beim Versanddienst angemeldet. Vielleicht liegt es noch im Lager.",
  "The carrier has the parcel and is moving it on.": "Der Versanddienst hat das Paket und transportiert es weiter.",
  "The parcel is in the van and should be brought to you on this trip.":
    "Das Paket liegt im Zustellwagen und soll auf dieser Tour zu dir kommen.",
  "The parcel waits at a shop or a locker. Take your ID with you.":
    "Das Paket liegt in einer Filiale oder Packstation. Nimm deinen Ausweis mit.",
  "The parcel was handed over. The return window usually counts from the last item.":
    "Das Paket wurde übergeben. Die Rückgabefrist zählt meist ab dem letzten Artikel.",
  "Something holds the parcel up. The carrier's page usually says what.":
    "Etwas hält das Paket auf. Den Grund nennt meist die Seite des Versanddienstes.",

  "Delivery date: {kind}": "Lieferdatum: {kind}",
  Confirmed: "Bestätigt",
  "Not available": "Nicht verfügbar",
  "Arrived, the day is not known": "Angekommen, Tag nicht bekannt",
  "Ready for you to pick up": "Liegt für dich zur Abholung bereit",
  "Was expected on {date}": "Erwartet war {date}",
  "Expected on {date}": "Kommt voraussichtlich {date}",
  "1 day later than expected.": "1 Tag später als erwartet.",
  "{n} days later than expected.": "{n} Tage später als erwartet.",
  "This status is from {date} and may be out of date.":
    "Dieser Status ist vom {date} und vielleicht nicht mehr aktuell.",

  "Not known yet": "Noch nicht bekannt",
  "Copy tracking number": "Trackingnummer kopieren",
  "Tracking number copied": "Trackingnummer kopiert",
  "Last status": "Letzter Stand",
  "No status yet": "Noch kein Status",
  "From order to door": "Von Bestellung bis Tür",
  "What has happened": "Bisheriger Verlauf",
  "Nothing has been recorded yet. The first status you set, or a mail from the shop, starts the list.":
    "Noch nichts eingetragen. Der erste Status von dir oder eine E-Mail vom Shop beginnt die Liste.",
  "entered by you": "von dir eingetragen",
  "reported by {carrier}": "von {carrier} gemeldet",
  "saved status": "gespeicherter Status",
  "from the order": "aus der Bestellung",
} as const;
